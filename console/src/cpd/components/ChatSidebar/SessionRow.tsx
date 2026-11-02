import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Dropdown, Input, Popover } from "antd";
import type { MenuProps } from "antd";
import type { CSSProperties } from "react";
import dayjs from "dayjs";
import {
  Archive,
  ArchiveRestore,
  Calendar,
  CircleAlert,
  CircleCheck,
  CircleX,
  Ellipsis,
  Folder,
  Loader,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";
import { useTitleMarquee } from "@/cpd/hooks/useTitleMarquee";
import { ChannelIcon } from "@/pages/Control/Channels/components/ChannelIcon";
import { getChannelLabel } from "@/utils/channel";
import styles from "./index.module.less";

export interface SessionRowProps {
  name: string;
  active: boolean;
  pinned: boolean;
  generating: boolean;
  unseen: boolean;
  archived: boolean;
  editing: boolean;
  /**
   * 待处理语义（用户裁决 2026-10-29）：
   * - `approval`：工具执行审批（source_type=tool_guard）
   * - `confirm`：策略/决策确认（其他 source_type，如 driver_policy）
   * 行尾警示图标常驻（与 more 互斥），语义色取 --app-warning（设计规范状态色）。
   */
  pendingKind?: "approval" | "confirm" | null;
  /** 上一轮执行异常（预留：数据源待后端 last_turn_outcome 字段接入） */
  error?: boolean;
  /** dir 视图下作为项目内会话：左缩进 24px（SPEC §9-19：标题 x=42） */
  nested?: boolean;
  /** 项目展开 / 收起的进出场动画（由 ChatSessionList 状态驱动） */
  animate?: "enter" | "exit";
  editValue?: string;
  /** 会话发起渠道（channel key，如 console / wecom；信息卡展示） */
  channel?: string;
  /** 信息卡日期（updatedAt ?? createdAt） */
  updatedAt?: string | null;
  /** 完整工作目录（有效项目目录；信息卡展示） */
  projectDir?: string | null;
  onSelect: () => void;
  onEditStart: () => void;
  onDelete: () => void;
  onArchiveToggle: () => void;
  onPinToggle: (pinned: boolean) => void;
  onEditChange: (value: string) => void;
  onEditSubmit: () => void;
  onEditCancel: () => void;
}

/**
 * 会话行基元（SPEC §3.5 / §3.7）：
 * 32px 行、圆角 8、水平内边距 10，行距 2px（由虚拟列表 itemSize 承担）。
 * 行尾为 14×14 互斥槽位：运行中 loading 常驻（more 永不出现）；置顶 pin 常驻、
 * 悬浮让位 more；普通会话仅在悬浮/选中时显示 more。
 * more 菜单：置顶 / 重命名 / 归档 / 删除。
 * （2026-10-26 裁决：无「移动到分组」（D11）也**无「移动到项目」**——
 *   项目即工作目录，会话选定后不可变更，C3 功能整体移除）
 */
export default function SessionRow({
  name,
  active,
  pinned,
  generating,
  unseen,
  archived,
  editing,
  pendingKind = null,
  error = false,
  nested = false,
  animate,
  editValue,
  channel,
  updatedAt,
  projectDir,
  onSelect,
  onEditStart,
  onDelete,
  onArchiveToggle,
  onPinToggle,
  onEditChange,
  onEditSubmit,
  onEditCancel,
}: SessionRowProps) {
  const { t } = useTranslation();
  // 过长标题：悬浮文字时无缝循环滚动展示全文（自研，见 useTitleMarquee）
  const { titleRef, trackRef, textRef, overflow, durationMs } =
    useTitleMarquee(name);
  /**
   * more 菜单开合状态（用户裁决 2026-10-27）：
   * - 菜单打开期间 信息卡强制关闭（避免悬浮菜单项/按钮时右侧卡片仍展示）
   * - 菜单打开期间 more 按钮常驻（否则光标移入菜单后按钮随 hover 结束消失）
   */
  const [menuOpen, setMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  /** 菜单开启时同步关闭信息卡，避免"关闭菜单后卡片凭空复现" */
  const handleMenuOpenChange = (open: boolean) => {
    setMenuOpen(open);
    if (open) setInfoOpen(false);
  };

  const menuItems: MenuProps["items"] = [
    {
      key: "pin",
      icon: pinned ? <PinOff size={14} /> : <Pin size={14} />,
      label: pinned
        ? t("chat.contextMenu.unpin", "Unpin")
        : t("chat.contextMenu.pin", "Pin"),
    },
    {
      key: "rename",
      icon: <Pencil size={14} />,
      label: t("chat.contextMenu.rename", "Rename"),
    },
    {
      key: "archive",
      icon: archived ? <ArchiveRestore size={14} /> : <Archive size={14} />,
      label: archived
        ? t("sessions.archive.unaction", "Unarchive")
        : t("sessions.archive.action", "Archive"),
    },
    { type: "divider" },
    {
      key: "delete",
      danger: true,
      icon: <Trash2 size={14} />,
      label: t("chat.contextMenu.delete", "Delete"),
    },
  ];

  const handleMenuClick: MenuProps["onClick"] = ({ key, domEvent }) => {
    domEvent.stopPropagation();
    if (key === "pin") onPinToggle(!pinned);
    else if (key === "rename") onEditStart();
    else if (key === "archive") onArchiveToggle();
    else if (key === "delete") onDelete();
  };

  const channelLabel = channel ? getChannelLabel(channel, t) : "";
  const updatedDate = updatedAt ? dayjs(updatedAt) : null;
  const updatedLabel = updatedDate?.isValid()
    ? updatedDate.format("YYYY/MM/DD HH:mm:ss")
    : "";

  /**
   * 悬浮信息卡（用户裁决 2026-10-27）：标题 / 发起渠道 / 日期 / 完整工作目录，
   * 排版对齐 WorkBuddy（图标 + 次要文字行）。浮层由 antd portal 挂 body，
   * 不受 aside overflow 裁切；配色走 --app-*（portal 作用域内 --sb-* 不可用）。
   */
  const infoCard = (
    <div className={styles.sbInfoCard}>
      <div className={styles.sbInfoTitle}>{name}</div>
      <div className={styles.sbInfoRows}>
        {channelLabel && (
          <div className={styles.sbInfoRow}>
            <span className={styles.sbInfoIcon}>
              {/* 实心方块图标按 18px 渲染，与 16px 描边图标（Calendar/Folder）光学等大：
                  旧值 16px 在卡片中明显偏小（用户反馈 2026-10-27） */}
              <ChannelIcon channelKey={channel ?? "console"} size={18} />
            </span>
            <span className={styles.sbInfoText}>{channelLabel}</span>
          </div>
        )}
        <div className={styles.sbInfoRow}>
          <span className={styles.sbInfoIcon}>
            <Calendar size={16} aria-hidden />
          </span>
          <span className={styles.sbInfoText}>
            {t("cpd.sidebar.infoUpdatedAt", "Updated {{time}}", {
              time: updatedLabel || "—",
            })}
          </span>
        </div>
        <div className={styles.sbInfoRow}>
          <span className={styles.sbInfoIcon}>
            <Folder size={16} aria-hidden />
          </span>
          <span className={styles.sbInfoText} title={projectDir ?? undefined}>
            {projectDir ||
              t("cpd.sidebar.defaultWorkspace", "Default working directory")}
          </span>
        </div>
      </div>
    </div>
  );

  const row = (
    <div
      role="button"
      tabIndex={0}
      className={`${styles.sbSession} ${active ? styles.isActive : ""} ${
        pinned ? styles.isPinned : ""
      } ${generating ? styles.isGenerating : ""} ${
        pendingKind || error ? styles.hasStatus : ""
      } ${nested ? styles.sbSessionNested : ""} ${
        animate === "enter" ? styles.sbSessionEnter : ""
      } ${animate === "exit" ? styles.sbSessionExit : ""} ${
        menuOpen ? styles.isMenuOpen : ""
      }`}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
    >
      {editing ? (
        <Input
          size="small"
          autoFocus
          className={styles.sbSessionEdit}
          value={editValue}
          aria-label={t("chat.contextMenu.rename", "Rename")}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => onEditChange(event.target.value)}
          onPressEnter={onEditSubmit}
          onBlur={onEditCancel}
        />
      ) : (
        <>
          {/* 标题：溢出时渲染两份副本组成无缝循环轨道（第二份 aria-hidden），
              时长按恒定速度由 hook 写入 CSS 变量；未溢出时保持单份 + 省略号 */}
          <span ref={titleRef} className={styles.sbSessionTitle}>
            <span
              ref={trackRef}
              className={styles.sbSessionTitleTrack}
              data-marquee={overflow ? "on" : undefined}
              style={
                overflow
                  ? ({
                      "--sb-marquee-duration": `${durationMs}ms`,
                    } as CSSProperties)
                  : undefined
              }
            >
              <span ref={textRef} className={styles.sbSessionTitleText}>
                {name}
              </span>
              {overflow && (
                <span className={styles.sbSessionTitleText} aria-hidden="true">
                  {name}
                </span>
              )}
            </span>
          </span>
          {/* 完成态（用户裁决 2026-10-29）：上一轮已结束且有未查看结果 →
              成功色 CircleCheck（原静默小点升级为语义化"完成待查看"标识） */}
          {unseen && (
            <CircleCheck
              size={14}
              className={styles.sbSessionDone}
              role="status"
              aria-label={t("chat.statusUnseenResult", "New result")}
            />
          )}
          <span className={styles.sbSessionActions}>
            {error ? (
              /* 异常态（优先级最高）：上一轮执行失败/取消（数据源待后端接入） */
              <CircleX
                size={14}
                className={styles.sbSessionError}
                role="status"
                aria-label={t("cpd.sidebar.sessionError", "Last turn failed")}
              />
            ) : pendingKind ? (
              /* 待审批 / 待确认：语义警示色常驻，more 让位（用户裁决 2026-10-29） */
              <CircleAlert
                size={14}
                className={styles.sbSessionPending}
                role="status"
                aria-label={
                  pendingKind === "approval"
                    ? t("cpd.sidebar.awaitingApproval", "Awaiting approval")
                    : t("cpd.sidebar.awaitingConfirm", "Awaiting confirmation")
                }
              />
            ) : generating ? (
              /* 2026-10-28 用户裁决：loading 图标用 lucide-react 的 loader
                 （经典辐条形态）；旋转动效与主题色见 .sbSpinner（1.5s 旋转 + 品牌紫），
                 与 more 按钮结构互斥——执行中常驻、完成后才由悬浮让出 more */
              <Loader
                size={14}
                className={styles.sbSpinner}
                role="status"
                aria-label={t("chat.statusInProgress", "In progress")}
              />
            ) : (
              <>
                {pinned && (
                  <Pin
                    size={14}
                    className={styles.sbSessionPin}
                    aria-label={t("chat.group.pinned", "Pinned")}
                  />
                )}
                <Dropdown
                  trigger={["click"]}
                  placement="bottomRight"
                  rootClassName={styles.sbSessionMenu}
                  onOpenChange={handleMenuOpenChange}
                  menu={{ items: menuItems, onClick: handleMenuClick }}
                  align={{ offset: [8, 10] }}
                >
                  <button
                    type="button"
                    className={styles.sbSessionMore}
                    aria-label={t("appCenter.moreActions", "More actions")}
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    <Ellipsis size={14} />
                  </button>
                </Dropdown>
              </>
            )}
          </span>
        </>
      )}
    </div>
  );

  return (
    <Popover
      content={infoCard}
      // 仅悬浮触发（用户裁决 2026-10-27）：焦点触发会让「点击 more 后按钮聚焦」
      // 误开信息卡（焦点落在行内按钮会冒泡到 Popover）
      trigger={["hover"]}
      // 完全受控：菜单打开期间强制关闭，其余时间由悬浮事件驱动
      open={infoOpen && !menuOpen}
      onOpenChange={setInfoOpen}
      placement="right"
      mouseEnterDelay={0.8}
      destroyOnHidden
      arrow={false}
      align={{ offset: [6, 0] }}
      rootClassName={styles.sbSessionInfoPop}
    >
      {row}
    </Popover>
  );
}
