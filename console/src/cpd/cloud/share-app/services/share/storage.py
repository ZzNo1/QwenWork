# -*- coding: utf-8 -*-
"""ShareStorage interface + LocalFileStorage transition implementation.

The storage layer abstracts object storage (MinIO/COS/OSS in prod)
behind a simple interface.  During local development
``LocalFileStorage`` writes files to a local directory and returns
HTTP endpoints as "presigned URLs" so the local-side ``ShareClient``
can use ``httpx.PUT`` uniformly.

Phase 4 replaces ``LocalFileStorage`` with ``MinIOStorage`` — business
logic, routes, and the client are zero-change.  The interface is
sync to match the relay service's sync DB stack (Phase 4).
"""
from __future__ import annotations

import logging
from abc import ABC, abstractmethod
from pathlib import Path

logger = logging.getLogger(__name__)


class ShareStorage(ABC):
    """Abstract object-storage interface for share files."""

    @abstractmethod
    def generate_presigned_upload_url(
        self, key: str, expires: int = 1800
    ) -> str:
        """Return a URL the client can PUT a file to (30 min default)."""
        ...  # pragma: no cover - abstract interface

    @abstractmethod
    def generate_presigned_download_url(
        self, key: str, expires: int = 3600
    ) -> str:
        """Return a URL the browser can GET a file from (1 hour default)."""
        ...  # pragma: no cover - abstract interface

    @abstractmethod
    def object_exists(self, key: str) -> bool:
        """Check whether an object already exists (for dedup, SF-4)."""
        ...  # pragma: no cover - abstract interface

    @abstractmethod
    def put_object(
        self, key: str, data: bytes, content_type: str
    ) -> None:
        """Write an object directly (used by the local upload endpoint)."""
        ...  # pragma: no cover - abstract interface

    @abstractmethod
    def get_object(self, key: str) -> bytes:
        """Read an object's bytes (used by inline preview/download)."""
        ...  # pragma: no cover - abstract interface

    @abstractmethod
    def delete_object(self, key: str) -> None:
        """Delete an object (used by file cleanup, SF-9)."""
        ...  # pragma: no cover - abstract interface


class LocalFileStorage(ShareStorage):
    """Transition implementation: stores files in a local directory.

    ``base_url`` should point to the share service's own HTTP endpoint,
    e.g. ``http://localhost:8001/api/v1/share/_local``.  The service
    registers a ``PUT /_local/upload/{key}`` route that calls
    ``put_object`` to persist the file.

    When migrating to MinIO (Phase 4), swap this class for
    ``MinIOStorage`` — all callers are unchanged.
    """

    def __init__(self, base_dir: str, base_url: str) -> None:
        self._base_dir = Path(base_dir).resolve()
        self._base_dir.mkdir(parents=True, exist_ok=True)
        self._base_url = base_url.rstrip("/")

    def _path_for_key(self, key: str) -> Path:
        """Resolve a storage key to a local filesystem path.

        S1 (2026-11-18): the key arrives from a URL path segment
        (``PUT/GET /_local/{upload,download}/{key:path}``), so it is
        untrusted.  Join + resolve, then require the result to stay
        inside ``base_dir`` — otherwise a ``../`` (or absolute) key
        could read/write arbitrary files.  Raises ``ValueError`` on
        escape; callers map it to HTTP 400.
        """
        candidate = (self._base_dir / key).resolve()
        if not candidate.is_relative_to(self._base_dir):
            # 不回显原始 key（来自不可信 URL，可能含敏感路径片段）；
            # 仅打长度供诊断，调用方统一映射为 HTTP 400。
            raise ValueError(
                f"storage key escapes base dir (len={len(key)})"
            )
        return candidate

    def generate_presigned_upload_url(
        self, key: str, expires: int = 1800
    ) -> str:
        return f"{self._base_url}/upload/{key}"

    def generate_presigned_download_url(
        self, key: str, expires: int = 3600
    ) -> str:
        return f"{self._base_url}/download/{key}"

    def object_exists(self, key: str) -> bool:
        return self._path_for_key(key).exists()

    def put_object(
        self, key: str, data: bytes, content_type: str
    ) -> None:
        path = self._path_for_key(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        logger.debug(
            "LocalFileStorage wrote %d bytes to %s", len(data), path
        )

    def get_object(self, key: str) -> bytes:
        path = self._path_for_key(key)
        if not path.exists():
            raise FileNotFoundError(f"Object not found: {key}")
        return path.read_bytes()

    def delete_object(self, key: str) -> None:
        path = self._path_for_key(key)
        if path.exists():
            path.unlink()
            logger.debug("LocalFileStorage deleted %s", path)


# ---------------------------------------------------------------------------
# Singleton instance for the dev service
# ---------------------------------------------------------------------------

# Files are stored under services/share/_local_storage/ (gitignored).
_STORAGE_DIR = Path(__file__).resolve().parent / "_local_storage"
_BASE_URL = "http://localhost:8001/api/v1/share/_local"

storage: ShareStorage = LocalFileStorage(str(_STORAGE_DIR), _BASE_URL)
