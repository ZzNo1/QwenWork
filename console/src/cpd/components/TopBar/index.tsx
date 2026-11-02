/**
 * TopBar — 全局顶栏（聊天 / 设置 / 其余 MainLayout 路由常驻）。
 *
 * 设计文档：docs/design/topbar-refactor/PLAN.md（决策 12 / 13）
 * - 左区：收起侧边栏 + 会话搜索两个功能按钮（Logo / 版本号已迁往 ChatSidebar 任务）
 * - 收起侧边栏：写入偏好 + 派发 `qwenpaw:sidebar-collapsed-changed`，由 ChatSidebar 监听同步；
 *   设置页（侧栏为设置菜单）时两按钮禁用（用户裁决 2026-10-30）
 * - 搜索：点击弹出居中搜索浮层（带遮罩，阻断页面其他操作）
 * - 右区：Windows 窗口控制三键（无条件渲染，点击仅 console.log 占位，后续 Electron 壳接入）
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Minus, PanelLeft, Search, Square, X } from "lucide-react";
import {
  getSidebarCollapsedPreference,
  setSidebarCollapsedPreference,
} from "@/utils/sidebarCollapsedPreference";
import SessionSearch from "./SessionSearch";
import styles from "./index.module.less";

/** TopBar 派发 / 订阅的折叠联动事件（ChatSidebar 监听同步折叠状态） */
const SIDEBAR_COLLAPSED_EVENT = "qwenpaw:sidebar-collapsed-changed";

interface TopBarProps {
  /**
   * 禁用左区入口（收起侧边栏 / 会话搜索）。
   * 设置页展示设置侧边栏菜单时由 MainLayout 传入 true——此时顶栏入口无对应目标。
   */
  actionsDisabled?: boolean;
}

export default function TopBar({ actionsDisabled = false }: TopBarProps) {
  const { t } = useTranslation();
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(getSidebarCollapsedPreference);

  // 与侧栏自身折叠操作保持同步（含 ChatSidebar 内部按钮触发的偏好写入）
  useEffect(() => {
    const syncCollapsed = () => setCollapsed(getSidebarCollapsedPreference());
    window.addEventListener(SIDEBAR_COLLAPSED_EVENT, syncCollapsed);
    return () =>
      window.removeEventListener(SIDEBAR_COLLAPSED_EVENT, syncCollapsed);
  }, []);

  /** 收起/展开侧边栏：写偏好 → 派发事件 → ChatSidebar 监听同步 */
  const handleToggleSidebar = () => {
    const nextCollapsed = !getSidebarCollapsedPreference();
    setSidebarCollapsedPreference(nextCollapsed);
    setCollapsed(nextCollapsed);
    window.dispatchEvent(new CustomEvent(SIDEBAR_COLLAPSED_EVENT));
  };

  // 窗口三键 v1 占位实现（PLAN §2 决策 9）：仅打印点击事件，
  // 具体窗口操作后续经 Electron 壳通信接入。
  const handleMinimize = () => {
    console.log("[TopBar] window minimize clicked");
  };
  const handleToggleMaximize = () => {
    console.log("[TopBar] window toggle-maximize clicked");
  };
  const handleClose = () => {
    console.log("[TopBar] window close clicked");
  };

  return (
    <div className={styles.topBar}>
      <div className={styles.tbLeft}>
        <button
          type="button"
          className={styles.tbBtn}
          aria-label={
            collapsed
              ? t("sidebar.expand", "Expand sidebar")
              : t("sidebar.collapse", "Collapse sidebar")
          }
          title={
            collapsed
              ? t("sidebar.expand", "Expand sidebar")
              : t("sidebar.collapse", "Collapse sidebar")
          }
          disabled={actionsDisabled}
          onClick={handleToggleSidebar}
        >
          <PanelLeft size={16} strokeWidth={1.75} aria-hidden />
        </button>
        <button
          type="button"
          className={styles.tbBtn}
          aria-label={t("cpd.topbar.search", "Search sessions")}
          title={t("cpd.topbar.search", "Search sessions")}
          disabled={actionsDisabled}
          onClick={() => setSearchOpen(true)}
        >
          <Search size={16} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      <div className={styles.tbRight}>
        <div
          className={styles.tbWindowControls}
          role="group"
          aria-label={t("cpd.topbar.window")}
        >
          <button
            type="button"
            className={styles.tbCtrlBtn}
            aria-label={t("os.minimize")}
            title={t("os.minimize")}
            onClick={handleMinimize}
          >
            <Minus size={14} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className={styles.tbCtrlBtn}
            aria-label={t("os.zoom")}
            title={t("os.zoom")}
            onClick={handleToggleMaximize}
          >
            <Square size={12} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className={`${styles.tbCtrlBtn} ${styles.tbCtrlClose}`}
            aria-label={t("common.close")}
            title={t("common.close")}
            onClick={handleClose}
          >
            <X size={14} strokeWidth={1.75} />
          </button>
        </div>
      </div>
      {searchOpen && !actionsDisabled && (
        <SessionSearch onClose={() => setSearchOpen(false)} />
      )}
    </div>
  );
}
