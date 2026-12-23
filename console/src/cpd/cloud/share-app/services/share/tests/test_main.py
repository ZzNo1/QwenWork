# -*- coding: utf-8 -*-
"""Tests for services.share.main (FastAPI app wiring + healthz)."""
from __future__ import annotations


class TestHealthz:
    def test_healthz_returns_ok(self, share_app_client):
        r = share_app_client.client.get("/healthz")
        assert r.status_code == 200
        assert r.json() == {"status": "ok"}

    def test_healthz_no_sensitive_info(self, share_app_client):
        r = share_app_client.client.get("/healthz")
        body = r.text
        # SS-9: /healthz must not leak sensitive info.
        for forbidden in ("password", "api_key", "token", "secret"):
            assert forbidden not in body.lower()
