# -*- coding: utf-8 -*-
"""Share API routes (agent-scoped).

Mounts under ``/api/agents/{agentId}/shares`` and exposes CRUD
endpoints for conversation sharing.
"""
from __future__ import annotations

import logging
import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from ..share import schemas as share_schemas
from ..share.errors import (
    ShareFinalizeError,
    ShareLimitError,
    ShareRelayError,
    ShareUploadError,
)
from ..share.limits import get_share_limits
from ..share.observability import (
    get_trace_id,
    log_share,
    new_trace_id,
    reset_trace_id,
    set_trace_id,
)

logger = logging.getLogger(__name__)


async def share_trace():
    """Give every share request a trace id, reset it afterwards."""
    token = set_trace_id(new_trace_id())
    try:
        yield get_trace_id()
    finally:
        reset_trace_id(token)


router = APIRouter(
    prefix="/shares",
    tags=["shares"],
    dependencies=[Depends(share_trace)],
)


def _error_detail(
    message: str,
    code: str,
    **fields: object,
) -> dict:
    detail: dict = {
        "message": message,
        "code": code,
        "trace_id": get_trace_id(),
    }
    detail.update(fields)
    return detail


# ---------------------------------------------------------------------------
# Dependencies
# ---------------------------------------------------------------------------


async def _get_workspace(request: Request):
    """Resolve the active agent workspace from the request context."""
    from ..agent_context import get_agent_for_request

    return await get_agent_for_request(request)


async def _get_share_controller(request: Request):
    """Build a :class:`ShareController` for the active agent."""
    from ..share.controller import ShareController

    workspace = await _get_workspace(request)
    return ShareController(
        chat_manager=workspace.chat_manager,
        session=workspace.session,
        agent_working_dir=str(workspace.workspace_dir),
        agent_id=workspace.agent_id,
    )


# ---------------------------------------------------------------------------
# Routes — match the action-router contract in the proposal
# ---------------------------------------------------------------------------


@router.post(
    "",
    response_model=share_schemas.CreateShareResponse,
    status_code=201,
)
async def create_share(
    body: share_schemas.CreateShareRequest,
    request: Request,
):
    """Create a new share for a chat conversation.

    ``message_ids`` is three-state: ``None`` = the whole conversation,
    ``[]`` = files-only, non-empty = the selected rounds.  The response is
    only returned after the relay reports the share ``active``; oversized
    or failed uploads are rejected with a structured 413/502 instead of a
    dead link.
    """
    controller = await _get_share_controller(request)
    started = time.perf_counter()
    try:
        response = await controller.create_share(body)
        log_share(
            logger,
            logging.INFO,
            "share.route.create",
            chat_id=body.chat_id,
            status=201,
            elapsed_ms=int((time.perf_counter() - started) * 1000),
        )
        return response
    except ShareLimitError as exc:
        log_share(
            logger,
            logging.WARNING,
            "share.route.reject",
            chat_id=body.chat_id,
            status=413,
            violation_count=len(exc.violations),
        )
        raise HTTPException(
            status_code=413,
            detail=_error_detail(
                str(exc),
                "share_too_large",
                violations=exc.violations,
            ),
        ) from exc
    except (ShareUploadError, ShareFinalizeError) as exc:
        log_share(
            logger,
            logging.ERROR,
            "share.route.fail",
            chat_id=body.chat_id,
            status=502,
            error_type=type(exc).__name__,
            detail=str(exc),
        )
        raise HTTPException(
            status_code=502,
            detail=_error_detail(
                str(exc),
                "share_not_active",
                error_type=type(exc).__name__,
                missing_files=getattr(exc, "missing_files", []),
                failed_files=getattr(exc, "failed_files", []),
            ),
        ) from exc
    except ShareRelayError as exc:
        status_code = 413 if exc.status_code == 413 else 502
        log_share(
            logger,
            logging.ERROR,
            "share.route.relay_fail",
            chat_id=body.chat_id,
            status=status_code,
            stage=exc.stage,
            relay_status=exc.status_code,
            detail=str(exc),
        )
        raise HTTPException(
            status_code=status_code,
            detail=_error_detail(
                f"云端分享服务调用失败（{exc.stage}）",
                "relay_failed",
                stage=exc.stage,
                relay_status=exc.status_code,
                relay_detail=exc.detail,
            ),
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception:
        logger.exception("create_share failed")
        raise HTTPException(status_code=500, detail="Internal server error")


@router.post(
    "/files-preview",
    response_model=share_schemas.FilePreviewResponse,
)
async def preview_files(
    body: share_schemas.CreateShareRequest,
    request: Request,
):
    """Preview the local files referenced by the selected messages.

    Takes the same ``chat_id`` + ``message_ids`` payload as ``create_share``
    (``password``/``expires_in_seconds`` are ignored) and returns the file
    list the file-exclusion UI renders before committing a share.
    """
    controller = await _get_share_controller(request)
    try:
        return await controller.preview_files(
            chat_id=body.chat_id,
            message_ids=body.message_ids,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception:
        logger.exception("preview_files failed")
        raise HTTPException(status_code=500, detail="Internal server error")


@router.get("", response_model=share_schemas.ShareListResponse)
async def list_shares(
    request: Request,
    chat_id: Optional[str] = Query(
        None,
        description="Filter shares by chat ID",
    ),
):
    """List all share records, optionally filtered by chat."""
    controller = await _get_share_controller(request)
    try:
        return await controller.list_shares(chat_id=chat_id)
    except Exception:
        logger.exception("list_shares failed")
        raise HTTPException(status_code=500, detail="Internal server error")


@router.get("/limits", response_model=share_schemas.ShareLimitsResponse)
async def get_share_limits_route():
    """Return the limits enforced by this agent before a share is created."""
    limits = get_share_limits()
    return share_schemas.ShareLimitsResponse(
        max_single_file_bytes=limits.max_single_file_bytes,
        max_total_file_bytes=limits.max_total_file_bytes,
        max_file_count=limits.max_file_count,
        max_message_count=limits.max_message_count,
        max_payload_bytes=limits.max_payload_bytes,
    )


@router.get(
    "/{record_id}",
    response_model=share_schemas.ShareInfo,
)
async def get_share(
    record_id: str,
    request: Request,
):
    """Get a single share record by its local record ID."""
    controller = await _get_share_controller(request)
    share = await controller.get_share(record_id)
    if share is None:
        raise HTTPException(status_code=404, detail="Share not found")
    return share


@router.delete("/{record_id}", status_code=204)
async def delete_share(
    record_id: str,
    request: Request,
):
    """Permanently delete a share record.

    Returns 204 No Content on success, 404 if the record does not exist,
    502 if the relay deletion failed (SL-2: no silent local delete).
    """
    controller = await _get_share_controller(request)
    try:
        deleted = await controller.delete_share(record_id)
    except Exception:
        logger.exception("delete_share relay call failed")
        raise HTTPException(
            status_code=502,
            detail="Cloud share deletion failed; please retry",
        )
    if not deleted:
        raise HTTPException(status_code=404, detail="Share not found")
    return None  # 204 No Content


@router.post("/{record_id}/retry", response_model=share_schemas.ShareInfo)
async def retry_share(
    record_id: str,
    request: Request,
):
    """Retry a failed upload (SL-3).

    Only ``status=failed`` records can be retried. Reloads the original
    messages and re-runs the upload pipeline.
    """
    controller = await _get_share_controller(request)
    try:
        share = await controller.retry_upload(record_id)
        if share is None:
            raise HTTPException(status_code=404, detail="Share not found")
        return share
    except ShareLimitError as exc:
        raise HTTPException(
            status_code=413,
            detail=_error_detail(
                str(exc),
                "share_too_large",
                violations=exc.violations,
            ),
        ) from exc
    except (ShareUploadError, ShareFinalizeError) as exc:
        raise HTTPException(
            status_code=502,
            detail=_error_detail(
                str(exc),
                "share_not_active",
                error_type=type(exc).__name__,
            ),
        ) from exc
    except ShareRelayError as exc:
        raise HTTPException(
            status_code=502,
            detail=_error_detail(
                f"云端分享服务调用失败（{exc.stage}）",
                "relay_failed",
                stage=exc.stage,
                relay_status=exc.status_code,
            ),
        ) from exc
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception:
        logger.exception("retry_share failed")
        raise HTTPException(status_code=500, detail="Internal server error")


@router.post("/{record_id}/abort", response_model=share_schemas.ShareInfo)
async def abort_share(
    record_id: str,
    request: Request,
):
    """Cancel an in-progress upload (SC-4).

    Only ``status=uploading`` records can be cancelled. Phase 3.1 only
    marks the status flag; full upload interruption is deferred.
    """
    controller = await _get_share_controller(request)
    try:
        share = await controller.cancel_share(record_id)
        if share is None:
            raise HTTPException(status_code=404, detail="Share not found")
        return share
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception:
        logger.exception("abort_share failed")
        raise HTTPException(status_code=500, detail="Internal server error")
