# -*- coding: utf-8 -*-
"""Pydantic DTOs for conversation sharing.

Every struct crossing the share module boundary lives here — request
bodies, response shapes, the local persistence record, and the
share-status enum that drives the lifecycle state machine.
"""
from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Share status enum — the lifecycle state machine
# ---------------------------------------------------------------------------


class ShareStatus(str, Enum):
    """Lifecycle states of a local share record.

    MVP state machine (SC-4/SC-5): ``uploading → active | failed | cancelled``.
    ``pending`` / ``expired`` / ``pending_delete`` are V2-only states.

    * **UPLOADING** — files/media are still being transferred to the relay.
    * **ACTIVE** — share is live and accessible via ``share_url``.
    * **FAILED** — upload or relay-creation step failed; can be retried
      manually via ``POST /{record_id}/retry`` (SL-3).
    * **CANCELLED** — user cancelled the upload via
      ``POST /{record_id}/abort`` (SC-4); share is not accessible.
    """

    UPLOADING = "uploading"
    ACTIVE = "active"
    FAILED = "failed"
    CANCELLED = "cancelled"


# ---------------------------------------------------------------------------
# Request / response DTOs
# ---------------------------------------------------------------------------


class CreateShareRequest(BaseModel):
    """Payload for ``POST /api/agents/{agentId}/shares``."""

    chat_id: str = Field(..., description="Chat ID whose messages to share")
    message_ids: Optional[list[str]] = Field(
        default=None,
        description=(
            "Subset of message IDs to include. Three-state: None = all "
            "messages (legacy); [] = no messages (files-only share that "
            "carries just the selected artifacts); non-empty = expand the "
            "selected rounds. Every requested id must match a backend "
            "message, otherwise the request is rejected with 400 (no "
            "partial share, no silent fallback to all messages)."
        ),
    )
    exclude_file_keys: Optional[list[str]] = Field(
        default=None,
        description=(
            "Remote file keys (share://files/{hash}/{filename}) to EXCLUDE "
            "from upload even if referenced by the selected messages. Lets "
            "the file-exclusion UI drop specific attachments."
        ),
    )
    expires_in_seconds: Optional[int] = Field(
        default=None,
        description="TTL in seconds; after expiry the share becomes "
        "inaccessible",
    )
    include_file_paths: Optional[list[str]] = Field(
        default=None,
        description=(
            "Absolute paths of session file-tracker products (会话产物) the "
            "user checked in share mode. Uploaded to the cloud in addition "
            "to files referenced by message content. The controller "
            "validates these against a server-side tracker whitelist, so "
            "arbitrary client-supplied paths are rejected."
        ),
    )


class FileItem(BaseModel):
    """A single local file referenced by a shared message.

    Carries the message-level attribution needed by the file-exclusion
    UI so users can drop specific attachments before sharing.
    """

    key: str = Field(
        ...,
        description="Remote file key, e.g. share://files/{hash}/{filename}",
    )
    message_id: str = Field(
        ..., description="ID of the message that references this file"
    )
    filename: str = Field(..., description="Original file name")
    size: int = Field(default=0, description="File size in bytes (0 if unknown)")


class ArtifactItem(BaseModel):
    """A generated file (会话产物) derived from the selected messages."""

    path: str = Field(..., description="Absolute local path")
    filename: str = Field(..., description="File name (basename)")
    size: int = Field(default=0, description="File size in bytes")
    message_id: str = Field(
        default="", description="Assistant message that produced the file"
    )
    tool_name: str = Field(
        default="", description="write_file / edit_file / append_file"
    )


class FilePreviewResponse(BaseModel):
    """Response for ``POST /api/agents/{agentId}/shares/files-preview``."""

    file_items: list[FileItem] = Field(
        default_factory=list,
        description="All local files referenced by the selected messages",
    )
    artifact_items: list[ArtifactItem] = Field(
        default_factory=list,
        description=(
            "Generated files extracted from successful file-tool calls in the "
            "session; independent of the file-tracker store."
        ),
    )
    compacted: bool = Field(
        default=False,
        description=(
            "True when the live context has been compacted; only the recent "
            "window is available for sharing."
        ),
    )


class CreateShareResponse(BaseModel):
    """Returned on successful share creation."""

    record_id: str = Field(..., description="Local record ID (UUID)")
    share_token: str = Field(
        ..., description="Token identifying the share on the relay"
    )
    share_url: str = Field(..., description="Public share URL")
    status: ShareStatus = Field(..., description="Current share status")
    warnings: list[str] = Field(
        default_factory=list,
        description=(
            "Non-fatal issues encountered while creating the share "
            "(e.g. user-selected artifact paths that were dropped because "
            "they are no longer tracked products or no longer exist on "
            "disk). Empty when everything the user selected was uploaded."
        ),
    )
    trace_id: str = Field(
        default="",
        description=(
            "Trace id for this share request; search it in the local and "
            "relay logs to follow the whole pipeline."
        ),
    )
    compacted: bool = Field(
        default=False,
        description=(
            "True when the source session was compacted; the share contains "
            "only the recent context window."
        ),
    )


class ShareLimitsResponse(BaseModel):
    """Limits applied to one share creation request."""

    max_single_file_bytes: int
    max_total_file_bytes: int
    max_file_count: int
    max_message_count: int
    max_payload_bytes: int


class ShareInfo(BaseModel):
    """Lightweight share metadata returned in lists."""

    record_id: str
    chat_id: str
    session_id: str
    share_token: Optional[str] = None
    share_url: Optional[str] = None
    status: ShareStatus = ShareStatus.ACTIVE
    message_count: int = 0
    file_count: int = 0
    error_message: Optional[str] = Field(
        default=None,
        description="Failure detail when status=FAILED",
    )
    created_at: datetime
    updated_at: datetime


class ShareListResponse(BaseModel):
    """Response for ``GET /api/agents/{agentId}/shares``."""

    shares: list[ShareInfo] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Persistence record
# ---------------------------------------------------------------------------


class LocalShareRecord(BaseModel):
    """A single share record persisted in the local ``shares.json`` file.

    Every field is optional or has a default so that records can be
    created incrementally (status=UPLOADING, then patched to ACTIVE).
    """

    record_id: str = Field(..., description="UUID for this record")
    chat_id: str = Field(..., description="Chat ID being shared")
    session_id: str = Field(..., description="Session ID the chat belongs to")
    message_ids: list[str] = Field(
        default_factory=list,
        description="Message IDs included in this share",
    )
    all_messages: bool = Field(
        default=False,
        description=(
            "True when the share was created with message_ids=None (whole "
            "conversation). Needed because an empty message_ids list also "
            "means a files-only share."
        ),
    )
    include_file_paths: list[str] = Field(
        default_factory=list,
        description=(
            "Validated file-tracker product paths included at creation time; "
            "kept so a failed share can be retried with the same artifacts."
        ),
    )
    share_token: Optional[str] = Field(
        default=None,
        description="Token returned by relay service",
    )
    share_url: Optional[str] = Field(
        default=None,
        description="Public URL returned by relay service",
    )
    status: ShareStatus = Field(
        default=ShareStatus.UPLOADING,
        description="Current lifecycle status",
    )
    expires_at: Optional[datetime] = Field(
        default=None,
        description="When the share expires (UTC)",
    )
    sanitized_message_count: int = Field(
        default=0,
        description="Number of sanitized messages included",
    )
    file_count: int = Field(
        default=0,
        description="Number of local files referenced",
    )
    total_file_size: int = Field(
        default=0,
        description="Total size in bytes of all referenced files",
    )
    upload_progress: float = Field(
        default=0.0,
        description="Upload progress 0.0-1.0 (uploaded_bytes/total_bytes)",
    )
    error_message: Optional[str] = Field(
        default=None,
        description="Last error detail when status=FAILED; "
        "populated by retry/abort failures for diagnostics",
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        description="Record creation time (UTC)",
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        description="Record last-update time (UTC)",
    )


class ApiError(BaseModel):
    """Standard error envelope returned by share API routes."""

    detail: str = Field(..., description="Human-readable error message")
    error_code: Optional[str] = Field(
        default=None,
        description="Machine-readable error code",
    )
