# -*- coding: utf-8 -*-
"""Unit tests for services.share.controller (G1: CRUD + token + dedup).

Covers create/finalize/status/render/download/preview/delete plus the
Phase 3.3 quota (E5) and download-limit (E4) checks.
"""
from __future__ import annotations

import string
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from services.share.controller import (
    DownloadLimitError,
    QuotaExceededError,
    UnsupportedPreviewError,
    _archive_filename,
    _compute_content_hash,
    _generate_token,
    controller,
)
from services.share.models import ShareAuditLog, ShareFile, ShareShare
from services.share.schemas import CreateShareRequest, FileMeta
from services.share.security.settings import Settings, reset_settings_cache


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------


def _file(hash_: str = "h" * 64, size: int = 10, name: str = "a.txt",
          ct: str = "text/plain") -> FileMeta:
    return FileMeta(
        file_hash=hash_, original_name=name, content_type=ct, file_size=size,
    )


def _req(files=None, title="t", chat_id="", msg="hi",
         expires=None) -> CreateShareRequest:
    return CreateShareRequest(
        title=title,
        chat_meta={"chat_id": chat_id} if chat_id else {},
        messages=[{"role": "user", "content": msg}],
        files=files or [],
        expires_in_seconds=expires,
    )


@pytest.fixture(autouse=True)
def _patch_storage(monkeypatch, local_storage):
    """Point controller's module-level storage at the temp storage."""
    monkeypatch.setattr("services.share.controller.storage", local_storage)
    monkeypatch.setattr("services.share.router.storage", local_storage)
    reset_settings_cache()
    yield
    reset_settings_cache()


@pytest.fixture
def _small_quota(monkeypatch):
    """Lower quota/limit to 2 so tests run fast."""
    monkeypatch.setattr(
        "services.share.controller.get_settings",
        lambda: Settings(
            download_limit_per_share=2,
            active_share_quota_per_principal=2,
        ),
    )


def _count(session, model) -> int:
    from sqlalchemy import func

    r = session.execute(select(func.count()).select_from(model))
    return r.scalar() or 0


# ---------------------------------------------------------------------------
# token generation
# ---------------------------------------------------------------------------


class TestTokenGeneration:
    def test_length_12(self):
        assert len(_generate_token()) == 12

    def test_alnum_only(self):
        alphabet = set(string.ascii_letters + string.digits)
        for _ in range(50):
            assert set(_generate_token()) <= alphabet

    def test_randomness(self):
        tokens = {_generate_token() for _ in range(200)}
        assert len(tokens) > 190  # collisions extremely unlikely


# ---------------------------------------------------------------------------
# create_share
# ---------------------------------------------------------------------------


class TestCreateShare:
    def test_creates_share_with_no_files(self, db_session):
        resp = controller.create_share(_req(), db_session)
        assert len(resp.share_token) == 12
        assert resp.share_url.endswith(resp.share_token)
        assert resp.file_upload_urls == []

    def test_creates_share_with_files(self, db_session):
        req = _req(files=[_file()])
        resp = controller.create_share(req, db_session)
        assert len(resp.file_upload_urls) == 1
        u = resp.file_upload_urls[0]
        assert u.file_hash == "h" * 64
        assert u.presigned_url is not None  # new file → presigned upload URL

    def test_stamps_creator_key_hash(self, db_session):
        controller.create_share(
            _req(), db_session, principal="principal-hash-123"
        )
        r = db_session.execute(select(ShareShare))
        share = r.scalars().first()
        assert share.creator_key_hash == "principal-hash-123"

    def test_audit_row_created(self, db_session):
        controller.create_share(_req(), db_session)
        assert _count(db_session, ShareAuditLog) == 1
        r = db_session.execute(select(ShareAuditLog))
        assert r.scalars().first().event_type == "share.create"


class TestCreateShareSizeValidation:
    def test_single_file_too_large(self, db_session):
        req = _req(files=[_file(size=51 * 1024 * 1024)])
        with pytest.raises(ValueError) as exc:
            controller.create_share(req, db_session)
        assert "too large" in str(exc.value)

    def test_total_too_large(self, db_session):
        # 3 files × 18MB = 54MB > 50MB total, each under the 20MB single cap
        files = [
            _file(hash_=f"{i:064x}", size=18 * 1024 * 1024)
            for i in range(3)
        ]
        req = _req(files=files)
        with pytest.raises(ValueError) as exc:
            controller.create_share(req, db_session)
        assert "total" in str(exc.value)


class TestCreateSharePayloadValidation:
    def test_too_many_files(self, db_session, monkeypatch):
        from services.share import controller as controller_module

        monkeypatch.setattr(controller_module, "MAX_FILE_COUNT", 1)
        req = _req(
            files=[
                _file(hash_="a" * 64),
                _file(hash_="b" * 64),
            ]
        )
        with pytest.raises(ValueError, match="exceeds limit"):
            controller.create_share(req, db_session)

    def test_too_many_messages(self, db_session, monkeypatch):
        from services.share import controller as controller_module

        monkeypatch.setattr(controller_module, "MAX_MESSAGE_COUNT", 1)
        req = _req()
        req.messages = [
            {"id": "1", "role": "user", "content": []},
            {"id": "2", "role": "assistant", "content": []},
        ]
        with pytest.raises(ValueError, match="exceeds limit"):
            controller.create_share(req, db_session)

    def test_payload_too_large(self, db_session, monkeypatch):
        from services.share import controller as controller_module

        monkeypatch.setattr(controller_module, "MAX_PAYLOAD_BYTES", 10)
        req = _req()
        req.messages = [
            {"id": "1", "role": "user", "content": [{"text": "x" * 100}]}
        ]
        with pytest.raises(ValueError, match="too large"):
            controller.create_share(req, db_session)


class TestCreateShareDedup:
    def test_dedup_reuses_uploaded_file(self, db_session):
        # First share: upload + finalize so the file becomes "uploaded".
        req1 = _req(files=[_file()])
        resp1 = controller.create_share(req1, db_session)
        tok1 = resp1.share_token
        from services.share.controller import storage
        storage.put_object(f"shares/{tok1}/{ 'h'*64 }/a.txt", b"x", "text/plain")
        controller.finalize_share(tok1, db_session)

        # Second share with DIFFERENT conversation content but the SAME file
        # hash → file-level dedup hit (presigned_url=None).  Distinct chat_id
        # keeps it from being collapsed by 8.1 conversation-level reuse.
        resp2 = controller.create_share(
            _req(chat_id="other", files=[_file()]), db_session
        )
        assert resp2.share_token != tok1
        assert resp2.reused is False
        assert resp2.file_upload_urls[0].presigned_url is None


class TestCreateShareQuota:
    def test_quota_exceeded(self, db_session, _small_quota):
        # quota = 2 active shares; distinct content per create so 8.1 dedup
        # does not collapse them into a single reused token.
        for i in range(2):
            resp = controller.create_share(
                _req(chat_id=f"c{i}"), db_session, principal="same-principal"
            )
            controller.finalize_share(resp.share_token, db_session)
        with pytest.raises(QuotaExceededError):
            controller.create_share(
                _req(chat_id="c2"), db_session, principal="same-principal"
            )

    def test_quota_audit_logged(self, db_session, _small_quota):
        for i in range(2):
            resp = controller.create_share(
                _req(chat_id=f"c{i}"), db_session, principal="p2"
            )
            controller.finalize_share(resp.share_token, db_session)
        with pytest.raises(QuotaExceededError):
            controller.create_share(
                _req(chat_id="c2"), db_session, principal="p2"
            )
        r = db_session.execute(
            select(ShareAuditLog).where(ShareAuditLog.event_type == "quota.exceed")
        )
        assert r.scalars().first() is not None

    def test_different_principals_independent(self, db_session, _small_quota):
        for p in ("pA", "pB", "pC"):
            resp = controller.create_share(_req(), db_session, principal=p)
            controller.finalize_share(resp.share_token, db_session)
        # pA has 1 active (< quota 2), still allowed a second distinct share
        resp = controller.create_share(
            _req(chat_id="pA-2"), db_session, principal="pA"
        )
        assert resp.share_token
        assert resp.reused is False


# ---------------------------------------------------------------------------
# finalize_share
# ---------------------------------------------------------------------------


class TestFinalizeShare:
    def test_finalize_active_when_files_present(self, db_session):
        req = _req(files=[_file()])
        resp = controller.create_share(req, db_session)
        tok = resp.share_token
        # upload the file to storage
        from services.share.controller import storage
        storage.put_object(f"shares/{tok}/{'h'*64}/a.txt", b"x", "text/plain")
        result = controller.finalize_share(tok, db_session)
        assert result.status == "active"
        assert result.missing_files == []

    def test_finalize_missing_files(self, db_session):
        req = _req(files=[_file()])
        resp = controller.create_share(req, db_session)
        result = controller.finalize_share(resp.share_token, db_session)
        assert result.status == "failed"
        assert result.missing_files == ["h" * 64]
        share = _get_share(db_session, resp.share_token)
        assert share.error_message

    def test_finalize_not_found(self, db_session):
        with pytest.raises(ValueError):
            controller.finalize_share("nonexistent", db_session)

    def test_finalize_audit(self, db_session):
        resp = controller.create_share(_req(), db_session)
        controller.finalize_share(resp.share_token, db_session)
        r = db_session.execute(
            select(ShareAuditLog).where(ShareAuditLog.event_type == "share.finalize")
        )
        assert r.scalars().first() is not None


# ---------------------------------------------------------------------------
# get_share_status
# ---------------------------------------------------------------------------


class TestGetShareStatus:
    def test_status(self, db_session):
        resp = controller.create_share(_req(), db_session)
        s = controller.get_share_status(resp.share_token, db_session)
        assert s.share_token == resp.share_token
        assert s.message_count == 1

    def test_not_found(self, db_session):
        with pytest.raises(ValueError):
            controller.get_share_status("nope", db_session)


# ---------------------------------------------------------------------------
# download_file (E4 limit)
# ---------------------------------------------------------------------------


class TestDownloadFile:
    def test_download_increments_count(self, db_session):
        req = _req(files=[_file()])
        resp = controller.create_share(req, db_session)
        tok = resp.share_token
        from services.share.controller import storage
        storage.put_object(f"shares/{tok}/{'h'*64}/a.txt", b"x", "text/plain")
        controller.finalize_share(tok, db_session)

        dl = controller.download_file(tok, "h" * 64, db_session)
        assert dl.filename == "a.txt"
        assert "download" in dl.presigned_url

        r = db_session.execute(
            select(ShareShare).where(ShareShare.share_token == tok)
        )
        assert r.scalars().first().file_download_count == 1

    def test_download_limit_exceeded(self, db_session, _small_quota):
        # _small_quota sets download_limit_per_share=2
        req = _req(files=[_file()])
        resp = controller.create_share(req, db_session)
        tok = resp.share_token
        from services.share.controller import storage
        storage.put_object(f"shares/{tok}/{'h'*64}/a.txt", b"x", "text/plain")
        controller.finalize_share(tok, db_session)

        controller.download_file(tok, "h" * 64, db_session)
        controller.download_file(tok, "h" * 64, db_session)
        with pytest.raises(DownloadLimitError):
            controller.download_file(tok, "h" * 64, db_session)

    def test_download_limit_audit(self, db_session, _small_quota):
        req = _req(files=[_file()])
        resp = controller.create_share(req, db_session)
        tok = resp.share_token
        from services.share.controller import storage
        storage.put_object(f"shares/{tok}/{'h'*64}/a.txt", b"x", "text/plain")
        controller.finalize_share(tok, db_session)
        controller.download_file(tok, "h" * 64, db_session)
        controller.download_file(tok, "h" * 64, db_session)
        with pytest.raises(DownloadLimitError):
            controller.download_file(tok, "h" * 64, db_session)
        r = db_session.execute(
            select(ShareAuditLog).where(
                ShareAuditLog.event_type == "download.limit"
            )
        )
        assert r.scalars().first() is not None

    def test_download_file_not_found(self, db_session):
        resp = controller.create_share(_req(files=[_file()]), db_session)
        controller.finalize_share(resp.share_token, db_session)
        # file not attached to share → ValueError
        with pytest.raises(ValueError):
            controller.download_file(resp.share_token, "x" * 64, db_session)


# ---------------------------------------------------------------------------
# preview_file
# ---------------------------------------------------------------------------


class TestPreviewFile:
    def test_text_preview(self, db_session):
        req = _req(files=[_file(name="a.md", ct="text/markdown")])
        resp = controller.create_share(req, db_session)
        tok = resp.share_token
        from services.share.controller import storage
        storage.put_object(f"shares/{tok}/{'h'*64}/a.md", b"# hello", "text/markdown")
        controller.finalize_share(tok, db_session)
        pv = controller.preview_file(tok, "h" * 64, db_session)
        assert pv.kind == "text"
        assert pv.data == b"# hello"

    def test_unsupported_preview(self, db_session):
        req = _req(files=[_file(name="a.bin", ct="application/octet-stream")])
        resp = controller.create_share(req, db_session)
        tok = resp.share_token
        from services.share.controller import storage
        storage.put_object(f"shares/{tok}/{'h'*64}/a.bin", b"\x00\x01", "application/octet-stream")
        controller.finalize_share(tok, db_session)
        with pytest.raises(UnsupportedPreviewError):
            controller.preview_file(tok, "h" * 64, db_session)


# ---------------------------------------------------------------------------
# delete_share
# ---------------------------------------------------------------------------


class TestDeleteShare:
    def test_delete_existing(self, db_session):
        resp = controller.create_share(_req(), db_session)
        assert controller.delete_share(resp.share_token, db_session) is True
        # share removed
        r = db_session.execute(select(ShareShare))
        assert r.scalars().first() is None

    def test_delete_missing(self, db_session):
        assert controller.delete_share("nope", db_session) is False

    def test_delete_audit(self, db_session):
        resp = controller.create_share(_req(), db_session)
        controller.delete_share(resp.share_token, db_session)
        r = db_session.execute(
            select(ShareAuditLog).where(ShareAuditLog.event_type == "share.delete")
        )
        assert r.scalars().first() is not None


# ---------------------------------------------------------------------------
# render data (get_share_for_render + public json)
# ---------------------------------------------------------------------------


class TestRenderData:
    def test_active_render(self, db_session):
        resp = controller.create_share(
            _req(files=[_file()]), db_session
        )
        from services.share.controller import storage
        storage.put_object(
            f"shares/{resp.share_token}/{'h'*64}/a.txt", b"x", "text/plain"
        )
        controller.finalize_share(resp.share_token, db_session)

        render = controller.get_share_for_render(
            resp.share_token, db_session
        )
        assert render.status == "active"
        assert render.title == "t"
        assert render.message_count == 1
        assert render.file_count == 1
        assert len(render.file_index) == 1

    def test_render_not_found(self, db_session):
        assert controller.get_share_for_render("nope", db_session) is None

    def test_failed_render_state(self, db_session):
        """A failed finalize must not render as "still uploading"."""
        resp = controller.create_share(_req(files=[_file()]), db_session)
        controller.finalize_share(resp.share_token, db_session)
        render = controller.get_share_for_render(
            resp.share_token, db_session
        )
        assert render.status == "failed"

    def test_public_json(self, db_session):
        resp = controller.create_share(_req(), db_session)
        controller.finalize_share(resp.share_token, db_session)
        data = controller.get_share_public_json(resp.share_token, db_session)
        assert data["share_token"] == resp.share_token
        assert data["message_count"] == 1
        assert data["status"] == "active"
        assert "file_index" in data


# ---------------------------------------------------------------------------
# helpers for 8.1 / 8.2 tests
# ---------------------------------------------------------------------------


def _get_share(db_session, token) -> ShareShare:
    r = db_session.execute(
        select(ShareShare).where(ShareShare.share_token == token)
    )
    return r.scalars().first()


def _normalize(dt):
    """SQLite stores DateTime(timezone=True) naive; make it UTC-aware."""
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


# ---------------------------------------------------------------------------
# 8.1 方案 2 — conversation-level content-fingerprint dedup
# ---------------------------------------------------------------------------


class TestContentHash:
    def test_deterministic(self):
        assert _compute_content_hash(_req(chat_id="c1"), "p") == \
            _compute_content_hash(_req(chat_id="c1"), "p")

    def test_varies_with_chat_id(self):
        assert _compute_content_hash(_req(chat_id="c1"), "p") != \
            _compute_content_hash(_req(chat_id="c2"), "p")

    def test_varies_with_messages(self):
        assert _compute_content_hash(_req(chat_id="c1", msg="a"), "p") != \
            _compute_content_hash(_req(chat_id="c1", msg="b"), "p")

    def test_varies_with_principal(self):
        assert _compute_content_hash(_req(chat_id="c1"), "p1") != \
            _compute_content_hash(_req(chat_id="c1"), "p2")

    def test_varies_with_file_hashes(self):
        assert _compute_content_hash(
            _req(chat_id="c1", files=[_file(hash_="a" * 64)]), "p"
        ) != _compute_content_hash(
            _req(chat_id="c1", files=[_file(hash_="b" * 64)]), "p"
        )

    def test_file_hash_order_insensitive(self):
        h1 = _compute_content_hash(
            _req(chat_id="c1", files=[_file(hash_="a" * 64), _file(hash_="b" * 64)]),
            "p",
        )
        h2 = _compute_content_hash(
            _req(chat_id="c1", files=[_file(hash_="b" * 64), _file(hash_="a" * 64)]),
            "p",
        )
        assert h1 == h2  # sorted before hashing


class TestConversationDedup:
    def test_reshare_same_content_reuses_token(self, db_session):
        resp1 = controller.create_share(
            _req(chat_id="c1"), db_session, principal="p"
        )
        controller.finalize_share(resp1.share_token, db_session)
        resp2 = controller.create_share(
            _req(chat_id="c1"), db_session, principal="p"
        )
        assert resp2.reused is True
        assert resp2.share_token == resp1.share_token
        assert resp2.share_url == resp1.share_url
        assert _count(db_session, ShareShare) == 1  # no new row

    def test_reshare_different_content_new_token(self, db_session):
        resp1 = controller.create_share(
            _req(chat_id="c1"), db_session, principal="p"
        )
        controller.finalize_share(resp1.share_token, db_session)
        resp2 = controller.create_share(
            _req(chat_id="c2"), db_session, principal="p"
        )
        assert resp2.reused is False
        assert resp2.share_token != resp1.share_token
        assert _count(db_session, ShareShare) == 2

    def test_reuse_skips_uploading(self, db_session):
        # First share never finalized → stays "uploading" → not reusable.
        controller.create_share(_req(chat_id="c1"), db_session, principal="p")
        resp2 = controller.create_share(
            _req(chat_id="c1"), db_session, principal="p"
        )
        assert resp2.reused is False
        assert _count(db_session, ShareShare) == 2

    def test_reuse_skips_expired(self, db_session):
        resp1 = controller.create_share(
            _req(chat_id="c1"), db_session, principal="p"
        )
        controller.finalize_share(resp1.share_token, db_session)
        share = _get_share(db_session, resp1.share_token)
        share.expires_at = datetime.now(timezone.utc) - timedelta(hours=1)
        db_session.commit()

        resp2 = controller.create_share(
            _req(chat_id="c1"), db_session, principal="p"
        )
        assert resp2.reused is False
        assert resp2.share_token != resp1.share_token

    def test_reuse_renews_expiry(self, db_session):
        resp1 = controller.create_share(
            _req(chat_id="c1"), db_session, principal="p"
        )
        controller.finalize_share(resp1.share_token, db_session)
        share = _get_share(db_session, resp1.share_token)
        share.expires_at = datetime.now(timezone.utc) + timedelta(days=1)
        db_session.commit()
        before = _normalize(share.expires_at)

        resp2 = controller.create_share(
            _req(chat_id="c1"), db_session, principal="p"
        )
        assert resp2.reused is True
        after = _normalize(_get_share(db_session, resp1.share_token).expires_at)
        # renewed toward the ~30-day default, i.e. strictly later than 1 day
        assert after > before
        assert after - datetime.now(timezone.utc) > timedelta(days=29)

    def test_reuse_not_blocked_by_quota(self, db_session, _small_quota):
        for i in range(2):
            resp = controller.create_share(
                _req(chat_id=f"c{i}"), db_session, principal="p"
            )
            controller.finalize_share(resp.share_token, db_session)
        # a third DISTINCT share exceeds quota=2
        with pytest.raises(QuotaExceededError):
            controller.create_share(
                _req(chat_id="c9"), db_session, principal="p"
            )
        # but reusing an existing share is allowed even at quota
        resp = controller.create_share(
            _req(chat_id="c0"), db_session, principal="p"
        )
        assert resp.reused is True

    def test_reuse_file_urls_all_null(self, db_session):
        from services.share.controller import storage
        resp1 = controller.create_share(
            _req(chat_id="c1", files=[_file()]), db_session, principal="p"
        )
        tok1 = resp1.share_token
        storage.put_object(f"shares/{tok1}/{'h'*64}/a.txt", b"x", "text/plain")
        controller.finalize_share(tok1, db_session)

        resp2 = controller.create_share(
            _req(chat_id="c1", files=[_file()]), db_session, principal="p"
        )
        assert resp2.reused is True
        assert len(resp2.file_upload_urls) == 1
        assert resp2.file_upload_urls[0].presigned_url is None

    def test_reuse_audit_event(self, db_session):
        resp1 = controller.create_share(
            _req(chat_id="c1"), db_session, principal="p"
        )
        controller.finalize_share(resp1.share_token, db_session)
        controller.create_share(_req(chat_id="c1"), db_session, principal="p")
        r = db_session.execute(
            select(ShareAuditLog).where(
                ShareAuditLog.event_type == "share.reuse"
            )
        )
        assert r.scalars().first() is not None

    def test_legacy_null_hash_never_reused(self, db_session):
        # A pre-dedup row (content_hash=NULL) with otherwise-identical content
        # must NOT be matched by a computed fingerprint.
        db_session.add(
            ShareShare(
                id="legacy",
                share_token="legacytok",
                chat_meta={"chat_id": "c1"},
                messages=[{"role": "user", "content": "hi"}],
                status="active",
                creator_key_hash="p",
                content_hash=None,
            )
        )
        db_session.commit()
        resp = controller.create_share(
            _req(chat_id="c1"), db_session, principal="p"
        )
        assert resp.reused is False
        assert resp.share_token != "legacytok"


# ---------------------------------------------------------------------------
# 8.2 — share link expiry (default 30-day TTL)
# ---------------------------------------------------------------------------


class TestExpiresAt:
    def test_default_ttl_30d(self, db_session, monkeypatch):
        monkeypatch.delenv("QWENPAW_SHARE_DEFAULT_TTL_SECONDS", raising=False)
        from services.share.security.settings import reset_settings_cache
        reset_settings_cache()
        resp = controller.create_share(_req(chat_id="c1"), db_session)
        share = _get_share(db_session, resp.share_token)
        assert share.expires_at is not None
        delta = _normalize(share.expires_at) - datetime.now(timezone.utc)
        assert timedelta(days=29) < delta <= timedelta(days=30)
        reset_settings_cache()

    def test_explicit_ttl(self, db_session):
        resp = controller.create_share(_req(chat_id="c1", expires=3600), db_session)
        share = _get_share(db_session, resp.share_token)
        assert share.expires_at is not None
        delta = _normalize(share.expires_at) - datetime.now(timezone.utc)
        assert timedelta(seconds=3500) < delta <= timedelta(seconds=3600)

    def test_ttl_zero_permanent(self, db_session, monkeypatch):
        monkeypatch.setattr(
            "services.share.controller.get_settings",
            lambda: Settings(share_default_ttl_seconds=0),
        )
        resp = controller.create_share(_req(chat_id="c1"), db_session)
        share = _get_share(db_session, resp.share_token)
        assert share.expires_at is None


# ---------------------------------------------------------------------------
# 8.3 — download-all archive filename (conversation title)
# ---------------------------------------------------------------------------


def _share_with_title(title: str) -> ShareShare:
    return ShareShare(id="arc", share_token="tok123", title=title)


class TestArchiveFilename:
    def test_uses_title(self):
        assert (
            _archive_filename(_share_with_title("读取周计划合并总结"))
            == "读取周计划合并总结"
        )

    def test_strips_illegal_chars(self):
        assert (
            _archive_filename(_share_with_title('a/b:c*d?e"f<g>h|i'))
            == "abcdefghi"
        )

    def test_collapses_whitespace(self):
        assert (
            _archive_filename(_share_with_title("  周计划  合并 总结  "))
            == "周计划 合并 总结"
        )

    def test_falls_back_to_token(self):
        assert _archive_filename(_share_with_title("")) == "share-tok123"
        assert _archive_filename(_share_with_title("  ")) == "share-tok123"
        assert _archive_filename(_share_with_title('//:"')) == "share-tok123"

    def test_truncates_long_title(self):
        name = _archive_filename(_share_with_title("x" * 120))
        assert len(name) == 80
