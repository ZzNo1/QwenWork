# -*- coding: utf-8 -*-
"""Trace-id propagation and structured share logging (relay side)."""
from __future__ import annotations

import contextvars
import logging
import re
import uuid
from typing import Optional

_trace_id: contextvars.ContextVar[str] = contextvars.ContextVar(
    "share_trace_id", default=""
)

_TRACE_RE = re.compile(r"^[0-9a-f]{8,32}$")


def new_trace_id() -> str:
    return uuid.uuid4().hex[:12]


def normalize_trace_id(value: Optional[str]) -> str:
    if value and _TRACE_RE.match(value):
        return value
    return new_trace_id()


def get_trace_id() -> str:
    return _trace_id.get()


def set_trace_id(trace_id: str) -> contextvars.Token:
    return _trace_id.set(trace_id)


def reset_trace_id(token: contextvars.Token) -> None:
    _trace_id.reset(token)


def log_share(
    logger: logging.Logger,
    level: int,
    event: str,
    *,
    trace_id: Optional[str] = None,
    exc_info: bool = False,
    **fields: object,
) -> None:
    tid = trace_id or get_trace_id() or "-"
    parts = [f"event={event}", f"trace={tid}"]
    for key, value in fields.items():
        if value is None:
            continue
        text = str(value).replace("\n", " ").replace("\r", " ")
        if len(text) > 200:
            text = text[:197] + "..."
        parts.append(f"{key}={text}")
    logger.log(level, " ".join(parts), exc_info=exc_info)
