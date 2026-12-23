# -*- coding: utf-8 -*-
"""Typed errors for the conversation-sharing pipeline.

Using dedicated exceptions keeps the FastAPI routes able to map failures
to meaningful HTTP statuses (413/502) instead of the generic 500 that
previously hid "file too large" and "finalize failed" causes.
"""
from __future__ import annotations

from typing import Optional


class ShareError(Exception):
    """Base class for expected share failures."""


class ShareLimitError(ShareError):
    """One or more payload limits were exceeded before calling the relay."""

    def __init__(self, violations: list[dict]) -> None:
        self.violations = violations
        message = "分享内容超过限制"
        if violations:
            message = str(violations[0].get("message") or message)
        super().__init__(message)


class ShareRelayError(ShareError):
    """The relay HTTP call failed (network error or non-2xx response)."""

    def __init__(
        self,
        stage: str,
        detail: str,
        status_code: Optional[int] = None,
    ) -> None:
        self.stage = stage
        self.detail = detail
        self.status_code = status_code
        super().__init__(f"relay {stage} failed: {detail}")


class ShareUploadError(ShareError):
    """One or more file uploads failed; the share must not be handed out."""

    def __init__(
        self,
        share_token: str,
        failed_files: list[dict],
        message: Optional[str] = None,
        message_count: int = 0,
        file_count: int = 0,
    ) -> None:
        self.share_token = share_token
        self.failed_files = failed_files
        self.message_count = message_count
        self.file_count = file_count
        names = ", ".join(
            str(item.get("name") or item.get("file_hash") or "?")
            for item in failed_files[:3]
        )
        default = f"{len(failed_files)} 个文件上传失败"
        if names:
            default += f"（{names}）"
        super().__init__(message or default)


class ShareFinalizeError(ShareError):
    """The relay did not activate the share after uploads completed."""

    def __init__(
        self,
        share_token: str,
        status: str,
        missing_files: list[str],
        message: Optional[str] = None,
        failed_files: Optional[list[dict]] = None,
        message_count: int = 0,
        file_count: int = 0,
    ) -> None:
        self.share_token = share_token
        self.status = status
        self.missing_files = missing_files
        self.failed_files = failed_files or []
        self.message_count = message_count
        self.file_count = file_count
        default = (
            f"分享未能激活（状态 {status}，缺失 {len(missing_files)} 个文件）"
            if missing_files
            else f"分享未能激活（状态 {status}）"
        )
        super().__init__(message or default)
