/**
 * TopBar — 全局顶栏（聊天 / 设置 / 其余 MainLayout 路由常驻）。
 *
 * 设计文档：docs/design/topbar-refactor/PLAN.md（决策 12 / 13 + 2026-11-05 修订）
 * - 左区（2026-11-05 用户裁决）：常驻品牌信息 = Logo + 系统名称 + 版本号，
 *   不再承载任何操作按钮；收起 / 搜索入口分别迁入聊天侧栏底栏与分区标题行。
 *   因此也不再区分设置页（原 actionsDisabled 禁用逻辑随入口一并删除）——
 *   品牌信息任何页面均正常展示。
 * - 右区：Windows 窗口控制三键——经 `cpd/utils/desktopWindowControls` 对接桌面壳
 *   （Electron preload 暴露 `window.qwenpawDesktop`）；Web / Tauri 无桥时降级 console 占位。
 * - 拖拽（2026-11-09）：整条顶栏为 Electron 原生拖拽区（CSS `-webkit-app-region: drag`），
 *   窗口三键区 `no-drag`；双击拖拽区由壳原生切换最大化，不需要 IPC。
 */
import { useEffect, useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { Minus, Square, X } from "lucide-react";
import clawPartnerName from "@/cpd/assets/ClawPartner.png";
import cpdLogo from "@/cpd/assets/CPD_Logo.png";
import { useAppVersion } from "@/cpd/hooks/useAppVersion";
import {
  closeWindow,
  endWindowDrag,
  hasManualWindowDrag,
  minimizeWindow,
  startWindowDrag,
  toggleMaximizeWindow,
} from "@/cpd/utils/desktopWindowControls";
import { getSidebarCollapsedPreference } from "@/utils/sidebarCollapsedPreference";
import styles from "./index.module.less";

/** 折叠联动事件（ChatSidebar 底栏收起钮发起；顶栏据此微调品牌区左内边距） */
const SIDEBAR_COLLAPSED_EVENT = "qwenpaw:sidebar-collapsed-changed";

export default function TopBar() {
  const { t } = useTranslation();
  const version = useAppVersion();
  /**
   * 侧栏折叠态（2026-11-05 用户裁决）：品牌区左内边距展开 13px / 折叠 11px；
   * 顶栏不再承载任何操作按钮，本监听仅用于该视觉对齐。
   */
  const [collapsed, setCollapsed] = useState(getSidebarCollapsedPreference);
  useEffect(() => {
    const syncCollapsed = () => setCollapsed(getSidebarCollapsedPreference());
    window.addEventListener(SIDEBAR_COLLAPSED_EVENT, syncCollapsed);
    return () =>
      window.removeEventListener(SIDEBAR_COLLAPSED_EVENT, syncCollapsed);
  }, []);

  // 窗口三键（2026-11-09）：走桌面壳桥接层——Electron preload 暴露
  // `window.qwenpawDesktop.minimize/toggleMaximize/close`；无桥环境降级为占位日志。
  const handleMinimize = minimizeWindow;
  const handleToggleMaximize = toggleMaximizeWindow;
  const handleClose = closeWindow;

  /**
   * webview 手动拖拽（2026-11-10）：`-webkit-app-region: drag` 只在宿主主 frame
   * 生效，页面被 `<webview>` 引入时拖不动窗口。桥实现 `startWindowDrag` 时
   * 由壳用 IPC + `win.setPosition` 跟随光标；直接 loadURL 的壳不实现 →
   * 保持原生 CSS 拖拽，零开销。
   */
  const manualDrag = hasManualWindowDrag();
  useEffect(() => {
    if (!manualDrag) return;
    const endDrag = () => endWindowDrag();
    window.addEventListener("mouseup", endDrag);
    window.addEventListener("blur", endDrag);
    return () => {
      window.removeEventListener("mouseup", endDrag);
      window.removeEventListener("blur", endDrag);
    };
  }, [manualDrag]);

  const handleDragMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (!manualDrag || event.button !== 0) return;
    // 窗口三键等交互元素带 data-no-drag，不启动拖拽
    if ((event.target as HTMLElement).closest("[data-no-drag]")) return;
    startWindowDrag(event.screenX, event.screenY);
  };

  const handleDragDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
    // 原生 CSS 拖拽模式下双击由 Electron 处理；仅接管 webview 手动模式
    if (!manualDrag) return;
    if ((event.target as HTMLElement).closest("[data-no-drag]")) return;
    toggleMaximizeWindow();
  };

  return (
    <div
      data-testid="topbar"
      // webview 手动拖拽模式下显式退出 CSS 拖拽区，避免 guest 侧吞掉鼠标事件
      data-manual-drag={manualDrag ? "true" : undefined}
      className={`${styles.topBar} ${
        collapsed ? styles.isSidebarCollapsed : ""
      }`}
      onMouseDown={handleDragMouseDown}
      onDoubleClick={handleDragDoubleClick}
    >
      <div className={styles.tbLeft}>
        {/* 品牌信息（2026-11-05 从聊天侧栏品牌区上移）：Logo + 系统名称图片
            （透明 PNG 派生资产）+ 版本号；Logo 28px / 名称 22px，总高 32px。
            名称与版本号包一层基线对齐容器——版本号文字基线与名称图片底缘对齐 */}
        <img
          className={styles.tbLogo}
          src={cpdLogo}
          alt=""
          aria-hidden="true"
          data-testid="topbar-logo"
        />
        <span className={styles.tbBrandText}>
          <img
            className={styles.tbName}
            src={clawPartnerName}
            alt="ClawPartner"
            data-testid="topbar-name"
          />
          {version && <span className={styles.tbVersion}>v{version}</span>}
        </span>
      </div>
      <div className={styles.tbRight}>
        <div
          className={styles.tbWindowControls}
          role="group"
          aria-label={t("cpd.topbar.window")}
          data-no-drag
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
    </div>
  );
}
