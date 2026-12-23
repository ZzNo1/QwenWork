# -*- coding: utf-8 -*-
"""Integration tests (G3): SQLite + LocalFileStorage end-to-end.

These drive the real FastAPI app via ``httpx.ASGITransport`` covering
router + controller + db + storage + auth in a single flow.
"""
from __future__ import annotations

BEARER = {"Authorization": "Bearer dev-test-key"}


def _file_payload(hash_: str = "i" * 64, name: str = "b.txt",
                  ct: str = "text/plain", size: int = 5):
    return {
        "file_hash": hash_,
        "original_name": name,
        "content_type": ct,
        "file_size": size,
    }


class TestEndToEndFlow:
    def test_full_lifecycle(self, share_app_client):
        c = share_app_client.client
        # 1. create (auth required)
        r = c.post(
            "/api/v1/share/shares",
            json={
                "title": "it",
                "chat_meta": {},
                "messages": [{"role": "user", "content": "hello"}],
                "files": [_file_payload()],
            },
            headers=BEARER,
        )
        assert r.status_code == 201, r.text
        data = r.json()
        token = data["share_token"]
        assert data["share_url"].endswith(token)
        assert len(data["file_upload_urls"]) == 1

        # 2. upload via presigned URL
        presigned = data["file_upload_urls"][0]["presigned_url"]
        assert presigned is not None
        r = c.put(presigned, content=b"hello", headers={"Content-Type": "text/plain"})
        assert r.status_code == 200, r.text

        # 3. finalize
        r = c.post(
            f"/api/v1/share/shares/{token}/finalize", headers=BEARER
        )
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "active"

        # 4. public JSON (no auth)
        r = c.get(f"/api/v1/share/public/shares/{token}")
        assert r.status_code == 200
        assert r.json()["message_count"] == 1
        assert r.json()["file_count"] == 1

        # 5. download (no auth, 302 → presigned)
        r = c.get(
            f"/api/v1/share/public/shares/{token}/files/{'i' * 64}",
            follow_redirects=False,
        )
        assert r.status_code == 302

        # 6. delete (auth required)
        r = c.delete(
            f"/api/v1/share/shares/{token}", headers=BEARER
        )
        assert r.status_code == 204

        # 7. after delete, public access → 404
        r = c.get(f"/api/v1/share/public/shares/{token}")
        assert r.status_code == 404


class TestAuthIntegration:
    def test_write_without_bearer_401(self, share_app_client):
        c = share_app_client.client
        r = c.post(
            "/api/v1/share/shares",
            json={"messages": [], "files": []},
        )
        assert r.status_code == 401

    def test_write_with_bearer_201(self, share_app_client):
        c = share_app_client.client
        r = c.post(
            "/api/v1/share/shares",
            json={"messages": [], "files": []},
            headers=BEARER,
        )
        assert r.status_code == 201

    def test_public_read_no_auth(self, share_app_client):
        c = share_app_client.client
        r = c.post(
            "/api/v1/share/shares",
            json={"messages": [], "files": []},
            headers=BEARER,
        )
        token = r.json()["share_token"]
        c.post(f"/api/v1/share/shares/{token}/finalize", headers=BEARER)
        # public read without auth
        r = c.get(f"/api/v1/share/public/shares/{token}")
        assert r.status_code == 200


class TestQuotaIntegration:
    def test_quota_403(self, share_app_client, monkeypatch):
        # Lower quota to 2 for a fast test.
        monkeypatch.setattr(
            "services.share.controller.get_settings",
            lambda: _small_settings(),
        )
        c = share_app_client.client
        for i in range(2):
            r = c.post(
                "/api/v1/share/shares",
                json={
                    "chat_meta": {"chat_id": f"c{i}"},
                    "messages": [{"role": "user", "content": f"m{i}"}],
                    "files": [],
                },
                headers=BEARER,
            )
            assert r.status_code == 201
            c.post(
                f"/api/v1/share/shares/{r.json()['share_token']}/finalize",
                headers=BEARER,
            )
        r = c.post(
            "/api/v1/share/shares",
            json={
                "chat_meta": {"chat_id": "c2"},
                "messages": [{"role": "user", "content": "m2"}],
                "files": [],
            },
            headers=BEARER,
        )
        assert r.status_code == 403
        assert "active share limit" in r.text


def _small_settings():
    from services.share.security.settings import Settings

    return Settings(
        download_limit_per_share=100,
        active_share_quota_per_principal=2,
    )
