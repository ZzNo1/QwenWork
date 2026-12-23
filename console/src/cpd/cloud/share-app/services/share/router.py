# -*- coding: utf-8 -*-
"""FastAPI routes for the share service.

Write-flow routes (Phase 3.1):
  POST   /api/v1/share/shares                  — create share
  POST   /api/v1/share/shares/{token}/finalize — finalize upload
  GET    /api/v1/share/shares/{token}          — status query
  PUT    /api/v1/share/_local/upload/{key}     — LocalFileStorage upload
  GET    /api/v1/share/_local/download/{key}   — LocalFileStorage download

Read-flow routes (Phase 3.2a): SSR, public JSON, file download/preview.
Security middleware (Phase 3.3): Bearer auth on writes, whitelist reads.
"""
from __future__ import annotations

import logging
import mimetypes
import re
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from fastapi.templating import Jinja2Templates
from sqlalchemy import select
from sqlalchemy.orm import Session

from .controller import (
    DownloadLimitError,
    MAX_SINGLE_FILE_SIZE,
    QuotaExceededError,
    UnsupportedPreviewError,
    controller,
)
from .db import get_session
from .maintenance import delete_expired_shares
from .models import ShareFile
from .observability import log_share
from .schemas import (
    CleanupExpiredRequest,
    CleanupExpiredResponse,
    CreateShareRequest,
    CreateShareResponse,
    FinalizeShareResponse,
    ShareStatusResponse,
)
from .security.audit import client_ip, log_event
from .security.auth import require_bearer
from .storage import storage

logger = logging.getLogger(__name__)

router = APIRouter()

# SSR router for /s/{token} (no /api/v1/share prefix).
ssr_router = APIRouter()

# Jinja2 templates directory (services/share/templates/).
_TEMPLATES_DIR = Path(__file__).resolve().parent / "templates"
templates = Jinja2Templates(directory=str(_TEMPLATES_DIR))

# SPA build output directory (frontend/share-app → services/share/static/share-app).
_STATIC_APP_DIR = Path(__file__).resolve().parent / "static" / "share-app"

_CONTROL_CHARS = re.compile(r"[\x00-\x1f]")

# F3 HTTP 端点是同步 def（跑在线程池），单次清理批量必须受限：
# delete_share 逐文件查引用计数 + 存储 IO + commit，批量过大会长事务
# 占住线程池 worker 甚至请求超时。大批量积压清理走 CLI / K8s CronJob
# （python -m services.share.maintenance --expired-days），HTTP 只做小批增量。
_ADMIN_CLEANUP_BATCH = 50


def _content_disposition(disposition: str, filename: str) -> str:
    """Build a ``Content-Disposition`` value safe for non-ASCII names.

    Emits a plain ASCII ``filename`` fallback (for ancient clients) plus
    an RFC 5987 ``filename*`` carrying the real UTF-8 name, so Chinese
    titles/filenames no longer arrive mojibake or empty.
    """
    fallback = (
        filename.encode("ascii", "replace")
        .decode("ascii")
        .replace("?", "_")
        .replace('"', "_")
        .replace("\\", "_")
    )
    fallback = _CONTROL_CHARS.sub("", fallback).strip() or "download"
    return (
        f'{disposition}; filename="{fallback}"; '
        f"filename*=UTF-8''{quote(filename, safe='')}"
    )


def _latest_by_mtime(entries: list[Path]) -> Path | None:
    """Return the most recently modified entry (None when empty).

    Multiple hashed bundles can accumulate in the static dir when old
    build outputs are not cleaned; picking by mtime ensures the SSR
    page always references the newest build instead of an arbitrary
    (alphabetically first, possibly stale) one.
    """
    return max(entries, key=lambda p: p.stat().st_mtime) if entries else None


def _resolve_bundle_script() -> str:
    """Return the SPA entry script path (e.g. /static/share-app/main.xxx.js).

    Returns ``""`` when the SPA has not been built yet (dev mode).
    """
    if not _STATIC_APP_DIR.exists():
        return ""
    latest = _latest_by_mtime(list(_STATIC_APP_DIR.glob("main.*.js")))
    if latest is None:
        return ""
    return f"/static/share-app/{latest.name}"


def _resolve_bundle_css() -> str:
    """Return the SPA bundle CSS path (e.g. /static/share-app/index.xxx.css).

    Returns ``""`` when the SPA has not been built yet.
    """
    if not _STATIC_APP_DIR.exists():
        return ""
    latest = _latest_by_mtime(list(_STATIC_APP_DIR.glob("index.*.css")))
    if latest is None:
        return ""
    return f"/static/share-app/{latest.name}"


# ---------------------------------------------------------------------------
# Write-flow (Phase 3.1)
# ---------------------------------------------------------------------------


@router.post("/shares", response_model=CreateShareResponse, status_code=201)
def create_share(
    body: CreateShareRequest,
    request: Request,
    session: Session = Depends(get_session),
    principal: str = Depends(require_bearer),
):
    """Create a new share; returns token + presigned upload URLs.

    Phase 3.3 (E1): requires a non-empty Bearer token.
    Phase 3.3 (E5): enforces quota of 100 active shares per principal.
    """
    try:
        return controller.create_share(
            body, session, principal=principal,
            source_ip=client_ip(request),
        )
    except QuotaExceededError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        # SF-11 size violations → 413; other ValueErrors → 400
        status_code = (
            413
            if "too large" in str(exc) or "exceeds limit" in str(exc)
            else 400
        )
        raise HTTPException(status_code=status_code, detail=str(exc))
    except Exception:
        logger.exception("create_share failed")
        raise HTTPException(status_code=500, detail="Internal server error")


@router.post(
    "/shares/{token}/finalize",
    response_model=FinalizeShareResponse,
)
def finalize_share(
    token: str,
    session: Session = Depends(get_session),
    principal: str = Depends(require_bearer),
):
    """Confirm all files uploaded; activate the share.

    Phase 3.3 (E1): requires Bearer token.
    """
    try:
        return controller.finalize_share(
            token, session, principal=principal,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception:
        logger.exception("finalize_share failed")
        raise HTTPException(status_code=500, detail="Internal server error")


@router.get("/shares/{token}", response_model=ShareStatusResponse)
def get_share_status(
    token: str,
    request: Request,
    session: Session = Depends(get_session),
    principal: str = Depends(require_bearer),
):
    """Query share status (used by local-side ShareClient).

    Phase 3.3 (E1): requires Bearer token per SS-1 — read routes
    only on /s/{token} and /public/* are public; status queries
    are local-client-only.
    """
    try:
        return controller.get_share_status(token, session)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


# ---------------------------------------------------------------------------
# LocalFileStorage endpoints (dev only — not registered with MinIO)
# ---------------------------------------------------------------------------


@router.put("/_local/upload/{key:path}")
async def local_upload(
    key: str,
    request: Request,
    session: Session = Depends(get_session),
):
    """Receive a file via PUT and write to LocalFileStorage.

    This endpoint exists so that ``LocalFileStorage.generate_presigned_upload_url``
    can return a real HTTP URL that the local-side ``ShareClient`` PUTs to
    using ``httpx`` — identical to how MinIO presigned URLs work.  When
    migrating to MinIO (Phase 4), this endpoint is removed; the client
    code is unchanged.

    Phase 3.3 security note: this dev endpoint is intentionally NOT
    mounted with ``require_bearer`` because it plays the role of a
    MinIO presigned URL — the URL itself is the capability.  In real
    MinIO the URL is signed; here it has no signature, but
    ``/api/v1/share/_local`` URLs are only known to clients that have
    completed ``POST /shares`` (which IS auth'd).  Phase 4 removes
    the endpoint entirely.

    Phase 3.3 (E6): records ``file.upload`` audit row (without api_key_hash).

    S3 (2026-11-18) hardening — this dev endpoint has no signature, so:
    (1) the key MUST match a ``pending`` ShareFile allocated by an auth'd
    ``POST /shares`` (rejects guessed keys writing arbitrary content);
    (2) the body is capped at ``MAX_SINGLE_FILE_SIZE`` (rejects oversized
    uploads exhausting memory); (3) path-traversal keys → 400 (S1 guard).
    """
    pending = session.execute(
        select(ShareFile).where(
            ShareFile.storage_key == key,
            ShareFile.upload_status == "pending",
        )
    ).scalar_one_or_none()
    if pending is None:
        raise HTTPException(
            status_code=403,
            detail="invalid or already-uploaded storage key",
        )

    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit():
        if int(content_length) > MAX_SINGLE_FILE_SIZE:
            raise HTTPException(status_code=413, detail="file too large")

    # Content-Length 可能缺失（chunked）或伪造，不能先 await request.body()
    # 整包入内存再判长度——那会被无 CL 的超大 body 耗尽 worker 内存（DoS）。
    # 改为流式读取边累计，超限立即中止，内存占用上界 = 限额 + 单个 chunk。
    chunks: list[bytes] = []
    total = 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > MAX_SINGLE_FILE_SIZE:
            raise HTTPException(status_code=413, detail="file too large")
        chunks.append(chunk)
    data = b"".join(chunks)

    content_type = request.headers.get(
        "content-type", "application/octet-stream"
    )
    try:
        storage.put_object(key, data, content_type)
    except ValueError as exc:  # S1: key escapes base dir
        raise HTTPException(
            status_code=400, detail="invalid storage key"
        ) from exc
    log_event(
        session=session,
        event_type="file.upload",
        source_ip=client_ip(request),
        api_key_hash=None,
        metadata={"key": key, "size": len(data)},
    )
    session.commit()
    return {"ok": True, "size": len(data)}


@router.get("/_local/download/{key:path}")
def local_download(key: str):
    """Serve a file from LocalFileStorage (dev download/preview).

    Intentionally NOT mounted with ``require_bearer`` — this endpoint
    is reached by browser redirects from the read-flow routes (302
    chain from ``/public/shares/{token}/files/{hash}``) and browsers
    do not attach Authorization headers on cross-origin redirects.
    Phase 4 (MinIO) removes this endpoint entirely.
    """
    try:
        data = storage.get_object(key)
        content_type = (
            mimetypes.guess_type(key)[0] or "application/octet-stream"
        )
        return Response(content=data, media_type=content_type)
    except ValueError as exc:  # S1: key escapes base dir
        raise HTTPException(
            status_code=400, detail="invalid storage key"
        ) from exc
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="file not found")


# ---------------------------------------------------------------------------
# Read-flow (Phase 3.2a)
# ---------------------------------------------------------------------------


@router.get("/public/shares/{token}")
def get_share_public_json(
    token: str,
    session: Session = Depends(get_session),
):
    """Public share data JSON (frontend hydrate fallback, SR-1)."""
    data = controller.get_share_public_json(token, session)
    if data is None:
        raise HTTPException(status_code=404, detail="share not found")
    return data


@ssr_router.get("/s/{token}")
def render_share_page(
    token: str,
    request: Request,
    session: Session = Depends(get_session),
):
    """SSR share page (SR-1/SR-2).

    ``active`` → 200 + content; ``expired`` → 200 + prompt;
    ``pending`` → 503 + uploading prompt; not found/deleted → 404.
    """
    render = controller.get_share_for_render(token, session)
    if render is None:
        return templates.TemplateResponse(
            request=request,
            name="404.html",
            context={"token": token},
            status_code=404,
        )

    share_data = {
        "share_token": token,
        "title": render.title,
        "messages": render.messages,
        "chat_meta": render.chat_meta,
        "theme": render.theme,
        "created_at": render.created_at,
        "message_count": render.message_count,
        "file_count": render.file_count,
        "file_index": render.file_index,
        # 3.2b: render state consumed by the React SPA hydrate
        "status": render.status,
    }

    status_code = 503 if render.status == "pending" else 200
    headers = {"Retry-After": "5"} if render.status == "pending" else None
    if render.status == "pending":
        log_share(
            logger,
            logging.WARNING,
            "share.render.pending",
            token_prefix=token[:6],
            status=render.status,
        )

    return templates.TemplateResponse(
        request=request,
        name="share.html",
        context={
            "mode": render.status,
            "share": render,
            "share_data": share_data,
            "bundle_script": _resolve_bundle_script(),
            "bundle_css": _resolve_bundle_css(),
            "og_title": render.title,
            "og_description": (
                f"仅文件分享 · {render.file_count} 个附件"
                if render.message_count == 0
                else (
                    f"共 {render.message_count} 条消息，"
                    f"{render.file_count} 个附件"
                )
            ),
            "og_url": render.share_url,
        },
        status_code=status_code,
        headers=headers,
    )


@router.get("/public/shares/{token}/files/archive")
def download_all_files(
    token: str,
    session: Session = Depends(get_session),
):
    """Download every file in a share as a single zip archive.

    Public read endpoint (no Bearer required).  Registered before
    ``/files/{file_hash}`` so the literal ``archive`` segment is not
    captured as a file hash.
    """
    try:
        data, filename, _count = controller.download_all_files(
            token, session
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    return Response(
        content=data,
        media_type="application/zip",
        headers={"Content-Disposition": _content_disposition("attachment", filename)},
    )


@router.get("/public/shares/{token}/files/{file_hash}")
def download_file(
    token: str,
    file_hash: str,
    request: Request,
    inline: bool = Query(False),
    session: Session = Depends(get_session),
):
    """File download (SF-3): 302 → presigned URL.

    ``inline=false`` → ``Content-Disposition: attachment`` (C4).
    ``inline=true`` → ``Content-Disposition: inline`` (C6, for
    image/audio/video in-page rendering).

    Public read endpoint (no Bearer required) per SS-1 / SS-2.
    Phase 3.3 (E4): enforces a per-share download limit of 100.
    """
    try:
        dl = controller.download_file(
            token, file_hash, session, source_ip=client_ip(request),
        )
    except DownloadLimitError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except FileNotFoundError:
        raise HTTPException(status_code=410, detail="file has been cleaned up")

    disposition = "inline" if inline else "attachment"
    return RedirectResponse(
        dl.presigned_url,
        status_code=302,
        headers={
            "Content-Disposition": _content_disposition(disposition, dl.filename)
        },
    )


@router.get("/public/shares/{token}/files/{file_hash}/preview")
def preview_file(
    token: str,
    file_hash: str,
    session: Session = Depends(get_session),
):
    """File preview (SF-10): text → 200 bytes, media → 302 inline,
    unsupported → 415."""
    try:
        pv = controller.preview_file(token, file_hash, session)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except FileNotFoundError:
        raise HTTPException(status_code=410, detail="file has been cleaned up")
    except UnsupportedPreviewError as exc:
        raise HTTPException(status_code=415, detail=str(exc))

    if pv.kind == "inline":
        return RedirectResponse(
            pv.presigned_url,
            status_code=302,
            headers={"Content-Disposition": "inline"},
        )
    return Response(content=pv.data, media_type=pv.content_type)


@router.delete("/shares/{token}", status_code=204)
def delete_share(
    token: str,
    request: Request,
    session: Session = Depends(get_session),
    principal: str = Depends(require_bearer),
):
    """Delete a share and clean up unreferenced files (SF-9).

    Write endpoint; Phase 3.3 (E1): requires Bearer token.
    Phase 3.3 (E6): records ``share.delete`` audit row.
    """
    deleted = controller.delete_share(
        token, session, principal=principal,
        source_ip=client_ip(request),
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="share not found")
    return None  # 204 No Content


@router.post(
    "/admin/cleanup-expired",
    response_model=CleanupExpiredResponse,
)
def cleanup_expired(
    request: Request,
    body: CleanupExpiredRequest | None = None,
    session: Session = Depends(get_session),
    principal: str = Depends(require_bearer),
):
    """Operator entry: physically delete expired shares (F3).

    Scope is hard-locked to expired-only — the request body accepts
    nothing but ``older_than_days`` (extra fields → 422), so this can
    never become a generic deletion backdoor.  Same trust model as
    every write endpoint: any valid Bearer key may operate.
    Idempotent: a repeated call reports ``deleted=0``.

    Each call cleans at most ``_ADMIN_CLEANUP_BATCH`` rows to bound the
    sync request duration; for a large backlog call repeatedly or use
    the maintenance CLI / CronJob (unbounded batch, offline).
    """
    older_than_days = body.older_than_days if body is not None else 0
    deleted, failed_tokens = delete_expired_shares(
        session,
        older_than_days=older_than_days,
        batch_size=_ADMIN_CLEANUP_BATCH,
    )
    log_event(
        session=session,
        event_type="share.cleanup",
        api_key_hash=principal,
        source_ip=client_ip(request),
        metadata={
            "deleted": deleted,
            "failed": len(failed_tokens),
            "older_than_days": older_than_days,
        },
    )
    session.commit()
    return CleanupExpiredResponse(
        deleted=deleted,
        failed=len(failed_tokens),
        scanned=deleted + len(failed_tokens),
    )
