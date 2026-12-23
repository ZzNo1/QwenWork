# -*- coding: utf-8 -*-
"""Message sanitization and local-file collection for conversation sharing.

Sanitization ensures no sensitive internal-only data leaks into a
shared page:

* System-role messages are fully redacted.
* ``ToolCallBlock`` / ``ToolResultBlock`` / ``ThinkingBlock`` are converted
  into a redacted ``activity`` block (``type="activity"``) so the ReAct
  thinking/tool chain can be shared: thinking text is kept (bracket
  annotations stripped), tool calls keep only the tool name plus a
  keys-only argument summary, tool results are truncated and stripped of
  local paths/URLs.  Activity blocks never contribute files to the upload.
* ``⟦ ... ⟧`` bracketed agent-internal annotations are stripped
  from text blocks.
* Local-file URLs (``file://...`` or absolute paths) found inside
  ``DataBlock`` sources are collected, mapped to a
  ``share/{agent}/files/{hash}/{relative}`` key, and replaced in-place
  with a ``{__share_file__: "key"}`` placeholder string.

Built against AgentScope 2.0 content-block type system:

* ``TextBlock``           — ``type="text"``, ``text=str``
* ``DataBlock``           — ``type="data"``, ``source=URLSource|Base64Source``
                            (``source.media_type`` carries the MIME type)
* ``ThinkingBlock``       — ``type="thinking"`` (redacted like tool blocks)
* ``ToolCallBlock``       — ``type="tool_call"``
* ``ToolResultBlock``     — ``type="tool_result"``
"""
from __future__ import annotations

import hashlib
import json
import logging
import re
from pathlib import Path
from typing import Any, Optional

from agentscope.message import Msg

from ..chats.utils import (
    _abspath_from_url,
    _is_local_file_url,
    is_model_only_message,
)

logger = logging.getLogger(__name__)

# Regex matching ``⟦ ... ⟧`` bracketed internal annotations.
_BRACKET_RE = re.compile(r"⟦[^⟧]*⟧", re.DOTALL)

# Message roles whose content is fully redacted for sharing.
_REDACT_ROLES = frozenset({"system"})

# Block types converted into a redacted ``activity`` block (shareable
# summary of the ReAct chain) instead of being dropped entirely.
_ACTIVITY_BLOCK_TYPES = frozenset(
    {
        "tool_call",
        "tool_result",
        "thinking",
    },
)

# Redaction limits for activity block text.
_TOOL_RESULT_TEXT_LIMIT = 800
_TOOL_CALL_TEXT_LIMIT = 200

# URLs and local filesystem paths inside tool text — replaced with
# placeholders so shares never leak machine layout or internal endpoints.
_URL_RE = re.compile(r"https?://[^\s\"'<>|]+")
_PATH_RE = re.compile(r"(?:[A-Za-z]:[\\/]|/)[^\s\"'<>|]*")


def _strip_locations(text: str) -> str:
    """Replace URLs and local paths in tool text with placeholders."""
    text = _URL_RE.sub("<url>", text)
    return _PATH_RE.sub("<path>", text)


def _flatten_block_text(raw: Any) -> str:
    """Flatten a tool-result ``output`` (str | list of blocks) to text."""
    if isinstance(raw, str):
        return raw
    if isinstance(raw, list):
        parts: list[str] = []
        for item in raw:
            if isinstance(item, dict):
                parts.append(str(item.get("text", "")))
            else:
                parts.append(str(item))
        return "\n".join(p for p in parts if p)
    if raw is None:
        return ""
    return str(raw)


def _summarize_tool_input(raw_input: Any) -> str:
    """Keys-only argument summary for a tool_call block.

    ``ToolCallBlock.input`` is a JSON string; when it parses to a dict only
    the sorted key names survive (values may carry secrets or paths).
    Non-dict / unparsable input falls back to a stripped, truncated prefix.
    """
    if isinstance(raw_input, str):
        try:
            parsed: Any = json.loads(raw_input)
        except ValueError:
            parsed = None
            text = _strip_locations(raw_input)
            if len(text) > _TOOL_CALL_TEXT_LIMIT:
                return text[:_TOOL_CALL_TEXT_LIMIT].rstrip() + "…"
            return text
    else:
        parsed = raw_input
    if isinstance(parsed, dict):
        keys = ", ".join(sorted(str(k) for k in parsed.keys()))
        return f"keys: [{keys}]"
    return ""


def _activity_block(block_dict: dict) -> dict:
    """Build the redacted ``activity`` block for a thinking/tool block."""
    btype = block_dict.get("type", "")
    name = block_dict.get("name")
    tool_name = name if isinstance(name, str) and name else None
    if btype == "thinking":
        raw = block_dict.get("thinking", "") or ""
        text = _BRACKET_RE.sub("", raw).strip()
        kind, title = "thinking", "思考"
    elif btype == "tool_call":
        text = _summarize_tool_input(block_dict.get("input"))
        kind, title = "tool_call", tool_name or "tool"
    else:  # tool_result
        text = _flatten_block_text(block_dict.get("output"))
        text = _strip_locations(_BRACKET_RE.sub("", text)).strip()
        if len(text) > _TOOL_RESULT_TEXT_LIMIT:
            text = text[:_TOOL_RESULT_TEXT_LIMIT].rstrip() + "…"
        kind, title = "tool_result", tool_name or "tool"
    return {
        "type": "activity",
        "kind": kind,
        "title": title,
        "tool_name": tool_name if kind != "thinking" else None,
        "text": text,
        "duration_ms": None,
    }

# Sentinel returned by ``_sanitize_block`` to indicate that a block should
# be removed entirely from the shared output.
_DROP = object()


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def sanitize_messages(
    messages: list[Msg],
    agent_working_dir: str,
    agent_id: str = "default",
) -> tuple[list[dict], dict[str, str], list[dict]]:
    """Sanitize a list of AgentScope :class:`Msg` objects for sharing.

    Parameters
    ----------
    messages:
        Raw Msg objects loaded from session state.
    agent_working_dir:
        Absolute path to the agent's workspace directory (used to
        resolve relative file references).
    agent_id:
        Agent identifier — used as a prefix in remote file keys.

    Returns
    -------
    sanitized:
        List of sanitized message dicts ready for the relay.
    file_map:
        ``{local_abspath: remote_key}`` for every local file found.
        The key format is ``share/{agent_id}/files/{hash}/{relative}``.
    file_items:
        List of ``FileItem``-like dicts carrying the message-level
        attribution needed by the file-exclusion UI.  Each item has
        ``key`` (remote_key), ``message_id`` (the owning message id),
        ``filename`` and ``size`` (0 if unknown).
    """
    sanitized: list[dict] = []
    file_map: dict[str, str] = {}
    file_items: list[dict] = []
    working_path = Path(agent_working_dir).resolve()

    for msg in messages:
        # Model-only context (Scroll/visual compression placeholders,
        # runtime continuation stubs) must never reach a shared page.
        if is_model_only_message(msg):
            continue
        blocks = _get_content_blocks(msg)

        # -- system messages: fully redact (entire message) ---------------
        if msg.role in _REDACT_ROLES:
            sanitized.append(_make_redacted_msg(msg))
            continue

        # -- normal message: sanitize each block in place -----------------
        sanitized_blocks: list[dict] = []
        for block in blocks:
            cleaned_block, found_files = _sanitize_block(
                block, working_path, agent_id
            )
            if cleaned_block is _DROP:
                continue
            sanitized_blocks.append(cleaned_block)
            for local_path, remote_key in found_files.items():
                file_map[local_path] = remote_key
                file_items.append(
                    {
                        "key": remote_key,
                        "message_id": msg.id,
                        "filename": Path(local_path).name if local_path else remote_key,
                        "size": _file_size(local_path),
                    }
                )

        sanitized.append(
            {
                "id": msg.id,
                "role": msg.role,
                "name": msg.name,
                "content": sanitized_blocks,
                "metadata": msg.metadata or {},
                "created_at": msg.created_at,  # already an ISO string
            }
        )

    return sanitized, file_map, file_items


def _file_size(local_path: Optional[str]) -> int:
    """Return the byte size of *local_path*, or 0 if unavailable."""
    if not local_path:
        return 0
    try:
        return Path(local_path).stat().st_size
    except OSError:
        return 0


def _compute_sha256(file_path: str) -> str:
    """Compute the SHA-256 hex digest of a file's content (spec SC-3).

    Content-addressed so the local-side placeholder matches the
    cloud-side ``share_files.file_hash`` and ``storage_key``.
    """
    h = hashlib.sha256()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _get_content_blocks(msg: Msg) -> list:
    """Extract content blocks from a Msg, normalising to a list."""
    content = msg.content
    if content is None:
        return []
    if isinstance(content, list):
        return content
    return [content]


# Placeholder used for roles (e.g. ``system``) that are fully redacted.
_REDACTED_TEXT = "[redacted — internal]"

def _make_redacted_msg(msg: Msg) -> dict:
    """Produce a fully redacted message dict with placeholder content."""
    return {
        "id": msg.id,
        "role": msg.role,
        "name": msg.name,
        "content": [{"type": "text", "text": _REDACTED_TEXT}],
        "metadata": msg.metadata or {},
        "_share_redacted": True,
        "created_at": msg.created_at,
    }


def _sanitize_block(
    block: Any,
    working_path: Path,
    agent_id: str,
) -> tuple[dict, dict[str, str]]:
    """Sanitize a single content block and collect local file references.

    Returns
    -------
    cleaned:
        A plain dict representing the sanitized block (thinking/tool
        blocks become redacted ``activity`` blocks), or the ``_DROP``
        sentinel when the block must not appear at all.  File URLs are
        replaced with ``{__share_file__: "key"}`` placeholders.
    file_map:
        ``{local_abspath: remote_key}`` for files found in this block.
    """
    block_dict = _to_dict(block)
    btype = block_dict.get("type", "")
    file_map: dict[str, str] = {}

    # -- thinking/tool blocks: redacted activity summary, no files --------
    if btype in _ACTIVITY_BLOCK_TYPES:
        return _activity_block(block_dict), file_map

    # -- text: strip bracket annotations -----------------------------------
    if btype == "text":
        text = block_dict.get("text", "") or ""
        text = _BRACKET_RE.sub("", text).strip()
        block_dict["text"] = text

    # -- DataBlock (image/audio/video/file via media_type): check source --
    elif btype == "data":
        source = block_dict.get("source")
        if isinstance(source, dict):
            url = source.get("url", "")
            if url and _is_local_file_url(url):
                local_path, remote_key = _map_file(
                    url, working_path, agent_id
                )
                if local_path:
                    file_map[local_path] = remote_key
                    source["url"] = remote_key
                    block_dict["source"] = source

    # -- nested blocks (e.g. tool_result.output) — recurse ----------------
    for key in ("output", "content", "blocks"):
        nested = block_dict.get(key)
        if isinstance(nested, list):
            cleaned_nested: list[dict] = []
            for item in nested:
                cleaned_item, found = _sanitize_block(
                    item, working_path, agent_id
                )
                if cleaned_item is not _DROP:
                    cleaned_nested.append(cleaned_item)
                file_map.update(found)
            block_dict[key] = cleaned_nested

    return block_dict, file_map


def _to_dict(block: Any) -> dict:
    """Convert any AgentScope block to a plain dict.

    Handles Pydantic v2 blocks (``model_dump``), Pydantic v1
    (``.dict``), and plain dicts.
    """
    if hasattr(block, "model_dump"):
        return block.model_dump(
            mode="python",
            exclude_none=False,
            exclude_unset=False,
        )
    if isinstance(block, dict):
        return _normalize_dict(block)
    # Fallback: render as a text block so nothing is silently dropped
    return {"type": "text", "text": str(block)}


def _normalize_dict(d: dict) -> dict:
    """Recursively convert a plain dict so that nested Pydantic values are
    also serialized (AgentScope blocks may nest Pydantic models)."""
    clean: dict[str, Any] = {}
    for k, v in d.items():
        if isinstance(v, dict):
            clean[k] = _normalize_dict(v)
        elif isinstance(v, list):
            clean[k] = [
                _normalize_dict(i) if isinstance(i, dict)
                else _pydantic_to_dict(i) if hasattr(i, "model_dump")
                else i
                for i in v
            ]
        elif hasattr(v, "model_dump"):
            clean[k] = _pydantic_to_dict(v)
        else:
            clean[k] = v
    return clean


def _pydantic_to_dict(obj: Any) -> dict:
    """Dump a Pydantic model instance to a plain dict."""
    if hasattr(obj, "model_dump"):
        return obj.model_dump(
            mode="python", exclude_none=False, exclude_unset=False
        )
    if hasattr(obj, "dict"):
        return obj.dict()
    return {"value": str(obj)}


def _map_file(
    url: str,
    working_path: Path,
    agent_id: str,
) -> tuple[Optional[str], str]:
    """Resolve *url* to an absolute local path and produce a remote key.

    Returns
    -------
    local_abspath:
        Resolved absolute path, or ``None`` if resolution fails or the
        file does not exist.
    remote_key:
        String like ``share/{agent_id}/files/{hash}/{relative}``.
        Empty string if resolution failed.
    """
    try:
        abspath = _abspath_from_url(url)
    except (OSError, ValueError):
        return None, ""

    # ``_abspath_from_url`` always prefixes ``/`` (POSIX-style). On
    # Windows this turns ``file://E:/path`` into ``/E:/path`` which
    # ``Path`` resolves incorrectly. Strip the leading slash when the
    # remainder looks like a Windows drive path (e.g. ``E:/...``).
    if (
        len(abspath) >= 3
        and abspath.startswith("/")
        and abspath[1].isalpha()
        and abspath[2] in (":", "/")
    ):
        abspath = abspath[1:]

    p = Path(abspath)
    if not p.is_absolute():
        p = (working_path / p).resolve()
    else:
        p = p.resolve()

    if not p.exists():
        return None, ""

    # Produce a content-addressed remote key:
    # ``share://files/{file_hash}/{filename}`` (spec SC-3).
    # The hash is the file-content SHA-256 so the local-side placeholder
    # matches the cloud-side ``share_files.file_hash`` / ``storage_key``.
    file_hash = _compute_sha256(str(p))
    filename = p.name
    remote_key = f"share://files/{file_hash}/{filename}"

    return str(p), remote_key
