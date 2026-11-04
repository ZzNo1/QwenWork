import { ChevronDown } from "lucide-react";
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
}

/**
 * 分区标题行（SIDEBAR-SPEC §3.6 + 用户裁决 2026-11-02）：
 * - 标题 + 统计数沿用规范结构（统计数嵌套在 label 内、格式 `(n)`）；
 * - 折叠箭头位于**标题文字之后**，标题区整体为按钮，点文字或箭头均可切换；
 * - 折叠只隐藏分区内行，标题、统计数与视图切换钮保持可见；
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
}: SectionHeaderProps) {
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
        {showViewToggle && (
          <ViewToggle viewMode={viewMode} onChange={onViewModeChange} />
        )}
      </div>
    </div>
  );
}
