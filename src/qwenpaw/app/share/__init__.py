# -*- coding: utf-8 -*-
"""Conversation sharing module — local-side share creation & lifecycle.

Phase 1 (current): local-side modules only — ShareController,
ShareUploader, ShareClient (mock mode), ShareRecordRepo, sanitization.

Phase 2 (future): cloud relay service integration.
"""
from __future__ import annotations

from .schemas import (
    ShareStatus,
    LocalShareRecord,
    CreateShareRequest,
    CreateShareResponse,
    ShareInfo,
    ShareListResponse,
)
from .controller import ShareController

__all__ = [
    "ShareStatus",
    "LocalShareRecord",
    "CreateShareRequest",
    "CreateShareResponse",
    "ShareInfo",
    "ShareListResponse",
    "ShareController",
]
