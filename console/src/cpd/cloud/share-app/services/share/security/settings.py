# -*- coding: utf-8 -*-
"""Phase 3.3 settings (E7) + tunables for security quotas (E4/E5).

All thresholds live here so Phase 4 migration can swap the values
without touching controller logic.
"""
from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    """Security-related settings for the share service (Phase 3.3).

    Attributes
    ----------
    api_key:
        Bearer token issued by the relay service to the local QwenPaw
        instance.  In dev (Phase 3), any non-empty Bearer token is
        accepted; this field is reserved for Phase 4 strict equality.
    download_limit_per_share:
        E4 — max cumulative file downloads per share before the share
        is locked (SS-5).
    active_share_quota_per_principal:
        E5 — max concurrently active shares per principal (SS-5).
        Default 1000 (raised from 100 on 2026-11-17): deployments with
        a shared API key put every user in one principal pool, and the
        old default was exhausted in production (quota.exceed → 403).
        Since F1 the count excludes expired shares.
    audit_enabled:
        E6 — master switch for audit logging.  Defaults to True;
        turn off in tests to keep DB clean.
    share_default_ttl_seconds:
        8.2 — default share link lifetime in seconds when a create
        request omits ``expires_in_seconds``.  Defaults to 30 days
        (2592000).  ``0`` or negative means permanent (``expires_at``
        stays NULL) — an escape hatch for tests / environments that
        need never-expiring links.
    """

    api_key: str = ""
    download_limit_per_share: int = 100
    active_share_quota_per_principal: int = 1000
    audit_enabled: bool = True
    share_default_ttl_seconds: int = 30 * 24 * 3600


_cached: Settings | None = None


def get_settings() -> Settings:
    """Return cached Settings built from environment variables.

    Re-evaluated only once per process; ``reset_settings_cache`` can be
    used in tests to force a refresh.
    """
    global _cached
    if _cached is None:
        _cached = Settings(
            api_key=os.environ.get("QWENPAW_SHARE_API_KEY", ""),
            download_limit_per_share=int(
                os.environ.get(
                    "QWENPAW_SHARE_DOWNLOAD_LIMIT_PER_SHARE", "100"
                )
            ),
            active_share_quota_per_principal=int(
                os.environ.get(
                    "QWENPAW_SHARE_ACTIVE_QUOTA_PER_PRINCIPAL", "1000"
                )
            ),
            audit_enabled=(
                os.environ.get(
                    "QWENPAW_SHARE_AUDIT_ENABLED", "true"
                ).lower()
                != "false"
            ),
            share_default_ttl_seconds=int(
                os.environ.get(
                    "QWENPAW_SHARE_DEFAULT_TTL_SECONDS",
                    str(30 * 24 * 3600),
                )
            ),
        )
    return _cached


def reset_settings_cache() -> None:
    """Clear the cached Settings (test helper)."""
    global _cached
    _cached = None
