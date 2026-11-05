import { useEffect, useState } from "react";
import api from "@/api";

/**
 * 应用版本号（2026-11-05 品牌区上移顶栏后新增）。
 * 消费方：TopBar 品牌区展示、ChatSidebar → SidebarSettingsPanel 关于区。
 * 模块级缓存 + 单飞：多处挂载只发一次请求；失败静默回落空串（不阻塞 UI，
 * 与旧 Sidebar 行为一致：拿不到版本号只是不渲染 v 号）。
 */
let cachedVersion: string | null = null;
let inflight: Promise<string> | null = null;

function loadVersion(): Promise<string> {
  if (cachedVersion !== null) return Promise.resolve(cachedVersion);
  if (!inflight) {
    inflight = api
      .getVersion()
      .then((response) => {
        cachedVersion = response?.version ?? "";
        return cachedVersion;
      })
      .catch(() => "")
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function useAppVersion(): string {
  const [version, setVersion] = useState(cachedVersion ?? "");

  useEffect(() => {
    let cancelled = false;
    void loadVersion().then((value) => {
      if (!cancelled) setVersion(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return version;
}
