# -*- coding: utf-8 -*-
"""Tests for one-off share maintenance helpers."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from services.share import controller as controller_module
from services.share.controller import controller
from services.share.maintenance import (
    delete_expired_shares,
    delete_stale_failed_shares,
    mark_stale_uploading_as_failed,
)
from services.share.models import ShareShare
from services.share.schemas import CreateShareRequest, FileMeta
from sqlalchemy import select


@pytest.fixture(autouse=True)
def _patch_storage(monkeypatch, local_storage):
    """Point controller's module-level storage at the temp storage."""
    monkeypatch.setattr("services.share.controller.storage", local_storage)


def _create_uploading(db_session) -> ShareShare:
    controller.create_share(
        CreateShareRequest(
            messages=[{"role": "user", "content": "hi"}],
            files=[],
        ),
        db_session,
    )
    share = db_session.execute(select(ShareShare)).scalars().first()
    assert share is not None
    return share


def _create_active(db_session, chat_id, expires_at, files=None) -> ShareShare:
    """Create a finalized (active) share with a controlled expires_at."""
    resp = controller.create_share(
        CreateShareRequest(
            chat_meta={"chat_id": chat_id},
            messages=[{"role": "user", "content": "hi"}],
            files=files or [],
        ),
        db_session,
    )
    for f in files or []:
        controller_module.storage.put_object(
            f"shares/{resp.share_token}/{f.file_hash}/{f.original_name}",
            b"x",
            f.content_type,
        )
    controller.finalize_share(resp.share_token, db_session)
    share = db_session.execute(
        select(ShareShare).where(ShareShare.share_token == resp.share_token)
    ).scalars().one()
    share.expires_at = expires_at
    db_session.commit()
    return share


def test_marks_old_uploading_share_as_failed(db_session):
    share = _create_uploading(db_session)
    share.updated_at = datetime.now(timezone.utc) - timedelta(hours=48)
    db_session.commit()

    count = mark_stale_uploading_as_failed(db_session, older_than_hours=24)

    assert count == 1
    db_session.refresh(share)
    assert share.status == "failed"
    assert share.error_message


def test_keeps_recent_uploading_share(db_session):
    share = _create_uploading(db_session)
    share.updated_at = datetime.now(timezone.utc)
    db_session.commit()

    count = mark_stale_uploading_as_failed(db_session, older_than_hours=24)

    assert count == 0
    db_session.refresh(share)
    assert share.status == "uploading"


# ---------------------------------------------------------------------------
# F2 (2026-11-17): physical cleanup of expired / stale failed shares
# ---------------------------------------------------------------------------


def test_delete_expired_keeps_unexpired_and_permanent(db_session):
    now = datetime.now(timezone.utc)
    expired = _create_active(db_session, "c-exp", now - timedelta(seconds=1))
    boundary = _create_active(
        db_session, "c-bound", now + timedelta(seconds=1)
    )
    permanent = _create_active(db_session, "c-perm", None)

    deleted, failed = delete_expired_shares(db_session, older_than_days=0)

    assert deleted == 1
    assert failed == []
    remaining = {
        s.share_token for s in db_session.execute(select(ShareShare)).scalars()
    }
    assert expired.share_token not in remaining
    assert boundary.share_token in remaining
    assert permanent.share_token in remaining


def test_delete_expired_keeps_shared_file_of_active_share(db_session):
    now = datetime.now(timezone.utc)
    f = FileMeta(
        file_hash="h" * 64,
        original_name="a.txt",
        content_type="text/plain",
        file_size=1,
    )
    expired = _create_active(
        db_session, "c1", now - timedelta(days=1), files=[f]
    )
    active = _create_active(
        db_session, "c2", now + timedelta(days=1), files=[f]
    )
    # 文件级去重：两个分享的同 hash 文件指向同一 storage_key
    key = f"shares/{expired.share_token}/{'h' * 64}/a.txt"
    assert controller_module.storage.object_exists(key)

    deleted, failed = delete_expired_shares(db_session, older_than_days=0)

    assert deleted == 1
    assert failed == []
    # 活跃分享仍引用该 hash → 物理文件必须保留且可下载
    assert controller_module.storage.object_exists(key)
    dl = controller.download_file(active.share_token, "h" * 64, db_session)
    assert dl.presigned_url


def test_delete_expired_is_idempotent(db_session):
    now = datetime.now(timezone.utc)
    _create_active(db_session, "c1", now - timedelta(days=1))

    first = delete_expired_shares(db_session, older_than_days=0)
    second = delete_expired_shares(db_session, older_than_days=0)

    assert first == (1, [])
    assert second == (0, [])


def test_delete_expired_respects_batch_size(db_session):
    now = datetime.now(timezone.utc)
    for i in range(3):
        _create_active(db_session, f"c{i}", now - timedelta(days=1))

    deleted, failed = delete_expired_shares(
        db_session, older_than_days=0, batch_size=2
    )

    assert deleted == 2
    assert failed == []
    assert len(db_session.execute(select(ShareShare)).scalars().all()) == 1


def test_delete_stale_failed_shares(db_session):
    now = datetime.now(timezone.utc)
    old_failed = _create_uploading(db_session)
    old_failed.status = "failed"
    old_failed.updated_at = now - timedelta(days=40)
    old_uploading = _create_active(db_session, "c-up", None)
    old_uploading.status = "uploading"
    old_uploading.updated_at = now - timedelta(days=40)
    recent_failed = _create_active(db_session, "c-recent", None)
    recent_failed.status = "failed"
    recent_failed.updated_at = now - timedelta(days=1)
    db_session.commit()

    deleted, failed = delete_stale_failed_shares(
        db_session, older_than_days=30
    )

    assert deleted == 2
    assert failed == []
    remaining = {
        s.share_token for s in db_session.execute(select(ShareShare)).scalars()
    }
    assert old_failed.share_token not in remaining
    assert old_uploading.share_token not in remaining
    assert recent_failed.share_token in remaining
