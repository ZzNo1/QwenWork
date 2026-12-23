# -*- coding: utf-8 -*-
"""Unit tests for services.share.models (ORM field definitions)."""
from __future__ import annotations

from sqlalchemy import inspect

from services.share.models import (
    Base,
    ShareAuditLog,
    ShareFile,
    ShareShare,
)


class TestShareShareColumns:
    def test_3_3_columns_present(self):
        cols = {c.name for c in ShareShare.__table__.columns}
        # Phase 3.1 baseline
        for expected in (
            "id",
            "share_token",
            "title",
            "chat_meta",
            "messages",
            "theme",
            "status",
            "view_count",
            "expires_at",
            "created_at",
            "updated_at",
        ):
            assert expected in cols, f"missing column {expected}"
        # Phase 3.3 (E5/E4)
        assert "creator_key_hash" in cols
        assert "file_download_count" in cols
        # 8.1 (方案 2) conversation-level dedup fingerprint
        assert "content_hash" in cols
        # 2026-10-20 fail-closed status detail
        assert "error_message" in cols

    def test_defaults_after_flush(self, db_session):
        share = ShareShare(id="x", share_token="t", chat_meta={}, messages=[])
        db_session.add(share)
        db_session.flush()
        # SQLAlchemy column defaults apply on flush.
        assert share.status == "uploading"
        assert share.theme == "light"
        assert share.view_count == 0
        assert share.file_download_count == 0
        assert share.creator_key_hash == ""


class TestShareFileColumns:
    def test_columns(self):
        cols = {c.name for c in ShareFile.__table__.columns}
        for expected in (
            "id",
            "share_id",
            "file_hash",
            "original_name",
            "storage_key",
            "content_type",
            "file_size",
            "upload_status",
        ):
            assert expected in cols

    def test_defaults_after_flush(self, db_session):
        f = ShareFile(
            id="x",
            share_id="s",
            file_hash="h",
            original_name="a.txt",
            storage_key="k",
            content_type="text/plain",
        )
        db_session.add(f)
        db_session.flush()
        assert f.upload_status == "pending"
        assert f.file_size == 0


class TestShareAuditLog:
    def test_table_name(self):
        assert ShareAuditLog.__tablename__ == "share_audit_logs"

    def test_columns(self):
        cols = {c.name for c in ShareAuditLog.__table__.columns}
        for expected in (
            "id",
            "event_type",
            "timestamp",
            "source_ip",
            "share_token",
            "api_key_hash",
            "event_metadata",
        ):
            assert expected in cols

    def test_metadata_column_named_event_metadata(self):
        # `metadata` is reserved by SQLAlchemy Declarative API; the
        # audit table must use `event_metadata` (regression guard).
        assert "metadata" not in {c.name for c in ShareAuditLog.__table__.columns}

    def test_defaults_after_flush(self, db_session):
        log = ShareAuditLog(event_type="share.create", source_ip="1.2.3.4")
        db_session.add(log)
        db_session.flush()
        assert log.event_metadata == {}
        assert log.share_token is None
        assert log.api_key_hash is None


class TestTableNames:
    def test_share_prefix_isolation(self):
        """All tables carry the ``share_`` prefix for relay migration."""
        tables = set(Base.metadata.tables.keys())
        assert tables == {"share_shares", "share_files", "share_audit_logs"}

    def test_all_tables_in_metadata(self):
        inspector_names = set(Base.metadata.tables.keys())
        for model in (ShareShare, ShareFile, ShareAuditLog):
            assert model.__tablename__ in inspector_names
