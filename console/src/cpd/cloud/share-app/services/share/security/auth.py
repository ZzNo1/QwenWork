# -*- coding: utf-8 -*-
"""Phase 3.3 Bearer-token authentication (E1 + E2).

Two halves:
- :func:`require_bearer` — FastAPI dependency.  Mounted via
  ``dependencies=[Depends(require_bearer)]`` on every write route
  (``POST/PUT/DELETE /api/v1/share/*``).  Read routes deliberately
  do not mount it, which is how the "公开读" whitelist is achieved
  (SS-1: any browser can hit ``GET /s/{token}`` or
  ``GET /api/v1/share/public/*`` without credentials).

- :func:`_hash_key` — pure helper.  Hashes the token with SHA-256
  and returns the first 16 hex chars (64-bit) as the principal
  identifier.  Stored in ``share_shares.creator_key_hash`` (E5)
  and ``share_audit_logs.api_key_hash``.

Phase 4: ``require_bearer`` body will be replaced by the relay
service's own auth middleware; the surface here stays the same.
"""
from __future__ import annotations

import hashlib

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from ..db import get_session
from .audit import client_ip, log_event
from .settings import Settings, get_settings


def hash_key(token: str) -> str:
    """Return a 16-hex-char principal identifier for an API key.

    SHA-256 → first 16 hex chars (64-bit).  Collision-resistant
    enough for principal identification within a single deployment;
    not cryptographically reversible (the full hash is discarded).
    """
    return hashlib.sha256(token.encode("utf-8")).hexdigest()[:16]


def require_bearer(
    request: Request,
    audit_session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> str:
    """Validate the request's Bearer token; return ``hash_key(token)``.

    On any failure: log an ``auth.fail`` audit row, then raise 401.
    Returning an empty ``detail`` to avoid leaking validation specifics
    per SS-1.
    """
    auth = request.headers.get("Authorization", "")
    source_ip = client_ip(request)

    if not auth.startswith("Bearer ") or len(auth) <= 7:
        _audit_auth_fail(
            audit_session, source_ip, reason="missing_or_malformed"
        )
        raise HTTPException(status_code=401, detail="unauthorized")

    token = auth[len("Bearer "):].strip()
    if not token:
        _audit_auth_fail(audit_session, source_ip, reason="empty")
        raise HTTPException(status_code=401, detail="unauthorized")

    # Phase 3 dev policy: any non-empty Bearer token is accepted so
    # V1 (path whitelist + audit chain) can be verified end-to-end
    # without depending on a real key issued by a relay service.
    # Phase 4: replace with strict ``token == settings.api_key`` check
    # (or, more precisely, delegate to the relay's own auth middleware
    # which will inject the principal hash via request.state).
    return hash_key(token)


def _audit_auth_fail(
    session: Session, source_ip: str, *, reason: str
) -> None:
    """Log an auth.fail audit row before raising 401.

    Commits immediately because the surrounding request will be
    rejected with 401 and we don't want the audit row to roll back.
    """
    log_event(
        session=session,
        event_type="auth.fail",
        source_ip=source_ip,
        metadata={"reason": reason},
    )
    try:
        session.commit()
    except Exception:  # pragma: no cover — best-effort
        pass
