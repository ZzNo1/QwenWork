# -*- coding: utf-8 -*-
"""A failed share must be persisted as FAILED without a usable URL."""
from __future__ import annotations

from types import SimpleNamespace

import pytest

from qwenpaw.app.share.controller import ShareController
from qwenpaw.app.share.errors import ShareFinalizeError
from qwenpaw.app.share.schemas import CreateShareRequest, ShareStatus


@pytest.mark.asyncio
async def test_failed_share_record_has_no_url(tmp_path):
    controller = ShareController(
        chat_manager=None,  # type: ignore[arg-type]
        session=None,  # type: ignore[arg-type]
        agent_working_dir=str(tmp_path),
        agent_id="test-agent",
    )
    req = CreateShareRequest(
        chat_id="chat-1",
        message_ids=["m1"],
        include_file_paths=["/tmp/a.txt"],
    )
    chat = SimpleNamespace(session_id="session-1")
    exc = ShareFinalizeError(
        "tok123456789",
        "failed",
        ["h" * 64],
        message_count=2,
        file_count=1,
    )

    await controller._record_failed_share(req, chat, exc)  # noqa: SLF001

    records = await controller._repo.list_all()  # noqa: SLF001
    assert len(records) == 1
    record = records[0]
    assert record.status == ShareStatus.FAILED
    assert record.share_url is None
    assert record.share_token == "tok123456789"
    assert record.message_ids == ["m1"]
    assert record.include_file_paths == ["/tmp/a.txt"]
    assert record.error_message
