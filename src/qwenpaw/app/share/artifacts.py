# -*- coding: utf-8 -*-
"""Extract generated file artifacts from session messages.

The file-tracker summary is the primary source of "会话产物", but it is a
separate persistence layer and can legitimately be empty for a session (e.g.
the tracker backend was not wired when the files were written).  The chat UI
already derives its artifact cards from successful ``write_file`` /
``edit_file`` / ``append_file`` tool calls, so share mode should use the same
source as a fallback — otherwise a conversation visibly containing generated
documents renders no selectable artifacts in share mode.
"""
from __future__ import annotations

import json
import logging
import os
import re
from typing import Any, Iterable

logger = logging.getLogger(__name__)

FILE_ARTIFACT_TOOLS = {"write_file", "edit_file", "append_file"}

_FAILED_STATES = {
    "cancelled",
    "canceled",
    "denied",
    "error",
    "failed",
    "interrupted",
    "rejected",
}


def _get(value: Any, key: str, default: Any = None) -> Any:
    if isinstance(value, dict):
        return value.get(key, default)
    return getattr(value, key, default)


def _block_type(block: Any) -> str:
    return str(_get(block, "type", "") or "")


def _parse_input(raw: Any) -> dict:
    if isinstance(raw, dict):
        return raw
    if isinstance(raw, str) and raw.strip():
        try:
            parsed = json.loads(raw)
        except (TypeError, ValueError):
            return {}
        return parsed if isinstance(parsed, dict) else {}
    return {}


def _output_text(result: Any) -> str:
    output = _get(result, "output")
    parts: list[str] = []
    if isinstance(output, str):
        parts.append(output)
    elif isinstance(output, Iterable):
        for item in output:
            text = _get(item, "text")
            if isinstance(text, str) and text:
                parts.append(text)
    return "\n".join(parts)


def _path_from_result(result: Any) -> str:
    """Extract the absolute path from a file tool's success output."""
    text = _output_text(result)
    if not text:
        return ""
    for marker in (" to ", " in "):
        if marker in text:
            candidate = text.split(marker, 1)[1].strip()
            candidate = candidate.rstrip(".\"'")
            if os.path.isabs(candidate):
                return candidate
    match = re.search(r"([A-Za-z]:[\\/][^\r\n]+)", text)
    if match:
        candidate = match.group(1).strip().rstrip(".\"'")
        if os.path.isabs(candidate):
            return candidate
    return ""


def _safe_size(path: str) -> int:
    try:
        return os.path.getsize(path)
    except OSError:
        return 0


def extract_artifacts(messages: list) -> list[dict]:
    """Return generated files from successful file-tool calls.

    Each item is ``{path, filename, size, message_id, tool_name}``.  Only
    files that still exist on disk are returned; entries are de-duplicated by
    case-normalized absolute path.
    """
    results: dict[str, Any] = {}
    for message in messages:
        for block in _get(message, "content") or []:
            if _block_type(block) != "tool_result":
                continue
            block_id = _get(block, "id")
            if block_id:
                results[str(block_id)] = block

    artifacts: list[dict] = []
    seen: set[str] = set()
    for message in messages:
        for block in _get(message, "content") or []:
            if _block_type(block) != "tool_call":
                continue
            tool_name = str(_get(block, "name") or "")
            if tool_name not in FILE_ARTIFACT_TOOLS:
                continue
            params = _parse_input(_get(block, "input"))
            raw_path = params.get("file_path")
            if not isinstance(raw_path, str) or not raw_path.strip():
                continue
            raw_path = raw_path.strip()
            result = results.get(str(_get(block, "id") or ""))
            if result is None:
                continue
            state = str(_get(result, "state") or "").lower()
            if state in _FAILED_STATES:
                continue

            if os.path.isabs(raw_path):
                abs_path = raw_path
            else:
                abs_path = _path_from_result(result)
            if not abs_path:
                continue
            abs_path = os.path.abspath(os.path.expanduser(abs_path))
            if not os.path.isfile(abs_path):
                continue
            key = os.path.normcase(abs_path)
            if key in seen:
                continue
            seen.add(key)
            artifacts.append(
                {
                    "path": abs_path,
                    "filename": os.path.basename(abs_path),
                    "size": _safe_size(abs_path),
                    "message_id": str(_get(message, "id") or ""),
                    "tool_name": tool_name,
                }
            )
    return artifacts
