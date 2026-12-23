# -*- coding: utf-8 -*-
"""Unit tests for services.share.storage (G2: LocalFileStorage)."""
from __future__ import annotations

import pytest

from services.share.storage import LocalFileStorage


class TestPresignedUrls:
    def test_upload_url(self, local_storage):
        url = local_storage.generate_presigned_upload_url(
            "shares/t/f/name"
        )
        assert url == (
            "http://localhost:8001/api/v1/share/_local/upload/"
            "shares/t/f/name"
        )

    def test_download_url(self, local_storage):
        url = local_storage.generate_presigned_download_url(
            "shares/t/f/name"
        )
        assert url == (
            "http://localhost:8001/api/v1/share/_local/download/"
            "shares/t/f/name"
        )

    def test_expires_arg_ignored_in_url(self, local_storage):
        """LocalFileStorage URLs have no signature; expires is a no-op."""
        u1 = local_storage.generate_presigned_upload_url("k", expires=1)
        u2 = local_storage.generate_presigned_upload_url("k", expires=9999)
        assert u1 == u2

    def test_sync_returns_url_value(self, local_storage):
        url = local_storage.generate_presigned_upload_url("k")
        assert url.endswith("/upload/k")


class TestObjectRoundtrip:
    def test_put_then_exists_then_get(self, local_storage):
        local_storage.put_object("k", b"hello", "text/plain")
        assert local_storage.object_exists("k") is True
        assert local_storage.get_object("k") == b"hello"

    def test_get_missing_raises(self, local_storage):
        with pytest.raises(FileNotFoundError):
            local_storage.get_object("nope")

    def test_exists_missing_false(self, local_storage):
        assert local_storage.object_exists("nope") is False

    def test_delete_removes_object(self, local_storage):
        local_storage.put_object("k", b"x", "text/plain")
        local_storage.delete_object("k")
        assert local_storage.object_exists("k") is False

    def test_delete_missing_no_error(self, local_storage):
        local_storage.delete_object("nope")  # should not raise

    def test_nested_key_creates_parent_dirs(self, local_storage):
        local_storage.put_object("a/b/c.txt", b"z", "text/plain")
        assert local_storage.object_exists("a/b/c.txt") is True


class TestBaseDir:
    def test_base_dir_created(self, tmp_path):
        storage = LocalFileStorage(
            base_dir=str(tmp_path / "new" / "nested" / "dir"),
            base_url="http://x",
        )
        # base_dir must be created eagerly
        assert (tmp_path / "new" / "nested" / "dir").is_dir()
        assert storage is not None


class TestPathTraversal:
    """S1 (2026-11-18): keys must never escape base_dir."""

    def test_relative_traversal_put_raises(self, local_storage):
        with pytest.raises(ValueError):
            local_storage.put_object("../escape.txt", b"x", "text/plain")

    def test_relative_traversal_get_raises(self, local_storage):
        with pytest.raises(ValueError):
            local_storage.get_object("../../etc/passwd")

    def test_absolute_key_raises(self, local_storage):
        with pytest.raises(ValueError):
            local_storage.put_object("/etc/passwd", b"x", "text/plain")

    def test_traversal_exists_raises(self, local_storage):
        with pytest.raises(ValueError):
            local_storage.object_exists("../escape.txt")

    def test_traversal_delete_raises(self, local_storage):
        with pytest.raises(ValueError):
            local_storage.delete_object("../escape.txt")

    def test_legit_nested_key_still_works(self, local_storage):
        # 回归保护：合法 shares/<token>/<hash>/<name> 形式不受影响
        local_storage.put_object("shares/t/h/a.txt", b"ok", "text/plain")
        assert local_storage.get_object("shares/t/h/a.txt") == b"ok"
