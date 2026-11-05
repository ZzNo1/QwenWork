import { useTranslation } from "react-i18next";
import { ChevronDown, Search } from "lucide-react";
import type { SidebarViewMode } from "@/cpd/hooks/useSidebarViewPreference";
import ViewToggle from "./ViewToggle";
import styles from "./index.module.less";

export interface SectionHeaderProps {
  label: string;
  count: number;
  /**
   * 折叠态；传 undefined 表示该分区不可折叠（搜索结果等临时分区），
   * 此时不渲染折叠按钮与箭头。
   */
  collapsed?: boolean;
  /** 折叠 / 展开回调；与 collapsed 同时提供才启用折叠 */
  onToggle?: () => void;
  showViewToggle: boolean;
  viewMode: SidebarViewMode;
  onViewModeChange: (mode: SidebarViewMode) => void;
  /**
   * 会话搜索入口（2026-11-05 用户裁决：从 TopBar 迁入视图分区标题行）。
   * 仅在带视图切换钮的分区标题行提供；槽位常驻、悬浮/键盘聚焦显形，
   * 出现不引起布局位移。不传则不渲染搜索钮。
   */
  onSearch?: () => void;
}

/**
 * 分区标题行（SIDEBAR-SPEC §3.6 + 用户裁决 2026-11-02 / 2026-11-05）：
 * - 标题 + 统计数沿用规范结构（统计数嵌套在 label 内、格式 `(n)`）；
 * - 折叠箭头位于**标题文字之后**，标题区整体为按钮，点文字或箭头均可切换；
 * - 折叠只隐藏分区内行，标题、统计数与右侧动作保持可见；
 * - 右侧动作顺序：**搜索（悬浮显形）→ 视图切换**（搜索钮在视图切换钮前方）；
 * - 折叠状态由父级维护（仅内存态，刷新恢复展开）。
 */
export default function SectionHeader({
  label,
  count,
  collapsed,
  onToggle,
  showViewToggle,
  viewMode,
  onViewModeChange,
  onSearch,
}: SectionHeaderProps) {
  const { t } = useTranslation();
  const collapsible = collapsed !== undefined && !!onToggle;
  const isCollapsed = collapsed ?? false;

  return (
    <div className={styles.sbGroupHead} data-testid="session-group-head">
      {collapsible ? (
        <button
          type="button"
          className={styles.sbGroupHeadToggle}
          aria-expanded={!isCollapsed}
          onClick={onToggle}
        >
          <span className={styles.sbGroupHeadLabel}>
            {label}
            <span className={styles.sbGroupHeadCount}>({count})</span>
          </span>
          <ChevronDown
            size={14}
            className={styles.sbGroupHeadChevron}
            aria-hidden
          />
        </button>
      ) : (
        <span className={styles.sbGroupHeadLabel}>
          {label}
          <span className={styles.sbGroupHeadCount}>({count})</span>
        </span>
      )}
      <div className={styles.sbGroupHeadActions}>
        {onSearch && (
          <button
            type="button"
            className={styles.sbSearchBtn}
            aria-label={t("cpd.sessionSearch.trigger", "Search sessions")}
            title={t("cpd.sessionSearch.trigger", "Search sessions")}
            onClick={onSearch}
          >
            <Search size={14} aria-hidden />
          </button>
        )}
        {showViewToggle && (
          <ViewToggle viewMode={viewMode} onChange={onViewModeChange} />
        )}
      </div>
    </div>
  );
}
