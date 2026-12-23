# -*- coding: utf-8 -*-
"""Pytest fixtures for the share service (Phase 3.4 test coverage).

All fixtures are isolated to temporary directories / temp-file SQLite
databases so they never touch the real
``services/share/share.db`` or ``_local_storage/`` used by the dev
server.

Phase 4: the service stack is fully sync (SQLAlchemy sync engine,
aligned with the relay service's PyMySQL stack), so fixtures and tests
are plain sync code; the FastAPI app is driven in-process through
``fastapi.testclient.TestClient``.
"""
from __future__ import annotations

from pathlib import Path

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from services.share.models import Base
from services.share.storage import LocalFileStorage

# ---------------------------------------------------------------------------
# Database fixtures (temp-file SQLite, isolated per test)
# ---------------------------------------------------------------------------


@pytest.fixture
def db_engine(tmp_path: Path):
    """Create a per-test SQLite database with all tables."""
    engine = create_engine(f"sqlite:///{tmp_path / 'test_share.db'}")
    with engine.begin() as conn:
        Base.metadata.create_all(conn)
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture
def db_session(db_engine):
    """Provide a single Session bound to the temp database."""
    factory = sessionmaker(
        db_engine, expire_on_commit=False, class_=Session
    )
    with factory() as session:
        yield session


@pytest.fixture
def session_factory(db_engine):
    """Provide a sessionmaker for tests needing multiple sessions."""
    return sessionmaker(
        db_engine, expire_on_commit=False, class_=Session
    )


# ---------------------------------------------------------------------------
# Storage fixture
# ---------------------------------------------------------------------------


@pytest.fixture
def local_storage(tmp_path: Path) -> LocalFileStorage:
    """Provide a LocalFileStorage rooted in a temp directory."""
    return LocalFileStorage(
        base_dir=str(tmp_path / "storage"),
        base_url="http://localhost:8001/api/v1/share/_local",
    )


# ---------------------------------------------------------------------------
# App test client (integration + SSR tests)
# ---------------------------------------------------------------------------


@pytest.fixture
def share_app_client(tmp_path: Path, local_storage, monkeypatch):
    """TestClient against the full FastAPI app, isolated DB + storage.

    ``TestClient`` routes every request through the app in-process (no
    real network), so presigned URLs pointing back at
    ``localhost:8001`` still hit our routers.

    Deliberately NOT used as a context manager: that would trigger the
    app's lifespan startup (``init_db`` against the dev engine).  The
    tests supply tables via the isolated engine below instead.

    Yields a ``SimpleNamespace`` with ``.client`` (TestClient),
    ``.session_factory`` (sessionmaker) and ``.engine`` so tests can
    seed DB rows directly (e.g. to set ``expires_at``).
    """
    from types import SimpleNamespace

    from fastapi.testclient import TestClient

    from services.share import db as db_module
    from services.share.main import app

    engine = create_engine(f"sqlite:///{tmp_path / 'it_share.db'}")
    with engine.begin() as conn:
        Base.metadata.create_all(conn)
    factory = sessionmaker(engine, expire_on_commit=False, class_=Session)

    def override_get_session():
        with factory() as session:
            yield session

    app.dependency_overrides[db_module.get_session] = override_get_session
    monkeypatch.setattr("services.share.router.storage", local_storage)
    monkeypatch.setattr("services.share.controller.storage", local_storage)

    client = TestClient(app, base_url="http://test")
    yield SimpleNamespace(
        client=client, session_factory=factory, engine=engine
    )

    app.dependency_overrides.clear()
    engine.dispose()
