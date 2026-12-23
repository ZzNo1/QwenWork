# -*- coding: utf-8 -*-
"""Unit tests for the redacted ``activity`` blocks emitted by sanitize.

The ReAct thinking/tool chain is shareable since 2026-09-09: thinking text
is kept (bracket annotations stripped), tool calls keep only a keys-only
argument summary, tool results are truncated and stripped of local paths
and URLs.  Activity blocks must never contribute files to the upload.
"""
from __future__ import annotations

import json
from pathlib import Path

from qwenpaw.app.share.sanitize import _sanitize_block

_WS = Path("/tmp/share-sanitize-ws")


def test_thinking_kept_verbatim_with_brackets_stripped():
    block = {
        "type": "thinking",
        "thinking": "先读文件 ⟦internal-note⟧ 再总结",
    }

    cleaned, file_map = _sanitize_block(block, _WS, "agent")

    assert cleaned["type"] == "activity"
    assert cleaned["kind"] == "thinking"
    assert cleaned["text"] == "先读文件  再总结"
    assert cleaned["tool_name"] is None
    assert file_map == {}


def test_tool_call_args_are_keys_only():
    block = {
        "type": "tool_call",
        "id": "c1",
        "name": "web_search",
        "input": json.dumps(
            {"query": "secret value", "max_results": 3}, ensure_ascii=False
        ),
    }

    cleaned, file_map = _sanitize_block(block, _WS, "agent")

    assert cleaned["kind"] == "tool_call"
    assert cleaned["tool_name"] == "web_search"
    assert cleaned["text"] == "keys: [max_results, query]"
    assert "secret value" not in cleaned["text"]
    assert file_map == {}


def test_tool_result_truncated_and_locations_stripped():
    long = "x" * 1000
    block = {
        "type": "tool_result",
        "id": "r1",
        "name": "read_file",
        "output": (
            f"see E:\\ai\\docs\\a.md and /etc/hosts and "
            f"https://internal.example.com/x then {long}"
        ),
    }

    cleaned, file_map = _sanitize_block(block, _WS, "agent")

    assert cleaned["kind"] == "tool_result"
    text = cleaned["text"]
    assert "E:\\ai\\docs\\a.md" not in text
    assert "/etc/hosts" not in text
    assert "internal.example.com" not in text
    assert "<path>" in text and "<url>" in text
    assert text.endswith("…")
    assert len(text) <= 801
    assert file_map == {}


def test_activity_blocks_never_collect_files():
    block = {
        "type": "tool_result",
        "id": "r2",
        "name": "write_file",
        "output": [
            {"type": "text", "text": "wrote file"},
            {
                "type": "data",
                "source": {
                    "url": "file:///tmp/share-sanitize-ws/secret.txt",
                    "media_type": "text/plain",
                },
            },
        ],
    }

    cleaned, file_map = _sanitize_block(block, _WS, "agent")

    assert cleaned["type"] == "activity"
    assert file_map == {}


def test_text_block_unchanged_behaviour():
    block = {"type": "text", "text": "final answer ⟦hidden⟧"}

    cleaned, file_map = _sanitize_block(block, _WS, "agent")

    assert cleaned["type"] == "text"
    assert cleaned["text"] == "final answer"
    assert file_map == {}
