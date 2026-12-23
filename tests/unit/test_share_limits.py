# -*- coding: utf-8 -*-
"""Unit tests for local share payload limits."""
from __future__ import annotations

import qwenpaw.app.share.limits as limits_mod
from qwenpaw.app.share.limits import ShareLimits, collect_share_violations


def _limits(**overrides) -> ShareLimits:
    base = dict(
        max_single_file_bytes=10,
        max_total_file_bytes=100,
        max_file_count=2,
        max_message_count=2,
        max_payload_bytes=1000,
    )
    base.update(overrides)
    return ShareLimits(**base)


def _patch_sizes(monkeypatch, sizes: dict[str, int]) -> None:
    monkeypatch.setattr(
        limits_mod,
        "_file_size",
        lambda path: sizes.get(path),
    )


def test_within_limits(monkeypatch):
    _patch_sizes(monkeypatch, {"a": 5, "b": 6})
    assert collect_share_violations(
        [{"text": "hi"}], {"a": "k1", "b": "k2"}, _limits()
    ) == []


def test_single_file_too_large(monkeypatch):
    _patch_sizes(monkeypatch, {"big": 11})
    violations = collect_share_violations(
        [], {"big": "k"}, _limits(max_total_file_bytes=1000)
    )
    assert [v["code"] for v in violations] == ["single_file_too_large"]
    assert violations[0]["name"] == "big"


def test_total_files_too_large(monkeypatch):
    _patch_sizes(monkeypatch, {"a": 6, "b": 6})
    violations = collect_share_violations(
        [], {"a": "k1", "b": "k2"}, _limits(max_total_file_bytes=10)
    )
    assert "total_files_too_large" in {v["code"] for v in violations}


def test_too_many_files(monkeypatch):
    _patch_sizes(monkeypatch, {"a": 1, "b": 1, "c": 1})
    violations = collect_share_violations(
        [], {"a": "k1", "b": "k2", "c": "k3"}, _limits(max_file_count=2)
    )
    assert "too_many_files" in {v["code"] for v in violations}


def test_too_many_messages():
    violations = collect_share_violations(
        [{"text": "1"}, {"text": "2"}, {"text": "3"}],
        {},
        _limits(max_message_count=2),
    )
    assert "too_many_messages" in {v["code"] for v in violations}


def test_payload_too_large():
    violations = collect_share_violations(
        [{"text": "x" * 100}],
        {},
        _limits(max_payload_bytes=10),
    )
    assert "payload_too_large" in {v["code"] for v in violations}


def test_missing_files_are_ignored(monkeypatch):
    """Missing artifacts are handled by the uploader, not the limit check."""
    _patch_sizes(monkeypatch, {})
    assert collect_share_violations(
        [], {"ghost": "k"}, _limits()
    ) == []


def test_env_override(monkeypatch):
    monkeypatch.setenv("QWENPAW_SHARE_MAX_SINGLE_FILE_MB", "3")
    monkeypatch.setenv("QWENPAW_SHARE_MAX_TOTAL_FILE_MB", "7")
    monkeypatch.setenv("QWENPAW_SHARE_MAX_FILE_COUNT", "9")
    limits = limits_mod.get_share_limits()
    assert limits.max_single_file_bytes == 3 * 1024 * 1024
    assert limits.max_total_file_bytes == 7 * 1024 * 1024
    assert limits.max_file_count == 9


def test_invalid_env_falls_back(monkeypatch):
    monkeypatch.setenv("QWENPAW_SHARE_MAX_SINGLE_FILE_MB", "not-a-number")
    limits = limits_mod.get_share_limits()
    assert (
        limits.max_single_file_bytes
        == limits_mod.DEFAULT_MAX_SINGLE_FILE_BYTES
    )
