# -*- coding: utf-8 -*-
"""SSR rendering tests (G4): /s/{token} 4-state rendering.

Covers active / pending / expired / not-found/deleted branches plus
the OG-tag and __SHARE_DATA__ injection.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from services.share.models import ShareShare

BEARER = {"Authorization": "Bearer dev-test-key"}


def _create_share(client, files=None) -> str:
    r = client.post(
        "/api/v1/share/shares",
        json={
            "title": "SSR 测试",
            "chat_meta": {"chat_name": "demo"},
            "messages": [{"role": "user", "content": "hello"}],
            "files": files or [],
        },
        headers=BEARER,
    )
    assert r.status_code == 201, r.text
    return r.json()["share_token"]


class TestActiveRender:
    def test_active_200_with_data(self, share_app_client):
        c = share_app_client.client
        token = _create_share(c)
        r = c.post(
            f"/api/v1/share/shares/{token}/finalize", headers=BEARER
        )
        assert r.status_code == 200, r.text

        r = c.get(f"/s/{token}")
        assert r.status_code == 200, r.text
        body = r.text
        # __SHARE_DATA__ injected
        assert 'id="__SHARE_DATA__"' in body
        assert "share_token" in body
        # OG tags
        assert 'property="og:title"' in body
        assert 'property="og:description"' in body
        assert 'property="og:url"' in body
        # fallback chrome (loading)
        assert "正在加载" in body

    def test_dark_theme_class(self, share_app_client):
        c = share_app_client.client
        r = c.post(
            "/api/v1/share/shares",
            json={"title": "dark", "messages": [], "theme": "dark"},
            headers=BEARER,
        )
        token = r.json()["share_token"]
        c.post(f"/api/v1/share/shares/{token}/finalize", headers=BEARER)
        resp = c.get(f"/s/{token}")
        assert 'class="dark-mode"' in resp.text


class TestPendingRender:
    def test_pending_503(self, share_app_client):
        c = share_app_client.client
        token = _create_share(c)  # not finalized → uploading
        r = c.get(f"/s/{token}")
        assert r.status_code == 503
        assert "正在上传中" in r.text


class TestFailedRender:
    def test_failed_200_notice(self, share_app_client):
        c = share_app_client.client
        token = _create_share(
            c,
            files=[
                {
                    "file_hash": "f" * 64,
                    "original_name": "missing.txt",
                    "content_type": "text/plain",
                    "file_size": 1,
                }
            ],
        )
        # finalize without uploading the file → failed (not uploading)
        r = c.post(
            f"/api/v1/share/shares/{token}/finalize", headers=BEARER
        )
        assert r.json()["status"] == "failed"

        resp = c.get(f"/s/{token}")
        assert resp.status_code == 200
        assert "分享创建失败" in resp.text


class TestExpiredRender:
    def test_expired_200_notice(self, share_app_client):
        ctx = share_app_client
        c = ctx.client
        token = _create_share(c)
        c.post(f"/api/v1/share/shares/{token}/finalize", headers=BEARER)

        # Set expires_at in the past via the shared session factory.
        with ctx.session_factory() as session:
            r = session.execute(
                select(ShareShare).where(ShareShare.share_token == token)
            )
            share = r.scalars().first()
            share.expires_at = datetime.now(timezone.utc) - timedelta(hours=1)
            session.commit()

        resp = c.get(f"/s/{token}")
        assert resp.status_code == 200
        assert "该分享已过期" in resp.text


class TestNotFoundRender:
    def test_unknown_token_404(self, share_app_client):
        c = share_app_client.client
        r = c.get("/s/notarealtoken")
        assert r.status_code == 404
        assert "该分享不存在或已被删除" in r.text

    def test_deleted_share_404(self, share_app_client):
        c = share_app_client.client
        token = _create_share(c)
        c.delete(f"/api/v1/share/shares/{token}", headers=BEARER)
        r = c.get(f"/s/{token}")
        assert r.status_code == 404
        assert "该分享不存在或已被删除" in r.text
