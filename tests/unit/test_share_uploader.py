# -*- coding: utf-8 -*-
"""Fail-closed upload pipeline tests (local side)."""
from __future__ import annotations

from pathlib import Path

import pytest

import qwenpaw.app.share.uploader as uploader_mod
from qwenpaw.app.share.errors import (
    ShareFinalizeError,
    ShareLimitError,
    ShareRelayError,
    ShareUploadError,
)
from qwenpaw.app.share.uploader import ShareUploader


class FakeClient:
    """Minimal ShareClient stand-in driven by per-test callbacks."""

    def __init__(self, upload_impl=None, finalize_result=None):
        self.create_called = False
        self.upload_attempts = 0
        self.finalize_called = False
        self._upload_impl = upload_impl
        self._finalize_result = finalize_result or {
            "status": "active",
            "missing_files": [],
        }

    async def create_share(self, messages, file_metas, **kwargs):
        self.create_called = True
        return {
            "share_token": "tok123456789",
            "share_url": "https://share.example.com/s/tok123456789",
            "file_upload_urls": [
                {
                    "file_hash": f["file_hash"],
                    "presigned_url": "https://upload.example.com/put",
                }
                for f in file_metas
            ],
            "reused": False,
        }

    async def upload_file(self, presigned_url, file_path):
        self.upload_attempts += 1
        if self._upload_impl is not None:
            return await self._upload_impl(self.upload_attempts)
        return True

    async def finalize_share(self, share_token):
        self.finalize_called = True
        return dict(self._finalize_result)


def _file(tmp_path: Path, size: int = 4) -> Path:
    path = tmp_path / "artifact.bin"
    with path.open("wb") as fh:
        fh.truncate(size)
    return path


@pytest.mark.asyncio
async def test_oversized_artifact_rejected_before_relay(tmp_path, monkeypatch):
    monkeypatch.setattr(uploader_mod, "_RETRY_DELAYS", (0, 0))
    big = _file(tmp_path, 21 * 1024 * 1024)
    client = FakeClient()

    uploader = ShareUploader(client)
    with pytest.raises(ShareLimitError) as exc:
        await uploader.upload([], str(tmp_path), include_file_paths=[str(big)])

    assert exc.value.violations
    assert client.create_called is False


@pytest.mark.asyncio
async def test_finalize_failure_raises_instead_of_returning_link(
    tmp_path, monkeypatch
):
    monkeypatch.setattr(uploader_mod, "_RETRY_DELAYS", (0, 0))
    small = _file(tmp_path, 4)
    client = FakeClient(
        finalize_result={
            "status": "failed",
            "missing_files": ["h" * 64],
        }
    )

    uploader = ShareUploader(client)
    with pytest.raises(ShareFinalizeError) as exc:
        await uploader.upload(
            [], str(tmp_path), include_file_paths=[str(small)]
        )

    assert exc.value.share_token == "tok123456789"
    assert exc.value.status == "failed"
    assert client.finalize_called is True


@pytest.mark.asyncio
async def test_upload_retries_transient_failure(tmp_path, monkeypatch):
    monkeypatch.setattr(uploader_mod, "_RETRY_DELAYS", (0, 0))
    small = _file(tmp_path, 4)

    async def flaky(attempt):
        if attempt < 3:
            raise ShareRelayError("upload", "temporary", status_code=500)
        return True

    client = FakeClient(upload_impl=flaky)
    result = await ShareUploader(client).upload(
        [], str(tmp_path), include_file_paths=[str(small)]
    )

    assert result.share_token == "tok123456789"
    assert client.upload_attempts == 3


@pytest.mark.asyncio
async def test_upload_4xx_is_not_retried(tmp_path, monkeypatch):
    monkeypatch.setattr(uploader_mod, "_RETRY_DELAYS", (0, 0))
    small = _file(tmp_path, 4)

    async def rejected(_attempt):
        raise ShareRelayError("upload", "file too large", status_code=413)

    client = FakeClient(
        upload_impl=rejected,
        finalize_result={"status": "failed", "missing_files": ["h" * 64]},
    )
    with pytest.raises(ShareUploadError):
        await ShareUploader(client).upload(
            [], str(tmp_path), include_file_paths=[str(small)]
        )

    assert client.upload_attempts == 1


@pytest.mark.asyncio
async def test_success_returns_active_share(tmp_path):
    small = _file(tmp_path, 4)
    client = FakeClient()
    result = await ShareUploader(client).upload(
        [], str(tmp_path), include_file_paths=[str(small)]
    )

    assert result.share_token == "tok123456789"
    assert result.file_count == 1
