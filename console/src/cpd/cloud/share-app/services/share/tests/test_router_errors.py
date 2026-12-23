# -*- coding: utf-8 -*-
"""Router error-path tests: exercise every HTTP exception branch.

These complement test_integration.py (happy paths) by hitting the
404/403/410/413/415/500 branches in router.py.
"""
from __future__ import annotations

import pytest

BEARER = {"Authorization": "Bearer dev-test-key"}


def _mk_share(c, files=None) -> str:
    r = c.post(
        "/api/v1/share/shares",
        json={"title": "e", "messages": [], "files": files or []},
        headers=BEARER,
    )
    assert r.status_code == 201, r.text
    return r.json()["share_token"]


class TestCreateShareErrors:
    def test_413_single_file_too_large(self, share_app_client):
        c = share_app_client.client
        r = c.post(
            "/api/v1/share/shares",
            json={
                "messages": [],
                "files": [
                    {
                        "file_hash": "x",
                        "original_name": "a.bin",
                        "content_type": "application/octet-stream",
                        "file_size": 51 * 1024 * 1024,
                    }
                ],
            },
            headers=BEARER,
        )
        assert r.status_code == 413

    def test_500_internal(self, share_app_client, monkeypatch):
        def boom(*args, **kwargs):
            raise RuntimeError("boom")

        from services.share import controller as controller_module

        monkeypatch.setattr(
            controller_module.controller, "create_share", boom
        )
        c = share_app_client.client
        r = c.post(
            "/api/v1/share/shares",
            json={"messages": [], "files": []},
            headers=BEARER,
        )
        assert r.status_code == 500


class TestFinalizeErrors:
    def test_404_not_found(self, share_app_client):
        c = share_app_client.client
        r = c.post(
            "/api/v1/share/shares/nonexistent/finalize", headers=BEARER
        )
        assert r.status_code == 404

    def test_500_internal(self, share_app_client, monkeypatch):
        def boom(*args, **kwargs):
            raise RuntimeError("boom")

        from services.share import controller as controller_module

        monkeypatch.setattr(
            controller_module.controller, "finalize_share", boom
        )
        c = share_app_client.client
        r = c.post(
            "/api/v1/share/shares/tok/finalize", headers=BEARER
        )
        assert r.status_code == 500


class TestStatusErrors:
    def test_404_not_found(self, share_app_client):
        c = share_app_client.client
        r = c.get(
            "/api/v1/share/shares/nonexistent", headers=BEARER
        )
        assert r.status_code == 404


class TestLocalDownloadErrors:
    def test_404_not_found(self, share_app_client):
        c = share_app_client.client
        r = c.get("/api/v1/share/_local/download/no/such/key")
        assert r.status_code == 404


class TestPublicJsonErrors:
    def test_404_not_found(self, share_app_client):
        c = share_app_client.client
        r = c.get("/api/v1/share/public/shares/nonexistent")
        assert r.status_code == 404


class TestDownloadErrors:
    def test_404_share_not_active(self, share_app_client):
        c = share_app_client.client
        token = _mk_share(c)  # uploading, not finalized → not active
        r = c.get(
            f"/api/v1/share/public/shares/{token}/files/whatever",
            follow_redirects=False,
        )
        assert r.status_code == 404

    def test_410_file_cleaned_up(self, share_app_client, monkeypatch):
        from services.share.controller import FileDownload

        def fake_download(*args, **kwargs):
            raise FileNotFoundError("file has been cleaned up")

        from services.share import controller as controller_module

        monkeypatch.setattr(
            controller_module.controller, "download_file", fake_download
        )
        c = share_app_client.client
        token = _mk_share(c)
        r = c.get(
            f"/api/v1/share/public/shares/{token}/files/x",
            follow_redirects=False,
        )
        assert r.status_code == 410


class TestPreviewErrors:
    def test_415_unsupported(self, share_app_client, monkeypatch):
        from services.share.controller import UnsupportedPreviewError

        def fake_preview(*args, **kwargs):
            raise UnsupportedPreviewError("preview not supported")

        from services.share import controller as controller_module

        monkeypatch.setattr(
            controller_module.controller, "preview_file", fake_preview
        )
        c = share_app_client.client
        token = _mk_share(c)
        r = c.get(
            f"/api/v1/share/public/shares/{token}/files/x/preview"
        )
        assert r.status_code == 415

    def test_410_cleaned_up(self, share_app_client, monkeypatch):
        def fake_preview(*args, **kwargs):
            raise FileNotFoundError("file has been cleaned up")

        from services.share import controller as controller_module

        monkeypatch.setattr(
            controller_module.controller, "preview_file", fake_preview
        )
        c = share_app_client.client
        token = _mk_share(c)
        r = c.get(
            f"/api/v1/share/public/shares/{token}/files/x/preview"
        )
        assert r.status_code == 410

    def test_404_share_not_active(self, share_app_client):
        c = share_app_client.client
        token = _mk_share(c)
        r = c.get(
            f"/api/v1/share/public/shares/{token}/files/x/preview"
        )
        assert r.status_code == 404


class TestDeleteErrors:
    def test_404_not_found(self, share_app_client):
        c = share_app_client.client
        r = c.delete(
            "/api/v1/share/shares/nonexistent", headers=BEARER
        )
        assert r.status_code == 404


class TestLocalUploadSecurity:
    """S3 (2026-11-18): _local/upload only accepts allocated pending keys."""

    def test_unknown_key_rejected_403(self, share_app_client):
        c = share_app_client.client
        # 该 key 从未经 auth'd POST /shares 分配 → 无 pending ShareFile
        r = c.put(
            "/api/v1/share/_local/upload/shares/guess/" + "h" * 64 + "/x.txt",
            content=b"attacker",
            headers={"Content-Type": "text/plain"},
        )
        assert r.status_code == 403

    def test_traversal_key_rejected(self, share_app_client):
        c = share_app_client.client
        # 穿越 key 同样匹配不到 pending ShareFile → 在存储层之前即 403
        r = c.put(
            "/api/v1/share/_local/upload/..%2f..%2fetc%2fpasswd",
            content=b"attacker",
        )
        assert r.status_code == 403

    def test_chunked_oversized_body_rejected_413(
        self, share_app_client, monkeypatch
    ):
        # 检视 #1：无 Content-Length（chunked）时不能整包入内存再判长度，
        # 须流式累计超限即断。把限额调小避免真发 20MB。
        monkeypatch.setattr(
            "services.share.router.MAX_SINGLE_FILE_SIZE", 10
        )
        c = share_app_client.client
        # 先 create_share 拿到合法 pending key，否则会先撞 403 而非 413
        r = c.post(
            "/api/v1/share/shares",
            json={
                "title": "t",
                "chat_meta": {"chat_id": "c1"},
                "messages": [{"role": "user", "content": "x"}],
                "files": [
                    {
                        "file_hash": "h" * 64,
                        "original_name": "a.txt",
                        "content_type": "text/plain",
                        "file_size": 5,
                    }
                ],
            },
            headers=BEARER,
        )
        presigned = r.json()["file_upload_urls"][0]["presigned_url"]

        def chunked():
            yield b"x" * 50  # > 调小后的限额 10

        r2 = c.put(
            presigned,
            content=chunked(),
            headers={"Content-Type": "text/plain"},
        )
        assert r2.status_code == 413
