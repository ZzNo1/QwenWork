# -*- coding: utf-8 -*-
"""P0 compaction safeguards: model-only filtering + detection."""
from __future__ import annotations

from types import SimpleNamespace

import pytest
from agentscope.message import Msg, TextBlock
from agentscope.state import AgentState

from qwenpaw.app.share.controller import ShareController
from qwenpaw.app.share.sanitize import sanitize_messages
from qwenpaw.app.share.schemas import CreateShareRequest
from qwenpaw.app.share.uploader import UploadResult
from qwenpaw.constant import (
    QWENPAW_MESSAGE_TAG_KEY,
    SCROLL_MEMORY_MESSAGE_TAG,
)


def _msg(name: str, role: str, text: str, **metadata) -> Msg:
    return Msg(
        name=name,
        role=role,
        content=[TextBlock(type="text", text=text)],
        metadata=metadata,
    )


def _state(*msgs: Msg, summary: str = "", scroll=None) -> dict:
    agent_state = AgentState(context=list(msgs), summary=summary)
    agent = {"state": agent_state.model_dump(mode="json")}
    if scroll is not None:
        agent["scroll"] = scroll
    return {"agent": agent}


def _placeholder() -> Msg:
    return _msg(
        "memory",
        "user",
        "<system-info>[context compressed] earlier summary</system-info>",
        **{QWENPAW_MESSAGE_TAG_KEY: SCROLL_MEMORY_MESSAGE_TAG},
    )


def test_extract_messages_filters_scroll_placeholder():
    normal = _msg("user", "user", "hello")
    controller = ShareController(
        chat_manager=None,  # type: ignore[arg-type]
        session=None,  # type: ignore[arg-type]
        agent_working_dir=".",
        agent_id="default",
    )

    messages = controller._extract_messages(  # noqa: SLF001
        _state(_placeholder(), normal)
    )

    assert messages == [normal]


def test_sanitize_messages_drops_model_only_placeholder():
    sanitized, _, _ = sanitize_messages(
        [_placeholder(), _msg("user", "user", "hello")], ".", "default"
    )

    assert len(sanitized) == 1
    assert sanitized[0]["content"][0]["text"] == "hello"


@pytest.mark.parametrize(
    "state",
    [
        _state(_msg("user", "user", "hi"), summary="compressed summary"),
        _state(_placeholder()),
        _state(
            _msg("user", "user", "hi"),
            scroll={"continuation_summary": {"active_task": "x"}},
        ),
    ],
)
def test_is_compacted_detects_summary_placeholder_and_scroll(state):
    assert ShareController._is_compacted(state) is True


def test_is_compacted_false_for_plain_session():
    assert (
        ShareController._is_compacted(
            _state(_msg("user", "user", "hi"))
        )
        is False
    )


def test_compacted_old_round_error_is_explicit():
    with pytest.raises(ValueError, match="compacted"):
        ShareController._resolve_message_subset(
            [_msg("user", "user", "hi")],
            ["old-round-id"],
            "s1",
            compacted=True,
        )


@pytest.mark.asyncio
async def test_preview_files_exposes_compacted_flag():
    class ChatManager:
        async def get_chat(self, chat_id):
            return SimpleNamespace(
                id=chat_id,
                session_id="s1",
                user_id="default",
                channel="console",
            )

    class Session:
        async def get_session_state_dict(self, *args, **kwargs):
            return _state(
                _placeholder(),
                _msg("user", "user", "hi"),
                summary="compressed summary",
            )

    controller = ShareController(
        chat_manager=ChatManager(),  # type: ignore[arg-type]
        session=Session(),  # type: ignore[arg-type]
        agent_working_dir=".",
        agent_id="default",
    )

    resp = await controller.preview_files("c1")

    assert resp.compacted is True


@pytest.mark.asyncio
async def test_create_share_marks_compacted_and_warns_for_all(tmp_path):
    class ChatManager:
        async def get_chat(self, chat_id):
            return SimpleNamespace(
                id=chat_id,
                session_id="s1",
                user_id="default",
                channel="console",
                name="compacted chat",
            )

    class Session:
        async def get_session_state_dict(self, *args, **kwargs):
            return _state(
                _placeholder(),
                _msg("user", "user", "hi"),
                summary="compressed summary",
            )

    class Uploader:
        async def upload(self, *args, **kwargs):
            return UploadResult(
                share_token="tok123456789",
                share_url="https://share.example.com/s/tok123456789",
                message_count=1,
                file_count=0,
            )

    controller = ShareController(
        chat_manager=ChatManager(),  # type: ignore[arg-type]
        session=Session(),  # type: ignore[arg-type]
        agent_working_dir=str(tmp_path),
        agent_id="default",
    )
    controller._uploader = (  # type: ignore[assignment]  # noqa: SLF001
        Uploader()
    )

    resp = await controller.create_share(  # noqa: SLF001
        CreateShareRequest(chat_id="c1", message_ids=None)
    )

    assert resp.compacted is True
    assert any("压缩" in warning for warning in resp.warnings)
