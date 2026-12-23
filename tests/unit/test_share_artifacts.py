# -*- coding: utf-8 -*-
"""Unit tests for sharing session file artifacts (会话产物).

Covers the two pieces added for artifact sharing:

* ``uploader._merge_artifact_files`` — folds user-selected file-tracker
  products into the upload ``file_map`` with existence checks and
  content-hash de-duplication. Products may live anywhere on disk (the
  chat's project directory included); the security boundary is the
  controller-side tracker whitelist, NOT a workspace-confinement check.
* ``ShareController._resolve_artifact_paths`` — the security gate that
  intersects client-supplied paths with a server-derived tracker whitelist
  so arbitrary paths can never be coerced into an upload.

These are pure/local tests: no relay, no network (ShareClient auto-mocks when
``QWENPAW_SHARE_RELAY_URL`` is unset), and the tracker summary is faked.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
from types import SimpleNamespace

import pytest

from qwenpaw.app.chats.file_tracker import (
    FileProductEntry,
    FileTrackerState,
    _normalize_path,
)
from qwenpaw.app.share.artifacts import extract_artifacts
from qwenpaw.app.share.controller import ShareController
from qwenpaw.app.share.schemas import CreateShareRequest
from qwenpaw.app.share.uploader import _merge_artifact_files


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _key(path: str) -> str:
    """Mirror the uploader's map-key normalization."""
    return os.path.normcase(os.path.abspath(path))


# ---------------------------------------------------------------------------
# _merge_artifact_files
# ---------------------------------------------------------------------------


def test_merge_adds_workspace_artifact(tmp_path: Path):
    ws = tmp_path / "ws"
    ws.mkdir()
    f = ws / "report.txt"
    f.write_bytes(b"hello")

    file_map: dict[str, str] = {}
    _merge_artifact_files(file_map, [str(f)])

    assert len(file_map) == 1
    h = _sha256(b"hello")
    assert file_map[_key(str(f))] == f"share://files/{h}/report.txt"


def test_merge_dedups_by_content_hash(tmp_path: Path):
    ws = tmp_path / "ws"
    ws.mkdir()
    f = ws / "report.txt"
    f.write_bytes(b"hello")
    h = _sha256(b"hello")

    # Same content already collected as a message-content attachment.
    file_map = {"/elsewhere/attachment.txt": f"share://files/{h}/attachment.txt"}
    _merge_artifact_files(file_map, [str(f)])

    # Not added a second time — the original entry is untouched.
    assert len(file_map) == 1
    assert "/elsewhere/attachment.txt" in file_map


def test_merge_adds_file_outside_agent_workspace(tmp_path: Path):
    """Products legitimately live outside the agent workspace (e.g. the
    chat's project directory). The controller's tracker whitelist is the
    security boundary — regression for the bug where the uploader's own
    workspace-confinement check rejected such files (share ended up with
    zero files despite the checkbox being checked)."""
    ws = tmp_path / "ws"
    ws.mkdir()
    product = tmp_path / "learn-summary.md"
    product.write_bytes(b"summary")

    file_map: dict[str, str] = {}
    _merge_artifact_files(file_map, [str(product)])

    assert file_map == {
        _key(str(product)): (
            f"share://files/{_sha256(b'summary')}/learn-summary.md"
        )
    }


def test_merge_resolves_traversal_path(tmp_path: Path):
    """A traversal-form path that resolves to an existing file is merged
    under its normalized key (the controller whitelist matches on the same
    normalized form, so the file must be a genuine tracked product)."""
    ws = tmp_path / "ws"
    ws.mkdir()
    product = tmp_path / "learn-summary.md"
    product.write_bytes(b"summary")

    file_map: dict[str, str] = {}
    _merge_artifact_files(file_map, [str(ws / ".." / "learn-summary.md")])

    assert _key(str(product)) in file_map


def test_merge_skips_missing_file(tmp_path: Path):
    ws = tmp_path / "ws"
    ws.mkdir()

    file_map: dict[str, str] = {}
    _merge_artifact_files(file_map, [str(ws / "nope.txt")])

    assert file_map == {}


def test_merge_skips_empty_entries(tmp_path: Path):
    ws = tmp_path / "ws"
    ws.mkdir()

    file_map: dict[str, str] = {}
    _merge_artifact_files(file_map, ["", None])  # type: ignore[list-item]

    assert file_map == {}


# ---------------------------------------------------------------------------
# ShareController._resolve_artifact_paths — whitelist intersection
# ---------------------------------------------------------------------------


def _make_controller(workspace: str) -> ShareController:
    return ShareController(
        chat_manager=None,  # type: ignore[arg-type]
        session=None,  # type: ignore[arg-type]
        agent_working_dir=workspace,
        agent_id="test-agent",
    )


def _product_entry(path: str) -> FileProductEntry:
    return FileProductEntry(
        file_path=path,
        first_op="write_file",
        last_op="write_file",
        session_id="s1",
        first_at=0.0,
        last_at=0.0,
    )


async def test_resolve_keeps_only_whitelisted_products(tmp_path: Path, monkeypatch):
    ws = tmp_path / "ws"
    ws.mkdir()
    product = ws / "a.txt"
    product.write_bytes(b"A")
    non_product = ws / "b.txt"
    non_product.write_bytes(b"B")

    state = FileTrackerState(
        session_id="s1",
        products={_normalize_path(str(product)): _product_entry(str(product))},
        changes=[],
    )

    async def fake_summary(chat_id, chat_manager=None, workspace_dir=None, user_id=None):
        return state

    monkeypatch.setattr(
        "qwenpaw.app.share.controller.get_file_summary_for_chat", fake_summary
    )

    controller = _make_controller(str(ws))
    req = CreateShareRequest(
        chat_id="c1",
        include_file_paths=[str(product), str(non_product), "/etc/passwd"],
    )

    paths, warnings = await controller._resolve_artifact_paths(req)

    # Only the genuine tracked product survives; the sibling file and the
    # arbitrary system path are dropped (and reported as a warning).
    assert paths == [str(product)]
    assert len(warnings) == 1
    assert "2" in warnings[0]


async def test_resolve_returns_none_when_nothing_requested(tmp_path: Path):
    controller = _make_controller(str(tmp_path))
    paths, warnings = await controller._resolve_artifact_paths(
        CreateShareRequest(chat_id="c1")
    )
    assert paths is None
    assert warnings == []


async def test_resolve_warns_when_tracker_unavailable(tmp_path: Path, monkeypatch):
    async def fake_summary(chat_id, chat_manager=None, workspace_dir=None, user_id=None):
        return None

    monkeypatch.setattr(
        "qwenpaw.app.share.controller.get_file_summary_for_chat", fake_summary
    )

    controller = _make_controller(str(tmp_path))
    req = CreateShareRequest(
        chat_id="c1", include_file_paths=[str(tmp_path / "x.txt")]
    )

    paths, warnings = await controller._resolve_artifact_paths(req)
    assert paths is None
    assert len(warnings) == 1
    assert "1" in warnings[0]


async def test_resolve_returns_none_when_all_rejected(tmp_path: Path, monkeypatch):
    ws = tmp_path / "ws"
    ws.mkdir()
    product = ws / "a.txt"
    product.write_bytes(b"A")

    state = FileTrackerState(
        session_id="s1",
        products={_normalize_path(str(product)): _product_entry(str(product))},
        changes=[],
    )

    async def fake_summary(chat_id, chat_manager=None, workspace_dir=None, user_id=None):
        return state

    monkeypatch.setattr(
        "qwenpaw.app.share.controller.get_file_summary_for_chat", fake_summary
    )

    controller = _make_controller(str(ws))
    req = CreateShareRequest(chat_id="c1", include_file_paths=[str(ws / "ghost.txt")])

    # Requested path is not a tracked product -> nothing survives -> None,
    # with one rejection warning + one all-dropped warning.
    paths, warnings = await controller._resolve_artifact_paths(req)
    assert paths is None
    assert len(warnings) == 2


# ---------------------------------------------------------------------------
# ShareController._resolve_message_subset — three-state message_ids
# ---------------------------------------------------------------------------


def _round_msgs() -> list:
    from agentscope.message import Msg, TextBlock

    def _text(value: str) -> list:
        return [TextBlock(type="text", text=value)]

    return [
        Msg(name="user", content=_text("q1"), role="user"),
        Msg(name="assistant", content=_text("a1"), role="assistant"),
        Msg(name="user", content=_text("q2"), role="user"),
        Msg(name="assistant", content=_text("a2"), role="assistant"),
    ]


def test_subset_none_returns_all():
    msgs = _round_msgs()
    assert ShareController._resolve_message_subset(msgs, None) == msgs


def test_subset_empty_list_returns_no_messages():
    """Explicit ``[]`` = files-only share: zero messages on purpose."""
    assert ShareController._resolve_message_subset(_round_msgs(), []) == []


def test_subset_ids_expand_full_round():
    msgs = _round_msgs()
    out = ShareController._resolve_message_subset(msgs, [msgs[0].id])
    assert [m.id for m in out] == [msgs[0].id, msgs[1].id]


def test_subset_unmatched_ids_raise_instead_of_falling_back_to_all():
    """Unmatched ids are a parameter error: reject, never over-share.

    Previously this silently fell back to all messages, which turned a
    front-end id mismatch (SDK uuid vs backend 32-hex Msg.id) into an
    accidental full-session share.
    """
    msgs = _round_msgs()
    with pytest.raises(ValueError, match="did not match any message"):
        ShareController._resolve_message_subset(msgs, ["sdk-uuid-nope"])


def test_subset_partial_unmatched_ids_rejected_not_silently_dropped():
    """0b: one missing round must reject the request, not half-share.

    A pending (not yet persisted) round carries a generated front-end id;
    mixing it with real ids used to silently drop that round.
    """
    msgs = _round_msgs()
    with pytest.raises(ValueError, match="partial share"):
        ShareController._resolve_message_subset(
            msgs, [msgs[0].id, "sdk-uuid-pending"]
        )


# ---------------------------------------------------------------------------
# extract_artifacts — generated files from successful file-tool calls
# ---------------------------------------------------------------------------


def _tool_msg(path: str, *, relative: bool = False, state: str = "success"):
    file_path = Path(path)
    file_path.write_text("hello", encoding="utf-8")
    call_path = file_path.name if relative else str(file_path)
    call = SimpleNamespace(
        type="tool_call",
        id="call-1",
        name="write_file",
        input=json.dumps({"file_path": call_path}),
    )
    result = SimpleNamespace(
        type="tool_result",
        id="call-1",
        state=state,
        output=[
            {
                "type": "text",
                "text": f"Wrote 5 bytes to {file_path}.",
            }
        ],
    )
    return SimpleNamespace(id="msg-1", content=[call, result])


def test_extract_artifacts_absolute_path(tmp_path: Path):
    artifact = tmp_path / "kubectl.md"
    items = extract_artifacts([_tool_msg(str(artifact))])

    assert len(items) == 1
    assert Path(items[0]["path"]) == artifact
    assert items[0]["filename"] == "kubectl.md"
    assert items[0]["size"] == 5
    assert items[0]["message_id"] == "msg-1"


def test_extract_artifacts_relative_path_uses_result_absolute(tmp_path: Path):
    artifact = tmp_path / "report.md"
    items = extract_artifacts([_tool_msg(str(artifact), relative=True)])

    assert len(items) == 1
    assert Path(items[0]["path"]) == artifact


def test_extract_artifacts_skips_failed_result(tmp_path: Path):
    artifact = tmp_path / "failed.md"
    items = extract_artifacts([_tool_msg(str(artifact), state="error")])

    assert items == []


def test_extract_artifacts_skips_missing_file(tmp_path: Path):
    artifact = tmp_path / "gone.md"
    artifact.write_text("x", encoding="utf-8")
    msg = _tool_msg(str(artifact))
    artifact.unlink()

    assert extract_artifacts([msg]) == []


def test_extract_artifacts_dedups_same_path(tmp_path: Path):
    artifact = tmp_path / "same.md"
    msg = _tool_msg(str(artifact))
    items = extract_artifacts([msg, msg])

    assert len(items) == 1


@pytest.mark.asyncio
async def test_resolve_artifacts_falls_back_to_message_tool_calls(
    tmp_path: Path, monkeypatch
):
    artifact = tmp_path / "fallback.md"
    msg = _tool_msg(str(artifact))

    async def no_tracker(*args, **kwargs):
        return None

    monkeypatch.setattr(
        "qwenpaw.app.share.controller.get_file_summary_for_chat",
        no_tracker,
    )
    controller = _make_controller(str(tmp_path))
    req = CreateShareRequest(
        chat_id="c1", include_file_paths=[str(artifact)]
    )

    paths, warnings = await controller._resolve_artifact_paths(req, [msg])

    assert paths == [str(artifact)]
    assert warnings == []
