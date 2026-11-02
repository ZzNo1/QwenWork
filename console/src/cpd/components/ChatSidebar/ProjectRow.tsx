import { Folder, FolderOpen, MessageCirclePlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import styles from "./index.module.less";

export interface ProjectRowProps {
  name: string;
  /** 组内会话数（行尾统计数） */
  count: number;
  expanded: boolean;
  onToggle: () => void;
  /** 项目内新建（C2）：悬浮钮触发；未提供则不渲染新建钮（默认工作区等场景） */
  onNewHere?: () => void;
}

/**
 * 项目行（SPEC §3.5 行基元 / §3.7b 行尾槽位 / §4.2 展开无高亮）。
 * - folder / folder-open 图标形态表达展开状态，不做底色高亮。
 * - 行尾统计数与悬浮新建钮同位互斥（SPEC §3.7b）：仅悬浮该行时统计数让位、
 *   新建钮浮现（绝对定位 right:10px），点击 stopPropagation 不触发展开。
 * - 项目 = 工作目录：会话创建后不可变更，故无「移动到项目」落区（C3 已移除）。
 */
export default function ProjectRow({
  name,
  count,
  expanded,
  onToggle,
  onNewHere,
}: ProjectRowProps) {
  const { t } = useTranslation();

  return (
    <div
      role="button"
      tabIndex={0}
      className={styles.sbProjectRow}
      data-testid="project-row"
      aria-expanded={expanded}
      onClick={onToggle}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onToggle();
        }
      }}
    >
      {expanded ? (
        <FolderOpen size={16} className={styles.sbRowIcon} aria-hidden />
      ) : (
        <Folder size={16} className={styles.sbRowIcon} aria-hidden />
      )}
      <span className={styles.sbLabel} title={name}>
        {name}
      </span>
      <span className={styles.sbProjectCount}>{count}</span>
      {onNewHere && (
        <button
          type="button"
          className={styles.sbProjectNew}
          aria-label={t("cpd.sidebar.newChatHere", "New chat here")}
          title={t("cpd.sidebar.newChatHere", "New chat here")}
          onClick={(event) => {
            // SPEC §3.7b：新建钮不得触发行折叠/展开
            event.stopPropagation();
            onNewHere();
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onNewHere();
            }
          }}
        >
          <MessageCirclePlus size={14} />
        </button>
      )}
    </div>
  );
}
