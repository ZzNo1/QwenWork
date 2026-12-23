# -*- coding: utf-8 -*-
"""F3 (2026-11-17): POST /api/v1/share/admin/cleanup-expired tests.

Covers auth, expired-only scope, audit trail, idempotency and the
``older_than_days`` window.  Driven through the full app via the
``share_app_client`` fixture (isolated temp DB + storage).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from services.share.models import ShareAuditLog, ShareShare

BEARER = {"Authorization": "Bearer dev-test-key"}
CLEANUP_URL = "/api/v1/share/admin/cleanup-expired"


def _mk_active(c, chat_id: str) -> str:
    r = c.post(
        "/api/v1/share/shares",
        json={
            "title": "t",
            "chat_meta": {"chat_id": chat_id},
            "messages": [{"role": "user", "content": "x"}],
            "files": [],
        },
        headers=BEARER,
    )
    assert r.status_code == 201, r.text
    tok = r.json()["share_token"]
    r = c.post(f"/api/v1/share/shares/{tok}/finalize", headers=BEARER)
    assert r.status_code == 200, r.text
    return tok


def _set_expires_at(factory, token: str, expires_at) -> None:
    with factory() as s:
        share = s.execute(
            select(ShareShare).where(ShareShare.share_token == token)
        ).scalars().one()
        share.expires_at = expires_at
        s.commit()


def _tokens(factory) -> set[str]:
    with factory() as s:
        return {
            t for t in s.execute(select(ShareShare.share_token)).scalars()
        }


class TestCleanupExpired:
    def test_requires_bearer(self, share_app_client):
        r = share_app_client.client.post(CLEANUP_URL, json={})
        assert r.status_code == 401

    def test_deletes_expired_and_audits(self, share_app_client):
        c = share_app_client.client
        factory = share_app_client.session_factory
        now = datetime.now(timezone.utc)
        exp1 = _mk_active(c, "c1")
        exp2 = _mk_active(c, "c2")
        live = _mk_active(c, "c3")
        _set_expires_at(factory, exp1, now - timedelta(days=1))
        _set_expires_at(factory, exp2, now - timedelta(days=2))
        _set_expires_at(factory, live, now + timedelta(days=1))

        # 无请求体（body=None → older_than_days=0）也必须可用
        r = c.post(CLEANUP_URL, headers=BEARER)
        assert r.status_code == 200, r.text
        assert r.json() == {"deleted": 2, "failed": 0, "scanned": 2}
        assert _tokens(factory) == {live}

        with factory() as s:
            row = s.execute(
                select(ShareAuditLog).where(
                    ShareAuditLog.event_type == "share.cleanup"
                )
            ).scalars().first()
            assert row is not None
            assert row.event_metadata["deleted"] == 2
            assert row.event_metadata["older_than_days"] == 0
            deletes = s.execute(
                select(ShareAuditLog).where(
                    ShareAuditLog.event_type == "share.delete"
                )
            ).scalars().all()
            assert len(deletes) == 2

    def test_idempotent(self, share_app_client):
        c = share_app_client.client
        factory = share_app_client.session_factory
        tok = _mk_active(c, "c1")
        _set_expires_at(
            factory, tok, datetime.now(timezone.utc) - timedelta(days=1)
        )
        first = c.post(CLEANUP_URL, json={}, headers=BEARER)
        assert first.json()["deleted"] == 1
        second = c.post(CLEANUP_URL, json={}, headers=BEARER)
        assert second.status_code == 200
        assert second.json() == {"deleted": 0, "failed": 0, "scanned": 0}

    def test_rejects_undeclared_or_invalid_fields(self, share_app_client):
        c = share_app_client.client
        # scope 锁死 expired-only：试图传 status 选择器 → 422
        r = c.post(
            CLEANUP_URL,
            json={"older_than_days": 0, "status": "active"},
            headers=BEARER,
        )
        assert r.status_code == 422
        r = c.post(
            CLEANUP_URL, json={"older_than_days": -1}, headers=BEARER
        )
        assert r.status_code == 422

    def test_older_than_days_window(self, share_app_client):
        c = share_app_client.client
        factory = share_app_client.session_factory
        tok = _mk_active(c, "c1")
        _set_expires_at(
            factory, tok, datetime.now(timezone.utc) - timedelta(days=10)
        )
        # 过期 10 天 < 30 天窗口 → 不删
        r = c.post(
            CLEANUP_URL, json={"older_than_days": 30}, headers=BEARER
        )
        assert r.status_code == 200
        assert r.json()["deleted"] == 0
        assert _tokens(factory) == {tok}
        # 窗口放开到 0 → 删除
        r = c.post(CLEANUP_URL, json={"older_than_days": 0}, headers=BEARER)
        assert r.json()["deleted"] == 1
        assert _tokens(factory) == set()
