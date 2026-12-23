# -*- coding: utf-8 -*-
"""Per-turn token/context usage: compute, reconcile, persist."""

from __future__ import annotations

import logging
from typing import Any

from ..utils.io_utils import run_sync_io
from .model_wrapper import TokenRecordingModelWrapper
from .block_durations import (
    BLOCK_DURATIONS_META_KEY,
    TURN_DURATION_META_KEY,
    make_reasoning_key,
)
from ..constant import (
    QWENPAW_MESSAGE_TAG_KEY,
    SCROLL_MEMORY_MESSAGE_TAG,
    SYNTHETIC_USER_MESSAGE_TAGS,
)

logger = logging.getLogger(__name__)

TURN_USAGE_META_KEY = "qwenpaw_turn_usage"

# Visual compression collapses history/context ranges into user-role
# messages with these names. Mirrors the local constant in
# ``app/chats/utils.py``; duplicated here because importing it would create
# a cycle (that module imports ``make_reasoning_key`` from this package).
_VISUAL_PLACEHOLDER_NAMES = frozenset({"visual_context", "visual_history"})

# User-role stubs the runtime injects mid-turn. They are NOT real user
# input and must not be treated as the turn boundary when mapping
# reasoning durations onto thinking blocks (mirrors the filtering the
# history renderer applies).
_SYNTHETIC_USER_TAGS = frozenset(SYNTHETIC_USER_MESSAGE_TAGS) | {
    SCROLL_MEMORY_MESSAGE_TAG,
}


def _is_synthetic_user_message(msg: Any) -> bool:
    """Return whether *msg* is a runtime-injected user-role message."""
    if getattr(msg, "role", None) != "user":
        return False
    if getattr(msg, "name", None) in _VISUAL_PLACEHOLDER_NAMES:
        return True
    metadata = getattr(msg, "metadata", None)
    if isinstance(metadata, dict):
        if metadata.get(QWENPAW_MESSAGE_TAG_KEY) in _SYNTHETIC_USER_TAGS:
            return True
    # Legacy scroll-memory placeholders predate the metadata tag; they
    # are recognizable by name + system-info text prefix.
    if getattr(msg, "name", None) == "memory":
        get_text = getattr(msg, "get_text_content", None)
        text = get_text() if callable(get_text) else ""
        if (text or "").lstrip().startswith("<system-info>"):
            return True
    return False


def fmt_tokens(n: int) -> str:
    """Format token count for terminal output."""
    return f"{n / 1000:.1f}K" if n >= 1000 else str(n)


def reconcile_turn_completion_from_stats(
    turn: dict[str, Any],
    stats: dict[str, Any],
) -> dict[str, Any]:
    """Patch under-reported ``completion_tokens`` from state estimate."""
    latest_out = int(stats.get("latest_assistant_tokens", 0) or 0)
    actual_out = int(turn.get("completion_tokens", 0) or 0)
    if latest_out > 0 and actual_out <= 1 and latest_out > actual_out:
        prompt_tokens = int(turn.get("prompt_tokens", 0) or 0)
        return {
            **turn,
            "completion_tokens": latest_out,
            "total_tokens": prompt_tokens + latest_out,
            "estimated": True,
        }
    return turn


def _turn_from_stats(stats: dict[str, Any]) -> dict[str, Any] | None:
    """Build estimated turn usage from a context-stats snapshot."""
    est = int(stats.get("estimated_tokens", 0) or 0)
    if est <= 0:
        return None
    latest_out = int(stats.get("latest_assistant_tokens", 0) or 0)
    return {
        "provider_id": "",
        "model_name": "",
        "prompt_tokens": max(est - latest_out, 0),
        "completion_tokens": latest_out,
        "total_tokens": est,
        "cache_read_tokens": 0,
        "cache_write_tokens": 0,
        "cache_eligible_input_tokens": 0,
        "cache_observed": False,
        "cache_hit_rate": None,
        "estimated": True,
    }


def _message_turn_usage(msg: Any) -> dict[str, Any] | None:
    """Read persisted per-turn usage from one message."""
    metadata = getattr(msg, "metadata", None)
    if not isinstance(metadata, dict):
        return None
    payload = metadata.get(TURN_USAGE_META_KEY)
    if not isinstance(payload, dict):
        return None
    usage = payload.get("usage")
    return usage if isinstance(usage, dict) else None


def add_session_cache_usage(
    turn: dict[str, Any] | None,
    messages: Any,
) -> dict[str, Any] | None:
    """Add token-weighted cache totals for the current durable session."""
    if turn is None:
        return None
    cache_read = 0
    cache_eligible = 0
    cache_observed = False
    current = find_turn_closing_assistant_in_context(messages)
    for msg in reversed(messages or []):
        if msg is current:
            continue
        usage = _message_turn_usage(msg)
        if usage is None:
            continue
        if "session_cache_observed" in usage:
            cache_read += int(
                usage.get("session_cache_read_tokens", 0) or 0,
            )
            cache_eligible += int(
                usage.get(
                    "session_cache_eligible_input_tokens",
                    0,
                )
                or 0,
            )
            cache_observed = cache_observed or bool(
                usage.get("session_cache_observed", False),
            )
            break
        if not usage.get("cache_observed", False):
            continue
        cache_read += int(usage.get("cache_read_tokens", 0) or 0)
        cache_eligible += int(
            usage.get("cache_eligible_input_tokens", 0) or 0,
        )
        cache_observed = True
    if turn.get("cache_observed", False):
        cache_read += int(turn.get("cache_read_tokens", 0) or 0)
        cache_eligible += int(
            turn.get("cache_eligible_input_tokens", 0) or 0,
        )
        cache_observed = True
    return {
        **turn,
        "session_cache_read_tokens": cache_read,
        "session_cache_eligible_input_tokens": cache_eligible,
        "session_cache_observed": cache_observed,
        "session_cache_hit_rate": (
            cache_read / cache_eligible * 100 if cache_eligible > 0 else None
        ),
    }


async def snapshot_context_usage_for_state(
    state: Any,
    agent_id: str,
    preferred_max_input_length: int = 0,
) -> dict[str, Any] | None:
    """Character-based token estimate from ``AgentState``."""
    try:
        from ..config.config import (
            load_agent_config,
            get_model_max_input_length,
        )
        from ..agents.utils.context_stats import estimate_context_tokens
        from ..agents.utils.estimate_token_counter import (
            EstimatedTokenCounter,
        )

        max_input_length = int(preferred_max_input_length or 0)
        if max_input_length <= 0:
            agent_config = load_agent_config(agent_id)
            max_input_length = int(
                (await run_sync_io(get_model_max_input_length, agent_config))
                or 0,
            )
        if max_input_length <= 0:
            return None

        stats = await estimate_context_tokens(
            state,
            EstimatedTokenCounter(),
            max_input_length,
        )
        details = stats.pop("messages_detail", None) or []

        last_user_idx = -1
        for idx, msg_stat in enumerate(details):
            if getattr(msg_stat, "role", "") == "user":
                last_user_idx = idx
        latest_assistant_tokens = 0
        start = last_user_idx + 1
        for msg_stat in reversed(details[start:]):
            if getattr(msg_stat, "role", "") == "assistant":
                latest_assistant_tokens = int(
                    getattr(msg_stat, "total_tokens", 0) or 0,
                )
                break
        stats["latest_assistant_tokens"] = latest_assistant_tokens
        return stats
    except Exception:
        logger.debug("Failed to snapshot context usage", exc_info=True)
        return None


async def resolve_turn_usage(
    *,
    session_id: str,
    agent_id: str,
    session: Any,
    user_id: str,
    channel: str,
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, Any | None]:
    """Resolve turn/ctx from provider usage + full agent-state estimate."""
    turn = TokenRecordingModelWrapper.pop_usage_for_session(session_id)
    if session is None:
        return turn, None, None

    agent_state = await _load_agent_state(
        session=session,
        session_id=session_id,
        user_id=user_id,
        channel=channel,
    )
    if agent_state is None:
        return turn, None, None

    context_size = int((turn or {}).get("context_size", 0) or 0)
    stats = await snapshot_context_usage_for_state(
        agent_state,
        agent_id,
        preferred_max_input_length=context_size,
    )
    if not stats:
        return (
            add_session_cache_usage(
                turn,
                getattr(agent_state, "context", None),
            ),
            None,
            agent_state,
        )

    ctx = {
        "estimated_tokens": stats["estimated_tokens"],
        "max_input_length": stats["max_input_length"],
        "context_usage_ratio": stats["context_usage_ratio"],
    }
    if turn is None:
        turn = _turn_from_stats(stats)
    else:
        turn = reconcile_turn_completion_from_stats(turn, stats)
    turn = add_session_cache_usage(
        turn,
        getattr(agent_state, "context", None),
    )
    return turn, ctx, agent_state


def find_turn_closing_assistant_in_context(messages: Any) -> Any | None:
    """Last assistant message after the latest user message."""
    if not messages:
        return None
    for msg in reversed(messages):
        role = getattr(msg, "role", None)
        if role == "user":
            break
        if role == "assistant":
            return msg
    return None


def _write_turn_usage_meta(
    msg: Any,
    turn: dict[str, Any] | None,
    ctx: dict[str, Any] | None,
) -> bool:
    """Write usage meta onto an assistant message."""
    if msg is None or (turn is None and ctx is None):
        return False
    meta = getattr(msg, "metadata", None)
    if not isinstance(meta, dict):
        meta = {}
        msg.metadata = meta
    meta[TURN_USAGE_META_KEY] = {
        "usage": turn,
        "context_usage": ctx,
    }
    return True


async def _load_agent_state(
    *,
    session: Any,
    session_id: str,
    user_id: str,
    channel: str,
) -> Any | None:
    """Load ``AgentState`` from session store."""
    try:
        state = await session.get_session_state_dict(
            session_id=session_id,
            user_id=user_id,
            channel=channel,
            allow_not_exist=True,
        )
    except Exception:
        logger.debug("get_session_state_dict skipped", exc_info=True)
        return None
    if not state:
        return None
    agent_raw = state.get("agent", {})
    state_raw = agent_raw.get("state")
    if not isinstance(state_raw, dict):
        return None
    try:
        from agentscope.state import AgentState

        return AgentState.model_validate(state_raw)
    except Exception:
        logger.debug("AgentState parse skipped", exc_info=True)
        return None


async def persist_turn_usage(
    *,
    session: Any,
    session_id: str,
    user_id: str,
    channel: str,
    turn: dict[str, Any] | None,
    ctx: dict[str, Any] | None,
    agent_state: Any | None = None,
) -> None:
    """Attach turn/ctx meta to the closing assistant."""
    if turn is None and ctx is None:
        return
    if agent_state is None:
        agent_state = await _load_agent_state(
            session=session,
            session_id=session_id,
            user_id=user_id,
            channel=channel,
        )
    if agent_state is None:
        return
    try:
        msg = find_turn_closing_assistant_in_context(
            getattr(agent_state, "context", None),
        )
        if _write_turn_usage_meta(msg, turn, ctx):
            await session.update_session_state(
                session_id=session_id,
                key="agent.state",
                value=agent_state.model_dump(mode="json"),
                user_id=user_id,
                channel=channel,
                create_if_not_exist=False,
            )
    except Exception:
        logger.warning(
            "update_session_state for turn usage skipped",
            exc_info=True,
        )


def collect_turn_reasoning_msg_ids(
    messages: Any,
) -> list[tuple[str, int]]:
    """(agent msg id, occurrence index) for each thinking block this turn.

    One entry per thinking *block*, in order. A single assistant Msg may
    hold several thinking blocks (multi-step ReAct turns merge into one
    Msg); the occurrence index disambiguates them so every block keeps its
    own precise duration key (``reasoning:<msg_id>``, then ``#1``, ``#2``).
    """
    if not messages:
        return []
    msgs = list(messages)
    # The turn starts at the last REAL user message. Runtime-injected
    # user-role stubs (loop gates, stop handlers, rubric evaluation,
    # visual/scroll placeholders) must not count as turn boundaries —
    # otherwise the positional mapping below shifts and durations land
    # on the wrong thinking blocks (same filtering the history renderer
    # applies to synthetic user messages).
    last_user_idx = -1
    for idx, msg in enumerate(msgs):
        if (
            getattr(msg, "role", None) == "user"
            and not _is_synthetic_user_message(msg)
        ):
            last_user_idx = idx
    entries: list[tuple[str, int]] = []
    seen: dict[str, int] = {}
    for msg in msgs[last_user_idx + 1 :]:
        if getattr(msg, "role", None) != "assistant":
            continue
        content = getattr(msg, "content", None)
        if isinstance(content, str) or not content:
            continue
        msg_id = str(getattr(msg, "id", "") or "")
        for block in content:
            # Blocks are plain dicts in raw JSON but typed block models
            # (e.g. ThinkingBlock) after AgentState.model_validate.
            if isinstance(block, dict):
                btype = block.get("type")
            else:
                btype = getattr(block, "type", None)
            if hasattr(btype, "value"):
                btype = btype.value
            if btype == "thinking" and msg_id:
                occurrence = seen.get(msg_id, 0)
                seen[msg_id] = occurrence + 1
                entries.append((msg_id, occurrence))
    return entries


async def persist_block_durations(
    *,
    session: Any,
    session_id: str,
    user_id: str,
    channel: str,
    tools: dict[str, int],
    reasoning: list[tuple[str, int]],
    turn_duration_ms: int | None = None,
    agent_state: Any | None = None,
) -> None:
    """Persist per-block durations onto the closing assistant message.

    Tool durations are keyed by ``tool_call_id`` (stable in history via
    ``content.data.call_id``). Reasoning durations are remapped from the
    live envelope key onto ``reasoning:<agentscope_msg_id>`` positionally,
    matching ``metadata.original_id`` of history REASONING messages.
    Per-block ``#n`` keys keep each thinking block's own duration, and the
    base ``reasoning:<msg_id>`` key holds the SUM of all thinking blocks
    of that Msg — history rendering merges consecutive thinking blocks
    into one REASONING message, so the base key (the only one readers
    can match) carries that message's total reasoning time.
    When provided, the whole-turn wall-clock duration is written as
    ``qwenpaw_turn_duration`` (int ms) on the same metadata dict.
    """
    if not tools and not reasoning:
        return
    if session is None:
        return
    if agent_state is None:
        agent_state = await _load_agent_state(
            session=session,
            session_id=session_id,
            user_id=user_id,
            channel=channel,
        )
    if agent_state is None:
        return
    try:
        context = getattr(agent_state, "context", None)
        meta_map: dict[str, int] = {str(k): int(v) for k, v in tools.items()}
        if reasoning:
            entries = collect_turn_reasoning_msg_ids(context)
            reasoning_totals: dict[str, int] = {}
            for idx, (_key, ms) in enumerate(reasoning):
                if idx < len(entries):
                    msg_id, occurrence = entries[idx]
                    meta_map[make_reasoning_key(msg_id, occurrence)] = int(ms)
                    reasoning_totals[msg_id] = (
                        reasoning_totals.get(msg_id, 0) + int(ms)
                    )
            # Overwrite the base key with the per-Msg total: history
            # rendering merges consecutive thinking blocks into one
            # REASONING message, so readers can only ever match the base
            # key. Single-block messages are unaffected (sum == value).
            for msg_id, total_ms in reasoning_totals.items():
                meta_map[make_reasoning_key(msg_id)] = total_ms
        if not meta_map:
            return
        msg = find_turn_closing_assistant_in_context(context)
        if msg is None:
            return
        meta = getattr(msg, "metadata", None)
        if not isinstance(meta, dict):
            meta = {}
            msg.metadata = meta
        meta[BLOCK_DURATIONS_META_KEY] = meta_map
        if turn_duration_ms is not None:
            meta[TURN_DURATION_META_KEY] = int(turn_duration_ms)
        await session.update_session_state(
            session_id=session_id,
            key="agent.state",
            value=agent_state.model_dump(mode="json"),
            user_id=user_id,
            channel=channel,
            create_if_not_exist=False,
        )
    except Exception:
        logger.warning(
            "update_session_state for block durations skipped",
            exc_info=True,
        )
