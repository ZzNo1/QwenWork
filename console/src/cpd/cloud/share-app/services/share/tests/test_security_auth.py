# -*- coding: utf-8 -*-
"""Unit tests for services.share.security.auth (E1: Bearer auth)."""
from __future__ import annotations

import hashlib
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

from services.share.security.auth import hash_key, require_bearer
from services.share.security.settings import Settings


def _make_request(authorization: str | None, host: str = "1.2.3.4"):
    req = MagicMock()
    req.headers = {}
    if authorization is not None:
        req.headers["Authorization"] = authorization
    req.client = MagicMock()
    req.client.host = host
    return req


def _make_session():
    session = MagicMock()
    session.add = MagicMock()
    session.commit = MagicMock()
    return session


class TestHashKey:
    def test_length_is_16(self):
        assert len(hash_key("token")) == 16

    def test_is_sha256_prefix(self):
        assert hash_key("token") == hashlib.sha256(
            b"token"
        ).hexdigest()[:16]

    def test_deterministic(self):
        assert hash_key("abc") == hash_key("abc")

    def test_different_tokens_differ(self):
        assert hash_key("a") != hash_key("b")

    def test_no_plaintext_leak(self):
        h = hash_key("secret-token-123")
        assert "secret-token" not in h


class TestRequireBearerSuccess:
    def test_returns_principal_hash(self):
        req = _make_request("Bearer foo")
        principal = require_bearer(
            req, _make_session(), Settings()
        )
        assert principal == hash_key("foo")

    def test_token_with_padding_spaces(self):
        req = _make_request("Bearer   spaced  ")
        principal = require_bearer(
            req, _make_session(), Settings()
        )
        assert principal == hash_key("spaced")


class TestRequireBearerFailure:
    def test_missing_header(self):
        req = _make_request(None)
        with pytest.raises(HTTPException) as exc:
            require_bearer(req, _make_session(), Settings())
        assert exc.value.status_code == 401

    def test_non_bearer_scheme(self):
        req = _make_request("Basic abc")
        with pytest.raises(HTTPException) as exc:
            require_bearer(req, _make_session(), Settings())
        assert exc.value.status_code == 401

    def test_bearer_with_empty_token(self):
        # "Bearer " (exactly 7 chars) hits the missing/malformed branch;
        # "Bearer   " (trailing spaces → empty token) hits the empty branch.
        req = _make_request("Bearer   ")
        with pytest.raises(HTTPException) as exc:
            require_bearer(req, _make_session(), Settings())
        assert exc.value.status_code == 401

    def test_bearer_only_prefix(self):
        req = _make_request("Bearer")
        with pytest.raises(HTTPException) as exc:
            require_bearer(req, _make_session(), Settings())
        assert exc.value.status_code == 401


class TestRequireBearerAudit:
    def test_failure_logs_audit_row(self):
        session = _make_session()
        req = _make_request(None)
        with pytest.raises(HTTPException):
            require_bearer(req, session, Settings())
        # An audit row must have been added and committed.
        assert session.add.call_count == 1
        session.commit.assert_called_once()

    def test_failure_audit_row_event_type(self):
        session = _make_session()
        req = _make_request(None)
        with pytest.raises(HTTPException):
            require_bearer(req, session, Settings())
        # Inspect the row passed to session.add.
        row = session.add.call_args[0][0]
        assert row.event_type == "auth.fail"
