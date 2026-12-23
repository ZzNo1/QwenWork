# -*- coding: utf-8 -*-
"""Edge-case unit tests for controller internals (branch coverage)."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from sqlalchemy import select

from services.share import controller as controller_module
from services.share.controller import (
    QuotaExceededError,
    _classify_preview,
    _generate_unique_token,
    controller,
)
from services.share.models import ShareAuditLog, ShareShare
from services.share.schemas import CreateShareRequest, FileMeta
from services.share.security.settings import Settings


def _file(hash_="h" * 64, name="a.txt", ct="text/plain", size=10) -> FileMeta:
    return FileMeta(
        file_hash=hash_, original_name=name, content_type=ct, file_size=size,
    )


def _req(files=None) -> CreateShareRequest:
    return CreateShareRequest(
        title="t", chat_meta={}, messages=[{"role": "user", "content": "x"}],
        files=files or [],
    )


@pytest.fixture(autouse=True)
def _patch_storage(monkeypatch, local_storage):
    monkeypatch.setattr("services.share.controller.storage", local_storage)


class TestClassifyPreview:
    def test_markdown(self):
        assert _classify_preview("text/markdown", "a.md") == "text"

    def test_html_by_name(self):
        assert _classify_preview(None, "a.html") == "text"

    def test_csv(self):
        assert _classify_preview("text/csv", "a.csv") == "text"

    def test_plain_text(self):
        assert _classify_preview("text/plain", "a.txt") == "text"

    def test_image(self):
        assert _classify_preview("image/png", "a.png") == "inline"

    def test_audio(self):
        assert _classify_preview("audio/mpeg", "a.mp3") == "inline"

    def test_video(self):
        assert _classify_preview("video/mp4", "a.mp4") == "inline"

    def test_pdf(self):
        assert _classify_preview("application/pdf", "a.pdf") == "inline"

    def test_unsupported(self):
        assert _classify_preview("application/octet-stream", "a.bin") == "unsupported"

    def test_none_content_type_unknown_name(self):
        assert _classify_preview(None, "a.xyz") == "unsupported"


class TestUniqueToken:
    def test_collision_exhausts_retries(self, db_session, monkeypatch):
        # Pre-create a share with a fixed token.
        db_session.add(
            ShareShare(id="x", share_token="fixed", chat_meta={}, messages=[])
        )
        db_session.flush()
        # Force _generate_token to always return the colliding value.
        monkeypatch.setattr(
            controller_module, "_generate_token", lambda: "fixed"
        )
        with pytest.raises(RuntimeError):
            _generate_unique_token(db_session)


class TestRenderDeleted:
    def test_deleted_share_returns_none(self, db_session):
        resp = controller.create_share(_req(), db_session)
        # mark deleted
        r = db_session.execute(
            select(ShareShare).where(
                ShareShare.share_token == resp.share_token
            )
        )
        share = r.scalars().first()
        share.status = "deleted"
        db_session.commit()
        assert controller.get_share_for_render(
            resp.share_token, db_session
        ) is None

    def test_public_json_not_found(self, db_session):
        assert controller.get_share_public_json("nope", db_session) is None


class TestGetFileRecordBranches:
    def test_share_not_active(self, db_session):
        resp = controller.create_share(_req(files=[_file()]), db_session)
        # not finalized → uploading → not active
        with pytest.raises(ValueError) as exc:
            controller._get_file_record(
                resp.share_token, "h" * 64, db_session
            )
        assert "not active" in str(exc.value)

    def test_share_deleted(self, db_session):
        resp = controller.create_share(_req(files=[_file()]), db_session)
        r = db_session.execute(
            select(ShareShare).where(
                ShareShare.share_token == resp.share_token
            )
        )
        share = r.scalars().first()
        share.status = "deleted"
        db_session.commit()
        with pytest.raises(ValueError) as exc:
            controller._get_file_record(
                resp.share_token, "h" * 64, db_session
            )
        assert "not found" in str(exc.value)

    def test_file_not_found(self, db_session):
        resp = controller.create_share(_req(files=[_file()]), db_session)
        from services.share.controller import storage
        storage.put_object(
            f"shares/{resp.share_token}/{'h'*64}/a.txt", b"x", "text/plain"
        )
        controller.finalize_share(resp.share_token, db_session)
        with pytest.raises(ValueError) as exc:
            controller._get_file_record(
                resp.share_token, "z" * 64, db_session
            )
        assert "file not found" in str(exc.value)


class TestCreateShareStorageStaleDedup:
    def test_object_exists_marks_uploaded(self, db_session, monkeypatch):
        """DB has no uploaded record but storage already holds the object.

        Covers the "double-check storage in case DB is stale" branch.
        """
        def _exists_true(key):
            return True

        monkeypatch.setattr(
            "services.share.controller.storage.object_exists", _exists_true
        )
        resp = controller.create_share(_req(files=[_file()]), db_session)
        # presigned_url is None because storage already has the object
        assert resp.file_upload_urls[0].presigned_url is None


class TestDownloadCleanedUp:
    def test_410_when_object_gone(self, db_session):
        from services.share.controller import storage

        resp = controller.create_share(_req(files=[_file()]), db_session)
        tok = resp.share_token
        key = f"shares/{tok}/{'h'*64}/a.txt"
        storage.put_object(key, b"x", "text/plain")
        controller.finalize_share(tok, db_session)
        # remove the object from storage (simulate cleanup)
        storage.delete_object(key)
        with pytest.raises(FileNotFoundError):
            controller.download_file(tok, "h" * 64, db_session)


class TestPreviewBranches:
    def test_inline_preview(self, db_session):
        from services.share.controller import storage

        resp = controller.create_share(
            _req(files=[_file(name="a.png", ct="image/png")]), db_session
        )
        tok = resp.share_token
        storage.put_object(
            f"shares/{tok}/{'h'*64}/a.png", b"PNG", "image/png"
        )
        controller.finalize_share(tok, db_session)
        pv = controller.preview_file(tok, "h" * 64, db_session)
        assert pv.kind == "inline"
        assert "download" in pv.presigned_url

    def test_inline_preview_cleaned_up(self, db_session):
        from services.share.controller import storage

        resp = controller.create_share(
            _req(files=[_file(name="a.png", ct="image/png")]), db_session
        )
        tok = resp.share_token
        key = f"shares/{tok}/{'h'*64}/a.png"
        storage.put_object(key, b"PNG", "image/png")
        controller.finalize_share(tok, db_session)
        storage.delete_object(key)
        with pytest.raises(FileNotFoundError):
            controller.preview_file(tok, "h" * 64, db_session)

    def test_text_preview_cleaned_up(self, db_session):
        from services.share.controller import storage

        resp = controller.create_share(
            _req(files=[_file(name="a.md", ct="text/markdown")]), db_session
        )
        tok = resp.share_token
        key = f"shares/{tok}/{'h'*64}/a.md"
        storage.put_object(key, b"# x", "text/markdown")
        controller.finalize_share(tok, db_session)
        storage.delete_object(key)
        with pytest.raises(FileNotFoundError):
            controller.preview_file(tok, "h" * 64, db_session)


class TestDeleteCleanupError:
    def test_delete_storage_error_is_swallowed(self, db_session, monkeypatch):
        from services.share.controller import storage

        resp = controller.create_share(_req(files=[_file()]), db_session)
        tok = resp.share_token
        storage.put_object(f"shares/{tok}/{'h'*64}/a.txt", b"x", "text/plain")
        controller.finalize_share(tok, db_session)

        def boom(*args, **kwargs):
            raise OSError("storage down")

        monkeypatch.setattr(storage, "delete_object", boom)
        # delete should not raise — the cleanup error is logged + swallowed
        assert controller.delete_share(tok, db_session) is True


class TestQuotaExpiredExcluded:
    """F1 (2026-11-17): quota counts only active AND unexpired shares.

    Seeds insert ShareShare rows directly (content_hash stays NULL so
    8.1 dedup never collapses them); quota is pinned via monkeypatched
    get_settings, mirroring test_controller.py's _small_quota pattern.
    """

    PRINCIPAL = "p" * 16

    @staticmethod
    def _pin_quota(monkeypatch, quota: int) -> None:
        monkeypatch.setattr(
            "services.share.controller.get_settings",
            lambda: Settings(active_share_quota_per_principal=quota),
        )

    @staticmethod
    def _seed_active(session, expires_at, count: int) -> None:
        session.add_all(
            [
                ShareShare(
                    id=uuid4().hex,
                    share_token=uuid4().hex[:12],
                    chat_meta={},
                    messages=[],
                    status="active",
                    creator_key_hash=TestQuotaExpiredExcluded.PRINCIPAL,
                    expires_at=expires_at,
                )
                for _ in range(count)
            ]
        )
        session.commit()

    def test_full_quota_all_unexpired_rejects(self, db_session, monkeypatch):
        self._pin_quota(monkeypatch, 100)
        self._seed_active(
            db_session, datetime.now(timezone.utc) + timedelta(days=1), 100
        )
        with pytest.raises(QuotaExceededError):
            controller.create_share(
                _req(), db_session, principal=self.PRINCIPAL
            )
        row = db_session.execute(
            select(ShareAuditLog).where(
                ShareAuditLog.event_type == "quota.exceed"
            )
        ).scalars().first()
        assert row is not None
        assert row.event_metadata["active_count"] == 100
        assert row.event_metadata["expired_excluded"] == 0

    def test_expired_shares_do_not_occupy_quota(
        self, db_session, monkeypatch
    ):
        self._pin_quota(monkeypatch, 100)
        now = datetime.now(timezone.utc)
        self._seed_active(db_session, now - timedelta(days=1), 30)
        self._seed_active(db_session, now + timedelta(days=1), 70)
        resp = controller.create_share(
            _req(), db_session, principal=self.PRINCIPAL
        )
        assert resp.share_token
        assert resp.reused is False

    def test_permanent_shares_still_count(self, db_session, monkeypatch):
        self._pin_quota(monkeypatch, 2)
        self._seed_active(db_session, None, 2)
        with pytest.raises(QuotaExceededError):
            controller.create_share(
                _req(), db_session, principal=self.PRINCIPAL
            )

    def test_expiry_boundary_now_plus_minus_one_second(
        self, db_session, monkeypatch
    ):
        self._pin_quota(monkeypatch, 2)
        now = datetime.now(timezone.utc)
        self._seed_active(db_session, now - timedelta(seconds=1), 1)
        self._seed_active(db_session, now + timedelta(seconds=1), 1)
        # 只有 +1s 那条计数（1 < quota=2）→ 创建成功；
        # 若 -1s 的过期条被误计（count=2）则会抛 QuotaExceededError。
        resp = controller.create_share(
            _req(), db_session, principal=self.PRINCIPAL
        )
        assert resp.share_token
