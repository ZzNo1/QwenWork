import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Tooltip } from "antd";
import { Puzzle } from "lucide-react";
import type { FlatMenuEntry } from "@/layouts/registry/adapter";
import { openExternalLink } from "@/utils/openExternalLink";
import styles from "./index.module.less";

export interface SidebarNavProps {
  /** registry 管线拍平并排序后的导航项 */
  entries: FlatMenuEntry[];
  /** 当前路由 key（MainLayout pickSelectedKey 计算结果） */
  selectedKey: string;
  collapsed: boolean;
}

/**
 * 导航列表（sb-nav）：32px 行基元，行间 2px，无下外边距（SPEC §3.5）。
 * 选中态 = 中性灰 overlay + 字重 500 + aria-current（S1 零橘色）。
 *
 * 收件箱已移出导航（用户裁决 2026-10-28）：入口迁移至底栏通知按钮
 * （Bell / BellDot），未读与待审批联动逻辑由壳体轮询驱动、经 SidebarFoot 消费；
 * 本组件只负责通用 registry 导航项渲染。
 */
export default function SidebarNav({
  entries,
  selectedKey,
  collapsed,
}: SidebarNavProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <nav
      className={styles.sbNav}
      aria-label={t("cpd.sidebar.navLandmark", "Primary navigation")}
    >
      {entries.map((entry) => {
        const isActive = selectedKey === entry.key;
        const button = (
          <button
            key={entry.key}
            type="button"
            className={`${styles.sbNavItem} ${isActive ? styles.isActive : ""}`}
            aria-current={isActive ? "page" : undefined}
            onClick={() => {
              if (entry.href) {
                openExternalLink(entry.href);
              } else {
                navigate(entry.path);
              }
            }}
          >
            <span className={styles.sbNavIcon}>
              {entry.icon ?? <Puzzle size={16} />}
            </span>
            <span className={styles.sbLabel}>{entry.label}</span>
          </button>
        );
        return collapsed ? (
          <Tooltip key={entry.key} title={entry.label} placement="right">
            {button}
          </Tooltip>
        ) : (
          button
        );
      })}
    </nav>
  );
}
