# -*- coding: utf-8 -*-
"""ShareUploader — collect, sanitize, and relay share payloads.

The uploader bridges the gap between raw session messages and the
cloud relay service.  It owns the full pipeline:

1. Sanitize messages (redact internals, strip annotations).
2. Collect local file references and build a file map.
3. Register the share with the relay (obtain presigned upload URLs).
4. Upload each local file via its presigned URL.
5. Finalize the share (activate it on the relay).

Phase 3.2a changes: file hashing is unified to content SHA-256 across
sanitize.py (placeholder ``share://files/{hash}/{filename}``) and the
relay (``share_files.file_hash``).  The uploader extracts the hash from
the sanitize remote key rather than re-reading file content.
"""
from __future__ import annotations

import asyncio
import logging
import mimetypes
import os
import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional

from agentscope.message import Msg

from .client import ShareClient
from .errors import (
    ShareFinalizeError,
    ShareLimitError,
    ShareRelayError,
    ShareUploadError,
)
from .limits import collect_share_violations, format_size, get_share_limits
from .observability import log_share
from .sanitize import sanitize_messages, _compute_sha256

logger = logging.getLogger(__name__)

# Upload retry policy: 1 initial attempt + 2 retries for transient errors.
_MAX_UPLOAD_ATTEMPTS = 3
_RETRY_DELAYS = (1, 3)
_MAX_FINALIZE_ATTEMPTS = 2


@dataclass
class UploadResult:
    """Result of a completed upload pipeline."""

    sanitized_messages: list[dict] = field(default_factory=list)
    file_map: dict[str, str] = field(default_factory=dict)
    share_token: str = ""
    share_url: str = ""
    message_count: int = 0
    file_count: int = 0
    # 8.1: True when the relay reused an existing identical share.
    reused: bool = False


# Matches the sanitize.py placeholder ``share://files/{sha256}/{filename}``.
_SHARE_FILE_RE = re.compile(r"^share://files/([0-9a-f]{64})/")


def _file_hash_from_key(remote_key: str) -> str:
    """Extract the content SHA-256 from a sanitize remote key.

    Returns an empty string if the key does not match the expected
    ``share://files/{hash}/{filename}`` shape.
    """
    m = _SHARE_FILE_RE.match(remote_key)
    return m.group(1) if m else ""


def _guess_content_type(file_path: str) -> str:
    """Guess MIME type from filename; fallback to octet-stream."""
    return mimetypes.guess_type(file_path)[0] or "application/octet-stream"


def _safe_size(file_path: str) -> int:
    """Return a file's size, or 0 when it cannot be stat'ed."""
    try:
        return Path(file_path).stat().st_size
    except OSError:
        return 0


def _retryable(exc: Exception) -> bool:
    """Whether an upload/finalize failure is worth retrying."""
    if isinstance(exc, ShareRelayError):
        status = exc.status_code
        return (
            status is None
            or status in (408, 429)
            or status >= 500
        )
    return isinstance(exc, OSError)


def _safe_error(exc: Exception) -> str:
    """Short error label that never leaks a local absolute path."""
    if isinstance(exc, ShareRelayError):
        return f"{exc.stage}/{exc.status_code or 'network'}"
    return type(exc).__name__


def _merge_artifact_files(
    file_map: dict[str, str],
    include_file_paths: list[str],
) -> None:
    """Add user-selected file-tracker products (会话产物) to *file_map*.

    Mutates *file_map* in place. The controller has already validated these
    paths against the server-side file-tracker whitelist — the security
    boundary — so products may legitimately live outside the agent workspace
    (e.g. the chat's project directory); this matches the trust model of
    message-embedded files (``_map_file`` checks existence only). Here we
    require the file to exist and de-duplicate by content SHA-256 so an
    artifact that is also a message attachment is uploaded only once.
    """
    existing_hashes = {_file_hash_from_key(k) for k in file_map.values()}
    existing_hashes.discard("")
    for raw in include_file_paths:
        if not raw:
            continue
        abs_path = os.path.normcase(os.path.abspath(raw))
        if not Path(abs_path).is_file():
            logger.warning("Skipping missing artifact: %s", raw)
            continue
        try:
            file_hash = _compute_sha256(abs_path)
        except OSError as exc:
            logger.warning(
                "Skipping unreadable artifact %s: %s", abs_path, exc
            )
            continue
        if file_hash in existing_hashes:
            logger.debug("Artifact already included by hash: %s", abs_path)
            continue
        existing_hashes.add(file_hash)
        filename = Path(abs_path).name
        file_map[abs_path] = f"share://files/{file_hash}/{filename}"


class ShareUploader:
    """Orchestrate sanitization and relay-side share creation.

    Parameters
    ----------
    client:
        :class:`ShareClient` instance (mock or real).
    """

    def __init__(self, client: ShareClient) -> None:
        self._client = client

    async def upload(
        self,
        messages: list[Msg],
        agent_working_dir: str,
        agent_id: str = "default",
        title: Optional[str] = None,
        chat_meta: Optional[dict] = None,
        theme: str = "light",
        expires_in_seconds: Optional[int] = None,
        exclude_file_keys: Optional[list[str]] = None,
        include_file_paths: Optional[list[str]] = None,
    ) -> UploadResult:
        """Run the full upload pipeline for a batch of messages.

        The pipeline is **fail-closed**: a share is only returned after the
        relay reports it ``active``.  Upload/finalize failures raise
        :class:`ShareUploadError` / :class:`ShareFinalizeError` so the
        controller never hands the user a link that opens as 503.
        """
        started = time.perf_counter()
        log_share(
            logger,
            logging.INFO,
            "share.upload.start",
            agent_id=agent_id,
            message_count=len(messages),
        )

        # 1. Sanitize & collect local files
        sanitized, file_map, _file_items = sanitize_messages(
            messages,
            agent_working_dir,
            agent_id,
        )
        log_share(
            logger,
            logging.INFO,
            "share.upload.sanitized",
            message_count=len(sanitized),
            file_count=len(file_map),
            elapsed_ms=int((time.perf_counter() - started) * 1000),
        )

        # 1b. Apply file-exclusion (the file-checkbox UI drops unwanted files)
        excluded: set[str] = set(exclude_file_keys or [])
        if excluded:
            file_map = {
                p: k for p, k in file_map.items() if k not in excluded
            }

        # 1c. Merge user-selected file-tracker products (会话产物) so they
        # upload alongside message-content files. Paths were validated
        # against the server-side tracker whitelist by the controller;
        # the helper de-duplicates them by content hash.
        if include_file_paths:
            _merge_artifact_files(file_map, include_file_paths)

        # 1d. Local pre-flight limits.  This must run BEFORE the relay call
        # so an oversized share never creates a token/record at all.
        limits = get_share_limits()
        violations = collect_share_violations(sanitized, file_map, limits)
        if violations:
            log_share(
                logger,
                logging.WARNING,
                "share.limit.reject",
                violation_count=len(violations),
                codes=",".join(
                    str(v.get("code")) for v in violations[:5]
                ),
                message_count=len(sanitized),
                file_count=len(file_map),
            )
            raise ShareLimitError(violations)

        # 2. Build file_metas with content SHA-256 + hash→path mapping.
        # The file_hash is extracted from the sanitize remote key
        # (``share://files/{hash}/{filename}``) so it matches the
        # sanitized messages' placeholders exactly.
        hash_to_path: dict[str, str] = {}
        file_metas: list[dict] = []
        for local_path, remote_key in file_map.items():
            file_hash = _file_hash_from_key(remote_key)
            if not file_hash:
                logger.warning(
                    "Remote key has no content hash: %s, skipping",
                    Path(local_path).name,
                )
                continue
            try:
                file_size = Path(local_path).stat().st_size
            except OSError as exc:
                logger.warning(
                    "Skipping unreadable file %s: %s",
                    Path(local_path).name,
                    exc,
                )
                continue
            hash_to_path[file_hash] = local_path
            file_metas.append(
                {
                    "file_hash": file_hash,
                    "original_name": Path(local_path).name,
                    "content_type": _guess_content_type(local_path),
                    "file_size": file_size,
                }
            )

        total_file_bytes = sum(m["file_size"] for m in file_metas)
        log_share(
            logger,
            logging.INFO,
            "share.upload.plan",
            message_count=len(sanitized),
            file_count=len(file_metas),
            total_file_bytes=total_file_bytes,
            total_file_size=format_size(total_file_bytes),
            excluded_count=len(excluded),
        )

        # 3. Register share with relay → get token, URL, presigned URLs
        relay_started = time.perf_counter()
        relay_result = await self._client.create_share(
            sanitized,
            file_metas,
            title=title,
            chat_meta=chat_meta,
            theme=theme,
            expires_in_seconds=expires_in_seconds,
        )
        share_token: str = relay_result["share_token"]
        share_url: str = relay_result["share_url"]
        reused: bool = bool(relay_result.get("reused", False))
        file_upload_urls: list[dict] = relay_result.get(
            "file_upload_urls", []
        )
        log_share(
            logger,
            logging.INFO,
            "share.relay.create",
            token_prefix=share_token[:6],
            file_count=len(file_metas),
            reused=reused,
            elapsed_ms=int((time.perf_counter() - relay_started) * 1000),
        )

        # 4. Upload each local file via its presigned URL.  Failures are
        # collected, retried for transient causes, and reported instead of
        # being silently swallowed.
        uploaded_count = 0
        failed_files: list[dict] = []
        for fuu in file_upload_urls:
            presigned_url = fuu.get("presigned_url")
            if presigned_url is None:
                # Dedup hit (SF-4) — file already in storage, skip
                logger.debug(
                    "Skipping dedup file hash=%s", fuu.get("file_hash")
                )
                continue
            file_hash = fuu.get("file_hash", "")
            local_path = hash_to_path.get(file_hash)
            if not local_path:
                failed_files.append(
                    {
                        "file_hash": file_hash,
                        "name": "",
                        "size": 0,
                        "reason": "no local path for file hash",
                    }
                )
                continue
            try:
                await self._upload_with_retries(
                    presigned_url, local_path, file_hash
                )
                uploaded_count += 1
            except Exception as exc:  # noqa: BLE001 - reported below
                failed_files.append(
                    {
                        "file_hash": file_hash,
                        "name": Path(local_path).name,
                        "size": _safe_size(local_path),
                        "reason": _safe_error(exc),
                    }
                )
                log_share(
                    logger,
                    logging.ERROR,
                    "share.upload.file_fail",
                    hash8=file_hash[:8],
                    name=Path(local_path).name,
                    size=_safe_size(local_path),
                    error_type=type(exc).__name__,
                    detail=_safe_error(exc),
                )

        log_share(
            logger,
            logging.INFO,
            "share.upload.done",
            token_prefix=share_token[:6],
            uploaded=uploaded_count,
            file_count=len(file_metas),
            failed=len(failed_files),
            excluded_count=len(excluded),
            dedup_skipped=sum(
                1 for u in file_upload_urls if u.get("presigned_url") is None
            ),
        )

        # 5. Finalize the share.  A share that is not `active` must never be
        # returned as a usable link (previously this exception was swallowed
        # and the user received a permanently-503 URL).
        try:
            finalize_result = await self._finalize_with_retries(share_token)
        except ShareRelayError as exc:
            log_share(
                logger,
                logging.ERROR,
                "share.finalize.fail",
                token_prefix=share_token[:6],
                error_type=type(exc).__name__,
                detail=str(exc),
            )
            raise ShareFinalizeError(
                share_token,
                "unknown",
                [],
                str(exc),
                failed_files=failed_files,
                message_count=len(sanitized),
                file_count=len(file_metas),
            ) from exc

        final_status = finalize_result.get("status", "active")
        missing = list(finalize_result.get("missing_files") or [])
        log_share(
            logger,
            logging.INFO,
            "share.finalize",
            token_prefix=share_token[:6],
            status=final_status,
            missing_count=len(missing),
        )
        if final_status != "active" or missing:
            if failed_files:
                raise ShareUploadError(
                    share_token,
                    failed_files,
                    message_count=len(sanitized),
                    file_count=len(file_metas),
                )
            raise ShareFinalizeError(
                share_token,
                final_status,
                missing,
                failed_files=failed_files,
                message_count=len(sanitized),
                file_count=len(file_metas),
            )

        if failed_files:
            # All required files are present in storage (e.g. an upload
            # reported an error but the object already existed); the share
            # is usable, but keep the warning for diagnosability.
            log_share(
                logger,
                logging.WARNING,
                "share.upload.recovered",
                token_prefix=share_token[:6],
                failed=len(failed_files),
            )

        log_share(
            logger,
            logging.INFO,
            "share.upload.success",
            token_prefix=share_token[:6],
            message_count=len(sanitized),
            file_count=len(file_metas),
            elapsed_ms=int((time.perf_counter() - started) * 1000),
        )
        return UploadResult(
            sanitized_messages=sanitized,
            file_map=file_map,
            share_token=share_token,
            share_url=share_url,
            message_count=len(sanitized),
            file_count=len(file_metas),
            reused=reused,
        )

    async def _upload_with_retries(
        self,
        presigned_url: str,
        local_path: str,
        file_hash: str,
    ) -> None:
        """Upload one file, retrying transient network/5xx failures."""
        for attempt in range(1, _MAX_UPLOAD_ATTEMPTS + 1):
            started = time.perf_counter()
            try:
                ok = await self._client.upload_file(presigned_url, local_path)
                if not ok:
                    raise ShareRelayError("upload", "upload returned False")
                log_share(
                    logger,
                    logging.DEBUG,
                    "share.upload.file",
                    hash8=file_hash[:8],
                    name=Path(local_path).name,
                    size=_safe_size(local_path),
                    attempt=attempt,
                    elapsed_ms=int(
                        (time.perf_counter() - started) * 1000
                    ),
                )
                return
            except Exception as exc:  # noqa: BLE001 - classified below
                log_share(
                    logger,
                    logging.WARNING,
                    "share.upload.file_retry",
                    hash8=file_hash[:8],
                    name=Path(local_path).name,
                    attempt=attempt,
                    error_type=type(exc).__name__,
                    detail=_safe_error(exc),
                )
                if attempt >= _MAX_UPLOAD_ATTEMPTS or not _retryable(exc):
                    raise
                await asyncio.sleep(_RETRY_DELAYS[attempt - 1])

    async def _finalize_with_retries(self, share_token: str) -> dict:
        """Finalize once, retrying transient relay failures."""
        last_exc: Optional[Exception] = None
        for attempt in range(1, _MAX_FINALIZE_ATTEMPTS + 1):
            try:
                return await self._client.finalize_share(share_token)
            except ShareRelayError as exc:
                last_exc = exc
                if attempt >= _MAX_FINALIZE_ATTEMPTS or not _retryable(exc):
                    raise
                await asyncio.sleep(1)
            except Exception as exc:  # noqa: BLE001 - wrapped below
                last_exc = exc
                if attempt >= _MAX_FINALIZE_ATTEMPTS:
                    raise ShareRelayError(
                        "finalize", _safe_error(exc)
                    ) from exc
                await asyncio.sleep(1)
        raise ShareRelayError(
            "finalize", _safe_error(last_exc or Exception("unknown"))
        )
