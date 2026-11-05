import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Popover } from "antd";
import { Bell, BellDot, PanelLeft, Settings } from "lucide-react";
import { clearAuthToken } from "@/api/config";
import SidebarSettingsPanel from "@/layouts/SidebarSettingsPanel";
import { getOsRootHref } from "@/utils/navigationMode";
import AccountModal from "./AccountModal";
import styles from "./index.module.less";

export interface SidebarFootProps {
  version?: string;
  hubMode: boolean;
  authEnabled: boolean;
  authUsername: string;
  hubUsername: string;
  localAvatar: string;
  /** 收件箱未读数（壳体 6s 轮询，原导航徽标同源） */
  unreadCount: number;
  /** 是否存在待审批请求（决定通知图标 BellDot 与跳转 approvals tab） */
  hasPendingApprovals: boolean;
  /** 侧栏折叠态（2026-11-05：收起/展开钮迁入底栏，折叠态只保留展开钮） */
  collapsed: boolean;
  /** 收起 / 展开侧边栏（写偏好 + 广播由壳体承担） */
  onToggleCollapsed: () => void;
}

/**
 * 底栏（SPEC §3.10）：总高 48px，内部用户行 40px，顶部留白由容器 padding 承担。
 * - 布局（用户裁决 2026-10-27 / 2026-10-28 / 2026-10-29 / 2026-11-05）：
 *   左起「用户头像 + 用户名」按钮 → 右侧快捷动作组「通知 → 设置 → 收起」（32px 方钮）。
 *   收起/展开钮于 2026-11-05 从 TopBar 迁入（用户裁决：顶栏只留品牌信息）。
 * - 通知钮（用户裁决 2026-10-28）：收件箱入口从导航迁入底栏——无未读用 `Bell`，
 *   有未读 / 待审批用 `BellDot`；**2026-11-05** 叠加通知红点（`.sbNotifyDot`），
 *   点击跳转收件箱页（待审批时直达 approvals tab）。
 * - 设置钮（用户裁决 2026-10-28）：快捷入口，直接进入设置页（携带 returnTo）。
 * - 折叠态（用户裁决 2026-10-29 / 2026-11-05）：仅保留头像 + **展开钮**
 *   （竖排于头像上方，通知/设置隐藏），保证折叠后始终有展开入口。
 * - 账号弹窗 / 登出 / 桌面模式入口迁移自旧侧栏（行为不变）。
 */
export default function SidebarFoot({
  version,
  hubMode,
  authEnabled,
  authUsername,
  hubUsername,
  localAvatar,
  unreadCount,
  hasPendingApprovals,
  collapsed,
  onToggleCollapsed,
}: SidebarFootProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const hasUnread = unreadCount > 0 || hasPendingApprovals;

  const handleOpenSettings = () => {
    navigate("/settings/general", {
      state: {
        settingsReturnTo: `${location.pathname}${location.search}${location.hash}`,
      },
    });
  };

  /** 收件箱跳转（对齐原导航行为：有 pending approvals 时直达审批 tab） */
  const handleOpenInbox = () => {
    navigate(hasPendingApprovals ? "/inbox?tab=approvals" : "/inbox");
  };

  const handleOpenDesktopMode = () => {
    window.location.assign(getOsRootHref(window.location.pathname));
  };

  const handleLogout = () => {
    clearAuthToken();
    window.location.href = "/login";
  };

  const handleOpenAccount = () => {
    setSettingsOpen(false);
    setAccountOpen(true);
  };

  const collapseLabel = collapsed
    ? t("sidebar.expand", "Expand sidebar")
    : t("sidebar.collapse", "Collapse sidebar");

  return (
    <div className={styles.sidebarFoot}>
      <div className={styles.sbUserRow}>
        <Popover
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          placement="topRight"
          trigger="click"
          rootClassName={styles.sbQuickSettingsPopover}
          destroyOnHidden
          content={
            <SidebarSettingsPanel
              version={version}
              onClose={() => setSettingsOpen(false)}
              onOpenDesktopMode={handleOpenDesktopMode}
              onOpenSettings={handleOpenSettings}
              authEnabled={authEnabled}
              onOpenAccount={handleOpenAccount}
              onLogout={handleLogout}
            />
          }
        >
          <button
            type="button"
            className={styles.sbUser}
            title={t("sidebar.quickMenu.settings", "Settings")}
            aria-haspopup="menu"
            aria-expanded={settingsOpen}
          >
            <span className={styles.sbAvatar}>
              <img src={localAvatar} alt="" />
            </span>
            <span className={styles.sbUserText}>
              {authUsername || t("sidebar.localWorkspace")}
            </span>
          </button>
        </Popover>

        {/* 快捷动作组（2026-11-05 顺序：通知 → 设置 → 收起） */}
        <div className={styles.sbFootActions}>
          {/* 通知入口（用户裁决 2026-10-28）：收件箱从导航迁入；
              有未读 / 待审批时换 BellDot + 通知红点（2026-11-05） */}
          <button
            type="button"
            className={`${styles.sbFootAction} ${
              hasUnread ? styles.hasUnread : ""
            }`}
            aria-label={t("cpd.sidebar.notifications", "Notifications")}
            title={t("cpd.sidebar.notifications", "Notifications")}
            onClick={handleOpenInbox}
          >
            {hasUnread ? (
              <BellDot size={16} aria-hidden />
            ) : (
              <Bell size={16} aria-hidden />
            )}
            {hasUnread && (
              <span
                className={styles.sbNotifyDot}
                data-testid="notify-dot"
                aria-hidden="true"
              />
            )}
          </button>

          {/* 设置快捷入口（用户裁决 2026-10-28）：直接进入设置页 */}
          <button
            type="button"
            className={styles.sbFootAction}
            aria-label={t("cpd.sidebar.openSettings", "Open settings")}
            title={t("cpd.sidebar.openSettings", "Open settings")}
            onClick={handleOpenSettings}
          >
            <Settings size={16} aria-hidden />
          </button>

          {/* 收起 / 展开（2026-11-05 从 TopBar 迁入）：折叠态下仅此钮保留，
              竖排于头像上方（见 .isCollapsed 样式），保证始终可展开。
              图标固定 PanelLeft（用户裁决：不做收起/展开图标切换） */}
          <button
            type="button"
            className={`${styles.sbFootAction} ${styles.sbCollapseAction}`}
            aria-label={collapseLabel}
            title={collapseLabel}
            onClick={onToggleCollapsed}
          >
            <PanelLeft size={16} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
      </div>

      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        hubMode={hubMode}
        hubUsername={hubUsername}
      />
    </div>
  );
}
