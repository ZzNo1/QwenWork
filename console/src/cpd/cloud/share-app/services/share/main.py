# -*- coding: utf-8 -*-
"""FastAPI app entrypoint for the share service (Phase 3 dev).

Run locally:
    uvicorn services.share.main:app --port 8001 --reload

In Phase 4 this entire directory migrates to the relay-service repo;
``app`` creation merges into the relay's own FastAPI entrypoint.
"""
from __future__ import annotations

import hashlib
import logging
import os
import time
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .db import init_db
from .observability import (
    log_share,
    new_trace_id,
    normalize_trace_id,
    reset_trace_id,
    set_trace_id,
)
from .router import router as share_router
from .router import ssr_router

_LOG_LEVEL = os.environ.get("QWENPAW_SHARE_LOG_LEVEL", "INFO").upper()
logging.basicConfig(
    level=getattr(logging, _LOG_LEVEL, logging.INFO),
    format="%(asctime)s %(levelname)s %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="QwenPaw Share Service",
    description=(
        "Cloud-side share service for conversation sharing. "
        "Phase 3.2b — write-flow + SSR + React SPA share page."
    ),
    version="0.3.0",
)


def _safe_path(path: str) -> str:
    """Strip share tokens from request paths before logging."""
    if path.startswith("/s/"):
        return "/s/{token}"
    if path.startswith("/api/v1/share/public/shares/"):
        parts = path.split("/")
        # ["", "api", "v1", "share", "public", "shares", TOKEN, ...]
        if len(parts) > 6 and parts[6]:
            parts[6] = "{token}"
        return "/".join(parts)
    if path.startswith("/api/v1/share/shares/"):
        parts = path.split("/")
        # ["", "api", "v1", "share", "shares", TOKEN, ...]
        if (
            len(parts) > 5
            and parts[5]
            and parts[5] not in ("limits", "files-preview")
        ):
            parts[5] = "{token}"
        return "/".join(parts)
    return path


def _ip_hash(request: Request) -> str:
    host = request.client.host if request.client else "unknown"
    return hashlib.sha256(host.encode("utf-8")).hexdigest()[:8]


@app.middleware("http")
async def share_trace_middleware(request: Request, call_next):
    """Attach a trace id to every share request and log its outcome."""
    path = request.url.path
    trace_id = normalize_trace_id(
        request.headers.get("X-Share-Trace-Id")
        or new_trace_id()
    )
    token = set_trace_id(trace_id)
    started = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:  # noqa: BLE001 - logged then re-raised
        log_share(
            logger,
            logging.ERROR,
            "share.http.error",
            method=request.method,
            path=_safe_path(path),
            status=500,
            ip_hash=_ip_hash(request),
            elapsed_ms=int((time.perf_counter() - started) * 1000),
            exc_info=True,
        )
        reset_trace_id(token)
        raise

    elapsed_ms = int((time.perf_counter() - started) * 1000)
    if path.startswith(("/api/v1/share", "/s/")):
        log_share(
            logger,
            logging.INFO,
            "share.http",
            method=request.method,
            path=_safe_path(path),
            status=response.status_code,
            ip_hash=_ip_hash(request),
            elapsed_ms=elapsed_ms,
        )
        response.headers["X-Share-Trace-Id"] = trace_id
    reset_trace_id(token)
    return response


# S2 (2026-11-18): CORS 不再全开。默认只放行本地 console / SPA dev 源；
# 生产用 QWENPAW_SHARE_CORS_ORIGINS（逗号分隔）注入白名单。注意本 main.py
# 是 dev 原型入口（被 .gitignore 忽略），内网生产的 CORS 由 relay 自身
# 入口（api/router.py 挂载处）负责，需在那里同样收紧、勿用 "*"。
_cors_origins = [
    origin.strip()
    for origin in os.environ.get(
        "QWENPAW_SHARE_CORS_ORIGINS",
        "http://localhost:5173,http://localhost:5174,http://localhost:8088",
    ).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Share-Trace-Id"],
)

app.include_router(share_router, prefix="/api/v1/share", tags=["share"])
# SSR share page (no /api/v1 prefix): /s/{token}
app.include_router(ssr_router, tags=["ssr"])

# Serve the React SPA build output (frontend/share-app → services/share/static)
_STATIC_DIR = Path(__file__).resolve().parent / "static"
if _STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(_STATIC_DIR)), name="static")


@app.on_event("startup")
def _startup() -> None:  # pragma: no cover - lifespan; init_db tested directly
    """Initialise the database on first boot."""
    init_db()
    logger.info("Share service started — http://localhost:8001/docs")


@app.get("/healthz")
async def healthz() -> dict:
    """Liveness probe (SS-9: must not return sensitive info)."""
    return {"status": "ok"}
