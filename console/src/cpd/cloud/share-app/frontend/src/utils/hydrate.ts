// Phase 3.2b — hydrate logic
// Load share data from SSR-injected `__SHARE_DATA__` (prod) or
// fetch via `?token=` query param (dev vite server).
//
// 返回值语义（F4，2026-11-18 加固）：
//   - 返回 ShareData：加载成功
//   - 返回 null：确认「不存在 / 已删除」（404，或既无 SSR 数据也无 token）
//   - 抛错：可区分的失败（SSR JSON 损坏、网络错误、非 404 的 HTTP 状态等），
//     调用方据此展示「加载失败 + 重试」，不再把异常误报成「不存在」。

import type { ShareData } from "../types";

export async function getShareData(): Promise<ShareData | null> {
  // 1. SSR-injected JSON (prod: services/share renders share.html)
  const el = document.getElementById("__SHARE_DATA__");
  if (el?.textContent) {
    try {
      return JSON.parse(el.textContent) as ShareData;
    } catch (err) {
      // JSON 损坏属「错误」而非「不存在」：抛出供 UI 区分。
      console.error("[share-app] failed to parse __SHARE_DATA__", err);
      throw new Error("分享数据解析失败");
    }
  }

  // 2. Fallback: token query param → fetch public API (dev)
  const token = new URL(window.location.href).searchParams.get("token");
  if (token) {
    const resp = await fetch(`/api/v1/share/public/shares/${token}`);
    if (resp.ok) {
      return (await resp.json()) as ShareData;
    }
    if (resp.status === 404) {
      return null; // 确认不存在
    }
    // 5xx / 403 等非 404：属错误，抛出（不静默当「不存在」）。
    throw new Error(`加载分享失败（HTTP ${resp.status}）`);
  }

  // 既无 SSR 数据也无 token：无从加载，按「不存在」处理。
  return null;
}
