# -*- coding: utf-8 -*-
"""Phase 3.3 audit logging (E6 / SS-7).

Provide a single :func:`log_event` helper that controllers and
route handlers call at well-defined points.  Failure to write an
audit row MUST NOT fail the surrounding request — logging is
``best-effort`` and falls back to ``logger.warning`` so unexpected
DB errors never block legitimate client traffic.

Never log: message content, file content, plaintext API keys, or
``request.headers['Authorization']`` (use only the hashed principal).
"""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import Request
from sqlalchemy.orm import Session

from ..models import ShareAuditLog
from ..observability import get_trace_id
from .settings import get_settings

logger = logging.getLogger(__name__)


# 10 canonical event types (per 2026-08-17 design spec; `share.reuse`
# added 2026-09-02 for 8.1 conversation-level dedup; `share.cleanup`
# added 2026-11-17 for F3 admin expired-share cleanup).
# `auth.fail` covers both missing and malformed Bearer tokens.
VALID_EVENT_TYPES: frozenset[str] = frozenset(
    {
        "share.create",
        "share.reuse",
        "share.finalize",
        "share.delete",
        "share.cleanup",
        "file.upload",
        "file.download",
        "auth.fail",
        "quota.exceed",
        "download.limit",
    }
)


def client_ip(request: Optional[Request]) -> str:
    """Best-effort extraction of the client IP from a FastAPI request.

    Falls back to ``"unknown"`` when no request is supplied
    (e.g. internal call).  Does NOT trust forwarded headers in dev
    mode — production deployment should add reverse-proxy aware logic.
    """
    if request is None:
        return "unknown"
    if request.client is None:
        return "unknown"
    return request.client.host or "unknown"


def log_event(
    *,
    session: Session,
    event_type: str,
    share_token: Optional[str] = None,
    api_key_hash: Optional[str] = None,
    source_ip: str = "unknown",
    metadata: Optional[dict] = None,
) -> None:
    """Persist an audit row.

    Best-effort: exceptions are caught and logged.  Callers can
    safely call ``log_event(...)`` without a try/except.

    Parameters
    ----------
    session:
        Active sync session.  The caller controls commit semantics;
        this helper only ``session.add()``s.
    event_type:
        One of :data:`VALID_EVENT_TYPES`.
    share_token:
        12-char share token when the event relates to a share.
    api_key_hash:
        16-hex principal identifier when the event involves an
        authenticated principal (from ``auth.require_bearer``).
    source_ip:
        Already-extracted client IP (``client_ip(request)``).
    metadata:
        Free-form dict; must NOT contain message bodies or
        credentials.  Stored as JSON.
    """
    settings = get_settings()
    if not settings.audit_enabled:
        return
    if event_type not in VALID_EVENT_TYPES:
        logger.warning(
            "log_event: unknown event_type=%r; skipping (add to "
            "VALID_EVENT_TYPES first)",
            event_type,
        )
        return
    try:
        event_metadata = dict(metadata or {})
        trace_id = get_trace_id()
        if trace_id:
            event_metadata.setdefault("trace_id", trace_id)
        row = ShareAuditLog(
            event_type=event_type,
            share_token=share_token,
            api_key_hash=api_key_hash,
            source_ip=source_ip,
            event_metadata=event_metadata,
        )
        session.add(row)
        # Do NOT commit here — caller controls transaction boundaries.
    except Exception as exc:  # pragma: no cover — defensive
        logger.warning("audit log write failed: %s", exc)
