# -*- coding: utf-8 -*-
"""Unit tests for services.share.security.settings (E7: env config)."""
from __future__ import annotations

import pytest

from services.share.security.settings import (
    Settings,
    get_settings,
    reset_settings_cache,
)


@pytest.fixture(autouse=True)
def _reset(monkeypatch):
    reset_settings_cache()
    # Clear all QWENPAW_SHARE_* env vars to isolate each test.
    for var in list(__import__("os").environ):
        if var.startswith("QWENPAW_SHARE_"):
            monkeypatch.delenv(var, raising=False)
    yield
    reset_settings_cache()


class TestDefaults:
    def test_defaults(self):
        s = get_settings()
        assert s.api_key == ""
        assert s.download_limit_per_share == 100
        assert s.active_share_quota_per_principal == 1000
        assert s.audit_enabled is True
        assert s.share_default_ttl_seconds == 30 * 24 * 3600

    def test_cached(self):
        s1 = get_settings()
        s2 = get_settings()
        assert s1 is s2


class TestEnvOverrides:
    def test_api_key(self, monkeypatch):
        monkeypatch.setenv("QWENPAW_SHARE_API_KEY", "secret")
        assert get_settings().api_key == "secret"

    def test_download_limit(self, monkeypatch):
        monkeypatch.setenv("QWENPAW_SHARE_DOWNLOAD_LIMIT_PER_SHARE", "50")
        assert get_settings().download_limit_per_share == 50

    def test_quota(self, monkeypatch):
        monkeypatch.setenv("QWENPAW_SHARE_ACTIVE_QUOTA_PER_PRINCIPAL", "10")
        assert get_settings().active_share_quota_per_principal == 10

    def test_audit_disabled(self, monkeypatch):
        monkeypatch.setenv("QWENPAW_SHARE_AUDIT_ENABLED", "false")
        assert get_settings().audit_enabled is False

    def test_audit_enabled_true_variants(self, monkeypatch):
        monkeypatch.setenv("QWENPAW_SHARE_AUDIT_ENABLED", "TRUE")
        assert get_settings().audit_enabled is True

    def test_default_ttl(self, monkeypatch):
        monkeypatch.setenv("QWENPAW_SHARE_DEFAULT_TTL_SECONDS", "3600")
        assert get_settings().share_default_ttl_seconds == 3600


class TestFrozen:
    def test_settings_is_frozen(self):
        s = get_settings()
        with pytest.raises(Exception):
            s.api_key = "mutate"  # frozen dataclass
