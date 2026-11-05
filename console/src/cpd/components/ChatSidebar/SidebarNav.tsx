import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Tooltip } from "antd";
import {
  AlarmClockCheck,
  BookOpenText,
  Puzzle,
  Sparkles,
  Users,
} from "lucide-react";
import type { FlatMenuEntry } from "@/layouts/registry/adapter";
import { openExternalLink } from "@/utils/openExternalLink";
import styles from "./index.module.less";

/**
 * 导航图标覆盖（2026-11-05 用户裁决：替换四项菜单图标）：
 * 定时任务 → alarm-clock-check / 技能 → sparkles / 知识库 → book-open-text /
 * 项目 → users。在 cpd 消费端覆盖而非改 registry（builtinMenu 为存量公共
 * 数据源，设置侧栏等其它消费方保持原图标；设置侧栏属并行任务不越界）。
 */
const NAV_ICON_OVERRIDES: Record<string, ReactNode> = {
  "core.cron-jobs": <AlarmClockCheck size={16} aria-hidden />,
  "core.skills": <Sparkles size={16} aria-hidden />,
  "core.knowledge-base": <BookOpenText size={16} aria-hidden />,
  "core.projects": <Users size={16} aria-hidden />,
};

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
              {NAV_ICON_OVERRIDES[entry.key] ?? entry.icon ?? (
                <Puzzle size={16} />
              )}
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
