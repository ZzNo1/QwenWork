import { useCallback, useState } from "react";

/** 会话列表视图：列表（平铺）/ 项目（按工作目录分组） */
export type SidebarViewMode = "list" | "dir";

/** 视图偏好键（cpd 命名空间，R-V4） */
const STORAGE_KEY = "cpd.sidebar.view";

/** 旧三值偏好键（qwenpaw_session_group_mode，D7 映射来源） */
const LEGACY_STORAGE_KEY = "qwenpaw_session_group_mode";

/**
 * 读取视图偏好：新键优先；无新键时按 D7 映射旧三值偏好；两者都没有 → 目录视图。
 *
 * [ZzNo1|2026-11-11] 原因：用户裁决未配置 / 本地无存储时默认展示目录视图
 * 概述：兜底值 list → dir；旧键里显式选择过 date / none 的用户仍尊重为列表视图
 * （那是已表达的分组偏好，不应被新默认值覆盖）。
 */
function readViewMode(): SidebarViewMode {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "list" || stored === "dir") return stored;
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy === "date" || legacy === "none") return "list";
    return "dir";
  } catch {
    return "dir";
  }
}

/**
 * 会话列表视图偏好（PLAN-V2 P4 / D7）：
 * 只持久化 list / dir 两值，旧日期分组模式映射后不再写回旧键。
 */
export function useSidebarViewPreference() {
  const [viewMode, setViewMode] = useState<SidebarViewMode>(readViewMode);

  const persistViewMode = useCallback((next: SidebarViewMode) => {
    setViewMode(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // 隐私模式等场景下持久化失败可忽略，不影响当次会话内状态
    }
  }, []);

  return { viewMode, persistViewMode };
}
