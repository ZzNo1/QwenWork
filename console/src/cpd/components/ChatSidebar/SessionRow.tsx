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
  /**
   * [ZzNo1|2026-11-13] 原因：failed 与 canceled 共用一个 error 布尔，
   * 两种终态同图标同色无法区分，且行尾被独占导致 more 菜单不可达
   * （用户裁决：拆分独立状态并降级）。概述：拆为两个独立 prop，
   * 均渲染在标题后（互斥槽位之外、与 unseen 完成态同位），悬浮时
   * more 照常可达——行尾互斥独占仅剩 pendingKind 与 generating。
   * [ZzNo1|2026-11-16] 补充：运行中（generating）不展示；与 canceled /
   * unseen（完成待查看）三者按优先级只展示一种，见 resolveRowStatus 状态机。
   * [ZzNo1|2026-11-25] 原因：用户裁决取消态无需专门表达——取消不产生
   * 可查看的新结果，给行尾挂"已取消"图标只会造成视觉噪音
   * 概述：canceled 不再渲染任何图标（状态机落位 normal，行内仅剩
   * 置顶 pin 与悬浮 more）；prop 保留为状态机输入，用于在取消回合
   * 推动过 lastFinishedAt 时压制「完成待查看」绿勾。
   */
  /** 上一轮执行失败：CircleX，语义错误色 --app-error */
  failed?: boolean;
  /** 上一轮被取消：不渲染图标（落位 normal），仅压制 unseen 完成态 */
  canceled?: boolean;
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
 * 会话行主状态（单一真源，2026-11-16 全链路审计后收口）。
 * 一行同一时刻只有一个主状态；槽位渲染、槽外终态标识、hasStatus 类
 * 必须全部由 `resolveRowStatus` 派生，禁止再新增独立条件链——
 * R45（终态图标脱离运行中分支）与 R48（三终态图标叠加）两次互斥缺口
 * 均源于多处条件各自演化。
 * [ZzNo1|2026-11-25] 原因：用户裁决取消态不再展示图标 概述：状态机
 * 收为六态——canceled 输入显式落位 normal（并压制 unseen 完成态），
 * 取消的会话行按正常行渲染。
 */
export type SessionRowStatus =
  | "approval"
  | "confirm"
  | "running"
  | "failed"
  | "completed"
  | "normal";

/**
 * [ZzNo1|2026-11-16] 原因：状态判定散落在「槽位三元链 + 槽外终态条件 +
 * hasStatus 类」三处，任何一处加条件都会与其他两处失配（已发生两次）。
 * 概述：合并为单一优先级状态机——待审批/待确认（可操作、槽位独占）>
 * 运行中（槽位独占）> 失败 > 完成待查看（槽外标识、与 more 共存）>
 * 正常。待审批与终态并存时警示优先（终态标识被抑制），保证一行至多
 * 一个状态图标。
 * [ZzNo1|2026-11-25] 概述：canceled 分支返回 normal——取消图标移除后
 * 不能让 unseen 完成态顶上来补位（取消回合也会推动 lastFinishedAt），
 * 故 canceled 在此显式截断，优先于 unseen 判定。
 */
function resolveRowStatus(
  pendingKind: "approval" | "confirm" | null,
  generating: boolean,
  failed: boolean,
  canceled: boolean,
  unseen: boolean,
): SessionRowStatus {
  if (pendingKind) return pendingKind;
  if (generating) return "running";
  if (failed) return "failed";
  // 取消：无图标（2026-11-25 用户裁决）；提前返回以压制 unseen 完成态
  if (canceled) return "normal";
  if (unseen) return "completed";
  return "normal";
}

/**
 * 会话行基元（SPEC §3.5 / §3.7）：
 * 32px 行、圆角 8、水平内边距 10，行距 2px（由虚拟列表 itemSize 承担）。
 * 行尾为 14×14 互斥槽位：待审批/待确认警示与运行中 loading 常驻（more 不渲染、
 * 菜单不可达）；置顶 pin 常驻、悬浮让位 more；普通会话仅在悬浮/选中时显示 more。
 * 失败（CircleX）为非阻塞标识：渲染在标题后、与 more 共存
 * （2026-11-13 用户裁决降级，原 error 独占槽位行为作废）；运行中/待审批时
 * 不展示，与 unseen 完成态三选一——统一由 `resolveRowStatus` 单一状态机派
 * 生（2026-11-16）。取消态自 2026-11-25 起不渲染图标（用户裁决，状态机落
 * 位 normal），会话行按正常效果展示、悬浮照常出现 more。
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
  failed = false,
  canceled = false,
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

  /**
   * [ZzNo1|2026-11-16] 行主状态唯一真源：槽位（警示/Loader/pin+more）、
   * 槽外终态标识、hasStatus 类全部由 rowStatus 派生，不再各自判定。
   */
  const rowStatus = resolveRowStatus(
    pendingKind,
    generating,
    failed,
    canceled,
    unseen,
  );
  /** 槽位常驻类（14px 宽、more 让位）：仅待审批/待确认 */
  const hasStatus = rowStatus === "approval" || rowStatus === "confirm";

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
        // [ZzNo1|2026-11-16] hasStatus 改由 rowStatus 派生（待审批/待确认），
        // 与槽位渲染同源，避免条件链漂移。
        hasStatus ? styles.hasStatus : ""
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
          {/* [ZzNo1|2026-11-16] 终态标识：由 rowStatus 单一状态机派生
              （failed > completed），运行中/待审批时不展示；
              非运行中与 more 共存、悬浮可开菜单。
              [ZzNo1|2026-11-25] 取消分支移除（用户裁决：取消态无图标）。 */}
          {rowStatus === "failed" && (
            <CircleX
              size={14}
              className={styles.sbSessionError}
              role="status"
              aria-label={t("cpd.sidebar.sessionError", "Last turn failed")}
            />
          )}
          {rowStatus === "completed" && (
            <CircleCheck
              size={14}
              className={styles.sbSessionDone}
              role="status"
              aria-label={t("chat.statusUnseenResult", "New result")}
            />
          )}
          <span className={styles.sbSessionActions}>
            {hasStatus ? (
              /* 待审批 / 待确认：语义警示色常驻，more 让位（用户裁决 2026-10-29） */
              <CircleAlert
                size={14}
                className={styles.sbSessionPending}
                role="status"
                aria-label={
                  rowStatus === "approval"
                    ? t("cpd.sidebar.awaitingApproval", "Awaiting approval")
                    : t("cpd.sidebar.awaitingConfirm", "Awaiting confirmation")
                }
              />
            ) : rowStatus === "running" ? (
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
