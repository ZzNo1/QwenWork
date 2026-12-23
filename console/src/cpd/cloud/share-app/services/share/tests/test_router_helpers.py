# -*- coding: utf-8 -*-
"""Tests for router.py bundle-resolution helpers (dev-mode branches)."""
from __future__ import annotations

import os
from urllib.parse import quote

import pytest

from services.share import router as router_module


class TestResolveBundleScript:
    def test_returns_empty_when_dir_missing(self, monkeypatch, tmp_path):
        monkeypatch.setattr(
            router_module, "_STATIC_APP_DIR", tmp_path / "does-not-exist"
        )
        assert router_module._resolve_bundle_script() == ""

    def test_returns_empty_when_no_entry(self, monkeypatch, tmp_path):
        d = tmp_path / "static"
        d.mkdir()
        monkeypatch.setattr(router_module, "_STATIC_APP_DIR", d)
        assert router_module._resolve_bundle_script() == ""

    def test_returns_latest_entry_by_mtime(self, monkeypatch, tmp_path):
        d = tmp_path / "static"
        d.mkdir()
        (d / "main.abc123.js").write_text("")
        (d / "main.xyz789.js").write_text("")
        # xyz789 构建得更晚（残留的旧 hash 文件不应被选中）
        os.utime(d / "main.xyz789.js", (2_000_000_000, 2_000_000_000))
        monkeypatch.setattr(router_module, "_STATIC_APP_DIR", d)
        assert router_module._resolve_bundle_script() == "/static/share-app/main.xyz789.js"


class TestResolveBundleCss:
    def test_returns_empty_when_dir_missing(self, monkeypatch, tmp_path):
        monkeypatch.setattr(
            router_module, "_STATIC_APP_DIR", tmp_path / "missing"
        )
        assert router_module._resolve_bundle_css() == ""

    def test_returns_empty_when_no_css(self, monkeypatch, tmp_path):
        d = tmp_path / "static"
        d.mkdir()
        monkeypatch.setattr(router_module, "_STATIC_APP_DIR", d)
        assert router_module._resolve_bundle_css() == ""

    def test_returns_css_path(self, monkeypatch, tmp_path):
        d = tmp_path / "static"
        d.mkdir()
        (d / "index.aaa.css").write_text("")
        monkeypatch.setattr(router_module, "_STATIC_APP_DIR", d)
        assert router_module._resolve_bundle_css() == "/static/share-app/index.aaa.css"

    def test_returns_latest_css_by_mtime(self, monkeypatch, tmp_path):
        d = tmp_path / "static"
        d.mkdir()
        (d / "index.aaa.css").write_text("")
        (d / "index.bbb.css").write_text("")
        os.utime(d / "index.bbb.css", (2_000_000_000, 2_000_000_000))
        monkeypatch.setattr(router_module, "_STATIC_APP_DIR", d)
        assert router_module._resolve_bundle_css() == "/static/share-app/index.bbb.css"


class TestContentDisposition:
    def test_rfc5987_chinese(self):
        value = router_module._content_disposition(
            "attachment", "周计划总结.zip"
        )
        assert value.startswith('attachment; filename="')
        assert "_____.zip" in value  # ASCII fallback: 5 个中文 → 5 个下划线
        assert "filename*=UTF-8''" in value
        assert quote("周计划总结.zip", safe="") in value

    def test_sanitizes_quotes_and_controls(self):
        value = router_module._content_disposition(
            "attachment", 'a"b\\c\x01d.txt'
        )
        assert 'filename="a_b_cd.txt"' in value

    def test_blank_falls_back_to_download(self):
        value = router_module._content_disposition("inline", "   ")
        assert 'filename="download"' in value
