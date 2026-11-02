import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Popover } from "antd";
import { Bell, BellDot, Settings } from "lucide-react";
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
}

/**
 * 底栏（SPEC §3.10）：总高 48px，内部用户行 40px，顶部留白由容器 padding 承担。
 * - 布局（用户裁决 2026-10-27 / 2026-10-28 / 2026-10-29）：左起「用户头像 + 用户名」
 *   按钮 → 右侧快捷动作组「设置 → 通知」（32px 方钮）。
 * - 折叠钮已于 2026-10-29 上移至顶行（智能体选择器右侧），底栏不再承载折叠开关。
 * - 通知钮（用户裁决 2026-10-28）：收件箱入口从导航迁入底栏——无未读用 `Bell`，
 *   有未读 / 待审批用 `BellDot`；点击跳转收件箱页（待审批时直达 approvals tab，
 *   与原导航行为一致）。
 * - 设置钮（用户裁决 2026-10-28）：快捷入口，直接进入设置页（携带 returnTo）。
 * - 折叠态（用户裁决 2026-10-29）：仅保留居中头像，点击仍弹出设置菜单下拉
 *   （Popover 触发器不变）；用户名与快捷动作组隐藏。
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

        <div className={styles.sbFootActions}>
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

          {/* 通知入口（用户裁决 2026-10-28）：收件箱从导航迁入；
              有未读 / 待审批时换 BellDot（联动数据与旧导航徽标同源） */}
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
