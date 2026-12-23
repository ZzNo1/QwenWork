# -*- coding: utf-8 -*-
"""SQLAlchemy 2.x ORM models for the share service.

Table names are prefixed with ``share_`` to isolate them from the
host relay service's own tables when migrated (Phase 4).

Phase 3.1 creates ``share_shares`` and ``share_files``.
Phase 3.3 adds ``share_audit_logs`` + 2 columns on ``share_shares``
  (creator_key_hash, file_download_count).
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy.types import JSON


class Base(DeclarativeBase):
    """Declarative base for all share-service ORM models."""
    pass


class ShareShare(Base):
    """A single share record (maps to ``share_shares`` table)."""

    __tablename__ = "share_shares"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    share_token: Mapped[str] = mapped_column(
        String(12), unique=True, index=True
    )
    title: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    chat_meta: Mapped[dict] = mapped_column(JSON)
    messages: Mapped[list] = mapped_column(JSON)
    theme: Mapped[str] = mapped_column(String(16), default="light")
    status: Mapped[str] = mapped_column(
        String(16), default="uploading"
    )  # uploading/active/failed/cancelled/deleted
    view_count: Mapped[int] = mapped_column(Integer, default=0)
    expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    # Phase 3.3 (E5/E4): quota per principal + download limit counter.
    creator_key_hash: Mapped[str] = mapped_column(
        String(16), default="", index=True
    )
    file_download_count: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False
    )
    # 8.1 (方案 2): conversation-level dedup fingerprint
    # sha256(principal + chat_id + sanitized messages + sorted file_hashes).
    # Nullable + non-unique: legacy rows stay NULL (never match a computed
    # hash); expired/deleted rows keep their hash so a re-share after expiry
    # creates a fresh row with the same hash.
    content_hash: Mapped[Optional[str]] = mapped_column(
        String(64), nullable=True, index=True
    )
    # Failure detail for status=failed (e.g. files missing at finalize).
    error_message: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True
    )

    files: Mapped[list["ShareFile"]] = relationship(
        back_populates="share", cascade="all, delete-orphan"
    )


class ShareFile(Base):
    """A file attached to a share (maps to ``share_files`` table)."""

    __tablename__ = "share_files"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    share_id: Mapped[str] = mapped_column(
        ForeignKey("share_shares.id", ondelete="CASCADE")
    )
    file_hash: Mapped[str] = mapped_column(String(64), index=True)
    original_name: Mapped[str] = mapped_column(String(255))
    storage_key: Mapped[str] = mapped_column(String(512))
    content_type: Mapped[str] = mapped_column(String(128))
    file_size: Mapped[int] = mapped_column(Integer, default=0)
    upload_status: Mapped[str] = mapped_column(
        String(16), default="pending"
    )  # pending/uploaded/failed

    share: Mapped["ShareShare"] = relationship(back_populates="files")


class ShareAuditLog(Base):
    """Audit log entry (maps to ``share_audit_logs`` table, Phase 3.3 SS-7).

    Stores event metadata only — never message content, file content,
    or plaintext API keys.  8 event_type values are emitted by the
    share service; see ``security/audit.py`` for the canonical list.
    """

    __tablename__ = "share_audit_logs"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )
    event_type: Mapped[str] = mapped_column(String(32), index=True)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        index=True,
    )
    source_ip: Mapped[str] = mapped_column(String(64), default="")
    share_token: Mapped[Optional[str]] = mapped_column(
        String(12), nullable=True, index=True
    )
    api_key_hash: Mapped[Optional[str]] = mapped_column(
        String(16), nullable=True, index=True
    )
    event_metadata: Mapped[dict] = mapped_column(JSON, default=dict)
