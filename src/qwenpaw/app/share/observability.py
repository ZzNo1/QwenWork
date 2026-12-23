# -*- coding: utf-8 -*-
"""Trace-id propagation and structured share logging (local side).

Every share operation gets a 12-hex ``trace_id``.  It is attached to all
log lines, forwarded to the relay via ``X-Share-Trace-Id``, and returned
to the UI so a user-reported failure can be grepped across both logs.

Log lines are key=value and deliberately exclude message content, full
tokens, API keys and absolute paths.
"""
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
    """Generate a short, grep-friendly trace id."""
    return uuid.uuid4().hex[:12]


def normalize_trace_id(value: Optional[str]) -> str:
    """Accept only lowercase hex ids from callers; otherwise mint a new one."""
    if value and _TRACE_RE.match(value):
        return value
    return new_trace_id()


def get_trace_id() -> str:
    """Current trace id (empty outside a share request)."""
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
    """Emit one structured share log line.

    Fields are rendered as ``key=value``.  Long values are truncated so a
    stack trace or accidental payload cannot flood the log.
    """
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
