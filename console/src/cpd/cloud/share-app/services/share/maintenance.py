# -*- coding: utf-8 -*-
"""One-off maintenance helpers for the share service.

``mark_stale_uploading_as_failed`` is intentionally NOT run on startup: it
must be an explicit operator action so a long-running upload in progress is
never failed by a restart.  Run it after deploying the fail-closed changes
to clean up historical shares that are stuck in ``uploading``.

F2 (2026-11-17): ``delete_expired_shares`` physically removes expired
shares (rows + unreferenced files + audit) so storage does not grow
forever — expiry itself stays read-time, this is inventory cleanup.
``delete_stale_failed_shares`` does the same for old failed/uploading
rows.  Both are operator-invoked (CLI or K8s CronJob), never timers
inside the relay process.
"""
from __future__ import annotations

import argparse
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .controller import controller
from .db import session_factory
from .models import ShareShare

logger = logging.getLogger(__name__)


def mark_stale_uploading_as_failed(
    session: Session,
    older_than_hours: int = 24,
) -> int:
    """Mark ``uploading`` shares older than the cutoff as ``failed``.

    Returns the number of rows updated.  The error message is deliberately
    generic (no content) so it is safe to expose to operators.
    """
    cutoff = datetime.now(timezone.utc) - timedelta(hours=older_than_hours)
    rows = session.execute(
        select(ShareShare).where(
            ShareShare.status == "uploading",
            ShareShare.updated_at < cutoff,
        )
    ).scalars().all()
    now = datetime.now(timezone.utc)
    for share in rows:
        share.status = "failed"
        share.error_message = (
            f"upload did not finish within {older_than_hours} hours"
        )
        share.updated_at = now
    session.commit()
    logger.info(
        "share.maintenance.stale_uploading marked=%d older_than_hours=%d",
        len(rows),
        older_than_hours,
    )
    return len(rows)


def _delete_tokens(
    session: Session, tokens: list[str]
) -> tuple[int, list[str]]:
    """Delete shares one by one via ``controller.delete_share``.

    Reusing the controller method is load-bearing: it owns the file
    reference counting (shared file_hash objects survive while any
    active/uploading share references them), cascade deletion and the
    ``share.delete`` audit row.  A per-token failure rolls back and is
    collected, never aborting the batch; a token that vanished mid-batch
    (concurrent delete/reuse) is skipped, not an error.

    Returns ``(deleted, failed_tokens)`` — full tokens in the list so
    operators can retry; log lines only carry the 6-char prefix.
    Skips are aggregated into one summary line (no per-token log noise);
    failures keep a per-token warning since each needs diagnosis.
    """
    deleted = 0
    skipped = 0
    failed: list[str] = []
    for token in tokens:
        try:
            if controller.delete_share(token, session):
                deleted += 1
            else:
                skipped += 1
        except Exception:
            session.rollback()
            failed.append(token)
            logger.warning(
                "share.maintenance.delete_failed token_prefix=%s",
                token[:6],
                exc_info=True,
            )
    logger.info(
        "share.maintenance.batch deleted=%d skipped=%d failed=%d",
        deleted,
        skipped,
        len(failed),
    )
    return deleted, failed


def delete_expired_shares(
    session: Session,
    older_than_days: int = 0,
    batch_size: int = 500,
) -> tuple[int, list[str]]:
    """Physically delete expired shares (rows + unreferenced files + audit).

    Only ``status='active'`` rows with ``expires_at < now - older_than_days``
    are candidates (expiry is read-time, so expired rows still carry
    ``active`` in the DB).  ``older_than_days=0`` means every expired row.
    Permanent shares (``expires_at IS NULL``) are never touched.

    Returns ``(deleted, failed_tokens)``.  Idempotent: a second run finds
    no candidates and returns ``(0, [])``.
    """
    # 与 _resolve_expires_at 写入端同口径的 Python UTC 墙钟；
    # 禁止 SQL NOW()（DB 会话时区 +08:00 会偏 8h，误删未过期分享）。
    cutoff = datetime.now(timezone.utc) - timedelta(days=older_than_days)
    tokens = session.execute(
        select(ShareShare.share_token)
        .where(
            ShareShare.status == "active",
            ShareShare.expires_at.isnot(None),
            ShareShare.expires_at < cutoff,
        )
        .order_by(ShareShare.expires_at.asc())
        .limit(batch_size)
    ).scalars().all()
    deleted, failed = _delete_tokens(session, list(tokens))
    logger.info(
        "share.maintenance.expired deleted=%d failed=%d older_than_days=%d",
        deleted,
        len(failed),
        older_than_days,
    )
    return deleted, failed


def delete_stale_failed_shares(
    session: Session,
    older_than_days: int,
    batch_size: int = 500,
) -> tuple[int, list[str]]:
    """Physically delete failed/uploading rows older than the cutoff.

    Failed shares never occupy quota (F1); this is inventory control so
    terminal rows do not accumulate forever.  ``uploading`` rows are only
    deleted when explicitly requested via this operator action and old
    enough — in-flight uploads are never touched by default.

    Returns ``(deleted, failed_tokens)``.
    """
    cutoff = datetime.now(timezone.utc) - timedelta(days=older_than_days)
    tokens = session.execute(
        select(ShareShare.share_token)
        .where(
            ShareShare.status.in_(("failed", "uploading")),
            ShareShare.updated_at < cutoff,
        )
        .order_by(ShareShare.updated_at.asc())
        .limit(batch_size)
    ).scalars().all()
    deleted, failed = _delete_tokens(session, list(tokens))
    logger.info(
        "share.maintenance.stale_failed deleted=%d failed=%d "
        "older_than_days=%d",
        deleted,
        len(failed),
        older_than_days,
    )
    return deleted, failed


def main() -> None:
    parser = argparse.ArgumentParser(
        description=(
            "Share service maintenance: mark stale uploading shares as "
            "failed (default), or physically clean up expired / stale "
            "failed shares."
        )
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--hours",
        type=int,
        default=None,
        help="Mark uploading shares older than N hours as failed "
        "(default mode when no option given: 24)",
    )
    mode.add_argument(
        "--expired-days",
        type=int,
        default=None,
        help="Physically delete shares expired more than N days ago "
        "(0 = every expired share)",
    )
    mode.add_argument(
        "--failed-days",
        type=int,
        default=None,
        help="Physically delete failed/uploading shares older than N days",
    )
    parser.add_argument(
        "--batch",
        type=int,
        default=500,
        help="Max rows per cleanup run (default: 500)",
    )
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO)
    with session_factory() as session:
        if args.expired_days is not None:
            deleted, failed = delete_expired_shares(
                session, args.expired_days, args.batch
            )
            print(f"deleted {deleted} expired share(s), failed {len(failed)}")
            for token in failed:
                print(f"  failed {token}")
        elif args.failed_days is not None:
            deleted, failed = delete_stale_failed_shares(
                session, args.failed_days, args.batch
            )
            print(
                f"deleted {deleted} stale failed share(s), "
                f"failed {len(failed)}"
            )
            for token in failed:
                print(f"  failed {token}")
        else:
            hours = args.hours if args.hours is not None else 24
            count = mark_stale_uploading_as_failed(session, hours)
            print(f"marked {count} stale share(s) as failed")


if __name__ == "__main__":  # pragma: no cover - CLI entry
    main()
