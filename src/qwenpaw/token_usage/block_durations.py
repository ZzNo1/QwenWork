# -*- coding: utf-8 -*-
"""Per-turn block-level duration staging.

Records precise per-block durations (reasoning blocks, tool calls) during a
turn so the frontend can show an "activity group" elapsed time. At turn end
the staged map is written onto the turn-closing assistant message metadata
(``qwenpaw_block_durations``) and persisted with the agent state, so history
loads show the exact same numbers.

Staging follows the same per-session lifecycle as
``TokenRecordingModelWrapper._usage_by_session``: cleared at turn start /
cancel / error, popped at turn commit.
"""

from __future__ import annotations

import threading
from typing import Any

BLOCK_DURATIONS_META_KEY = "qwenpaw_block_durations"

# Prefix used for reasoning entries in the persisted metadata map. Tool
# entries are keyed by their bare ``tool_call_id``.
REASONING_KEY_PREFIX = "reasoning:"

_lock = threading.Lock()

# session_id -> {"tools": {tool_call_id: ms}, "reasoning": [(key, ms), ...]}
# Reasoning durations keep arrival order so the commit step can map them
# positionally onto agentscope messages containing thinking content.
_staged: dict[str, dict[str, Any]] = {}


def _entry(session_id: str) -> dict[str, Any]:
    entry = _staged.get(session_id)
    if entry is None:
        entry = {"tools": {}, "reasoning": []}
        _staged[session_id] = entry
    return entry


def record_tool_duration(
    session_id: str,
    tool_call_id: str,
    duration_ms: int,
) -> None:
    """Stage a tool call's precise duration (ms)."""
    if not session_id or not tool_call_id or duration_ms < 0:
        return
    with _lock:
        _entry(session_id)["tools"][tool_call_id] = int(duration_ms)


def record_reasoning_duration(
    session_id: str,
    key: str,
    duration_ms: int,
) -> None:
    """Stage a reasoning block's precise duration (ms) in arrival order.

    ``key`` is the envelope message id used for the live SSE stream; the
    commit step re-maps positional entries onto agentscope msg ids for
    persistence.
    """
    if not session_id or not key or duration_ms < 0:
        return
    with _lock:
        _entry(session_id)["reasoning"].append((key, int(duration_ms)))


def peek_tool_duration(session_id: str, tool_call_id: str) -> int | None:
    """Read a staged tool duration without removing it."""
    if not session_id or not tool_call_id:
        return None
    with _lock:
        entry = _staged.get(session_id)
        if entry is None:
            return None
        return entry["tools"].get(tool_call_id)


def pop_block_durations(
    session_id: str,
) -> tuple[dict[str, int], list[tuple[str, int]]]:
    """Remove and return staged durations: (tool map, reasoning list)."""
    if not session_id:
        return {}, []
    with _lock:
        entry = _staged.pop(session_id, None)
    if entry is None:
        return {}, []
    return entry["tools"], entry["reasoning"]


def clear_block_durations(session_id: str) -> None:
    """Drop staged durations (turn start / cancel / error)."""
    if not session_id:
        return
    with _lock:
        _staged.pop(session_id, None)
