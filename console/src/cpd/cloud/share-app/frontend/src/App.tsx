// Phase 3.2b — root App
// Hydrate share data (SSR __SHARE_DATA__ or ?token= fetch), render ShareView.
// F4（2026-11-18）：区分「加载失败」与「不存在」——失败展示错误态 + 重试，
// 不再把所有异常（网络/5xx/JSON 损坏）统一显示成「不存在或已删除」，
// 避免误导访客与运维（故障与真 not-found 不可区分）。
import { useCallback, useEffect, useState } from "react";
import type { ShareData } from "./types";
import { getShareData } from "./utils/hydrate";
import { ShareView } from "./components/ShareView";

export default function App() {
  const [data, setData] = useState<ShareData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // 重试靠递增 key 触发 effect 重新加载（不引入额外状态机）。
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    getShareData()
      .then((d) => {
        if (!cancelled) {
          setData(d);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setData(null);
          setError(err instanceof Error ? err.message : String(err));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const handleRetry = useCallback(() => setReloadKey((k) => k + 1), []);

  // 颜色走 global.css 语义 token（--text-subtle/--text-muted），不写死 hex，
  // 跟随主题切换；此处沿用文件既有的内联布局样式（F12 既有债，不在本轮重构）。
  if (loading) {
    return (
      <div
        style={{
          padding: 40,
          textAlign: "center",
          color: "var(--text-subtle)",
        }}
      >
        加载中…
      </div>
    );
  }

  if (error) {
    return (
      <div
        style={{
          padding: 60,
          textAlign: "center",
          color: "var(--text-muted)",
        }}
      >
        <p>分享加载失败：{error}</p>
        <button
          type="button"
          onClick={handleRetry}
          style={{ marginTop: 12, color: "var(--text-muted)" }}
        >
          重试
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div
        style={{
          padding: 60,
          textAlign: "center",
          color: "var(--text-muted)",
        }}
      >
        该分享不存在或已被删除。
      </div>
    );
  }

  return <ShareView data={data} />;
}
