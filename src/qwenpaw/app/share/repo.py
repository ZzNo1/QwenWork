# -*- coding: utf-8 -*-
"""ShareRecordRepo — local JSON persistence for share records.

Each agent gets its own ``shares.json`` inside its workspace directory.
The file stores a ``version`` marker and a flat list of
:class:`LocalShareRecord` objects.  All writes are atomic (tmp + rename).
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from pydantic import BaseModel, Field
from ...utils.io_utils import (
    get_path_lock,
    read_json,
    run_sync_io,
    write_json_atomic,
)
from .schemas import LocalShareRecord

logger = logging.getLogger(__name__)

# Default file name in the agent's share data directory.
_SHARES_FILENAME = "shares.json"


class _SharesFile(BaseModel):
    """Top-level container for the ``shares.json`` persistence file."""

    version: int = Field(default=1, frozen=True)
    records: list[LocalShareRecord] = Field(default_factory=list)


class ShareRecordRepo:
    """JSON file-based repository for local share records.

    Mutations (insert/update/delete) are serialized by a process-local
    asyncio lock shared per ``shares.json`` path; writes use atomic
    temp-file + rename.
    """

    def __init__(self, data_dir: Path | str) -> None:
        if isinstance(data_dir, str):
            data_dir = Path(data_dir)
        self._data_dir = data_dir.expanduser().resolve()
        self._path = self._data_dir / _SHARES_FILENAME
        self._lock = get_path_lock(self._path)
        self._data_dir.mkdir(parents=True, exist_ok=True)

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def load(self) -> _SharesFile:
        """Load all share records without blocking the event loop."""
        return await run_sync_io(self._load_sync)

    async def save(self, shares_file: _SharesFile) -> None:
        """Atomically persist records without blocking the event loop."""
        await run_sync_io(self._save_sync, shares_file)

    async def find_by_id(
        self,
        record_id: str,
    ) -> Optional[LocalShareRecord]:
        """Find a single record by its ID."""
        sf = await self.load()
        for rec in sf.records:
            if rec.record_id == record_id:
                return rec
        return None

    async def find_by_chat_id(
        self,
        chat_id: str,
    ) -> list[LocalShareRecord]:
        """Find all records for a given chat."""
        sf = await self.load()
        return [r for r in sf.records if r.chat_id == chat_id]

    async def insert(self, record: LocalShareRecord) -> None:
        """Append a new record to the file."""
        async with self._lock:
            sf = await self.load()
            sf.records.append(record)
            await self.save(sf)

    async def update(self, record: LocalShareRecord) -> bool:
        """Replace an existing record by ID. Returns False if not found."""
        async with self._lock:
            sf = await self.load()
            for i, rec in enumerate(sf.records):
                if rec.record_id == record.record_id:
                    record.updated_at = datetime.now(timezone.utc)
                    sf.records[i] = record
                    await self.save(sf)
                    return True
            return False

    async def delete(self, record_id: str) -> bool:
        """Remove a record by ID. Returns False if not found."""
        async with self._lock:
            sf = await self.load()
            original_len = len(sf.records)
            sf.records = [r for r in sf.records if r.record_id != record_id]
            if len(sf.records) == original_len:
                return False
            await self.save(sf)
            return True

    async def list_all(self) -> list[LocalShareRecord]:
        """Return all records (sorted newest-first by created_at)."""
        sf = await self.load()
        return sorted(
            sf.records,
            key=lambda r: r.created_at,
            reverse=True,
        )

    # ------------------------------------------------------------------
    # Internal
    # ------------------------------------------------------------------

    def _load_sync(self) -> _SharesFile:
        """Load and validate share records in a single worker-thread op."""
        if not self._path.exists():
            return _SharesFile()
        return _SharesFile.model_validate(read_json(self._path))

    def _save_sync(self, shares_file: _SharesFile) -> None:
        """Serialize and atomically save records in one worker-thread op."""
        write_json_atomic(
            self._path,
            shares_file.model_dump(mode="json"),
            sort_keys=True,
        )
