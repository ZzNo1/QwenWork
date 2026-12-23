# -*- coding: utf-8 -*-
"""Per-turn block-level duration staging.

Records precise per-block durations (reasoning blocks, tool calls) during a
turn so the frontend can show an "activity group" elapsed time. At turn end
the staged map is written onto the turn-closing assistant message metadata
(``qwenpaw_block_durations``) and persisted with the agent state, so history
loads show the exact same numbers.

Also tracks the whole-turn wall-clock duration: the clock is armed at the
explicit turn-start call points (``mark_turn_start``), or — when no explicit
start was seen — at the moment the first block duration is staged. At turn
commit the elapsed wall time is popped (``pop_turn_duration_ms``) and
persisted as ``qwenpaw_turn_duration`` (int ms) on the same closing
assistant message. The commit boundary includes the final answer's own
print time, matching the frontend's live counter (which ticks until the
response settles) so the live value and the history replay agree.

Staging follows the same per-session lifecycle as
``TokenRecordingModelWrapper._usage_by_session``: cleared at turn start /
cancel / error, popped at turn commit.
"""

from __future__ import annotations

import threading
import time
from typing import Any

BLOCK_DURATIONS_META_KEY = "qwenpaw_block_durations"
TURN_DURATION_META_KEY = "qwenpaw_turn_duration"

# Prefix used for reasoning entries in the persisted metadata map. Tool
# entries are keyed by their bare ``tool_call_id``.
REASONING_KEY_PREFIX = "reasoning:"


def make_reasoning_key(msg_id: str, occurrence: int = 0) -> str:
    """Persisted-map key for one thinking block of agentscope msg
    ``msg_id``; the ``#n`` suffix disambiguates multiple thinking blocks
    sharing one msg id (``#0`` is omitted)."""
    suffix = f"#{occurrence}" if occurrence > 0 else ""
    return f"{REASONING_KEY_PREFIX}{msg_id}{suffix}"


_lock = threading.Lock()

# Defensive bound for _staged. The turn lifecycle (start / cancel /
# error / commit) clears or pops every entry, but a session that dies
# without hitting any of those paths would otherwise pin its entry
# forever. FIFO-evict the oldest session beyond this cap — 10k
# concurrent in-flight turns in one process is far beyond any real
# deployment, so eviction never touches a live turn in practice.
MAX_STAGED_SESSIONS = 10_000

# session_id -> {
#     "tools": {tool_call_id: ms},
#     "reasoning": [(key, ms), ...],
#     "started_at": float | None,  # wall-clock turn start (time.time)
# }
# Reasoning durations keep arrival order so the commit step can map them
# positionally onto agentscope messages containing thinking content.
# ``started_at`` arms the whole-turn wall clock; it uses ``time.time``
# (wall clock) rather than the tracker's monotonic clock so staged
# durations stay independent of the SSE tracker's time source.
_staged: dict[str, dict[str, Any]] = {}


def _entry(session_id: str) -> dict[str, Any]:
    entry = _staged.get(session_id)
    if entry is None:
        entry = {"tools": {}, "reasoning": [], "started_at": None}
        _staged[session_id] = entry
        while len(_staged) > MAX_STAGED_SESSIONS:
            del _staged[next(iter(_staged))]
    return entry


def _armed(session_id: str) -> dict[str, Any]:
    """Staging entry with the turn clock armed.

    Fallback for paths without an explicit turn-start call: the clock
    starts at the moment the first block duration is staged.

    ``started_at`` is wall clock (``time.time``); if NTP steps it
    backwards mid-turn, ``pop_turn_duration_ms`` under-reports the
    elapsed time but never goes negative (clamped there).
    """
    entry = _entry(session_id)
    if entry["started_at"] is None:
        entry["started_at"] = time.time()
    return entry


def mark_turn_start(session_id: str) -> None:
    """Arm the turn wall clock (call at explicit turn-start points).

    Called right after the turn-start cleanup, before the agent starts
    processing, so the whole-turn duration covers everything from the
    turn's start to its commit.
    """
    if not session_id:
        return
    now = time.time()
    with _lock:
        _entry(session_id)["started_at"] = now


def record_tool_duration(
    session_id: str,
    tool_call_id: str,
    duration_ms: int,
) -> None:
    """Stage a tool call's precise duration (ms)."""
    if not session_id or not tool_call_id or duration_ms < 0:
        return
    with _lock:
        _armed(session_id)["tools"][tool_call_id] = int(duration_ms)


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
        _armed(session_id)["reasoning"].append((key, int(duration_ms)))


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


def pop_turn_duration_ms(session_id: str) -> int | None:
    """Remove and return the staged whole-turn wall-clock duration (ms).

    Call BEFORE ``pop_block_durations``, which drops the whole staging
    entry (including the armed start). Returns ``None`` when no turn
    start was ever armed.
    """
    if not session_id:
        return None
    with _lock:
        entry = _staged.get(session_id)
        started = entry.pop("started_at", None) if entry else None
    if started is None:
        return None
    # Wall clock: clamp negative deltas in case the clock jumps back.
    return int(round(max(time.time() - started, 0.0) * 1000))


def clear_block_durations(session_id: str) -> None:
    """Drop staged durations (turn start / cancel / error)."""
    if not session_id:
        return
    with _lock:
        _staged.pop(session_id, None)
