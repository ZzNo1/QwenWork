# -*- coding: utf-8 -*-
"""Unit tests for services.share.schemas (Pydantic DTO contract)."""
from __future__ import annotations

from datetime import datetime, timezone

import pytest
from pydantic import ValidationError

from services.share.schemas import (
    CreateShareRequest,
    CreateShareResponse,
    FileMeta,
    FileUploadUrl,
    FinalizeShareResponse,
    ShareStatusResponse,
)


class TestFileMeta:
    def test_valid(self):
        m = FileMeta(
            file_hash="a" * 64,
            original_name="a.txt",
            content_type="text/plain",
            file_size=10,
        )
        assert m.file_hash == "a" * 64
        assert m.file_size == 10

    def test_missing_required_fields(self):
        with pytest.raises(ValidationError):
            FileMeta(file_hash="x")  # missing original_name/content_type/size

    def test_file_size_is_int(self):
        with pytest.raises(ValidationError):
            FileMeta(
                file_hash="x",
                original_name="a.txt",
                content_type="text/plain",
                file_size="not-an-int",
            )


class TestCreateShareRequest:
    def test_defaults(self):
        req = CreateShareRequest()
        assert req.title is None
        assert req.chat_meta == {}
        assert req.messages == []
        assert req.files == []
        assert req.theme == "light"
        assert req.expires_in_seconds is None

    def test_full_payload(self):
        req = CreateShareRequest(
            title="t",
            chat_meta={"a": 1},
            messages=[{"role": "user", "content": "hi"}],
            files=[
                FileMeta(
                    file_hash="h",
                    original_name="a.txt",
                    content_type="text/plain",
                    file_size=1,
                )
            ],
            theme="dark",
            expires_in_seconds=3600,
        )
        assert req.theme == "dark"
        assert len(req.files) == 1
        assert req.expires_in_seconds == 3600

    def test_title_max_length_500(self):
        req = CreateShareRequest(title="x" * 500)
        assert len(req.title) == 500
        with pytest.raises(ValidationError):
            CreateShareRequest(title="x" * 501)


class TestResponses:
    def test_file_upload_url_presigned_null(self):
        u = FileUploadUrl(file_hash="h", presigned_url=None)
        assert u.presigned_url is None

    def test_create_share_response(self):
        r = CreateShareResponse(
            share_token="abc",
            share_url="http://x/s/abc",
            file_upload_urls=[FileUploadUrl(file_hash="h", presigned_url="u")],
        )
        assert r.share_token == "abc"
        assert len(r.file_upload_urls) == 1
        assert r.reused is False

    def test_finalize_share_response(self):
        r = FinalizeShareResponse(
            share_url="http://x/s/abc",
            status="active",
            missing_files=[],
        )
        assert r.status == "active"
        assert r.missing_files == []

    def test_share_status_response(self):
        now = datetime.now(timezone.utc)
        r = ShareStatusResponse(
            share_token="abc",
            status="active",
            message_count=2,
            file_count=1,
            created_at=now,
        )
        assert r.message_count == 2
        assert r.created_at == now
