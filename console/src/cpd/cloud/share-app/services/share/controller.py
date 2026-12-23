# -*- coding: utf-8 -*-
"""Cloud-side share business logic.

Write-flow (Phase 3.1): share creation (token gen, size validation,
dedup) and finalization.  Read-flow (Phase 3.2a): SSR render data,
public JSON, file download/preview, deletion + cleanup.
"""
from __future__ import annotations

import hashlib
import io
import json
import logging
import os
import re
import secrets
import string
import time
import zipfile
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import uuid4

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import ShareAuditLog, ShareFile, ShareShare
from .observability import log_share
from .schemas import (
    CreateShareRequest,
    CreateShareResponse,
    FileMeta,
    FileUploadUrl,
    FinalizeShareResponse,
    ShareStatusResponse,
)
from .security.audit import log_event
from .security.settings import get_settings
from .storage import storage

logger = logging.getLogger(__name__)

# --- Limits (SF-11) ---------------------------------------------------------
# 2026-10-20: tightened from 50MB/500MB to 20MB/50MB, plus payload/count
# guards so an oversized share cannot occupy an uploading row forever.

MAX_SINGLE_FILE_SIZE = 20 * 1024 * 1024  # 20 MB
MAX_TOTAL_FILE_SIZE = 50 * 1024 * 1024  # 50 MB
MAX_FILE_COUNT = 50
MAX_MESSAGE_COUNT = 2000
MAX_PAYLOAD_BYTES = 8 * 1024 * 1024  # sanitized messages JSON

# --- Archive naming ----------------------------------------------------------

_ILLEGAL_FILENAME_CHARS = re.compile(r'[\\/:*?"<>|\x00-\x1f]')
_RUN_WHITESPACE = re.compile(r"\s+")
MAX_ARCHIVE_BASE_LEN = 80


def _archive_filename(share: ShareShare) -> str:
    """Filesystem-safe base name (no extension) for the download-all zip.

    Prefers the conversation title so downloads are recognisable in the
    user's file manager; falls back to ``share-{token}`` when the title
    is empty or consists only of illegal characters.
    """
    name = _ILLEGAL_FILENAME_CHARS.sub("", share.title or "")
    name = _RUN_WHITESPACE.sub(" ", name).strip().strip(".")
    if not name:
        return f"share-{share.share_token}"
    return name[:MAX_ARCHIVE_BASE_LEN].rstrip().rstrip(".")


# --- Phase 3.3 exceptions ----------------------------------------------------


class QuotaExceededError(Exception):
    """Raised when a principal already has the maximum number of
    active shares (SS-5 E5)."""


class DownloadLimitError(Exception):
    """Raised when a share has already been downloaded
    ``download_limit_per_share`` times (SS-5 E4)."""

# --- Config -----------------------------------------------------------------

# Share page URL prefix.  Dev SSR served at http://localhost:8001/s/{token}.
# Phase 4: the relay deployment overrides this via QWENPAW_SHARE_BASE_URL
# (e.g. https://<relay-host>:8080/s).
SHARE_BASE_URL = os.environ.get(
    "QWENPAW_SHARE_BASE_URL", "http://localhost:8001/s"
)

_TOKEN_ALPHABET = string.ascii_letters + string.digits


def _generate_token() -> str:
    """Generate a 12-char cryptographically-random token (decision 6)."""
    return "".join(secrets.choice(_TOKEN_ALPHABET) for _ in range(12))


def _generate_unique_token(session: Session) -> str:
    """Generate a token, retrying on collision (max 3 attempts)."""
    for attempt in range(3):
        token = _generate_token()
        existing = session.execute(
            select(ShareShare).where(ShareShare.share_token == token)
        )
        if existing.scalar_one_or_none() is None:
            return token
    raise RuntimeError(
        "Failed to generate unique share_token after 3 attempts"
    )


def _resolve_expires_at(
    expires_in_seconds: Optional[int],
    settings,
) -> Optional[datetime]:
    """Resolve a share's expiry (8.2).

    Per-request ``expires_in_seconds`` wins; otherwise fall back to the
    global default TTL.  A TTL of ``0``/negative means permanent
    (``None`` → ``expires_at`` stays NULL).
    """
    ttl = (
        expires_in_seconds
        if expires_in_seconds is not None
        else settings.share_default_ttl_seconds
    )
    if not ttl or ttl <= 0:
        return None
    return datetime.now(timezone.utc) + timedelta(seconds=ttl)


def _compute_content_hash(
    req: CreateShareRequest, principal: Optional[str]
) -> str:
    """Conversation-level dedup fingerprint (8.1 方案 2).

    ``sha256(principal + chat_id + sanitized messages + sorted file
    hashes)``.  Only ``chat_meta.chat_id`` is used (not ``chat_name``,
    which a user may rename).  ``messages`` are already filtered to the
    selected rounds by the local side and are deterministic, so re-sharing
    the same selection yields the same hash.  ``title`` / ``theme`` /
    ``title`` / ``theme`` / ``expires_in_seconds`` are intentionally excluded — they
    do not define "the same conversation content" (expiry is handled by the
    renew-on-reuse path).

    Canonical JSON (``sort_keys`` + compact separators) makes the digest
    reproducible across requests regardless of dict key order.
    """
    chat_id = (req.chat_meta or {}).get("chat_id", "")
    payload = {
        "p": principal or "",
        "c": chat_id,
        "m": req.messages,
        "f": sorted(f.file_hash for f in req.files),
    }
    blob = json.dumps(
        payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")
    )
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def _validate_file_sizes(req: CreateShareRequest) -> int:
    """Request-level size/count guard.  Returns total attached file size.

    The ``ValueError`` messages are load-bearing: ``router.create_share``
    maps ``"too large"`` / ``"exceeds limit"`` to HTTP 413 and every other
    ``ValueError`` to 400.
    """
    if len(req.files) > MAX_FILE_COUNT:
        raise ValueError(
            f"file count {len(req.files)} exceeds limit {MAX_FILE_COUNT}"
        )
    if len(req.messages) > MAX_MESSAGE_COUNT:
        raise ValueError(
            f"message count {len(req.messages)} exceeds limit "
            f"{MAX_MESSAGE_COUNT}"
        )
    try:
        payload_bytes = len(
            json.dumps(
                req.messages,
                ensure_ascii=False,
                separators=(",", ":"),
                default=str,
            ).encode("utf-8")
        )
    except (TypeError, ValueError):
        logger.warning(
            "share.create: failed to measure message payload", exc_info=True
        )
        payload_bytes = 0
    if payload_bytes > MAX_PAYLOAD_BYTES:
        raise ValueError(
            f"message payload too large: {payload_bytes} bytes exceeds "
            f"limit {MAX_PAYLOAD_BYTES}"
        )

    total_size = sum(f.file_size for f in req.files)
    for f in req.files:
        if f.file_size > MAX_SINGLE_FILE_SIZE:
            raise ValueError(
                f"file too large: {f.original_name} "
                f"({f.file_size} bytes)"
            )
    if total_size > MAX_TOTAL_FILE_SIZE:
        raise ValueError("total file size exceeds limit")
    return total_size


def _find_reusable_share(
    session: Session, content_hash: str, now: datetime
) -> Optional[ShareShare]:
    """8.1: the newest still-reusable share for a content fingerprint.

    Only ``status=active`` rows are candidates, and among those only ones
    that are not expired — ``_resolve_render_state`` screens expiry with
    naive/aware safety.  Expired shares are deliberately skipped so that
    re-sharing expired content mints a fresh link instead of reviving the
    old one (immutable-link semantics).
    """
    candidates = session.execute(
        select(ShareShare)
        .where(
            ShareShare.content_hash == content_hash,
            ShareShare.status == "active",
        )
        .order_by(ShareShare.created_at.desc())
    ).scalars().all()
    for cand in candidates:
        if _resolve_render_state(cand, now) == "active":
            return cand
    return None


def _count_dedup_skipped(urls: list[FileUploadUrl]) -> int:
    """How many files SF-4 dedup skipped (``presigned_url is None``)."""
    return sum(1 for u in urls if u.presigned_url is None)


class ShareController:
    """Cloud-side share business logic."""

    def create_share(
        self,
        req: CreateShareRequest,
        session: Session,
        principal: Optional[str] = None,
        source_ip: str = "internal",
    ) -> CreateShareResponse:
        """Handle POST /api/v1/share/shares.

        Orchestration only — each step lives in a focused helper:

        1. ``_validate_file_sizes`` — SF-11 size guard.
        2. ``_find_reusable_share`` / ``_reuse_share`` — 8.1 conversation
           level dedup.  Runs *before* the quota check so a reuse never
           consumes quota and is never blocked by it.
        3. ``_enforce_quota`` — E5 per-principal active-share quota.
        4. ``_generate_unique_token`` + persist the ``share_shares`` row.
        5. ``_attach_files`` — SF-4 per-file dedup + presigned URLs.
        6. Record the ``share.create`` audit row (E6).
        """
        settings = get_settings()
        started = time.perf_counter()
        log_share(
            logger,
            logging.INFO,
            "share.create.start",
            principal_prefix=(principal or "")[:8],
            message_count=len(req.messages),
            file_count=len(req.files),
        )

        try:
            total_size = _validate_file_sizes(req)
        except ValueError as exc:
            log_share(
                logger,
                logging.WARNING,
                "share.create.reject",
                reason=str(exc),
                message_count=len(req.messages),
                file_count=len(req.files),
            )
            raise

        content_hash = _compute_content_hash(req, principal)
        now = datetime.now(timezone.utc)
        reusable = _find_reusable_share(session, content_hash, now)
        log_share(
            logger,
            logging.INFO,
            "share.dedup.lookup",
            hash8=content_hash[:8],
            hit=reusable is not None,
        )
        if reusable is not None:
            return self._reuse_share(
                session, reusable, req, content_hash, principal, source_ip
            )

        self._enforce_quota(session, principal, source_ip)

        token = _generate_unique_token(session)

        # Persist share record (Phase 3.3: stamp creator_key_hash)
        expires_at = _resolve_expires_at(req.expires_in_seconds, settings)
        share = ShareShare(
            id=uuid4().hex,
            share_token=token,
            title=req.title,
            chat_meta=req.chat_meta,
            messages=req.messages,
            theme=req.theme,
            status="uploading",
            creator_key_hash=principal or "",
            expires_at=expires_at,
            content_hash=content_hash,
        )
        session.add(share)
        session.flush()  # populate share.id

        file_upload_urls = self._attach_files(session, share, token, req)
        session.commit()

        dedup_skipped = _count_dedup_skipped(file_upload_urls)
        log_share(
            logger,
            logging.INFO,
            "share.create.done",
            token_prefix=token[:6],
            file_count=len(req.files),
            dedup_skipped=dedup_skipped,
            total_bytes=total_size,
            elapsed_ms=int((time.perf_counter() - started) * 1000),
        )

        # Audit (E6)
        log_event(
            session=session,
            event_type="share.create",
            share_token=token,
            api_key_hash=principal,
            source_ip=source_ip,
            metadata={
                "file_count": len(req.files),
                "total_size": total_size,
                "dedup_skipped": dedup_skipped,
            },
        )
        session.commit()

        return CreateShareResponse(
            share_token=token,
            share_url=f"{SHARE_BASE_URL}/{token}",
            file_upload_urls=file_upload_urls,
        )

    def _reuse_share(
        self,
        session: Session,
        share: ShareShare,
        req: CreateShareRequest,
        content_hash: str,
        principal: Optional[str],
        source_ip: str,
    ) -> CreateShareResponse:
        """8.1: hand back an existing share instead of creating a new one.

        Renews the expiry (``now + TTL``, or the request's explicit
        ``expires_in_seconds``) so re-sharing never yields a link that is
        about to die, reports every attached file with
        ``presigned_url=None`` so the client skips the PUT, and records a
        ``share.reuse`` audit row.
        """
        share.expires_at = _resolve_expires_at(
            req.expires_in_seconds, get_settings()
        )
        share.updated_at = datetime.now(timezone.utc)

        files = session.execute(
            select(ShareFile).where(ShareFile.share_id == share.id)
        ).scalars().all()

        log_event(
            session=session,
            event_type="share.reuse",
            share_token=share.share_token,
            api_key_hash=principal,
            source_ip=source_ip,
            metadata={
                "content_hash": content_hash,
                "file_count": len(files),
            },
        )
        session.commit()
        logger.info(
            "Share reused: token=%s content_hash=%s files=%d",
            share.share_token[:6],
            content_hash[:12],
            len(files),
        )
        return CreateShareResponse(
            share_token=share.share_token,
            share_url=f"{SHARE_BASE_URL}/{share.share_token}",
            file_upload_urls=[
                FileUploadUrl(file_hash=f.file_hash, presigned_url=None)
                for f in files
            ],
            reused=True,
        )

    def _enforce_quota(
        self,
        session: Session,
        principal: Optional[str],
        source_ip: str,
    ) -> None:
        """E5: refuse creation once a principal is at its active quota.

        Anonymous callers (no principal) are not quota-limited.  The
        ``quota.exceed`` audit row is committed before raising so the
        rejection is recorded even though the request fails.

        F1 (2026-11-17): expired shares no longer occupy quota — the
        count only covers ``active`` rows that are permanent
        (``expires_at IS NULL``) or not yet expired, matching the
        read-time expiry semantics of ``_resolve_render_state``.
        """
        if not principal:
            return
        quota = get_settings().active_share_quota_per_principal
        now = datetime.now(timezone.utc)
        active_count = session.execute(
            select(func.count())
            .select_from(ShareShare)
            .where(
                ShareShare.creator_key_hash == principal,
                ShareShare.status == "active",
                # 时间必须绑 Python UTC（与 _resolve_expires_at 写入端
                # 同口径），禁止用 SQL NOW()：DB 会话时区 +08:00 会偏
                # 8h，把未过期分享误算进释放池 → 配额超卖。
                (ShareShare.expires_at.is_(None))
                | (ShareShare.expires_at > now),
            )
        ).scalar() or 0
        if active_count < quota:
            return
        expired_count = session.execute(
            select(func.count())
            .select_from(ShareShare)
            .where(
                ShareShare.creator_key_hash == principal,
                ShareShare.status == "active",
                ShareShare.expires_at.isnot(None),
                ShareShare.expires_at <= now,
            )
        ).scalar() or 0
        log_event(
            session=session,
            event_type="quota.exceed",
            api_key_hash=principal,
            source_ip=source_ip,
            metadata={
                "active_count": active_count,
                "limit": quota,
                "expired_excluded": expired_count,
            },
        )
        session.commit()
        raise QuotaExceededError(
            "active share limit exceeded, "
            "please delete old shares first"
        )

    def _attach_files(
        self,
        session: Session,
        share: ShareShare,
        token: str,
        req: CreateShareRequest,
    ) -> list[FileUploadUrl]:
        """Create ``share_files`` rows and return per-file upload URLs.

        SF-4 file-level dedup: a file whose content hash already exists
        with ``upload_status="uploaded"`` reuses that row's ``storage_key``
        and gets ``presigned_url=None`` so no second copy is stored or
        uploaded.  Otherwise a fresh key is allocated and storage is
        double-checked in case the DB is stale.
        """
        urls: list[FileUploadUrl] = []
        for f in req.files:
            urls.append(self._attach_one_file(session, share, token, f))
        return urls

    def _attach_one_file(
        self,
        session: Session,
        share: ShareShare,
        token: str,
        f: FileMeta,
    ) -> FileUploadUrl:
        """Attach a single file to ``share`` (SF-4)."""
        existing = session.execute(
            select(ShareFile).where(
                ShareFile.file_hash == f.file_hash,
                ShareFile.upload_status == "uploaded",
            ).limit(1)
        ).scalar_one_or_none()

        presigned_url: Optional[str] = None  # None → client skips upload
        if existing is not None:
            storage_key = existing.storage_key
            upload_status = "uploaded"
        else:
            storage_key = f"shares/{token}/{f.file_hash}/{f.original_name}"
            upload_status = "pending"
            # Double-check storage in case the DB is stale.
            if storage.object_exists(storage_key):
                upload_status = "uploaded"
            else:
                presigned_url = storage.generate_presigned_upload_url(
                    storage_key
                )

        session.add(
            ShareFile(
                id=uuid4().hex,
                share_id=share.id,
                file_hash=f.file_hash,
                original_name=f.original_name,
                storage_key=storage_key,
                content_type=f.content_type,
                file_size=f.file_size,
                upload_status=upload_status,
            )
        )
        log_share(
            logger,
            logging.DEBUG,
            "share.file.attach",
            hash8=f.file_hash[:8],
            size=f.file_size,
            dedup=existing is not None,
            presigned=presigned_url is not None,
        )
        return FileUploadUrl(
            file_hash=f.file_hash, presigned_url=presigned_url
        )

    def finalize_share(
        self,
        token: str,
        session: Session,
        principal: Optional[str] = None,
    ) -> FinalizeShareResponse:
        """Handle POST /api/v1/share/shares/{token}/finalize.

        Check each file's existence in storage; activate the share if
        all files are present.  A share with missing files becomes a
        terminal ``failed`` record (with ``error_message``) instead of
        staying in ``uploading`` forever, so the public page can show a
        precise failure instead of "still uploading".
        """
        started = time.perf_counter()
        result = session.execute(
            select(ShareShare).where(ShareShare.share_token == token)
        )
        share = result.scalar_one_or_none()
        if share is None:
            raise ValueError(f"share not found: {token}")

        files_result = session.execute(
            select(ShareFile).where(ShareFile.share_id == share.id)
        )
        files = files_result.scalars().all()

        missing: list[str] = []
        for f in files:
            exists = storage.object_exists(f.storage_key)
            if exists:
                f.upload_status = "uploaded"
            else:
                missing.append(f.file_hash)

        if missing:
            share.status = "failed"
            share.error_message = (
                f"{len(missing)} file(s) missing during finalize"
            )
        else:
            share.status = "active"
            share.error_message = None
        share.updated_at = datetime.now(timezone.utc)

        # Audit (E6) — share.finalize in the same transaction.
        log_event(
            session=session,
            event_type="share.finalize",
            share_token=token,
            api_key_hash=principal,
            metadata={
                "status": share.status,
                "missing_count": len(missing),
            },
        )

        session.commit()

        log_share(
            logger,
            logging.INFO if not missing else logging.WARNING,
            "share.finalize",
            token_prefix=token[:6],
            status=share.status,
            missing_count=len(missing),
            elapsed_ms=int((time.perf_counter() - started) * 1000),
        )

        return FinalizeShareResponse(
            share_url=f"{SHARE_BASE_URL}/{token}",
            status=share.status,
            missing_files=missing,
        )

    def get_share_status(
        self,
        token: str,
        session: Session,
    ) -> ShareStatusResponse:
        """Handle GET /api/v1/share/shares/{token} (status query)."""
        result = session.execute(
            select(ShareShare).where(ShareShare.share_token == token)
        )
        share = result.scalar_one_or_none()
        if share is None:
            raise ValueError(f"share not found: {token}")

        files_result = session.execute(
            select(ShareFile).where(ShareFile.share_id == share.id)
        )
        file_count = len(files_result.scalars().all())

        return ShareStatusResponse(
            share_token=token,
            status=share.status,
            message_count=len(share.messages) if share.messages else 0,
            file_count=file_count,
            created_at=share.created_at,
        )

    def get_share_for_render(
        self,
        token: str,
        session: Session,
    ) -> Optional["ShareRenderData"]:
        """Load share render data. Returns ``None`` if not found/deleted."""
        started = time.perf_counter()
        result = session.execute(
            select(ShareShare).where(ShareShare.share_token == token)
        )
        share = result.scalar_one_or_none()
        if share is None:
            return None

        state = _resolve_render_state(share, datetime.now(timezone.utc))
        if state == "deleted":
            return None

        files_result = session.execute(
            select(ShareFile).where(ShareFile.share_id == share.id)
        )
        files = files_result.scalars().all()

        file_index = [
            {
                "file_hash": f.file_hash,
                "original_name": f.original_name,
                "content_type": f.content_type,
                "file_size": f.file_size,
                "download_url": (
                    f"/api/v1/share/public/shares/{token}/files/"
                    f"{f.file_hash}"
                ),
                "preview_url": (
                    f"/api/v1/share/public/shares/{token}/files/"
                    f"{f.file_hash}/preview"
                ),
            }
            for f in files
        ]

        log_share(
            logger,
            logging.INFO if state == "active" else logging.WARNING,
            "share.render",
            token_prefix=token[:6],
            state=state,
            message_count=len(share.messages) if share.messages else 0,
            file_count=len(files),
            elapsed_ms=int((time.perf_counter() - started) * 1000),
        )
        return ShareRenderData(
            status=state,
            title=share.title or "会话分享",
            messages=share.messages or [],
            chat_meta=share.chat_meta or {},
            file_index=file_index,
            theme=share.theme or "light",
            created_at=(
                share.created_at.isoformat() if share.created_at else ""
            ),
            message_count=len(share.messages) if share.messages else 0,
            file_count=len(files),
            share_url=f"{SHARE_BASE_URL}/{token}",
        )

    def get_share_public_json(
        self,
        token: str,
        session: Session,
    ) -> Optional[dict]:
        """Return the ``__SHARE_DATA__`` JSON payload.

        Messages keep the raw ``share://files/...`` placeholders for the
        3.2b frontend to hydrate; only the file_index carries resolved
        download/preview URLs.
        """
        render = self.get_share_for_render(token, session)
        if render is None:
            return None
        return {
            "share_token": token,
            "title": render.title,
            "messages": render.messages,
            "chat_meta": render.chat_meta,
            "theme": render.theme,
            "created_at": render.created_at,
            "message_count": render.message_count,
            "file_count": render.file_count,
            "file_index": render.file_index,
            "status": render.status,
        }

    # ------------------------------------------------------------------
    # File download / preview (Phase 3.2a)
    # ------------------------------------------------------------------

    def _get_file_record(
        self,
        token: str,
        file_hash: str,
        session: Session,
    ) -> tuple[ShareShare, ShareFile]:
        """Load a share + its file, validating access.

        Raises
        ------
        ValueError
            Share not found / deleted, share not active, or file not
            attached to this share (→ 404).
        """
        share_q = session.execute(
            select(ShareShare).where(ShareShare.share_token == token)
        )
        share = share_q.scalar_one_or_none()
        if share is None or share.status == "deleted":
            raise ValueError("share not found")
        if share.status != "active":
            raise ValueError("share not active")

        file_q = session.execute(
            select(ShareFile).where(
                ShareFile.share_id == share.id,
                ShareFile.file_hash == file_hash,
            )
        )
        file = file_q.scalar_one_or_none()
        if file is None:
            raise ValueError("file not found")

        return share, file

    def download_file(
        self,
        token: str,
        file_hash: str,
        session: Session,
        source_ip: str = "internal",
    ) -> "FileDownload":
        """Return a presigned download URL for a file (SF-3).

        Phase 3.3 (E4): enforces per-share download limit
        (default 100).  On the 101st request, returns 403
        ``download limit exceeded`` and records a ``download.limit``
        audit row.  Successful downloads increment
        ``share.file_download_count`` and emit a ``file.download``
        audit row.
        """
        share, file = self._get_file_record(
            token, file_hash, session
        )
        settings = get_settings()
        limit = settings.download_limit_per_share
        if share.file_download_count >= limit:
            log_event(
                session=session,
                event_type="download.limit",
                share_token=token,
                source_ip=source_ip,
                metadata={
                    "count": share.file_download_count,
                    "limit": limit,
                },
            )
            session.commit()
            raise DownloadLimitError("download limit exceeded")

        if not storage.object_exists(file.storage_key):
            raise FileNotFoundError("file has been cleaned up")
        presigned_url = storage.generate_presigned_download_url(
            file.storage_key
        )
        # Increment counter only on successful presigned URL generation.
        share.file_download_count += 1
        share.updated_at = datetime.now(timezone.utc)

        # Audit (E6)
        log_event(
            session=session,
            event_type="file.download",
            share_token=token,
            source_ip=source_ip,
            metadata={
                "file_hash": file_hash,
                "remaining_count": limit - share.file_download_count,
            },
        )
        session.commit()

        log_share(
            logger,
            logging.INFO,
            "share.file.download",
            token_prefix=token[:6],
            hash8=file_hash[:8],
            remaining=limit - share.file_download_count,
        )
        return FileDownload(
            presigned_url=presigned_url,
            filename=file.original_name,
            content_type=file.content_type,
        )

    def download_all_files(
        self,
        token: str,
        session: Session,
    ) -> tuple[bytes, str, int]:
        """Package every file in a share into a single zip archive.

        Returns ``(zip_bytes, filename, file_count)``.  Used by the
        "download all" button in the share page deliverables panel.
        Public read endpoint — no per-file download counter is applied
        (a batch download should not exhaust the E4 per-share limit).
        Files already cleaned up from storage are skipped silently.
        """
        share_q = session.execute(
            select(ShareShare).where(ShareShare.share_token == token)
        )
        share = share_q.scalar_one_or_none()
        if share is None or share.status == "deleted":
            raise ValueError("share not found")
        if share.status != "active":
            raise ValueError("share not active")

        files_q = session.execute(
            select(ShareFile).where(ShareFile.share_id == share.id)
        )
        files = files_q.scalars().all()
        if not files:
            raise ValueError("no files in share")

        buf = io.BytesIO()
        used_names: set[str] = set()
        with zipfile.ZipFile(
            buf, "w", zipfile.ZIP_DEFLATED
        ) as zf:
            for f in files:
                try:
                    data = storage.get_object(f.storage_key)
                except FileNotFoundError:
                    logger.warning(
                        "skip missing object in archive: %s", f.storage_key
                    )
                    continue
                name = self._unique_zip_name(f.original_name, used_names)
                used_names.add(name)
                zf.writestr(name, data)

        buf.seek(0)
        data = buf.getvalue()
        log_share(
            logger,
            logging.INFO,
            "share.archive",
            token_prefix=token[:6],
            file_count=len(files),
            zip_bytes=len(data),
        )
        return data, f"{_archive_filename(share)}.zip", len(files)

    @staticmethod
    def _unique_zip_name(name: str, used: set[str]) -> str:
        """Deduplicate zip entry names by suffixing ``_N`` on collision."""
        if name not in used:
            return name
        stem, ext = os.path.splitext(name)
        i = 1
        while f"{stem}_{i}{ext}" in used:
            i += 1
        return f"{stem}_{i}{ext}"

    def preview_file(
        self,
        token: str,
        file_hash: str,
        session: Session,
    ) -> "PreviewResult":
        """Return preview data (SF-10)."""
        _share, file = self._get_file_record(
            token, file_hash, session
        )
        kind = _classify_preview(file.content_type, file.original_name)
        if kind == "unsupported":
            raise UnsupportedPreviewError(
                "preview not supported for this file type"
            )
        if kind == "inline":
            if not storage.object_exists(file.storage_key):
                raise FileNotFoundError("file has been cleaned up")
            presigned_url = storage.generate_presigned_download_url(
                file.storage_key
            )
            return PreviewResult(kind="inline", presigned_url=presigned_url)
        # text: read bytes
        try:
            data = storage.get_object(file.storage_key)
        except FileNotFoundError:
            raise FileNotFoundError("file has been cleaned up")
        return PreviewResult(
            kind="text",
            data=data,
            content_type=file.content_type or "text/plain",
        )

    def delete_share(
        self,
        token: str,
        session: Session,
        principal: Optional[str] = None,
        source_ip: str = "internal",
    ) -> bool:
        """Delete a share and clean up unreferenced files (SF-9).

        Returns ``False`` if the share does not exist.
        Phase 3.3 (E6): records a ``share.delete`` audit row.
        """
        share_q = session.execute(
            select(ShareShare).where(ShareShare.share_token == token)
        )
        share = share_q.scalar_one_or_none()
        if share is None:
            return False

        files_q = session.execute(
            select(ShareFile).where(ShareFile.share_id == share.id)
        )
        files = files_q.scalars().all()

        # SF-9: delete storage objects only when no other active/uploading
        # share references the same file_hash (dedup may share objects).
        for f in files:
            ref_q = session.execute(
                select(func.count())
                .select_from(ShareFile)
                .join(ShareShare, ShareShare.id == ShareFile.share_id)
                .where(
                    ShareFile.file_hash == f.file_hash,
                    ShareFile.share_id != share.id,
                    ShareShare.status.in_(("active", "uploading")),
                )
            )
            ref_count = ref_q.scalar() or 0
            if ref_count == 0:
                try:
                    storage.delete_object(f.storage_key)
                except Exception as exc:
                    logger.warning(
                        "Failed to delete storage object %s: %s",
                        f.storage_key,
                        exc,
                    )

        # Audit (E6) — flush before delete so the audit row is captured
        # even though the share row itself will be cascade-removed.
        log_event(
            session=session,
            event_type="share.delete",
            share_token=token,
            api_key_hash=principal,
            source_ip=source_ip,
            metadata={"file_count": len(files)},
        )

        session.delete(share)  # cascade deletes share_files
        session.commit()
        logger.info("Share deleted: token=%s files=%d", token[:6], len(files))
        return True


@dataclass
class ShareRenderData:
    """Render data for the share page (SSR + JSON)."""

    status: str  # "active" | "expired" | "pending"
    title: str
    messages: list = field(default_factory=list)
    chat_meta: dict = field(default_factory=dict)
    file_index: list = field(default_factory=list)
    theme: str = "light"
    created_at: str = ""
    message_count: int = 0
    file_count: int = 0
    share_url: str = ""


@dataclass
class FileDownload:
    """Presigned download result for a single file."""

    presigned_url: str
    filename: str
    content_type: str


@dataclass
class PreviewResult:
    """Preview result for a single file."""

    kind: str  # "text" | "inline"
    data: bytes = b""
    content_type: str = ""
    presigned_url: str = ""


class UnsupportedPreviewError(Exception):
    """Raised when a file type cannot be previewed (SF-10 → 415)."""


def _classify_preview(content_type: Optional[str], original_name: Optional[str]) -> str:
    """Classify a file's preview capability (SF-10).

    Returns ``"text"`` (md/html/csv/text), ``"inline"``
    (pdf/image/audio/video), or ``"unsupported"`` (everything else).
    """
    ct = (content_type or "").lower()
    name = (original_name or "").lower()
    if ct.startswith("text/markdown") or name.endswith((".md", ".mdx")):
        return "text"
    if ct.startswith("text/html") or name.endswith((".html", ".htm")):
        return "text"
    if ct.startswith("text/") or name.endswith(".csv"):
        return "text"
    if (
        ct.startswith("image/")
        or ct.startswith("audio/")
        or ct.startswith("video/")
        or ct == "application/pdf"
    ):
        return "inline"
    return "unsupported"


def _resolve_render_state(share: ShareShare, now: datetime) -> str:
    """Map a share's DB state to a render state (SR-1)."""
    if share.status == "deleted":
        return "deleted"
    if share.status in ("failed", "cancelled"):
        # Terminal failure: never disguise it as "still uploading".
        return "failed"
    if share.expires_at is not None:
        expires_at = share.expires_at
        # SQLite stores DateTime(timezone=True) without tzinfo; normalize
        # to UTC so the comparison against an aware `now` never raises
        # (naive vs aware TypeError on otherwise-valid rows).
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= now:
            return "expired"
    if share.status == "uploading":
        return "pending"
    return "active"


# Singleton instance
controller = ShareController()
