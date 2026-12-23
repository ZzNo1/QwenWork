# -*- coding: utf-8 -*-
"""Share payload limits and local pre-flight validation.

The cloud relay enforces the same limits as a defence-in-depth guard, but
the local side must reject oversized shares *before* a relay share/token
is created — otherwise the user receives a link that can never become
active (the failure mode described in DESIGN-share-robustness-2026-10-20).

Limits are intentionally configurable via environment variables so
deployments can tighten them without a code change.
"""
from __future__ import annotations

import json
import logging
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

logger = logging.getLogger(__name__)

# Defaults (2026-10-20 product decision): 20MB single file, 50MB total.
DEFAULT_MAX_SINGLE_FILE_BYTES = 20 * 1024 * 1024
DEFAULT_MAX_TOTAL_FILE_BYTES = 50 * 1024 * 1024
DEFAULT_MAX_FILE_COUNT = 50
DEFAULT_MAX_MESSAGE_COUNT = 2000
DEFAULT_MAX_PAYLOAD_BYTES = 8 * 1024 * 1024


def _env_int(name: str, default: int) -> int:
    """Read a positive integer env var, falling back to *default*."""
    raw = os.environ.get(name)
    if raw is None or raw == "":
        return default
    try:
        value = int(raw)
    except ValueError:
        logger.warning("Ignoring non-integer %s=%r", name, raw)
        return default
    if value <= 0:
        logger.warning("Ignoring non-positive %s=%r", name, raw)
        return default
    return value


@dataclass(frozen=True)
class ShareLimits:
    """Limits applied to one share creation request."""

    max_single_file_bytes: int = DEFAULT_MAX_SINGLE_FILE_BYTES
    max_total_file_bytes: int = DEFAULT_MAX_TOTAL_FILE_BYTES
    max_file_count: int = DEFAULT_MAX_FILE_COUNT
    max_message_count: int = DEFAULT_MAX_MESSAGE_COUNT
    max_payload_bytes: int = DEFAULT_MAX_PAYLOAD_BYTES


def get_share_limits() -> ShareLimits:
    """Build limits from env vars (byte/MB values use ``*_MB`` names)."""
    return ShareLimits(
        max_single_file_bytes=_env_int(
            "QWENPAW_SHARE_MAX_SINGLE_FILE_MB",
            DEFAULT_MAX_SINGLE_FILE_BYTES // (1024 * 1024),
        )
        * 1024
        * 1024,
        max_total_file_bytes=_env_int(
            "QWENPAW_SHARE_MAX_TOTAL_FILE_MB",
            DEFAULT_MAX_TOTAL_FILE_BYTES // (1024 * 1024),
        )
        * 1024
        * 1024,
        max_file_count=_env_int(
            "QWENPAW_SHARE_MAX_FILE_COUNT", DEFAULT_MAX_FILE_COUNT
        ),
        max_message_count=_env_int(
            "QWENPAW_SHARE_MAX_MESSAGE_COUNT", DEFAULT_MAX_MESSAGE_COUNT
        ),
        max_payload_bytes=_env_int(
            "QWENPAW_SHARE_MAX_PAYLOAD_MB",
            DEFAULT_MAX_PAYLOAD_BYTES // (1024 * 1024),
        )
        * 1024
        * 1024,
    )


def format_size(num_bytes: int) -> str:
    """Human-readable size used in validation messages."""
    if num_bytes < 1024:
        return f"{num_bytes} B"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.1f} KB"
    return f"{num_bytes / (1024 * 1024):.1f} MB"


def _file_size(path: str) -> Optional[int]:
    """Return the file size, or ``None`` when the file is missing."""
    try:
        p = Path(path)
        if not p.is_file():
            return None
        return p.stat().st_size
    except OSError:
        return None


def collect_share_violations(
    messages: list[dict],
    file_map: dict[str, str],
    limits: Optional[ShareLimits] = None,
) -> list[dict]:
    """Return a list of limit violations for a share payload.

    ``file_map`` is the uploader's ``{local_path: remote_key}`` mapping
    *after* file exclusion and artifact merging, so the check reflects
    exactly what would be uploaded. Missing files are ignored here —
    they are already handled by the uploader's per-file skip logic.

    Each violation is a JSON-serialisable dict with ``code``, ``message``
    and context fields (``name``/``size``/``limit``/``total``/``count``).
    An empty list means the payload is within limits.
    """
    limits = limits or get_share_limits()
    violations: list[dict] = []

    if len(messages) > limits.max_message_count:
        violations.append(
            {
                "code": "too_many_messages",
                "message": (
                    f"消息条数 {len(messages)} 超过上限 "
                    f"{limits.max_message_count}"
                ),
                "count": len(messages),
                "limit": limits.max_message_count,
            }
        )

    try:
        payload_bytes = len(
            json.dumps(
                messages,
                ensure_ascii=False,
                separators=(",", ":"),
                default=str,
            ).encode("utf-8")
        )
    except (TypeError, ValueError):
        logger.warning(
            "share limits: failed to measure message payload", exc_info=True
        )
        payload_bytes = 0
    if payload_bytes > limits.max_payload_bytes:
        violations.append(
            {
                "code": "payload_too_large",
                "message": (
                    f"消息内容 {format_size(payload_bytes)} 超过上限 "
                    f"{format_size(limits.max_payload_bytes)}"
                ),
                "size": payload_bytes,
                "limit": limits.max_payload_bytes,
            }
        )

    existing: list[tuple[str, int]] = []
    for path in file_map:
        size = _file_size(path)
        if size is not None:
            existing.append((path, size))

    if len(existing) > limits.max_file_count:
        violations.append(
            {
                "code": "too_many_files",
                "message": (
                    f"文件数量 {len(existing)} 超过上限 "
                    f"{limits.max_file_count}"
                ),
                "count": len(existing),
                "limit": limits.max_file_count,
            }
        )

    total_size = 0
    for path, size in existing:
        total_size += size
        if size > limits.max_single_file_bytes:
            violations.append(
                {
                    "code": "single_file_too_large",
                    "message": (
                        f"文件 {Path(path).name} 为 {format_size(size)}，"
                        f"超过单文件上限 "
                        f"{format_size(limits.max_single_file_bytes)}"
                    ),
                    "name": Path(path).name,
                    "size": size,
                    "limit": limits.max_single_file_bytes,
                }
            )

    if total_size > limits.max_total_file_bytes:
        violations.append(
            {
                "code": "total_files_too_large",
                "message": (
                    f"文件总大小 {format_size(total_size)} 超过上限 "
                    f"{format_size(limits.max_total_file_bytes)}"
                ),
                "total": total_size,
                "limit": limits.max_total_file_bytes,
            }
        )

    return violations
