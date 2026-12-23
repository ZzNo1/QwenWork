# -*- coding: utf-8 -*-
"""ShareClient — HTTP client for the cloud share relay service.

In **mock mode** (``QWENPAW_SHARE_RELAY_URL`` empty) all calls return
synthetic responses so the local API routes work end-to-end without a
running relay.  In **real mode** the client dials the relay's REST API
over HTTPS via ``httpx``.

# [WorkBuddy|2026-10-22] 原因：云端分享服务迁入 cpd 隔离区 概述：契约文件路径引用更新（仅注释）
The contract mirrors
``console/src/cpd/cloud/share-app/services/share/schemas.py`` — changes
there must be reflected here.
"""
from __future__ import annotations

import logging
import time
from typing import Optional
from urllib.parse import urlsplit
from uuid import uuid4

import httpx

from ...constant import SHARE_API_KEY, SHARE_RELAY_URL
from ...utils.io_utils import read_bytes_async
from .errors import ShareRelayError
from .observability import get_trace_id, log_share

logger = logging.getLogger(__name__)


def _body_snippet(response: httpx.Response) -> str:
    """Return a short, single-line error body for logs/errors."""
    try:
        text = response.text
    except Exception:  # noqa: BLE001 - best effort only
        return ""
    return text.replace("\n", " ").replace("\r", " ")[:300]


class ShareClient:
    """Lightweight async HTTP client for the share relay service."""

    def __init__(
        self,
        base_url: Optional[str] = None,
        api_key: Optional[str] = None,
    ) -> None:
        # Allow test injection; default to module-level config.
        self._base_url = (base_url if base_url is not None else SHARE_RELAY_URL).rstrip("/")
        self._api_key = api_key if api_key is not None else SHARE_API_KEY
        self._mock = not self._base_url
        if self._mock:
            logger.info("ShareClient running in MOCK mode (no QWENPAW_SHARE_RELAY_URL)")

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _headers(
        self, write: bool = True, trace: bool = True
    ) -> dict[str, str]:
        """Build request headers. Write ops carry the Bearer token."""
        headers: dict[str, str] = {}
        if write and self._api_key:
            headers["Authorization"] = f"Bearer {self._api_key}"
        trace_id = get_trace_id()
        if trace and trace_id:
            headers["X-Share-Trace-Id"] = trace_id
        return headers

    async def _send(
        self,
        method: str,
        url: str,
        *,
        stage: str,
        timeout: float = 30,
        write: bool = True,
        trace: bool = True,
        headers: Optional[dict[str, str]] = None,
        **kwargs,
    ) -> httpx.Response:
        """Send one relay request with unified error mapping + logging.

        Non-2xx responses and network errors become :class:`ShareRelayError`
        so the local route can map them to a meaningful 413/502 instead of
        a generic 500.  The URL is never logged in full (it may contain a
        share token or a presigned storage key).
        """
        started = time.perf_counter()
        merged_headers = dict(headers or {})
        merged_headers.update(self._headers(write=write, trace=trace))
        host = urlsplit(url).netloc
        try:
            async with httpx.AsyncClient(
                timeout=timeout, trust_env=False
            ) as client:
                response = await client.request(
                    method,
                    url,
                    headers=merged_headers,
                    **kwargs,
                )
                response.raise_for_status()
                log_share(
                    logger,
                    logging.DEBUG,
                    "share.relay.request",
                    stage=stage,
                    host=host,
                    status=response.status_code,
                    elapsed_ms=int(
                        (time.perf_counter() - started) * 1000
                    ),
                )
                return response
        except httpx.HTTPStatusError as exc:
            body = _body_snippet(exc.response)
            log_share(
                logger,
                logging.WARNING,
                "share.relay.error",
                stage=stage,
                host=host,
                status=exc.response.status_code,
                detail=body,
                elapsed_ms=int((time.perf_counter() - started) * 1000),
            )
            raise ShareRelayError(
                stage,
                f"HTTP {exc.response.status_code}: {body}",
                exc.response.status_code,
            ) from exc
        except httpx.HTTPError as exc:
            log_share(
                logger,
                logging.ERROR,
                "share.relay.error",
                stage=stage,
                host=host,
                status=None,
                detail=str(exc),
                elapsed_ms=int((time.perf_counter() - started) * 1000),
            )
            raise ShareRelayError(stage, str(exc)) from exc

    @property
    def is_mock(self) -> bool:
        return self._mock

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def create_share(
        self,
        messages: list[dict],
        file_metas: list[dict],
        title: Optional[str] = None,
        chat_meta: Optional[dict] = None,
        theme: str = "light",
        expires_in_seconds: Optional[int] = None,
    ) -> dict:
        """Register a new share with the relay.

        Returns a dict with ``share_token``, ``share_url``, and
        ``file_upload_urls`` (list of ``{file_hash, presigned_url}``).
        ``presigned_url=null`` means the file already exists (SF-4 dedup).
        """
        if self._mock:
            return self._mock_create_share(messages, file_metas)

        payload = {
            "messages": messages,
            "files": file_metas,
            "theme": theme,
        }
        if title:
            payload["title"] = title
        if chat_meta:
            payload["chat_meta"] = chat_meta
        if expires_in_seconds:
            payload["expires_in_seconds"] = expires_in_seconds

        # trust_env=False: 服务间内部通信直连 relay，不读 HTTP(S)_PROXY，
        # 避免本地代理异常时把 localhost 请求劫持导致 502。
        response = await self._send(
            "POST",
            f"{self._base_url}/shares",
            stage="create",
            write=True,
            json=payload,
        )
        return response.json()

    async def upload_file(
        self,
        presigned_url: str,
        file_path: str,
    ) -> bool:
        """Upload a single file to the relay via a presigned URL (PUT).

        Returns ``True`` on success.
        """
        if self._mock:
            logger.debug("MOCK upload_file: %s → %s", file_path, presigned_url)
            return True

        # Read file content off the event loop and determine content type
        import mimetypes

        content_type = (
            mimetypes.guess_type(file_path)[0]
            or "application/octet-stream"
        )
        data = await read_bytes_async(file_path)

        await self._send(
            "PUT",
            presigned_url,
            stage="upload",
            timeout=300,
            write=False,
            trace=False,
            content=data,
            headers={"Content-Type": content_type},
        )
        return True

    async def finalize_share(self, share_token: str) -> dict:
        """Confirm all files uploaded; activate the share.

        Returns ``{share_url, status, missing_files}``.
        """
        if self._mock:
            share_url = f"https://share.example.com/share/{share_token}"
            return {
                "share_url": share_url,
                "status": "active",
                "missing_files": [],
            }

        response = await self._send(
            "POST",
            f"{self._base_url}/shares/{share_token}/finalize",
            stage="finalize",
            write=True,
        )
        return response.json()

    async def get_share_status(self, share_token: str) -> dict:
        """Query the relay for the current status of a share."""
        if self._mock:
            return {
                "share_token": share_token,
                "status": "active",
                "message_count": 0,
            }

        response = await self._send(
            "GET",
            f"{self._base_url}/shares/{share_token}",
            stage="status",
            write=False,
        )
        return response.json()

    async def delete_share(self, share_token: str) -> bool:
        """Delete a share on the relay (Phase 3.2a D3)."""
        if self._mock:
            logger.debug("MOCK delete_share: %s", share_token[:6])
            return True

        await self._send(
            "DELETE",
            f"{self._base_url}/shares/{share_token}",
            stage="delete",
            write=True,
        )
        return True

    # ------------------------------------------------------------------
    # Mock helpers
    # ------------------------------------------------------------------

    def _mock_create_share(
        self,
        messages: list[dict],
        file_metas: list[dict],
    ) -> dict:
        """Produce a synthetic relay response for local development."""
        share_token = f"mock_share_{uuid4().hex[:12]}"
        base = self._base_url or "https://share.example.com"
        share_url = f"{base}/s/{share_token}"

        presigned: list[dict] = []
        for fm in file_metas:
            presigned.append(
                {
                    "file_hash": fm.get("file_hash", ""),
                    "presigned_url": (
                        f"https://storage.mock.local/upload/"
                        f"{uuid4().hex[:8]}?signed=true"
                    ),
                }
            )

        return {
            "share_token": share_token,
            "share_url": share_url,
            "file_upload_urls": presigned,
            "reused": False,
        }
