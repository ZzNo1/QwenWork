# -*- coding: utf-8 -*-
"""Unit tests for session-scoped file product / change tracking.

These tests wire up a fake ``ChatManager`` plus a real on-disk
``SafeJSONSession`` (under a tmp dir) as the file-tracker backend, then drive
``record_file_change`` and ``get_file_summary_for_chat`` directly. They verify
the core logic (line counting, de-duplication, persistence, chat-UUID to
session-id resolution) without needing a full app server. The HTTP
``/file-summary`` endpoint (in ``api.py``) delegates to
``get_file_summary_for_chat``, so these tests also cover the API behavior.
"""
from __future__ import annotations

import tempfile
from pathlib import Path
from types import SimpleNamespace

import pytest

from qwenpaw.app.chats.file_tracker import (
    FILE_OPS,
    FileTrackerState,
    _backend,
    _count_lines_for_op,
    _normalize_path,
    get_file_summary_for_chat,
    load_tracker_state,
    record_file_change,
    set_file_tracker_backend,
)
from qwenpaw.app.chats.session import SafeJSONSession


def make_request(agent_id: str | None = None) -> SimpleNamespace:
    """Build a minimal request stub carrying the ``X-Agent-Id`` header."""
    headers = {}
    if agent_id is not None:
        headers["X-Agent-Id"] = agent_id
    return SimpleNamespace(headers=headers)


class _FakeChatManager:
    """Minimal ChatManager stand-in for tests.

    Maps a session_id -> (chat_id, user_id, channel) so the tracker can
    resolve identifiers without a real repository.
    """

    def __init__(self) -> None:
        self._by_session: dict[str, tuple[str, str, str]] = {}

    def register(self, session_id: str, chat_id: str, user_id: str, channel: str) -> None:
        self._by_session[session_id] = (chat_id, user_id, channel)

    async def get_chat_id_by_session(self, session_id: str, channel: str) -> str | None:
        entry = self._by_session.get(session_id)
        if entry is None:
            return None
        _chat_id, _uid, _chan = entry
        return _chat_id

    async def get_chat(self, chat_id: str):
        for session_id, (c_id, uid, chan) in self._by_session.items():
            if c_id == chat_id:
                spec = _ChatSpec(session_id=session_id, user_id=uid, channel=chan)
                spec.id = c_id  # chat id (UUID) must match what we registered
                return spec
        return None

    async def filter_chats(self, user_id: str | None = None, channel: str | None = None):
        out = []
        for session_id, (c_id, uid, chan) in self._by_session.items():
            if user_id is not None and uid != user_id:
                continue
            if channel is not None and chan != channel:
                continue
            spec = _ChatSpec(session_id=session_id, user_id=uid, channel=chan)
            spec.id = c_id  # chat id (UUID)
            out.append(spec)
        return out


class _ChatSpec:
    def __init__(self, session_id: str, user_id: str, channel: str) -> None:
        self.id = session_id  # stand-in chat id (UUID) for tests
        self.session_id = session_id
        self.user_id = user_id
        self.channel = channel


@pytest.fixture
def backend(tmp_path: Path):
    """Wire a fake chat manager + real on-disk session store as the backend."""
    save_dir = tempfile.mkdtemp(dir=str(tmp_path))
    session = SafeJSONSession(save_dir=save_dir)
    cm = _FakeChatManager()
    set_file_tracker_backend(workspace=_WorkspaceStub(session), chat_manager=cm, session=session)
    yield cm
    _backend.clear()


class _WorkspaceStub:
    def __init__(self, session: SafeJSONSession) -> None:
        self.session = session


# --------------------------------------------------------------------------- #
# Pure logic tests (no persistence)                                            #
# --------------------------------------------------------------------------- #


def test_line_counting():
    assert _count_lines_for_op("write_file", content="a\nb\nc") == (3, 0)
    assert _count_lines_for_op("append_file", content="x\ny") == (2, 0)
    assert _count_lines_for_op("edit_file", old_text="a\nb", new_text="a\nb\nc") == (3, 2)
    assert _count_lines_for_op("delete_file", content="a\nb\nc\nd") == (0, 4)
    assert _count_lines_for_op("write_file", content="") == (0, 0)


def test_drop_missing_files_probes_absolute_paths_without_base(tmp_path: Path):
    """Absolute paths are provable missing without any base dir and must be
    dropped; relative paths stay conservative (kept, size unknown) when no
    base dir is available. Regression guard for ghost artifacts showing up
    in the share file-selection UI after the user deleted the files."""
    from qwenpaw.app.chats.file_tracker import (
        FileProductEntry,
        _drop_missing_files,
    )

    def _entry(path: str) -> FileProductEntry:
        return FileProductEntry(
            file_path=path,
            first_op="write_file",
            last_op="write_file",
            session_id="s1",
            first_at=0.0,
            last_at=0.0,
        )

    existing = tmp_path / "real.txt"
    existing.write_bytes(b"x")
    state = FileTrackerState(
        session_id="s1",
        products={
            "abs-existing": _entry(str(existing)),
            "abs-ghost": _entry(str(tmp_path / "ghost.txt")),
            "relative": _entry("some/relative.txt"),
        },
        changes=[],
    )

    out = _drop_missing_files(state, workspace_dir=None)

    assert set(out.products) == {"abs-existing", "relative"}
    assert out.products["abs-existing"].size == 1
    assert out.products["relative"].size is None


async def test_non_file_op_is_noop():
    # web_search is not a tracked op -> returns immediately, no exception.
    await record_file_change(
            session_id="console:u",
            tool_name="web_search",
            file_path="/tmp/x",
        )


async def test_record_without_backend_is_silent_noop():
    """If the backend was never wired up (e.g. service registration missed),
    record_file_change must not raise and must not persist anything."""
    _backend.clear()
    try:
        await record_file_change(
                session_id="console:u",
                tool_name="write_file",
                file_path="/tmp/x",
                content="a\nb",
            )
    finally:
        _backend.clear()


# --------------------------------------------------------------------------- #
# Persistence + aggregation tests                                             #
# --------------------------------------------------------------------------- #


async def test_absolute_and_relative_paths_merge_into_one_product(
    backend: _FakeChatManager,
    tmp_path: Path,
):
    """The same physical file recorded with differing path variants (absolute
    vs relative, trailing slash, ./) must collapse into a single product entry,
    not duplicate. Relative paths resolve against the active workspace dir,
    exactly like the file IO tools do."""
    from qwenpaw.app.chats.file_tracker import _normalize_path
    from qwenpaw.config.context import set_current_workspace_dir

    workspace = tmp_path / "workspace"
    workspace.mkdir()
    token = set_current_workspace_dir(workspace)
    try:
        session_id = "console:user-merge"
        chat_id = "chat-uuid-merge"
        backend.register(session_id, chat_id, "user-merge", "console")

        base = str(workspace / "电影介绍.md")
        # The tracked file must exist on disk: the summary drops entries
        # whose (absolute) path no longer exists.
        (workspace / "电影介绍.md").write_text("line1\nline2", encoding="utf-8")
        assert _normalize_path(base) == _normalize_path("电影介绍.md") == _normalize_path(
            "./电影介绍.md/"
        )
        await record_file_change(
            session_id=session_id,
            tool_name="write_file",
            file_path=base,
            content="line1\nline2",
        )
        # Same file, relative path (as edit_file may pass the raw model input).
        await record_file_change(
            session_id=session_id,
            tool_name="edit_file",
            file_path="电影介绍.md",
            old_text="line1",
            new_text="line1\nline1b",
        )
        # Same file again via a redundant "./" + trailing-slash variant.
        await record_file_change(
            session_id=session_id,
            tool_name="append_file",
            file_path="./电影介绍.md/",
            content="x\ny",
        )

        state = await get_file_summary_for_chat(chat_id)
        assert state is not None
        # All three ops refer to the same physical file -> exactly one product.
        assert len(state.products) == 1, state.products.keys()
        (prod,) = state.products.values()
        assert prod.first_op == "write_file"
        assert prod.last_op == "append_file"
        # Three operations are still recorded individually.
        assert len(state.changes) == 3
    finally:
        set_current_workspace_dir(None)


async def test_write_then_summary(backend: _FakeChatManager, tmp_path: Path):
    session_id = "console:user-1"
    chat_id = "chat-uuid-1"
    backend.register(session_id, chat_id, "user-1", "console")

    # The summary drops entries whose path no longer exists on disk, so the
    # recorded files must be real (created under tmp_path).
    a_md = tmp_path / "a.md"
    b_py = tmp_path / "b.py"
    a_md.write_text("line1\nline2\nline3", encoding="utf-8")
    b_py.write_text("x\ny", encoding="utf-8")
    a_key = _normalize_path(str(a_md))
    b_key = _normalize_path(str(b_py))

    await record_file_change(session_id=session_id, tool_name="write_file", file_path=str(a_md), content="line1\nline2\nline3")
    await record_file_change(session_id=session_id, tool_name="edit_file", file_path=str(a_md), old_text="line1", new_text="line1\nline1b")
    await record_file_change(session_id=session_id, tool_name="append_file", file_path=str(b_py), content="x\ny")

    state = await get_file_summary_for_chat(chat_id)
    assert state is not None
    # Products de-duplicated by path: a.md + b.py => 2 products
    assert set(state.products.keys()) == {a_key, b_key}
    # Changes: 3 operations => 3 change records
    assert len(state.changes) == 3

    a_prod = state.products[a_key]
    assert a_prod.first_op == "write_file"
    assert a_prod.last_op == "edit_file"

    # Verify line counts are persisted correctly.
    by_op = {(c.op, c.file_path): c for c in state.changes}
    assert by_op[("write_file", a_key)].add_lines == 3
    assert by_op[("edit_file", a_key)].add_lines == 2  # line1 + line1b
    assert by_op[("edit_file", a_key)].del_lines == 1  # line1
    assert by_op[("append_file", b_key)].add_lines == 2


async def test_persistence_survives_reload(
    backend: _FakeChatManager, tmp_path: Path
):
    """Data written via one backend instance is readable via a fresh one."""
    session_id = "console:user-2"
    chat_id = "chat-uuid-2"
    backend.register(session_id, chat_id, "user-2", "console")
    c_key = _normalize_path(str(tmp_path / "c.txt"))
    (tmp_path / "c.txt").write_text("hello\nworld", encoding="utf-8")
    await record_file_change(session_id=session_id, tool_name="write_file", file_path=str(tmp_path / "c.txt"), content="hello\nworld")

    # Simulate a fresh process: clear module cache, build a NEW backend that
    # points at the SAME on-disk save_dir (re-injected as the file-tracker store).
    save_dir = _backend["workspace"].session.save_dir
    _backend.clear()
    new_session = SafeJSONSession(save_dir=save_dir)
    set_file_tracker_backend(workspace=_WorkspaceStub(new_session), chat_manager=backend, session=new_session)

    state = await get_file_summary_for_chat(chat_id)
    assert state is not None
    assert c_key in state.products
    assert state.changes[0].add_lines == 2


async def test_missing_chat_returns_none(backend: _FakeChatManager):
    # chat_id not registered with the fake manager -> no session -> None
    assert await get_file_summary_for_chat("nonexistent-chat") is None


async def test_bare_session_id_resolves_by_session_id(
    backend: _FakeChatManager, tmp_path: Path
):
    """Regression: tool layer passes a bare id (no 'channel:' prefix).

    ``ctx.root_session_id`` from the tool layer is e.g. ``1785841061727-1qk057v``
    with no ``channel:`` prefix. In this deployment chat specs store that bare id
    as their ``session_id`` field (while ``user_id`` is an unreliable value such
    as ``"default"``), so the resolver must match on ``session_id``, not
    ``user_id``.
    """
    bare_id = "1785841061727-1qk057v"
    chat_id = "chat-uuid-bare"
    # The chat's session_id IS the bare id (observed in the repo dump), and its
    # user_id is "default" (i.e. NOT the bare id) — exactly the mismatch that
    # broke the old user_id-based lookup.
    backend.register(bare_id, chat_id, "default", "console")

    # record using the BARE id (as the tool layer does)
    report = tmp_path / "report.txt"
    report.write_text("a\nb\nc", encoding="utf-8")
    await record_file_change(
        session_id=bare_id,
        tool_name="write_file",
        file_path=str(report),
        content="a\nb\nc",
    )

    # the chat must still be resolvable and show the recorded change
    state = await get_file_summary_for_chat(chat_id)
    assert state is not None, "bare session id could not be resolved to a chat"
    assert _normalize_path(str(report)) in state.products
    assert len(state.changes) == 1


async def test_unknown_session_yields_empty_state(tmp_path: Path):
    """Recording against a session the manager cannot resolve is a no-op."""
    save_dir = tempfile.mkdtemp(dir=str(tmp_path))
    session = SafeJSONSession(save_dir=save_dir)
    cm = _FakeChatManager()  # registers nothing
    set_file_tracker_backend(workspace=_WorkspaceStub(session), chat_manager=cm, session=session)
    try:
        # Should not raise; nothing persisted because ids cannot be resolved.
        await record_file_change(session_id="console:ghost", tool_name="write_file", file_path="/g", content="x")
    finally:
        _backend.clear()


# --------------------------------------------------------------------------- #
# Sub-agent product aggregation                                                #
# --------------------------------------------------------------------------- #


async def test_subagent_bare_id_persists_without_chat(tmp_path: Path):
    """Regression: a sub-agent runs in a separate context where the parent
    session's chat may not be registered (different process / workspace).

    The sub-agent passes the parent's bare ``root_session_id``
    (e.g. ``1785841061727-1qk057v`` from ``ctx.root_session_id``). Even when the
    chat cannot be resolved, the record MUST still be persisted under that bare
    id so the parent chat (read by the same bare id) can aggregate it.
    """
    save_dir = tempfile.mkdtemp(dir=str(tmp_path))
    session = SafeJSONSession(save_dir=save_dir)
    cm = _FakeChatManager()  # does NOT register the parent session -> unresolvable
    set_file_tracker_backend(workspace=_WorkspaceStub(session), chat_manager=cm, session=session)
    try:
        parent_bare_id = "1785841061727-1qk057v"
        # sub-agent writes a file keyed by the parent's root_session_id
        sub = tmp_path / "sub_report.md"
        sub.write_text("a\nb", encoding="utf-8")
        await record_file_change(
            session_id=parent_bare_id,
            tool_name="write_file",
            file_path=str(sub),
            content="a\nb",
        )
        # parent chat is now registered (as it would be in the parent process)
        cm.register(parent_bare_id, "chat-uuid-parent", "default", "console")
        state = await get_file_summary_for_chat("chat-uuid-parent")
        assert state is not None, "sub-agent product not aggregated into parent chat"
        assert _normalize_path(str(sub)) in state.products
        assert len(state.changes) == 1
    finally:
        _backend.clear()


async def test_api_get_file_summary_reads_by_session_id_directly(tmp_path: Path):
    """The HTTP ``GET /{session_id}/file-summary`` endpoint should read the
    tracker by the bare session id first. After a restart the chat registry may
    be empty, yet the on-disk ``default_<session_id>.json`` is intact, so the
    endpoint must still return the products/changes without the registry.
    """
    from qwenpaw.app.chats.api import get_file_summary

    save_dir = tempfile.mkdtemp(dir=str(tmp_path))
    session = SafeJSONSession(save_dir=save_dir)
    cm = _FakeChatManager()  # empty registry -> simulates post-restart state
    set_file_tracker_backend(workspace=_WorkspaceStub(session), chat_manager=cm, session=session)
    try:
        bare_id = "1785901599985-a3nh395"
        api_restart = tmp_path / "api_restart.txt"
        api_restart.write_text("x\ny", encoding="utf-8")
        await record_file_change(
            session_id=bare_id,
            tool_name="write_file",
            file_path=str(api_restart),
            content="x\ny",
        )
        # Pass the bare session id directly (what the frontend actually sends).
        # The request-scoped ChatManager is injected explicitly, mirroring how
        # the FastAPI route passes Depends(get_chat_manager).
        resp = await get_file_summary(bare_id, request=make_request(), mgr=cm)
        assert len(resp.products) == 1, "products must read by bare session id"
        assert resp.products[0].file_path == _normalize_path(str(api_restart))
        assert len(resp.changes) == 1
    finally:
        _backend.clear()


async def test_api_get_file_summary_resolves_chat_uuid(tmp_path: Path):
    """Real frontend scenario: the URL carries a chat UUID, the endpoint must
    resolve it to the bare session id through the injected ChatManager and read
    the tracker. This is the path that was previously broken because the global
    ``_backend`` registry was not populated at request time.
    """
    from qwenpaw.app.chats.api import get_file_summary

    save_dir = tempfile.mkdtemp(dir=str(tmp_path))
    session = SafeJSONSession(save_dir=save_dir)
    cm = _FakeChatManager()
    bare_id = "1785983321426-79wt0zm"
    chat_uuid = "24ac1bdb-9775-4961-a3e5-3050f716b273"
    cm.register(bare_id, chat_uuid, "default", "console")
    set_file_tracker_backend(workspace=_WorkspaceStub(session), chat_manager=cm, session=session)
    try:
        uuid_test = tmp_path / "uuid_test.txt"
        uuid_test.write_text("k\nl", encoding="utf-8")
        await record_file_change(
            session_id=bare_id,
            tool_name="write_file",
            file_path=str(uuid_test),
            content="k\nl",
        )
        # Frontend sends the chat UUID (as it does in practice).
        resp = await get_file_summary(chat_uuid, request=make_request(), mgr=cm)
        assert len(resp.products) == 1, "chat UUID must resolve to session and read tracker"
        assert resp.products[0].file_path == _normalize_path(str(uuid_test))
        assert len(resp.changes) == 1
    finally:
        _backend.clear()


async def test_uuid_chat_id_skips_bare_id_fast_path(tmp_path: Path):
    """Optimization: a chat UUID is not a bare session id, so the first
    ``load_tracker_state`` (which would look for a file named after the UUID and
    always miss) must be skipped. The UUID is resolved to the bare session id via
    the injected ChatManager instead.
    """
    from qwenpaw.app.chats.api import get_file_summary
    from qwenpaw.app.chats.file_tracker import _looks_like_uuid

    # sanity: a real chat UUID is detected, a bare id is not
    assert _looks_like_uuid("24ac1bdb-9775-4961-a3e5-3050f716b273") is True
    assert _looks_like_uuid("1785984585787-g6ynbk6") is False

    save_dir = tempfile.mkdtemp(dir=str(tmp_path))
    session = SafeJSONSession(save_dir=save_dir)
    cm = _FakeChatManager()
    bare_id = "1785984585787-g6ynbk6"
    chat_uuid = "24ac1bdb-9775-4961-a3e5-3050f716b273"
    cm.register(bare_id, chat_uuid, "default", "console")
    set_file_tracker_backend(workspace=_WorkspaceStub(session), chat_manager=cm, session=session)
    try:
        uuid_skip = tmp_path / "uuid_skip.txt"
        uuid_skip.write_text("a\nb", encoding="utf-8")
        await record_file_change(
            session_id=bare_id,
            tool_name="write_file",
            file_path=str(uuid_skip),
            content="a\nb",
        )
        # Pass the chat UUID: must resolve via registry, not the bare-id read.
        resp = await get_file_summary(chat_uuid, request=make_request(), mgr=cm)
        assert len(resp.products) == 1
        assert resp.products[0].file_path == _normalize_path(str(uuid_skip))
    finally:
        _backend.clear()


async def test_summary_resolves_bare_id_when_chat_unregistered(tmp_path: Path):
    """Regression: after a restart the chat registry may be empty, yet the
    tracker file is keyed by the bare session id. The ``/file-summary`` endpoint
    reads directly by the bare id, so products are still returned without the
    chat registry being resolvable.
    """
    from qwenpaw.app.chats.api import get_file_summary

    save_dir = tempfile.mkdtemp(dir=str(tmp_path))
    session = SafeJSONSession(save_dir=save_dir)
    cm = _FakeChatManager()  # registers nothing -> simulates post-restart state
    set_file_tracker_backend(workspace=_WorkspaceStub(session), chat_manager=cm, session=session)
    try:
        bare_id = "1785901599985-a3nh395"
        # Product written under the bare session id (as the tool layer does).
        restart_test = tmp_path / "restart_test.txt"
        restart_test.write_text("a\nb", encoding="utf-8")
        await record_file_change(
            session_id=bare_id,
            tool_name="write_file",
            file_path=str(restart_test),
            content="a\nb",
        )
        # Restart simulation: chat manager has no registered chat for this id,
        # yet the endpoint reads the tracker file directly by the bare id.
        resp = await get_file_summary(bare_id, request=make_request(), mgr=cm)
        assert len(resp.products) == 1, "bare id should resolve directly without chat registry"
        assert resp.products[0].file_path == _normalize_path(str(restart_test))
        assert len(resp.changes) == 1
    finally:
        _backend.clear()


async def test_file_summary_isolates_by_agent_id(tmp_path: Path):
    """The ``X-Agent-Id`` header is used as the storage partition (user_id).

    A product written by ``study_agent_01`` must be visible when the request
    carries that agent id, and invisible when a *different* agent id is sent
    (the read would otherwise fall back to the wrong partition/file).
    """
    from qwenpaw.app.chats.api import get_file_summary

    save_dir = tempfile.mkdtemp(dir=str(tmp_path))
    session = SafeJSONSession(save_dir=save_dir)
    cm = _FakeChatManager()
    set_file_tracker_backend(workspace=_WorkspaceStub(session), chat_manager=cm, session=session)
    try:
        bare_id = "1785901599985-a3nh395"
        agent_file = tmp_path / "agent_file.txt"
        agent_file.write_text("a\nb", encoding="utf-8")
        await record_file_change(
            session_id=bare_id,
            tool_name="write_file",
            file_path=str(agent_file),
            content="a\nb",
            user_id="study_agent_01",
        )
        # Same agent id -> data found.
        resp = await get_file_summary(
            bare_id, request=make_request("study_agent_01"), mgr=cm
        )
        assert len(resp.products) == 1
        assert resp.products[0].file_path == _normalize_path(str(agent_file))
        # Different agent id -> no data (isolated partition).
        resp2 = await get_file_summary(
            bare_id, request=make_request("other_agent"), mgr=cm
        )
        assert len(resp2.products) == 0
    finally:
        _backend.clear()


# --------------------------------------------------------------------------- #
# Regression: agent turn save must not wipe tracker state                      #
# --------------------------------------------------------------------------- #


class _StateProxy:
    """Mimics runtime StateProxy used by SessionSaveHook."""

    def __init__(self, data: dict) -> None:
        self.data = data

    def state_dict(self) -> dict:
        return self.data


async def test_agent_save_does_not_wipe_tracker_state(
    backend: _FakeChatManager, tmp_path: Path
):
    """Regression test for the real-world failure.

    ``SessionSaveHook`` calls ``save_session_state(agent=proxy)`` at the end of
    every agent turn. That writes the whole session JSON from only the state
    modules passed in. Because ``file_tracker`` is not one of those modules, a
    naive full-overwrite erases everything ``record_file_change`` persisted, so
    the UI always shows 0 products / 0 changes.

    The tracker data must survive an agent-state save.
    """
    session_id = "console:user-3"
    chat_id = "chat-uuid-3"
    backend.register(session_id, chat_id, "user-3", "console")

    # 1. A tool writes a file -> tracker state persisted.
    report = tmp_path / "report.md"
    report.write_text("a\nb\nc", encoding="utf-8")
    report_key = _normalize_path(str(report))
    await record_file_change(
            session_id=session_id,
            tool_name="write_file",
            file_path=str(report),
            content="a\nb\nc",
        )
    state = await get_file_summary_for_chat(chat_id)
    assert state is not None and report_key in state.products

    # 2. The agent turn ends -> SessionSaveHook persists agent state.
    session: SafeJSONSession = _backend["workspace"].session
    await session.save_session_state(
            session_id=session_id,
            user_id="user-3",
            channel="console",
            agent=_StateProxy({"memory": ["msg1"]}),
        )

    # 3. Tracker data must still be there.
    after = await get_file_summary_for_chat(chat_id)
    assert after is not None, "tracker state was wiped by the agent save"
    assert report_key in after.products
    assert len(after.changes) == 1


async def test_caller_user_id_takes_precedence_over_chat_user_id(
    backend: _FakeChatManager,
    tmp_path: Path,
):
    """Regression: the read path uses ``X-Agent-Id`` as the storage partition.

    If ``chat.user_id`` (e.g. ``"default"``) differs from the agent id supplied
    by the caller, writes must still land in the caller's partition so the UI
    can read them back. Previously the resolved ``chat.user_id`` always won,
    causing the frontend to see an empty product list.
    """
    session_id = "1786000000000-agent-mismatch"
    chat_id = "chat-uuid-agent-mismatch"
    backend.register(session_id, chat_id, "default", "console")

    agent_report = tmp_path / "agent_report.md"
    agent_report.write_text("a\nb", encoding="utf-8")
    await record_file_change(
        session_id=session_id,
        tool_name="write_file",
        file_path=str(agent_report),
        content="a\nb",
        user_id="study_agent_01",
    )

    # Read with the same agent id the frontend sends in X-Agent-Id.
    state = await get_file_summary_for_chat(
        chat_id, chat_manager=backend, user_id="study_agent_01"
    )
    assert state is not None, "product lost because chat.user_id != agent id"
    assert _normalize_path(str(agent_report)) in state.products
    assert len(state.changes) == 1

    # A different agent id must see an isolated (empty) partition.
    other = await get_file_summary_for_chat(
        chat_id, chat_manager=backend, user_id="other_agent"
    )
    assert other is None or len(other.products) == 0
