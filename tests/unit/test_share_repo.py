# -*- coding: utf-8 -*-
"""ShareRecordRepo persistence + concurrency tests (B1)."""
from __future__ import annotations

import asyncio

import pytest

from qwenpaw.app.share.repo import ShareRecordRepo
from qwenpaw.app.share.schemas import LocalShareRecord, ShareStatus


def _record(i: int) -> LocalShareRecord:
    return LocalShareRecord(
        record_id=f"rec-{i}",
        chat_id="chat-1",
        session_id="session-1",
    )


@pytest.mark.asyncio
async def test_concurrent_inserts_do_not_lose_records(tmp_path):
    repo_a = ShareRecordRepo(tmp_path / "shares")
    repo_b = ShareRecordRepo(tmp_path / "shares")

    await asyncio.gather(
        *(repo_a.insert(_record(i)) for i in range(10)),
        *(repo_b.insert(_record(i)) for i in range(10, 20)),
    )

    records = await repo_a.list_all()
    assert {r.record_id for r in records} == {f"rec-{i}" for i in range(20)}


@pytest.mark.asyncio
async def test_update_and_delete_persist(tmp_path):
    repo = ShareRecordRepo(tmp_path / "shares")
    rec = _record(0)
    await repo.insert(rec)

    rec.status = ShareStatus.ACTIVE
    rec.share_url = "https://share.example.com/s/tok"
    assert await repo.update(rec) is True

    loaded = await repo.find_by_id(rec.record_id)
    assert loaded is not None
    assert loaded.share_url == rec.share_url

    assert await repo.delete(rec.record_id) is True
    assert await repo.find_by_id(rec.record_id) is None
