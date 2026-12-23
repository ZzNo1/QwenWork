# -*- coding: utf-8 -*-
"""Unit tests for services.share.db (engine init + session factory)."""
from __future__ import annotations

from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session, sessionmaker

from services.share import db as db_module
from services.share.models import Base


class TestInitDb:
    def test_creates_all_tables(self, monkeypatch, tmp_path):
        engine = create_engine(
            f"sqlite:///{tmp_path / 'init.db'}"
        )
        monkeypatch.setattr(db_module, "engine", engine)
        try:
            db_module.init_db()
            with engine.connect() as conn:
                tables = inspect(conn).get_table_names()
            assert "share_shares" in tables
            assert "share_files" in tables
            assert "share_audit_logs" in tables
        finally:
            engine.dispose()


class TestGetSession:
    def test_yields_sync_session(self, monkeypatch, tmp_path):
        engine = create_engine(
            f"sqlite:///{tmp_path / 'sess.db'}"
        )
        factory = sessionmaker(
            engine, expire_on_commit=False, class_=Session
        )
        monkeypatch.setattr(db_module, "session_factory", factory)
        try:
            for session in db_module.get_session():
                assert isinstance(session, Session)
                break
        finally:
            engine.dispose()


class TestModelsMetadata:
    def test_base_has_three_tables(self):
        assert set(Base.metadata.tables.keys()) == {
            "share_shares",
            "share_files",
            "share_audit_logs",
        }
