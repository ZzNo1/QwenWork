# -*- coding: utf-8 -*-
"""Unit tests for services.share.security.audit (E6: audit logging)."""
from __future__ import annotations

from unittest.mock import MagicMock

import pytest

from services.share.security.audit import (
    VALID_EVENT_TYPES,
    client_ip,
    log_event,
)
from services.share.security.settings import reset_settings_cache


class TestValidEventTypes:
    def test_ten_event_types(self):
        assert VALID_EVENT_TYPES == {
            "share.create",
            "share.reuse",
            "share.finalize",
            "share.delete",
            "share.cleanup",
            "file.upload",
            "file.download",
            "auth.fail",
            "quota.exceed",
            "download.limit",
        }


class TestClientIp:
    def test_returns_host(self):
        req = MagicMock()
        req.client = MagicMock()
        req.client.host = "1.2.3.4"
        assert client_ip(req) == "1.2.3.4"

    def test_no_request(self):
        assert client_ip(None) == "unknown"

    def test_request_without_client(self):
        req = MagicMock()
        req.client = None
        assert client_ip(req) == "unknown"

    def test_request_with_empty_host(self):
        req = MagicMock()
        req.client = MagicMock()
        req.client.host = ""
        assert client_ip(req) == "unknown"


class TestLogEvent:
    def test_adds_row_to_session(self, db_session, monkeypatch):
        from sqlalchemy import select

        from services.share.models import ShareAuditLog

        monkeypatch.setattr(
            "services.share.security.audit.get_settings",
            lambda: _settings(audit_enabled=True),
        )
        log_event(
            session=db_session,
            event_type="share.create",
            share_token="tok",
            api_key_hash="abc",
            source_ip="1.2.3.4",
            metadata={"k": "v"},
        )
        db_session.flush()
        r = db_session.execute(select(ShareAuditLog))
        rows = r.scalars().all()
        assert len(rows) == 1
        row = rows[0]
        assert row.event_type == "share.create"
        assert row.share_token == "tok"
        assert row.api_key_hash == "abc"
        assert row.source_ip == "1.2.3.4"
        assert row.event_metadata == {"k": "v"}

    def test_unknown_event_type_skipped(self, db_session, monkeypatch):
        from sqlalchemy import select

        from services.share.models import ShareAuditLog

        monkeypatch.setattr(
            "services.share.security.audit.get_settings",
            lambda: _settings(audit_enabled=True),
        )
        # Should not raise; just skip + warn.
        log_event(
            session=db_session,
            event_type="bogus.event",
        )
        db_session.flush()
        r = db_session.execute(select(ShareAuditLog))
        assert r.scalars().all() == []

    def test_disabled_skips(self, db_session, monkeypatch):
        from sqlalchemy import select

        from services.share.models import ShareAuditLog

        monkeypatch.setattr(
            "services.share.security.audit.get_settings",
            lambda: _settings(audit_enabled=False),
        )
        log_event(
            session=db_session,
            event_type="share.create",
        )
        db_session.flush()
        r = db_session.execute(select(ShareAuditLog))
        assert r.scalars().all() == []


def _settings(audit_enabled: bool):
    from services.share.security.settings import Settings

    return Settings(audit_enabled=audit_enabled)


@pytest.fixture(autouse=True)
def _reset_settings():
    reset_settings_cache()
    yield
    reset_settings_cache()
