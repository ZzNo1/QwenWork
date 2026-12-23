# -*- coding: utf-8 -*-
"""ShareClient tests: off-loop file reads + mock mode (B2)."""
from __future__ import annotations

import threading
from pathlib import Path

import pytest

from qwenpaw.app.share.client import ShareClient


@pytest.mark.asyncio
async def test_upload_file_reads_off_event_loop(tmp_path, monkeypatch):
    payload = b"hello-share"
    path = tmp_path / "artifact.txt"
    path.write_bytes(payload)

    loop_thread = threading.get_ident()
    read_threads: list[int] = []
    original_read_bytes = Path.read_bytes

    def spy_read_bytes(self):
        read_threads.append(threading.get_ident())
        return original_read_bytes(self)

    monkeypatch.setattr(Path, "read_bytes", spy_read_bytes)

    client = ShareClient(base_url="https://relay.test", api_key="key")
    captured: dict = {}

    async def fake_send(method, url, **kwargs):
        captured["method"] = method
        captured["url"] = url
        captured["kwargs"] = kwargs

    monkeypatch.setattr(client, "_send", fake_send)

    assert (
        await client.upload_file("https://upload.test/put", str(path)) is True
    )
    assert captured["method"] == "PUT"
    assert captured["kwargs"]["content"] == payload
    assert read_threads and read_threads[0] != loop_thread


@pytest.mark.asyncio
async def test_upload_file_mock_mode_skips_read(tmp_path):
    client = ShareClient(base_url="", api_key="")
    missing = tmp_path / "missing.bin"

    assert (
        await client.upload_file("https://upload.test/put", str(missing))
        is True
    )
