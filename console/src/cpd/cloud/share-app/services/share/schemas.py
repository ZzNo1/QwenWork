# -*- coding: utf-8 -*-
"""Pydantic DTOs for the share service (cloud-side).

These schemas form the HTTP contract between the local-side
``ShareClient`` (src/qwenpaw/app/share/client.py) and the cloud-side
``ShareController`` (services/share/controller.py).  Both sides must
stay in sync — changes here require updating the local-side client.
"""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class FileMeta(BaseModel):
    """Metadata for a single file in a share creation request."""

    file_hash: str = Field(..., description="SHA256 hash of file content")
    original_name: str = Field(..., description="Original filename")
    content_type: str = Field(..., description="MIME type")
    file_size: int = Field(..., description="Size in bytes")


class CreateShareRequest(BaseModel):
    """Payload for POST /api/v1/share/shares."""

    title: Optional[str] = Field(
        None, max_length=500, description="Share title"
    )
    chat_meta: dict = Field(default_factory=dict, description="Chat metadata")
    messages: list[dict] = Field(
        default_factory=list, description="Sanitized message list"
    )
    files: list[FileMeta] = Field(
        default_factory=list, description="File metadata list"
    )
    theme: str = Field("light", description="light or dark")
    expires_in_seconds: Optional[int] = Field(
        None, description="TTL in seconds"
    )


class FileUploadUrl(BaseModel):
    """Presigned URL for one file; null means dedup hit (SF-4)."""

    file_hash: str
    presigned_url: Optional[str] = Field(
        None,
        description="PUT URL for direct upload; null if file already "
        "exists in storage (dedup, SF-4) — client skips upload",
    )


class CreateShareResponse(BaseModel):
    """Response for POST /api/v1/share/shares."""

    share_token: str
    share_url: str
    file_upload_urls: list[FileUploadUrl] = Field(default_factory=list)
    reused: bool = Field(
        False,
        description="8.1 dedup hit: an identical active share already "
        "existed, so its token/url is returned instead of a new share",
    )


class FinalizeShareResponse(BaseModel):
    """Response for POST /api/v1/share/shares/{token}/finalize."""

    share_url: str
    status: str  # active / uploading (if files missing)
    missing_files: list[str] = Field(
        default_factory=list,
        description="file_hash list of files not yet uploaded",
    )


class ShareStatusResponse(BaseModel):
    """Response for GET /api/v1/share/shares/{token} (status query)."""

    share_token: str
    status: str
    message_count: int
    file_count: int
    created_at: datetime


class CleanupExpiredRequest(BaseModel):
    """Optional body for POST /api/v1/share/admin/cleanup-expired (F3).

    Scope is hard-locked to expired-only: any undeclared field (e.g. a
    ``status`` selector) is rejected with 422 so the endpoint can never
    be turned into a generic deletion backdoor.
    """

    model_config = ConfigDict(extra="forbid")

    older_than_days: int = Field(
        default=0,
        ge=0,
        description="Only delete shares expired more than N days ago "
        "(0 = every expired share)",
    )


class CleanupExpiredResponse(BaseModel):
    """Response for POST /api/v1/share/admin/cleanup-expired (F3)."""

    deleted: int
    failed: int
    scanned: int = Field(
        description="Candidates processed to a terminal outcome "
        "(deleted + failed); tokens already gone mid-batch are skipped"
    )
