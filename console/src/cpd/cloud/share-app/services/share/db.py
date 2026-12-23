# -*- coding: utf-8 -*-
"""SQLAlchemy 2.x sync engine, session factory, and init.

Dev: SQLite via pysqlite (./share.db in the services/share/ dir).
Prod (Phase 4): MySQL via PyMySQL — aligned with the relay service's
sync DB stack.  The connection URL is built from the relay's existing
``db_user/db_password/db_host/db_port/db_database`` env vars when
``QWENPAW_SHARE_DB_URL`` is not set explicitly.
"""
from __future__ import annotations

import logging
import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from .models import Base

logger = logging.getLogger(__name__)

# Dev DB path: services/share/share.db (relative to this file).
_DB_PATH = Path(__file__).resolve().parent / "share.db"
_DB_URL = f"sqlite:///{_DB_PATH}"

# Phase 4: override via env var, or fall back to the relay's db_* vars.
if os.environ.get("QWENPAW_SHARE_DB_URL"):
    _DB_URL = os.environ["QWENPAW_SHARE_DB_URL"]
elif os.environ.get("db_host"):
    _DB_URL = (
        "mysql+pymysql://{user}:{password}@{host}:{port}/{database}".format(
            user=os.environ.get("db_user", ""),
            password=os.environ.get("db_password", ""),
            host=os.environ.get("db_host", ""),
            port=os.environ.get("db_port", "3306"),
            database=os.environ.get("db_database", "relay"),
        )
    )

engine = create_engine(_DB_URL, echo=False)
session_factory = sessionmaker(engine, expire_on_commit=False, class_=Session)


def init_db() -> None:
    """Create all tables (idempotent). Called on app startup.

    Phase 4 note: when deployed inside the relay service, table
    creation is owned by the ``DB/COMMONSQL/`` scripts and this
    call should be removed.
    """
    with engine.begin() as conn:
        Base.metadata.create_all(conn)
    logger.info("Database initialized at %s", _DB_URL)


def get_session() -> Session:
    """FastAPI dependency: yield a sync session."""
    with session_factory() as session:
        yield session
