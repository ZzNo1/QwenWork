# -*- coding: utf-8 -*-
"""Session-scoped file product / change tracking.

Tracks, per ``session_id``, which files were produced/edited in the session
(``products``, de-duplicated by file path) and every file change operation
(``changes``, one record per operation) with add/delete line counts.

Data is persisted inside the existing :class:`SafeJSONSession` state under the
top-level key ``file_tracker``, so no new storage layer is introduced.

The module relies on a backend that is wired up at workspace startup
(``set_file_tracker_backend``): a :class:`SafeJSONSession` store plus a
``ChatManager`` used to resolve ``user_id``/``channel`` from a ``session_id``
(session_id format: ``channel:user_id[:suffix]``).
"""
from __future__ import annotations

import asyncio
import logging
import os
import time
from pathlib import Path
from typing import Any, Optional
import uuid

from pydantic import BaseModel, Field

from ...config.context import get_current_workspace_dir
from ...constant import WORKING_DIR
from ...utils.json_utils import safe_json_loads as _safe_json_loads
from .session import SafeJSONSession

logger = logging.getLogger(__name__)

_FILE_TRACKER_KEY = "file_tracker"

# File-tracker state is persisted under a fixed global directory (sibling to
# ``workspaces/``) rather than under any single agent's ``workspace_dir``. In a
# multi-agent single-process deployment, ``set_file_tracker_backend`` is a
# global singleton that gets overwritten by the last agent workspace to finish
# initializing; after a restart the surviving workspace may not be the one that
# actually wrote the product records, so reading from a per-workspace session
# dir would miss data. A single global root keeps read/write aligned regardless
# of which agent registered last.
_FILE_TRACKER_ROOT = WORKING_DIR / "file_tracker"

# Cache for the global fallback SafeJSONSession (keyed by save_dir) so reads and
# writes share one instance instead of each opening a fresh, independently cached
# session.
_session_cache: dict[str, Any] = {}

# Fallback identity used when a bare session id (e.g. a sub-agent's
# ``ctx.root_session_id``) cannot be resolved to a chat spec. Sub-agents run in
# a separate request context (often a different process / workspace where the
# parent session's chat may not yet be registered), so we must still persist
# their product/change records. The parent chat reads the same bare id, so a
# direct bare-id write lines up with the read path.
DEFAULT_USER_ID = "default"
DEFAULT_CHANNEL = "console"

# Operations that count as file products/changes.
FILE_OPS = {"write_file", "edit_file", "append_file", "delete_file"}

# Backend wired up at startup: {"session": SafeJSONSession, "chat_manager": ...}
_backend: dict[str, Any] = {}

# Serialize concurrent read-modify-write against the same session's tracker.
_write_locks: dict[str, asyncio.Lock] = {}
_locks_guard = asyncio.Lock()


async def _migrate_legacy_file_tracker_state() -> None:
    """Best-effort migration of legacy per-workspace file-tracker records.

    Before the store was rooted at a fixed global dir, product/change records
    lived inside each agent workspace's ``sessions`` directory. On startup we
    walk ``WORKING_DIR/workspaces/*/sessions`` for JSON files carrying the
    ``file_tracker`` key and copy that key into the new global store, keyed by
    the same ``(session_id, user_id, channel)`` triple used by the live path so
    reads find the migrated data. Existing global records are preserved (the
    migration only fills in missing keys). Failures are logged and never fatal.
    """
    workspaces_dir = WORKING_DIR / "workspaces"
    if not workspaces_dir.is_dir():
        return
    try:
        legacy_session = SafeJSONSession(save_dir=str(_FILE_TRACKER_ROOT))
        migrated = 0
        for ws_dir in workspaces_dir.iterdir():
            sessions_root = ws_dir / "sessions"
            if not sessions_root.is_dir():
                continue
            # Non-recursive scan of session JSON files (mirrors SafeJSONSession
            # layout: sessions/<channel>/<uid>_<sid>.json or sessions/<sid>.json).
            candidate_files: list[Path] = []
            candidate_files.extend(sessions_root.glob("*.json"))
            for ch_dir in sessions_root.iterdir():
                if ch_dir.is_dir():
                    candidate_files.extend(ch_dir.glob("*.json"))
            for f in candidate_files:
                try:
                    data = _safe_json_loads(f.read_text(encoding="utf-8", errors="surrogatepass"), str(f))
                except Exception:  # noqa: BLE001
                    continue
                if not isinstance(data, dict) or _FILE_TRACKER_KEY not in data:
                    continue
                # File name already encodes user_id/session_id; the live path
                # re-derives the key from the chat spec, so we just re-persist
                # the same file_tracker payload under the global store. We map
                # each legacy file by its original (session_id, user_id) parsed
                # from the filename to keep keys stable.
                sid, uid, channel = _parse_legacy_filename(f.name)
                try:
                    await _merge_legacy_state(legacy_session, sid, uid, channel, data[_FILE_TRACKER_KEY])
                    migrated += 1
                except Exception:  # noqa: BLE001
                    logger.warning("Failed to migrate file_tracker from %s", f, exc_info=True)
        if migrated:
            logger.info("[file_tracker] migrated %d legacy session file(s)", migrated)
    except Exception:  # noqa: BLE001
        logger.warning("Legacy file-tracker migration failed", exc_info=True)


def _parse_legacy_filename(name: str) -> tuple[str, str, str]:
    """Recover ``(session_id, user_id, channel)`` hints from a legacy filename.

    SafeJSONSession produces ``{uid}_{sid}.json`` inside an optional
    ``{channel}/`` sub-directory, with ``:`` sanitized to ``--``. We cannot
    perfectly invert the sanitization, but the live read path resolves the real
    ids from the chat spec; here we only need best-effort hints. Default to the
    bare stem so a direct bare-id read still lines up.
    """
    stem = name[:-len(".json")] if name.endswith(".json") else name
    # Files under a channel sub-dir were migrated there by SafeJSONSession; we
    # don't know the channel from the name alone, so default to console.
    if "_" in stem:
        uid, _, sid = stem.partition("_")
        return sid, uid, "console"
    return stem, DEFAULT_USER_ID, "console"


async def _merge_legacy_state(
    session: Any,
    session_id: str,
    user_id: str,
    channel: str,
    payload: dict[str, Any],
) -> None:
    """Merge a legacy ``file_tracker`` payload into the global store if absent."""
    existing = await session.get_session_state_dict(session_id, user_id, channel)
    if existing.get(_FILE_TRACKER_KEY) is not None:
        return  # already migrated / written live
    await session.update_session_state(
        key=_FILE_TRACKER_KEY,
        value=payload,
        session_id=session_id,
        user_id=user_id,
        channel=channel,
    )


def set_file_tracker_backend(
    workspace: Any,
    chat_manager: Any,
    session: Any = None,
) -> None:
    """Wire up the persistence backend used by ``record_file_change``.

    Called once per workspace startup (see ``create_chat_service``). The
    ``workspace`` is retained for relative-path resolution and diagnostics, but
    the file-tracker store itself is rooted at a fixed global directory (see
    ``_get_session``), so it is no longer overwritten by whichever agent
    workspace registers last.

    ``session`` lets a caller override the store (used by tests to point at a
    temp dir). In production it is ``None``, so ``_get_session`` falls back to
    the fixed global ``WORKING_DIR/file_tracker`` directory.
    """
    _backend["workspace"] = workspace
    _backend["chat_manager"] = chat_manager
    _backend["_session"] = session
    logger.info(
        "[file_tracker] backend wired: chat_manager=%r repo=%r",
        type(chat_manager).__name__,
        getattr(getattr(chat_manager, "_repo", None), "_path", None),
    )
    # Migrate once per process (guarded by a flag) so legacy records survive
    # the move to the global store.
    if session is None and not _backend.get("_migrated"):
        _backend["_migrated"] = True
        try:
            _ = asyncio.get_event_loop().create_task(_migrate_legacy_file_tracker_state())
        except RuntimeError:
            # No running loop yet; run synchronously. The migration is
            # best-effort and tolerant of partial results.
            asyncio.run(_migrate_legacy_file_tracker_state())


def _line_count(text: str) -> int:
    """Count logical lines in ``text`` (non-empty string is at least 1 line)."""
    if not text:
        return 0
    return text.count("\n") + 1


def _normalize_path(file_path: str) -> str:
    """Canonicalize a file path used as the tracker key.

    File tools may record the same physical file with differing representations
    (absolute vs. relative to the workspace, trailing separators, ``/./``,
    case, etc.). Collapsing them to a single canonical absolute key ensures one
    physical file maps to exactly one product entry, regardless of which tool or
    path variant recorded it.

    Relative paths are resolved against the active workspace directory (the same
    base the file IO tools use via ``_resolve_file_path``), so a relative path
    and its absolute counterpart still map to the same key. Resolution uses
    ``os.path`` (not ``Path.resolve``) so we do NOT require the file to exist and
    do not follow symlinks, keeping the key stable for files that are created
    later in the same turn.
    """
    if not file_path:
        return file_path
    p = os.path.normpath(file_path)
    if not os.path.isabs(p):
        workspace_dir = get_current_workspace_dir() or WORKING_DIR
        p = os.path.normpath(workspace_dir / p)
    return os.path.normcase(os.path.abspath(p))


class FileChangeRecord(BaseModel):
    """A single file change operation within a session."""

    file_path: str
    op: str  # write | edit | append | delete
    session_id: str
    timestamp: float
    add_lines: int = 0
    del_lines: int = 0
    size: Optional[int] = None


class FileProductEntry(BaseModel):
    """A file produced/edited in a session (de-duplicated by file path)."""

    file_path: str
    first_op: str
    last_op: str
    session_id: str
    first_at: float
    last_at: float
    size: Optional[int] = None


class FileTrackerState(BaseModel):
    """Aggregated per-session file tracking state."""

    session_id: str = ""
    products: dict[str, FileProductEntry] = Field(default_factory=dict)
    changes: list[FileChangeRecord] = Field(default_factory=list)


def _count_lines_for_op(
    op: str,
    *,
    content: str = "",
    old_text: str = "",
    new_text: str = "",
) -> tuple[int, int]:
    """Compute (add_lines, del_lines) for a given operation.

    - write/append: all written content counts as additions.
    - edit: new_text additions, old_text deletions.
    - delete: all removed content counts as deletions.
    """
    if op == "edit_file":
        return _line_count(new_text), _line_count(old_text)
    if op == "delete_file":
        return 0, _line_count(content)
    # write_file / append_file
    return _line_count(content), 0


def _get_session() -> Any:
    """Return the SafeJSONSession used for file-tracker persistence.

    Resolution order:
      1. An explicitly injected ``session`` (set via ``set_file_tracker_backend``
         — used by tests against a temp dir, and could be wired in production to
         keep per-workspace storage).
      2. A fixed global directory (``WORKING_DIR/file_tracker``) that is
         independent of any single agent workspace, so reads and writes line up
         even when multiple agent workspaces share one process and overwrite the
         global ``_backend["workspace"]`` at startup (which previously caused the
         post-restart read path to point at the wrong workspace and miss records).

    A module-level cache keeps the global fallback a single instance so that
    concurrent reads and writes share in-memory state (each ``SafeJSONSession``
    call opens its own file handle / cache).
    """
    injected = _backend.get("_session")
    if injected is not None:
        return injected
    try:
        cached = _session_cache.get(str(_FILE_TRACKER_ROOT))
        if cached is not None:
            return cached
        sess = SafeJSONSession(save_dir=str(_FILE_TRACKER_ROOT))
        _session_cache[str(_FILE_TRACKER_ROOT)] = sess
        return sess
    except Exception:  # noqa: BLE001
        logger.warning("Failed to construct file-tracker session", exc_info=True)
        return None


def _get_file_tracker_workspace_dir() -> Optional[str]:
    """Resolve a base dir for relative-path existence checks.

    Uses the wired workspace's ``workspace_dir`` when present, but returns
    ``None`` (rather than a guessed global path) when unavailable. A ``None``
    base dir makes ``_drop_missing_files`` keep entries conservatively instead of
    wrongly dropping them, which previously happened when the fallback pointed
    at ``WORKING_DIR`` while the tracked file lived under a different workspace.
    A caller-supplied ``workspace_dir`` still takes precedence via
    ``_drop_missing_files``.
    """
    ws = _backend.get("workspace")
    ws_dir = getattr(ws, "workspace_dir", None)
    return str(ws_dir) if ws_dir else None


async def _resolve_ids(
    session_id: str,
) -> Optional[tuple[str, str, str, str]]:
    """Resolve (user_id, channel, chat_id, canonical_session_id) from a session_id.

    Returns ``None`` when the backend is not wired up or the chat cannot be
    found, so callers can skip recording.

    ``canonical_session_id`` is the chat's own ``session_id`` (``channel:user_id``
    form). Callers MUST use it as the storage key so that records written from a
    bare tool-layer id line up with the canonical id used by read paths.
    """
    session = _get_session()
    chat_manager = _backend.get("chat_manager")
    if session is None or chat_manager is None:
        return None
    try:
        parts = session_id.split(":", 1)
        if len(parts) == 2:
            # Canonical form: "channel:user_id"
            channel = parts[0]
            logger.info(
                "[file_tracker] resolving session_id=%s channel=%s",
                session_id,
                channel,
            )
            chat_id = await chat_manager.get_chat_id_by_session(
                session_id, channel=channel
            )
        else:
            # Tool layer passes a bare id (e.g. "<timestamp>-<rand>") without the
            # "channel:" prefix. Chat specs store this bare id as their
            # ``session_id``, so resolve by session_id.
            logger.info(
                "[file_tracker] resolving bare session_id=%s as session_id",
                session_id,
            )
            chat_id = await _resolve_by_bare_id(chat_manager, session_id)

        if not chat_id:
            logger.info(
                "[file_tracker] no chat found for session_id=%s", session_id
            )
            return None
        chat = await chat_manager.get_chat(chat_id)
        if chat is None:
            logger.info("[file_tracker] chat spec missing for chat_id=%s", chat_id)
            return None
        logger.info(
            "[file_tracker] resolved chat_id=%s user_id=%s channel=%s",
            chat_id,
            chat.user_id,
            chat.channel,
        )
        return chat.user_id, chat.channel, chat_id, chat.session_id
    except Exception:  # noqa: BLE001
        logger.warning("Failed to resolve session ids", exc_info=True)
        return None


async def _resolve_by_bare_id(chat_manager: Any, bare_id: str) -> Optional[str]:
    """Fallback resolution for bare session ids (no ``channel:`` prefix).

    The tool layer exposes ``ctx.root_session_id`` as a bare id (e.g.
    ``"<timestamp>-<rand>"``). In this deployment chat specs are stored with
    that bare id as their ``session_id`` field (while ``user_id`` is an
    unreliable value such as ``"default"``), so we match on ``session_id``
    rather than ``user_id``. Return the chat_id of the most recently updated
    matching chat.
    """
    try:
        # Real ChatManager keeps a repository at ``self._repo``; some stand-ins
        # expose ``filter_chats`` directly on the manager. Support both.
        repo = getattr(chat_manager, "_repo", None)
        if repo is not None and hasattr(repo, "filter_chats"):
            all_chats = await repo.filter_chats()
        elif hasattr(chat_manager, "filter_chats"):
            all_chats = await chat_manager.filter_chats()
        else:
            logger.warning(
                "[file_tracker] chat_manager has no repository, cannot resolve by bare id"
            )
            return None
        chats = [c for c in all_chats if c.session_id == bare_id]
        if not chats:
            # Diagnostics: dump what IS in the repo so we can see the mismatch.
            logger.warning(
                "[file_tracker] no chat by session_id=%s. repo has %d chat(s): %s",
                bare_id,
                len(all_chats),
                [(c.session_id, c.user_id, c.id) for c in all_chats][:20],
            )
            return None
        return max(
            chats, key=lambda c: getattr(c, "updated_at", 0)
        ).id
    except Exception:  # noqa: BLE001
        logger.warning("Failed to resolve chat by bare id", exc_info=True)
        return None


async def _get_lock(session_id: str) -> asyncio.Lock:
    async with _locks_guard:
        lock = _write_locks.get(session_id)
        if lock is None:
            lock = asyncio.Lock()
            _write_locks[session_id] = lock
        return lock


def _is_bare_id(session_id: str) -> bool:
    """A bare id has no ``channel:`` prefix (e.g. ``<ts>-<rand>``)."""
    return ":" not in session_id


def _fallback_ids(
    session_id: str,
    user_id: Optional[str] = None,
) -> tuple[str, str, str, str]:
    """Direct (user_id, channel, chat_id, canonical) for a bare id.

    ``user_id`` is the *agent* identity (e.g. ``study_agent_01``) passed in by
    the caller. It is used as the session-storage partition so that different
    agents keep isolated file-tracker state for the same session id. Defaults to
    ``DEFAULT_USER_ID`` only when no agent id is known.
    """
    return (
        user_id or DEFAULT_USER_ID,
        DEFAULT_CHANNEL,
        session_id,
        session_id,
    )


async def load_tracker_state(
    session_id: str,
    *,
    user_id: Optional[str] = None,
) -> Optional[FileTrackerState]:
    """Load the tracker state for a session (None if unavailable).

    ``user_id`` is the agent identity used as the storage partition. When a bare
    session id cannot be resolved to a chat spec (sub-agent / cross-process /
    post-restart), the caller-supplied ``user_id`` takes precedence over the
    hardcoded ``DEFAULT_USER_ID`` so the read path matches the agent that wrote
    the data.
    """
    session = _get_session()
    ids = await _resolve_ids(session_id)
    if ids is None and session is not None and _is_bare_id(session_id):
        # Parent/sub-agent bare id path: read directly so a sub-agent's writes
        # (persisted under the same bare id) are visible to the parent chat.
        ids = _fallback_ids(session_id, user_id)
    if session is None or ids is None:
        return None
    user_id, channel, _, canonical = ids
    # Read with the canonical id so it matches what the write path stored.
    session_id = canonical
    try:
        state_dict = await session.get_session_state_dict(
            session_id, user_id, channel
        )
        raw = state_dict.get(_FILE_TRACKER_KEY) if state_dict else None
        if isinstance(raw, dict):
            state = FileTrackerState.model_validate(raw)
            logger.info(
                "[file_tracker] loaded state session=%s products=%d changes=%d",
                session_id,
                len(state.products),
                len(state.changes),
            )
            return state
        logger.info(
            "[file_tracker] no tracker key in session=%s (raw=%s)",
            session_id,
            type(raw).__name__,
        )
    except Exception:  # noqa: BLE001
        logger.warning("Failed to load file tracker state", exc_info=True)
    return None


async def save_tracker_state(
    session_id: str,
    state: FileTrackerState,
    *,
    user_id: Optional[str] = None,
) -> None:
    """Persist the tracker state back into the session state.

    ``user_id`` is the agent identity used as the storage partition. When a bare
    session id cannot be resolved to a chat spec (sub-agent / cross-process /
    post-restart), the caller-supplied ``user_id`` takes precedence over the
    hardcoded ``DEFAULT_USER_ID`` so the write path matches the agent that owns
    the data.
    """
    session = _get_session()
    ids = await _resolve_ids(session_id)
    if ids is None and session is not None and _is_bare_id(session_id):
        # Sub-agent running in a separate context where the parent session's
        # chat is not registered: still persist under the bare id so the parent
        # chat (which reads by the same bare id) can aggregate these products.
        ids = _fallback_ids(session_id, user_id)
    if session is None or ids is None:
        logger.warning(
            "[file_tracker] skip save: cannot resolve session_id=%s", session_id
        )
        return
    resolved_user_id, channel, _, canonical = ids
    # Prefer the caller-supplied user_id (e.g. X-Agent-Id from the API layer or
    # the agent id from the tool layer) so reads/writes land in the same partition.
    user_id = user_id or resolved_user_id
    # Store under the canonical id so the read path (which uses chat.session_id)
    # finds the same file.
    session_id = canonical
    await session.update_session_state(
        key=_FILE_TRACKER_KEY,
        value=state.model_dump(),
        session_id=session_id,
        user_id=user_id,
        channel=channel,
    )
    logger.info(
        "[file_tracker] persisted state session=%s products=%d changes=%d",
        session_id,
        len(state.products),
        len(state.changes),
    )


async def record_file_change(
    *,
    session_id: str,
    tool_name: str,
    file_path: str,
    content: str = "",
    old_text: str = "",
    new_text: str = "",
    user_id: Optional[str] = None,
) -> None:
    """Record a file operation against the session's tracker.

    No-op for non-file operations or when ``session_id`` is missing / cannot
    be resolved. Wrapped so failures only log and never affect the file tool
    result.

    ``user_id`` is the agent identity (e.g. ``study_agent_01``) used as the
    storage partition. Pass the real agent id so writes from different agents
    stay isolated and the read path can find them.
    """
    if tool_name not in FILE_OPS or not session_id:
        logger.debug(
            "[file_tracker] skip op tool=%s session=%r", tool_name, session_id
        )
        return
    # Canonicalize the path so the same physical file is always tracked under a
    # single key, regardless of absolute/relative/trailing-slash variants.
    file_path = _normalize_path(file_path)
    add_lines, del_lines = _count_lines_for_op(
        tool_name,
        content=content,
        old_text=old_text,
        new_text=new_text,
    )
    logger.info(
        "[file_tracker] record_file_change start op=%s path=%s session=%s (+%d/-%d) user_id=%s",
        tool_name,
        file_path,
        session_id,
        add_lines,
        del_lines,
        user_id,
    )
    try:
        lock = await _get_lock(session_id)
        async with lock:
            state = await load_tracker_state(session_id, user_id=user_id)
            if state is None:
                state = FileTrackerState(session_id=session_id)
            now = time.time()
            prod = state.products.get(file_path)
            if prod is None:
                state.products[file_path] = FileProductEntry(
                    file_path=file_path,
                    first_op=tool_name,
                    last_op=tool_name,
                    session_id=session_id,
                    first_at=now,
                    last_at=now,
                )
            else:
                prod.last_op = tool_name
                prod.last_at = now
            state.changes.append(
                FileChangeRecord(
                    file_path=file_path,
                    op=tool_name,
                    session_id=session_id,
                    timestamp=now,
                    add_lines=add_lines,
                    del_lines=del_lines,
                )
            )
            await save_tracker_state(session_id, state, user_id=user_id)
    except Exception:  # noqa: BLE001
        logger.warning("Failed to record file change", exc_info=True)


async def record_product(
    *,
    session_id: str,
    file_path: str,
    tool_name: str = "generate_file",
    user_id: Optional[str] = None,
) -> None:
    """Record a generated product file without appending a change record.

    Used for artifacts produced outside the four intercepted file tools
    (e.g. Office documents packed by ``scripts/office/pack.py`` via raw
    ``zipfile`` I/O, or rewritten by a ``soffice`` subprocess). Those writes
    bypass ``write_file``/``edit_file``/``append_file``, so they never reach
    ``record_file_change`` — and when they do, the caller often wants the
    product card populated but does *not* want a noisy "change" line.

    This intentionally only upserts ``state.products`` (deduplicated by
    normalized path) and never touches ``state.changes``.
    """
    if not session_id:
        logger.debug("[file_tracker] skip product record session=%r", session_id)
        return
    file_path = _normalize_path(file_path)
    logger.info(
        "[file_tracker] record_product start path=%s session=%s tool=%s user_id=%s",
        file_path,
        session_id,
        tool_name,
        user_id,
    )
    try:
        lock = await _get_lock(session_id)
        async with lock:
            state = await load_tracker_state(session_id, user_id=user_id)
            if state is None:
                state = FileTrackerState(session_id=session_id)
            now = time.time()
            prod = state.products.get(file_path)
            if prod is None:
                state.products[file_path] = FileProductEntry(
                    file_path=file_path,
                    first_op=tool_name,
                    last_op=tool_name,
                    session_id=session_id,
                    first_at=now,
                    last_at=now,
                )
            else:
                prod.last_op = tool_name
                prod.last_at = now
            await save_tracker_state(session_id, state, user_id=user_id)
    except Exception:  # noqa: BLE001
        logger.warning("Failed to record product", exc_info=True)


async def get_file_summary_for_chat(
    chat_id: str,
    chat_manager: Any = None,
    workspace_dir: Optional[str] = None,
    user_id: Optional[str] = None,
) -> Optional[FileTrackerState]:
    """Load tracker state for a chat, resolving chat UUID to session_id.

    Supports two kinds of incoming ``chat_id`` values:

    1. A bare session id (``<timestamp>-<random>``): the same id that is used
       as the on-disk file name suffix and the ``file_tracker.session_id`` field.
    2. A chat UUID (``ChatSpec.id``): the value that the frontend currently
       passes to ``GET /chats/{chat_id}/file-summary``.

    The implementation tries a direct bare-id read first, then falls back to the
    chat registry. This makes the endpoint resilient to restart while remaining
    compatible with the existing frontend routing/URL scheme.

    Tracked files whose path no longer exists on disk (e.g. the user manually
    deleted/renamed the file after it was tracked) are dropped from the *returned*
    summary only — the persisted session data is left intact. Existence checks
    use ``workspace_dir`` (or ``_backend["workspace"].workspace_dir``) to resolve
    relative paths. When no base dir is available the entry is kept conservatively
    (we cannot prove the file is missing).

    Args:
        chat_id: bare session id or chat UUID.
        chat_manager: the request-scoped ChatManager. Prefer passing it in
            (injected via FastAPI ``Depends``). Falls back to the module-level
            ``_backend`` registry if not provided, which may be empty at request
            time if the workspace service factory has not run yet.
        workspace_dir: base directory used to resolve relative file paths for the
            existence check. Defaults to the wired workspace's ``workspace_dir``.
    """
    # If chat_id is already a bare session id (used as the disk file suffix),
    # read it directly. A bare id is never a valid UUID, so we only treat a
    # UUID-shaped value as a chat UUID.
    is_chat_uuid = _looks_like_uuid(chat_id)
    if not is_chat_uuid:
        state = await load_tracker_state(chat_id, user_id=user_id)
        if state is not None:
            return _drop_missing_files(state, workspace_dir)

    # chat_id is a chat UUID (the value the frontend currently passes): look up
    # its session_id via the registry, then read the tracker state by that id.
    if chat_manager is None:
        chat_manager = _backend.get("chat_manager")
    if chat_manager is None:
        return None

    try:
        chat = await chat_manager.get_chat(chat_id)
        if chat is not None and chat.session_id:
            logger.info(
                "[file_tracker] summary: chat=%s -> session=%s",
                chat_id,
                chat.session_id,
            )
            state = await load_tracker_state(chat.session_id, user_id=user_id)
            if state is not None:
                return _drop_missing_files(state, workspace_dir)
    except Exception:  # noqa: BLE001
        logger.warning("Failed to resolve file summary for chat", exc_info=True)
    return None


def _drop_missing_files(
    state: FileTrackerState,
    workspace_dir: Optional[str] = None,
) -> FileTrackerState:
    """Return a copy of *state* with entries whose file path no longer exists.

    Only the returned snapshot is filtered; the persisted session data is
    untouched. Relative paths are resolved against ``workspace_dir`` (or the
    wired workspace's ``workspace_dir``). **Absolute paths are checked
    directly regardless of the base dir** — a missing absolute path can be
    proven missing without any base. Only relative-path entries are kept
    conservatively when no base dir can be determined (we cannot prove the
    file is missing).
    """
    if workspace_dir is None:
        workspace_dir = _get_file_tracker_workspace_dir()

    def _resolve(fp: str) -> tuple[bool, Optional[int]]:
        """Return (exists, size_bytes) for a tracked file path.

        Absolute paths are probed as-is; relative paths need ``workspace_dir``
        and are conservatively reported as existing (size unknown) when no
        base dir is available.
        """
        if not fp:
            return False, None
        try:
            candidate = Path(fp)
            if not candidate.is_absolute():
                if not workspace_dir:
                    # 无法解析相对路径：保守保留（无法证明缺失）
                    return True, None
                candidate = Path(workspace_dir) / fp
            if not candidate.is_file():
                return False, None
            return True, candidate.stat().st_size
        except OSError:  # noqa: BLE001
            return False, None

    sized_products: dict[str, FileProductEntry] = {}
    for k, v in state.products.items():
        exists, size = _resolve(v.file_path)
        if not exists:
            continue
        sized_products[k] = v.model_copy(update={"size": size})

    sized_changes: list[FileChangeRecord] = []
    for c in state.changes:
        exists, size = _resolve(c.file_path)
        if not exists:
            continue
        sized_changes.append(c.model_copy(update={"size": size}))

    dropped = (len(state.products) - len(sized_products)) + (
        len(state.changes) - len(sized_changes)
    )
    if dropped:
        logger.info(
            "[file_tracker] summary dropped %d missing-file entr(y/ies)",
            dropped,
        )
    return FileTrackerState(
        session_id=state.session_id,
        products=sized_products,
        changes=sized_changes,
    )


def _looks_like_uuid(value: str) -> bool:
    """Return True if *value* is a valid UUID string.

    Bare session ids (``<timestamp>-<random>``, e.g. ``1785984585787-g6ynbk6``)
    are not valid UUIDs, so this cleanly distinguishes a chat UUID from a bare
    session id without relying on a brittle prefix check.
    """
    try:
        _ = uuid.UUID(value)
        return True
    except (ValueError, AttributeError, TypeError):
        return False

