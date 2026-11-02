import { useCallback, useState } from "react";

/** 会话列表视图：列表（平铺）/ 项目（按工作目录分组） */
export type SidebarViewMode = "list" | "dir";

/** 视图偏好键（cpd 命名空间，R-V4） */
const STORAGE_KEY = "cpd.sidebar.view";

/** 旧三值偏好键（qwenpaw_session_group_mode，D7 映射来源） */
const LEGACY_STORAGE_KEY = "qwenpaw_session_group_mode";

/**
 * 读取视图偏好：新键优先；无新键时按 D7 映射旧三值偏好。
 *
 * 注意：旧工具的默认值也是 "source"，但那只代表"未设置"而非用户选择，
 * 因此这里直接读旧键判断「是否显式设置过」——仅显式 source 映射为 dir，
 * 其余（date / none / 未设置）一律回落到原型默认的列表视图。
 */
function readViewMode(): SidebarViewMode {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "list" || stored === "dir") return stored;
    return window.localStorage.getItem(LEGACY_STORAGE_KEY) === "source"
      ? "dir"
      : "list";
  } catch {
    return "list";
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
