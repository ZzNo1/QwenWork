# -*- coding: utf-8 -*-
"""Unit tests for per-turn block-level duration tracking.

Covers:
- ``token_usage/block_durations.py`` staging lifecycle.
- ``ToolCoordinator`` precise duration recording on completion.
- ``BlockDurationTracker`` reasoning timing + ``block_duration`` SSE.
- Turn-commit persistence mapping (history accuracy).
"""
# pylint: disable=redefined-outer-name,protected-access

from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass, field
from types import SimpleNamespace
from typing import Any, AsyncGenerator
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from agentscope.message import TextBlock
from agentscope.tool import ToolResponse

from qwenpaw.token_usage import block_durations as bd
from qwenpaw.token_usage.turn_usage import (
    collect_turn_reasoning_msg_ids,
    persist_block_durations,
)
from qwenpaw.app.channels.base import BaseChannel, BlockDurationTracker
from qwenpaw.tool_calls import ToolCoordinator


@pytest.fixture(autouse=True)
def _clean_staging():
    bd._staged.clear()
    yield
    bd._staged.clear()


# =============================================================================
# Staging module lifecycle
# =============================================================================


def test_record_and_pop_tool_durations():
    bd.record_tool_duration("s1", "call-1", 1200)
    bd.record_tool_duration("s1", "call-2", 300)
    tools, reasoning = bd.pop_block_durations("s1")
    assert tools == {"call-1": 1200, "call-2": 300}
    assert reasoning == []
    # pop removes the entry
    assert bd.pop_block_durations("s1") == ({}, [])


def test_reasoning_durations_keep_arrival_order():
    bd.record_reasoning_duration("s1", "msg-a", 100)
    bd.record_reasoning_duration("s1", "msg-b", 200)
    bd.record_reasoning_duration("s1", "msg-c", 300)
    _tools, reasoning = bd.pop_block_durations("s1")
    assert reasoning == [("msg-a", 100), ("msg-b", 200), ("msg-c", 300)]


def test_sessions_are_isolated():
    bd.record_tool_duration("s1", "call-1", 10)
    bd.record_tool_duration("s2", "call-2", 20)
    tools1, _ = bd.pop_block_durations("s1")
    tools2, _ = bd.pop_block_durations("s2")
    assert tools1 == {"call-1": 10}
    assert tools2 == {"call-2": 20}


def test_peek_does_not_remove():
    bd.record_tool_duration("s1", "call-1", 42)
    assert bd.peek_tool_duration("s1", "call-1") == 42
    assert bd.peek_tool_duration("s1", "call-1") == 42
    assert bd.peek_tool_duration("s1", "missing") is None


def test_clear_drops_staged_entries():
    bd.record_tool_duration("s1", "call-1", 10)
    bd.record_reasoning_duration("s1", "msg-a", 20)
    bd.clear_block_durations("s1")
    assert bd.pop_block_durations("s1") == ({}, [])


def test_invalid_inputs_are_ignored():
    bd.record_tool_duration("", "call-1", 10)
    bd.record_tool_duration("s1", "", 10)
    bd.record_tool_duration("s1", "call-1", -5)
    bd.record_reasoning_duration("s1", "", 10)
    assert bd.pop_block_durations("s1") == ({}, [])


def test_clear_session_turn_usage_also_clears_block_durations():
    bd.record_tool_duration("s1", "call-1", 10)
    BaseChannel._clear_session_turn_usage("s1")
    assert bd.pop_block_durations("s1") == ({}, [])


# =============================================================================
# ToolCoordinator precise duration
# =============================================================================


@dataclass
class _ToolCall:
    id: str = "call-1"
    name: str = "test_tool"
    input: dict[str, Any] = field(default_factory=dict)


@pytest.mark.asyncio
async def test_coordinator_records_tool_duration_on_completion():
    coordinator = ToolCoordinator()
    tool_call = _ToolCall(id="call-dur", name="fast_tool")

    async def next_handler(tool_call: _ToolCall) -> AsyncGenerator[Any, None]:
        await asyncio.sleep(0.02)
        yield ToolResponse(
            content=[TextBlock(type="text", text="ok")],
            id=tool_call.id,
        )

    events = []
    async for item in coordinator.execute(
        tool_call=tool_call,
        next_handler=next_handler,
        session_id="session-dur",
        agent_id="agent-1",
        root_session_id="root-1",
    ):
        events.append(item)

    assert isinstance(events[-1], ToolResponse)
    tools, _ = bd.pop_block_durations("session-dur")
    assert "call-dur" in tools
    assert tools["call-dur"] >= 20  # slept 20ms


# =============================================================================
# BlockDurationTracker: reasoning timing + SSE emission
# =============================================================================


def _msg_event(
    msg_id: str,
    msg_type: str,
    status: str,
    content: list | None = None,
) -> SimpleNamespace:
    return SimpleNamespace(
        object="message",
        id=msg_id,
        type=msg_type,
        status=status,
        content=content or [],
    )


def _parse_sse(sse: str) -> dict:
    assert sse.startswith("data: ") and sse.endswith("\n\n")
    return json.loads(sse[len("data: ") : -2])


def test_tracker_reasoning_duration_spans_first_delta_to_completed():
    with patch(
        "qwenpaw.app.channels.base.time.monotonic",
        side_effect=[100.0, 101.234],
    ):
        # 100.0 = first reasoning delta, 101.234 = completed
        tracker = BlockDurationTracker("s1")
        assert tracker.feed(_msg_event("r1", "reasoning", "in_progress")) == []
        sses = tracker.feed(_msg_event("r1", "reasoning", "completed"))

    assert len(sses) == 1
    payload = _parse_sse(sses[0])
    assert payload == {
        "type": "block_duration",
        "session_id": "s1",
        "key": "r1",
        "duration_ms": 1234,
    }
    _tools, reasoning = bd.pop_block_durations("s1")
    assert reasoning == [("r1", 1234)]


def test_tracker_contiguous_blocks_and_message_boundary():
    """Durations are contiguous; formal messages advance the boundary."""
    with patch(
        "qwenpaw.app.channels.base.time.monotonic",
        side_effect=[100.0, 102.0, 105.0, 108.5],
    ):
        tracker = BlockDurationTracker("s1")
        # First activity delta arms the clock.
        assert tracker.feed(_msg_event("r1", "reasoning", "in_progress")) == []
        sses_r1 = tracker.feed(_msg_event("r1", "reasoning", "completed"))
        # A completed formal answer advances the boundary without recording.
        assert tracker.feed(_msg_event("m1", "message", "completed")) == []
        sses_r2 = tracker.feed(_msg_event("r2", "reasoning", "completed"))

    assert _parse_sse(sses_r1[0])["duration_ms"] == 2000
    # r2 covers 105.0 -> 108.5 only (message generation excluded).
    assert _parse_sse(sses_r2[0])["duration_ms"] == 3500
    _tools, reasoning = bd.pop_block_durations("s1")
    assert reasoning == [("r1", 2000), ("r2", 3500)]


def test_tracker_tool_duration_overrides_staging_with_contiguous_slice():
    bd.record_tool_duration("s1", "call-9", 500)  # execution-only staging
    with patch(
        "qwenpaw.app.channels.base.time.monotonic",
        side_effect=[100.0, 100.6],
    ):
        tracker = BlockDurationTracker("s1")
        # First tool delta arms the clock.
        assert tracker.feed(_msg_event("c1", "plugin_call", "in_progress")) == []
        content = [SimpleNamespace(data={"call_id": "call-9"})]
        sses = tracker.feed(
            _msg_event("m1", "plugin_call_output", "completed", content),
        )
    assert len(sses) == 1
    payload = _parse_sse(sses[0])
    assert payload["key"] == "call-9"
    # Contiguous slice (decision latency + execution) replaces staging.
    assert payload["duration_ms"] == 600
    assert bd.peek_tool_duration("s1", "call-9") == 600


def test_tracker_tool_duration_without_coordinator_staging():
    with patch(
        "qwenpaw.app.channels.base.time.monotonic",
        side_effect=[100.0, 100.25],
    ):
        tracker = BlockDurationTracker("s1")
        assert tracker.feed(_msg_event("c1", "plugin_call", "in_progress")) == []
        content = [SimpleNamespace(data={"call_id": "unknown"})]
        sses = tracker.feed(
            _msg_event("m1", "plugin_call_output", "completed", content),
        )
    assert len(sses) == 1
    assert _parse_sse(sses[0])["duration_ms"] == 250


def test_tracker_excludes_first_token_latency_before_first_delta():
    """The clock starts at the first activity delta, not turn start.

    The loading wait between turn start and the first think/tool delta is
    intentionally excluded so the completed elapsed time matches the live
    mount-time clock the frontend shows.
    """
    with patch(
        "qwenpaw.app.channels.base.time.monotonic",
        side_effect=[110.0, 112.0],
    ):
        tracker = BlockDurationTracker("s1")
        # Construction no longer consumes a monotonic tick; the first value
        # here is the first reasoning delta (110.0), not turn start.
        assert tracker.feed(_msg_event("r1", "reasoning", "in_progress")) == []
        sses = tracker.feed(_msg_event("r1", "reasoning", "completed"))
    assert _parse_sse(sses[0])["duration_ms"] == 2000


def test_tracker_ignores_non_message_events_and_other_types():
    tracker = BlockDurationTracker("s1")
    assert tracker.feed(SimpleNamespace(object="content")) == []
    assert (
        tracker.feed(_msg_event("m1", "message", "completed")) == []
    )
    assert (
        tracker.feed(_msg_event("r1", "reasoning", "failed")) == []
    )


def test_tracker_no_session_id_is_noop():
    tracker = BlockDurationTracker("")
    sses = tracker.feed(_msg_event("r1", "reasoning", "in_progress"))
    assert sses == []


# =============================================================================
# History-accurate persistence
# =============================================================================


def _thinking_msg(msg_id: str, thinking_count: int = 1) -> SimpleNamespace:
    return SimpleNamespace(
        id=msg_id,
        role="assistant",
        content=[
            {"type": "thinking", "thinking": f"t{i}"}
            for i in range(thinking_count)
        ],
        metadata=None,
    )


def test_collect_turn_reasoning_msg_ids_only_current_turn():
    context = [
        SimpleNamespace(id="old-1", role="assistant", content=[
            {"type": "thinking", "thinking": "old"},
        ]),
        SimpleNamespace(id="u1", role="user", content="hi"),
        _thinking_msg("a1"),
        _thinking_msg("a2", thinking_count=2),
        SimpleNamespace(id="a3", role="assistant", content="final"),
    ]
    assert collect_turn_reasoning_msg_ids(context) == [
        ("a1", 0),
        ("a2", 0),
        ("a2", 1),
    ]
    assert collect_turn_reasoning_msg_ids([]) == []


def test_collect_turn_reasoning_msg_ids_supports_typed_blocks():
    """AgentState.model_validate yields typed block objects, not dicts."""

    class _ThinkingBlock:
        type = "thinking"

    context = [
        SimpleNamespace(id="u1", role="user", content="hi"),
        SimpleNamespace(
            id="a1",
            role="assistant",
            content=[_ThinkingBlock(), _ThinkingBlock()],
        ),
    ]
    assert collect_turn_reasoning_msg_ids(context) == [
        ("a1", 0),
        ("a1", 1),
    ]


@pytest.mark.asyncio
async def test_persist_block_durations_writes_metadata():
    closing = SimpleNamespace(
        id="a2",
        role="assistant",
        content="final answer",
        metadata=None,
    )
    context = [
        SimpleNamespace(id="u1", role="user", content="hi"),
        _thinking_msg("a1"),
        closing,
    ]
    agent_state = MagicMock()
    agent_state.context = context
    agent_state.model_dump.return_value = {"agent": {}}
    session = SimpleNamespace(update_session_state=AsyncMock())

    await persist_block_durations(
        session=session,
        session_id="s1",
        user_id="user-1",
        channel="console",
        tools={"call-1": 800},
        reasoning=[("live-msg-id", 321)],
        agent_state=agent_state,
    )

    assert closing.metadata[bd.BLOCK_DURATIONS_META_KEY] == {
        "call-1": 800,
        "reasoning:a1": 321,
    }
    session.update_session_state.assert_awaited_once()
    kwargs = session.update_session_state.await_args.kwargs
    assert kwargs["key"] == "agent.state"
    assert kwargs["session_id"] == "s1"


@pytest.mark.asyncio
async def test_persist_disambiguates_shared_msg_ids_with_suffix():
    """Two thinking blocks inside ONE assistant Msg keep distinct keys."""
    closing = SimpleNamespace(
        id="a1", role="assistant", content="done", metadata={},
    )
    context = [
        SimpleNamespace(id="u1", role="user", content="q"),
        _thinking_msg("a1", thinking_count=2),
        closing,
    ]
    agent_state = MagicMock()
    agent_state.context = context
    agent_state.model_dump.return_value = {}
    session = SimpleNamespace(update_session_state=AsyncMock())

    await persist_block_durations(
        session=session,
        session_id="s1",
        user_id="u",
        channel="console",
        tools={},
        reasoning=[("env-1", 1000), ("env-2", 2000)],
        agent_state=agent_state,
    )

    assert closing.metadata[bd.BLOCK_DURATIONS_META_KEY] == {
        "reasoning:a1": 1000,
        "reasoning:a1#1": 2000,
    }


@pytest.mark.asyncio
async def test_persist_block_durations_skips_without_targets():
    session = SimpleNamespace(update_session_state=AsyncMock())
    # Nothing staged -> no-op.
    await persist_block_durations(
        session=session,
        session_id="s1",
        user_id="u",
        channel="console",
        tools={},
        reasoning=[],
    )
    # No assistant context -> no write.
    agent_state = MagicMock()
    agent_state.context = []
    await persist_block_durations(
        session=session,
        session_id="s1",
        user_id="u",
        channel="console",
        tools={"call-1": 100},
        reasoning=[],
        agent_state=agent_state,
    )
    session.update_session_state.assert_not_awaited()


@pytest.mark.asyncio
async def test_persist_maps_reasoning_positionally_mixed_turn():
    """Multi-reasoning + multi-tool turn keeps precise per-block mapping."""
    closing = SimpleNamespace(
        id="a3", role="assistant", content="done", metadata={},
    )
    context = [
        SimpleNamespace(id="u1", role="user", content="q"),
        _thinking_msg("a1"),
        _thinking_msg("a2"),
        closing,
    ]
    agent_state = MagicMock()
    agent_state.context = context
    agent_state.model_dump.return_value = {}
    session = SimpleNamespace(update_session_state=AsyncMock())

    await persist_block_durations(
        session=session,
        session_id="s1",
        user_id="u",
        channel="console",
        tools={"call-a": 111, "call-b": 222},
        reasoning=[("env-1", 1000), ("env-2", 2000)],
        agent_state=agent_state,
    )

    assert closing.metadata[bd.BLOCK_DURATIONS_META_KEY] == {
        "call-a": 111,
        "call-b": 222,
        "reasoning:a1": 1000,
        "reasoning:a2": 2000,
    }
