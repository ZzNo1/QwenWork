# -*- coding: utf-8 -*-
"""GET /chats 目录字段三态单测（PLAN-V2 P4 / README §4.4.2）。

覆盖：session override 优先（含 label）/ agent 默认 / workspace 回落，
并验证 status 等既有字段不受影响。
"""
from __future__ import annotations

import asyncio
from pathlib import Path
from types import SimpleNamespace

from qwenpaw.app.chats import api as chats_api
from qwenpaw.app.chats.models import ChatSpec


class _FakeTracker:
    async def get_status(self, chat_id: str) -> str:
        return "idle"


class _FakeWorkspace:
    agent_id = "agent-1"

    def __init__(self, workspace_dir: Path) -> None:
        self.workspace_dir = workspace_dir
        self.task_tracker = _FakeTracker()


class _FakeManager:
    def __init__(self, specs: list[ChatSpec]) -> None:
        self._specs = specs

    async def list_chats(self, **_kwargs):  # pragma: no cover - trivial fake
        return list(self._specs)


def _make_spec(chat_id: str, meta: dict | None = None) -> ChatSpec:
    return ChatSpec(
        id=chat_id,
        session_id="console:user-1",
        user_id="user-1",
        name=f"Chat {chat_id}",
        meta=meta or {},
    )


def _run_list_chats(workspace_dir: Path, specs: list[ChatSpec]):
    return asyncio.run(
        chats_api.list_chats(
            user_id=None,
            channel=None,
            archived=None,
            include_app_owned=True,
            mgr=_FakeManager(specs),
            workspace=_FakeWorkspace(workspace_dir),
        ),
    )


def test_list_chats_returns_session_override(tmp_path, monkeypatch) -> None:
    """会话 override 生效：source=session，label 原样带出。"""
    monkeypatch.setattr(
        chats_api,
        "agent_project_dirs_from_config",
        lambda _config: [],
    )
    monkeypatch.setattr(
        "qwenpaw.config.config.load_agent_config",
        lambda _agent_id: SimpleNamespace(project_dir=None),
    )
    project = tmp_path / "proj-a"
    project.mkdir()
    spec = _make_spec(
        "chat-1",
        {
            "runtime_context": {
                "project_dirs": [{"path": str(project), "label": "Proj A"}],
            },
        },
    )

    result = _run_list_chats(tmp_path, [spec])

    assert len(result) == 1
    assert result[0].project_dir == str(project.resolve())
    assert result[0].project_dir_source == "session"
    assert result[0].project_dir_label == "Proj A"
    assert result[0].status == "idle"


def test_list_chats_falls_back_to_agent_default(tmp_path, monkeypatch) -> None:
    """无 override 时继承 agent 默认目录：source=agent。"""
    agent_dir = tmp_path / "agent-dir"
    agent_dir.mkdir()
    monkeypatch.setattr(
        chats_api,
        "agent_project_dirs_from_config",
        lambda _config: [],
    )
    monkeypatch.setattr(
        "qwenpaw.config.config.load_agent_config",
        lambda _agent_id: SimpleNamespace(project_dir=str(agent_dir)),
    )

    result = _run_list_chats(tmp_path, [_make_spec("chat-2")])

    assert result[0].project_dir == str(agent_dir.resolve())
    assert result[0].project_dir_source == "agent"
    assert result[0].project_dir_label is None


def test_list_chats_falls_back_to_workspace(tmp_path, monkeypatch) -> None:
    """无 override 且无 agent 配置时回落 workspace：source=workspace_fallback。"""
    monkeypatch.setattr(
        chats_api,
        "agent_project_dirs_from_config",
        lambda _config: [],
    )
    monkeypatch.setattr(
        "qwenpaw.config.config.load_agent_config",
        lambda _agent_id: SimpleNamespace(project_dir=None),
    )

    result = _run_list_chats(tmp_path, [_make_spec("chat-3")])

    assert result[0].project_dir == str(tmp_path.resolve())
    assert result[0].project_dir_source == "workspace_fallback"


def test_list_chats_http_returns_200_with_status(tmp_path, monkeypatch) -> None:
    """接口级回归：GET /chats 不得因 status 重复传参而 500。

    ``ChatSpec`` 自带 ``status`` 字段，``list_chats`` 注入 tracker 实时状态时
    若先 ``**model_dump()`` 再显式传 ``status=``，Pydantic 会抛
    ``multiple values for keyword argument 'status'``，接口返回 500
    （2026-10-26 用户验证回归）。本用例走完整 ``response_model`` 序列化路径。
    """
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    monkeypatch.setattr(
        chats_api,
        "agent_project_dirs_from_config",
        lambda _config: [],
    )
    monkeypatch.setattr(
        "qwenpaw.config.config.load_agent_config",
        lambda _agent_id: SimpleNamespace(project_dir=None),
    )
    app = FastAPI()
    app.include_router(chats_api.router)
    app.dependency_overrides[chats_api.get_chat_manager] = lambda: _FakeManager(
        [_make_spec("chat-http")],
    )
    app.dependency_overrides[chats_api.get_workspace] = lambda: _FakeWorkspace(
        tmp_path,
    )

    response = TestClient(app).get(
        "/chats",
        params={"archived": "false", "include_app_owned": "false"},
    )

    assert response.status_code == 200
    body = response.json()
    assert len(body) == 1
    assert body[0]["status"] == "idle"
    assert body[0]["project_dir"] == str(tmp_path.resolve())
    assert body[0]["project_dir_source"] == "workspace_fallback"


def test_list_chats_passes_last_turn_outcome(tmp_path, monkeypatch) -> None:
    """终态透传（2026-10-29）：meta 中的 last_turn_outcome 原样下发。

    ``mark_chat_finished`` 在每轮结束时把 completed/failed/canceled 写入
    ``chat.meta["last_turn_outcome"]``；列表接口需原样带出供侧栏会话行
    展示异常态，未写入过的会话保持 None。
    """
    monkeypatch.setattr(
        chats_api,
        "agent_project_dirs_from_config",
        lambda _config: [],
    )
    monkeypatch.setattr(
        "qwenpaw.config.config.load_agent_config",
        lambda _agent_id: SimpleNamespace(project_dir=None),
    )

    result = _run_list_chats(
        tmp_path,
        [
            _make_spec("chat-failed", {"last_turn_outcome": "failed"}),
            _make_spec("chat-canceled", {"last_turn_outcome": "canceled"}),
            _make_spec("chat-fresh"),
        ],
    )

    by_id = {item.id: item for item in result}
    assert by_id["chat-failed"].last_turn_outcome == "failed"
    assert by_id["chat-canceled"].last_turn_outcome == "canceled"
    assert by_id["chat-fresh"].last_turn_outcome is None
