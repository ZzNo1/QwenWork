import { useCallback, useState } from "react";
import {
  SIDEBAR_WIDTH,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
} from "@/cpd/constants/sidebarTokens";

/** 宽度偏好的 localStorage 键（cpd 命名空间，R-V4） */
const STORAGE_KEY = "cpd.sidebar.width";

/** 读取并钳制持久化的宽度偏好，无效时回落到默认宽度 */
function readInitialWidth(): number {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
  if (!Number.isFinite(parsed)) return SIDEBAR_WIDTH;
  return Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, parsed));
}

/**
 * 侧边栏展开宽度的偏好状态（PLAN-V2 P1）。
 *
 * 返回当前宽度与持久化函数；持久化在拖拽松手时一次性调用，
 * 避免拖拽过程中高频写入 localStorage。
 */
export function useSidebarWidthPreference() {
  const [width, setWidth] = useState<number>(readInitialWidth);

  const persistWidth = useCallback((next: number) => {
    setWidth(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(Math.round(next)));
    } catch {
      // 隐私模式等场景下持久化失败可忽略，不影响当次会话内状态
    }
  }, []);

  return { width, persistWidth };
}
