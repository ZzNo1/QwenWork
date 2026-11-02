import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  LoaderCircle,
  Pin,
  Power,
  PowerOff,
} from "lucide-react";
import type { AgentSummary } from "@/api/types/agents";
import { agentsApi } from "@/api/modules/agents";
import { AgentStatusIndicator } from "@/components/AgentStatusIndicator";
import { useAgentLongPress } from "@/components/AgentSelector/useAgentLongPress";
import { SIDEBAR_AGENT_POP_WIDTH } from "@/cpd/constants/sidebarTokens";
import { useAppMessage } from "@/hooks/useAppMessage";
import { useAgentStore } from "@/stores/agentStore";
import { getAgentDisplayName } from "@/utils/agentDisplayName";
import { isAgentAvailableInChat } from "@/utils/agentVisibility";
import styles from "./index.module.less";

/**
 * 智能体选择行 + 下拉浮层（SPEC §3.5 行基元 / §3.9 下拉 / §5 交互契约）。
 *
 * 下拉条目按 **CPD 卡片 C+ 档**呈现（用户裁决 2026-10-29，依据 SKILL.md
 * 「Card Discipline (Tiers And Elevation)」：C = compact/nav，
 * C+ = C + 38×38 尾部槽）：
 * - 固定高 72px、tile 32px（内字形 18）、名称 14/600、描述 12px 单行；
 * - surface 白卡 + 1px 描边 + r12，hover 微抬升，选中 overlay-l2 + 品牌紫勾选；
 * - 状态点为**状态驱动**角标（running 绿 / 启动中琥珀脉冲 / failed 红 / disabled 灰）；
 * - 尾部 38px 槽承载启用/禁用切换（单图标操作）。
 *
 * 交互完整移植自旧 AgentSelector（不可省略）：
 * ① 点击切换（成功 message）；② 启用/禁用切换（toggleAgentEnabled + 启动中不可禁用）；
 * ③ 长按置顶/取消置顶（useAgentLongPress + setAgentPinned）；
 * ④ 当前智能体被删除 / 不可用 / 禁用时自动回退 default 并提示；
 * ⑤ 分组（已固定 / 其他 / 已禁用可折叠）+ 头部「智能体管理」入口。
 * 列表超出可视高度时浮层内滚动（普通滚动 + overscroll 隔离，卡片量级无需虚拟列表）。
 * 关闭走 document mousedown（禁用 blur，SPEC §5）；折叠态由父级 CSS 隐藏。
 */
export default function AgentSelectorRow() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { message } = useAppMessage();
  const { selectedAgent, agents, setSelectedAgent, setAgents, refreshAgents } =
    useAgentStore();
  const [open, setOpen] = useState(false);
  const [disabledGroupOpen, setDisabledGroupOpen] = useState(false);
  const [popStyle, setPopStyle] = useState<CSSProperties | null>(null);
  const [togglingAgentId, setTogglingAgentId] = useState<string | null>(null);
  const [pinningAgentId, setPinningAgentId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const currentAgent = agents.find((agent) => agent.id === selectedAgent);
  const currentLabel = currentAgent
    ? getAgentDisplayName(currentAgent, t)
    : t("agent.selectAgent");

  // 分组口径与旧 AgentSelector 一致（仅 available_in_chat 的进入候选）
  const chatAgents = useMemo(
    () => agents.filter((agent) => isAgentAvailableInChat(agent)),
    [agents],
  );
  const pinnedAgents = useMemo(
    () => chatAgents.filter((agent) => agent.id === "default" || agent.pinned),
    [chatAgents],
  );
  const otherAgents = useMemo(
    () =>
      chatAgents.filter(
        (agent) => agent.enabled && agent.id !== "default" && !agent.pinned,
      ),
    [chatAgents],
  );
  const disabledAgents = useMemo(
    () =>
      chatAgents.filter(
        (agent) => !agent.enabled && agent.id !== "default" && !agent.pinned,
      ),
    [chatAgents],
  );

  /**
   * 当前智能体失效守卫（移植旧 AgentSelector）：
   * 被删除 / 不在 Chat 候选 / 被禁用时回退 default，避免选择器指向无效项。
   */
  useEffect(() => {
    if (!agents.length || selectedAgent === "default") return;
    const current = agents.find((agent) => agent.id === selectedAgent);
    if (!current) {
      setSelectedAgent("default");
      message.warning(t("agent.currentAgentDeleted"));
    } else if (!isAgentAvailableInChat(current)) {
      setSelectedAgent("default");
    } else if (!current.enabled) {
      setSelectedAgent("default");
      message.warning(t("agent.currentAgentDisabled"));
    }
  }, [agents, message, selectedAgent, setSelectedAgent, t]);

  /**
   * 触发下拉：以行按钮的视口矩形计算 fixed 定位（宽 300px、右侧视口钳制）。
   * fixed 定位使浮层可超出 240/48px 侧栏宽度而不被 aside 的 overflow 裁切。
   */
  const handleToggle = useCallback(() => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const width = Math.min(SIDEBAR_AGENT_POP_WIDTH, window.innerWidth - 16);
      const left = Math.max(
        8,
        Math.min(rect.left, window.innerWidth - width - 8),
      );
      setPopStyle({ position: "fixed", top: rect.bottom + 4, left, width });
    }
    setOpen(true);
    if (agents.length === 0) {
      void refreshAgents().catch(() => {});
    }
  }, [agents.length, open, refreshAgents]);

  useEffect(() => {
    if (!open) return;
    const handleDocMouseDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handleDocMouseDown);
    return () => document.removeEventListener("mousedown", handleDocMouseDown);
  }, [open]);

  const handleSelect = (agentId: string) => {
    if (agentId !== selectedAgent) {
      setSelectedAgent(agentId);
      message.success(t("agent.switchSuccess"));
    }
    setOpen(false);
  };

  /** 头部「智能体管理」入口：关闭浮层并跳转管理页 */
  const handleOpenManagement = useCallback(() => {
    setOpen(false);
    navigate("/agents");
  }, [navigate]);

  /** 启用 / 禁用切换（移植旧组件：乐观置 starting、禁用当前智能体回退 default） */
  const handleToggleAgent = async (
    agent: AgentSummary,
    nextEnabled: boolean,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    if (togglingAgentId !== null) return;
    setTogglingAgentId(agent.id);
    if (nextEnabled) {
      setAgents(
        agents.map((item) =>
          item.id === agent.id
            ? { ...item, enabled: true, startup_status: "starting" }
            : item,
        ),
      );
    }
    try {
      await agentsApi.toggleAgentEnabled(agent.id, nextEnabled);
      if (!nextEnabled && selectedAgent === agent.id) {
        setSelectedAgent("default");
        message.info(t("agent.switchedToDefault"));
      }
      message.success(
        nextEnabled ? t("agent.enableSuccess") : t("agent.disableSuccess"),
      );
    } catch (error: unknown) {
      message.error(
        error instanceof Error ? error.message : t("agent.toggleFailed"),
      );
    } finally {
      await refreshAgents();
      setTogglingAgentId(null);
    }
  };

  /** 长按置顶 / 取消置顶（移植旧组件：乐观更新 + 失败回滚提示） */
  const handlePinAgent = useCallback(
    async (agent: AgentSummary) => {
      if (agent.id === "default" || pinningAgentId !== null) return;
      const nextPinned = !agent.pinned;
      setPinningAgentId(agent.id);
      setAgents(
        agents.map((item) =>
          item.id === agent.id ? { ...item, pinned: nextPinned } : item,
        ),
      );
      try {
        await agentsApi.setAgentPinned(agent.id, nextPinned);
        message.success(
          nextPinned ? t("agent.pinSuccess") : t("agent.unpinSuccess"),
        );
      } catch (error: unknown) {
        message.error(
          error instanceof Error ? error.message : t("agent.pinFailed"),
        );
      } finally {
        await refreshAgents();
        setPinningAgentId(null);
      }
    },
    [agents, message, pinningAgentId, refreshAgents, setAgents, t],
  );

  const { getLongPressProps, pressingId, feedbackId } = useAgentLongPress(
    (agent) => {
      void handlePinAgent(agent);
    },
  );

  /** C+ 卡片条目：tile（状态角标）+ 名称/描述 + 38px 尾部切换槽 */
  const renderAgentEntry = (agent: AgentSummary, disabled: boolean) => {
    const isCurrent = agent.id === selectedAgent;
    const isPinned = agent.id === "default" || agent.pinned;
    const isToggling = togglingAgentId === agent.id;
    const startupInProgress =
      agent.startup_status === "pending" || agent.startup_status === "starting";
    const toggleDisabled =
      togglingAgentId !== null || (!agent.enabled && startupInProgress);
    const longPressHint =
      agent.id === "default"
        ? t("agent.defaultPinned")
        : agent.pinned
        ? t("agent.longPressToUnpin")
        : t("agent.longPressToPin");
    const toggleLabel = agent.enabled
      ? t("agent.disableAgent", { name: getAgentDisplayName(agent, t) })
      : t("agent.enableAgent", { name: getAgentDisplayName(agent, t) });

    return (
      <div
        key={agent.id}
        role="menuitemradio"
        aria-checked={isCurrent}
        className={[
          styles.sbAgentCard,
          isCurrent ? styles.isCurrent : "",
          disabled ? styles.isDisabled : "",
          pressingId === agent.id || feedbackId === agent.id
            ? styles.isPressing
            : "",
        ]
          .filter(Boolean)
          .join(" ")}
        title={longPressHint}
        {...getLongPressProps(agent)}
        onClick={() => {
          if (!disabled) handleSelect(agent.id);
        }}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            handleSelect(agent.id);
          }
        }}
      >
        <span className={styles.sbAgentCardTile}>
          <Bot size={20} strokeWidth={2} aria-hidden />
        </span>
        {/* 第一行：名称（左，过长省略）⇄ 标识区（右：状态点 / 置顶 / 选中）；
            第二行：描述。ID 悬浮名称时以 tooltip 展示（用户裁决 2026-10-29） */}
        <span className={styles.sbAgentCardBody}>
          <span className={styles.sbAgentCardName}>
            <span
              className={styles.sbAgentCardNameText}
              title={`ID: ${agent.id}`}
            >
              {getAgentDisplayName(agent, t)}
            </span>
            <span className={styles.sbAgentCardMarkers}>
              <AgentStatusIndicator
                status={agent.startup_status}
                enabled={agent.enabled}
              />
              {isPinned && (
                <Pin
                  size={12}
                  strokeWidth={2.2}
                  className={styles.sbAgentCardPin}
                  aria-label={t("agent.pinned")}
                />
              )}
              {isCurrent && (
                <Check
                  size={14}
                  className={styles.sbAgentCardCheck}
                  aria-hidden
                />
              )}
            </span>
          </span>
          {agent.description && (
            <span className={styles.sbAgentCardDesc} title={agent.description}>
              {agent.description}
            </span>
          )}
        </span>
        {agent.id !== "default" && (
          <button
            type="button"
            className={styles.sbAgentCardToggle}
            disabled={toggleDisabled}
            aria-label={toggleLabel}
            title={
              !agent.enabled && startupInProgress
                ? t("agent.status.waitUntilStarted")
                : toggleLabel
            }
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              void handleToggleAgent(agent, !agent.enabled, event);
            }}
          >
            {isToggling ? (
              <LoaderCircle
                size={14}
                className={styles.sbAgentCardToggleSpin}
                aria-hidden
              />
            ) : agent.enabled ? (
              <PowerOff size={14} aria-hidden />
            ) : (
              <Power size={14} aria-hidden />
            )}
          </button>
        )}
      </div>
    );
  };

  return (
    <div ref={rootRef} className={styles.agentRowWrap}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.sbAgentRow}
        aria-haspopup="menu"
        aria-expanded={open}
        title={currentLabel}
        onClick={handleToggle}
      >
        <Bot size={16} className={styles.sbRowIcon} aria-hidden />
        <span className={styles.sbLabel}>{currentLabel}</span>
        <ChevronDown
          size={14}
          className={styles.sbChevron}
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
          aria-hidden
        />
      </button>

      {open && (
        <div
          className={styles.sbAgentPop}
          role="menu"
          style={popStyle ?? undefined}
        >
          <div className={styles.sbMenuHeader}>
            <span className={styles.sbMenuHeaderTitle}>
              {t("agent.currentWorkspace")}
            </span>
            <button
              type="button"
              className={styles.sbManagementLink}
              onClick={handleOpenManagement}
            >
              {t("agent.management")}
              <ChevronRight size={12} strokeWidth={2.5} />
            </button>
          </div>

          {pinnedAgents.length > 0 && (
            <div className={styles.sbGroupLabel}>{t("agent.pinnedAgents")}</div>
          )}
          {pinnedAgents.map((agent) => renderAgentEntry(agent, !agent.enabled))}

          {otherAgents.length > 0 && (
            <div className={styles.sbGroupLabel}>{t("agent.otherAgents")}</div>
          )}
          {otherAgents.map((agent) => renderAgentEntry(agent, false))}

          {disabledAgents.length > 0 && (
            <>
              <button
                type="button"
                className={styles.sbGroupToggle}
                aria-expanded={disabledGroupOpen}
                onClick={() => setDisabledGroupOpen((prev) => !prev)}
              >
                {t("agent.disabledAgents", { count: disabledAgents.length })}
                <ChevronDown
                  size={12}
                  style={{
                    transform: disabledGroupOpen
                      ? "rotate(0deg)"
                      : "rotate(-90deg)",
                  }}
                  aria-hidden
                />
              </button>
              {disabledGroupOpen &&
                disabledAgents.map((agent) => renderAgentEntry(agent, true))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
