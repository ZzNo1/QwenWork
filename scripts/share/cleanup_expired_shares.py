# -*- coding: utf-8 -*-
"""清理「已过期但仍占配额」的分享记录 —— 运维操作入口（非产品代码）。

背景：云端 `_enforce_quota` 只统计 status='active'，不筛 expires_at，
过期分享永久占配额（设计缺口，代码修复前的运维兜底手段）。
本脚本只删「已过期」的 active 分享（访客看到的就是过期页，删除无损），
不碰未过期分享。删除走 relay 的 DELETE API（级联清文件 + 写审计），
不直接改库。

用法（默认 dry-run，只统计不删）：
    python cleanup_expired_shares.py \
        --db-host <TDSQL地址> --db-port 3306 \
        --db-user <只读账号> --db-password <密码> --db-name <库名> \
        --relay https://<中转域名>:8080 --api-key <签发Key>

确认统计无误后加 --execute 真正删除：
    ... 同上 ... --execute --batch-size 200

退出码：0 成功；2 参数缺失。
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
import urllib.request

import pymysql


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--db-host", required=True)
    p.add_argument("--db-port", type=int, default=3306)
    p.add_argument("--db-user", required=True)
    p.add_argument("--db-password", required=True)
    p.add_argument("--db-name", required=True)
    p.add_argument("--relay", required=True, help="relay 根地址，如 https://host:8080")
    p.add_argument("--api-key", required=True, help="QWENPAW_SHARE_API_KEY")
    p.add_argument(
        "--execute",
        action="store_true",
        help="真正执行删除；缺省为 dry-run 只输出统计与清单",
    )
    p.add_argument("--batch-size", type=int, default=200, help="单轮最大删除条数")
    p.add_argument(
        "--older-than-days",
        type=int,
        default=0,
        help="只删过期超过 N 天的（0=所有已过期；建议先小值试运行）",
    )
    return p.parse_args()


def fetch_expired_tokens(conn, older_than_days: int, limit: int):
    """已过期且仍 active 的分享。expires_at 为 UTC 墙钟（Python 端写法），
    与 UTC_TIMESTAMP() 比较，勿用 NOW()（会话时区通常 +08:00，会偏 8h）。"""
    sql = (
        "SELECT share_token, title, created_at, expires_at "
        "FROM share_shares "
        "WHERE status = 'active' AND expires_at IS NOT NULL "
        "AND expires_at < (UTC_TIMESTAMP() - INTERVAL %s DAY) "
        "ORDER BY expires_at ASC LIMIT %s"
    )
    with conn.cursor() as cur:
        cur.execute(sql, (older_than_days, limit))
        return cur.fetchall()


def delete_share(relay: str, api_key: str, token: str) -> tuple[int, str]:
    req = urllib.request.Request(
        f"{relay.rstrip('/')}/api/v1/share/shares/{token}",
        method="DELETE",
        headers={"Authorization": f"Bearer {api_key}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, ""
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8", "replace")[:200]


def main() -> int:
    args = parse_args()
    conn = pymysql.connect(
        host=args.db_host,
        port=args.db_port,
        user=args.db_user,
        password=args.db_password,
        database=args.db_name,
        connect_timeout=10,
    )
    try:
        rows = fetch_expired_tokens(conn, args.older_than_days, args.batch_size)
    finally:
        conn.close()

    if not rows:
        print("没有已过期且仍占配额的分享，无需处理。")
        return 0

    print(f"命中已过期分享 {len(rows)} 条（batch-size={args.batch_size}）：")
    for token, title, created, expires in rows:
        print(
            f"  {token}  {(title or '')[:30]!r}  "
            f"created={created}  expired={expires}"
        )

    if not args.execute:
        print("\n[dry-run] 以上仅为待删清单。确认后加 --execute 执行删除。")
        return 0

    ok, failed = 0, []
    for token, *_ in rows:
        status, body = delete_share(args.relay, args.api_key, token)
        if status == 204:
            ok += 1
        else:
            failed.append((token, status, body))
        if (ok + len(failed)) % 50 == 0:
            print(f"  进度 {ok + len(failed)}/{len(rows)}")

    print(f"\n完成：删除成功 {ok}，失败 {len(failed)}。配额即时释放，无需重启。")
    for token, status, body in failed:
        print(f"  失败 {token}: HTTP {status} {body}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
