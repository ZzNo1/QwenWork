import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MessageCirclePlus, ShieldCheck } from "lucide-react";
import api from "@/api";
import type { PendingApproval } from "@/api/modules/console";
import {
  SIDEBAR_WIDTH_COLLAPSED,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
} from "@/cpd/constants/sidebarTokens";
import { useAppVersion } from "@/cpd/hooks/useAppVersion";
import { useSidebarAuth } from "@/cpd/hooks/useSidebarAuth";
import { useSidebarWidthPreference } from "@/cpd/hooks/useSidebarWidthPreference";
import { setPendingProjectDirectory } from "@/features/project-directory/pendingProjectDirectory";
import { flattenMenu } from "@/layouts/registry/adapter";
import { filterMenuForAgentCapabilities } from "@/layouts/registry/capabilities";
import {
  filterSidebarMenuItems,
  orderSidebarEntries,
} from "@/layouts/registry/sidebarEntries";
import sessionApi from "@/pages/Chat/sessionApi";
import { Slot } from "@/plugins/registry/Slot";
import { useMenuItems, useRoutes } from "@/plugins/registry/hooks";
import { useAgentStore } from "@/stores/agentStore";
import {
  syncSessionsGlobal,
  type ExtendedSession,
} from "@/stores/sessionListStore";
import { useSidebarStore } from "@/stores/sidebarStore";
import { PUSH_MESSAGE_SOURCES } from "@/utils/inboxEvents";
import {
  getSidebarCollapsedPreference,
  setSidebarCollapsedPreference,
} from "@/utils/sidebarCollapsedPreference";
import { buildChatPath } from "@/utils/sessionRoute";
import AgentSelectorRow from "./AgentSelectorRow";
import ChatSessionList from "./ChatSessionList";
import SidebarFoot from "./SidebarFoot";
import SidebarNav from "./SidebarNav";
import styles from "./index.module.less";

/** 收件箱徽标轮询间隔（沿用旧侧栏） */
const INBOX_BADGE_POLLING_MS = 6000;
/** 收件箱已读事件（页面侧派发，detail.all=true 表示全部已读） */
const INBOX_READ_EVENT = "qwenpaw:inbox-read";
/** 收件箱新未读事件（页面侧派发，无 detail；仅表示"有新东西，去重拉"） */
const INBOX_UNREAD_EVENT = "qwenpaw:inbox-unread";

/**
 * 待审批内容签名（性能，2026-11-05）：6s 轮询每次返回**新数组引用**，若内容
 * 未变直接沿用上一次 state 引用（React bail out），避免周期性整树重渲染——
 * 下游链路是 pendingApprovals → pendingBySession(新 Map) → rowData → 可视区
 * 全部行重渲染，悬浮滚动 / 折叠动画会周期性掉帧。只签名字段取
 * pendingBySession 消费的键 + 语义相关字段（severity/timeout 影响后续展示）。
 */
function pendingApprovalsSignature(list: PendingApproval[]): string {
  return list
    .map(
      (item) =>
        `${item.root_session_id}|${item.session_id}|${item.source_type}|${item.severity}|${item.timeout_seconds}`,
    )
    .join(";");
}

/**
 * 导航白名单（2026-10-26 用户裁决，2026-11-03 扩为四项）：侧栏展示
 * 定时任务 / 技能 / 知识库 / 项目，其余项隐藏并保留在设置侧栏访问
 * （registry 数据源与过滤管线零改动，仅在本组件消费端裁剪展示集）。
 * 后两项为占位入口：菜单与路由已登记，页面后续以插件形式接入。
 *
 * 2026-10-28 用户裁决：**收件箱移出导航**，入口迁移至底栏通知按钮
 * （Bell / BellDot，未读与待审批联动沿用本组件 6s 轮询），
 * 故白名单不含 core.inbox；core.inbox 仍在 registry 固定项中（设置侧栏可见）。
 *
 * 注意：`filterSidebarMenuItems` 对 core.* 项只放行固定项（仅 core.inbox）
 * 与工作台勾选集合，技能等默认不在勾选集合里——白名单必须同时并入 focus 集合
 * 才会出现在菜单树中（此前只过滤不注入，导致「技能」从未渲染）。
 */
const SIDEBAR_NAV_ALLOWLIST = [
  "core.cron-jobs",
  "core.skills",
  // [ZzNo1|2026-11-09] 原因：用户裁决「文件」从设置中心迁回聊天侧栏 概述：排在技能之后，
  //   侧栏显示名改为「工作区」、图标 LayoutGrid（见 SidebarNav 的 LABEL/ICON 覆盖）
  "core.files",
  // [ZzNo1|2026-11-03] 用户裁决：技能后追加「知识库 / 项目」占位入口（后续插件接入）
  "core.knowledge-base",
  "core.projects",
] as const;
const SIDEBAR_NAV_ALLOWLIST_IDS = new Set<string>(SIDEBAR_NAV_ALLOWLIST);

/**
 * ChatSidebar props 契约（与被替换的旧 Sidebar 挂载参数对齐）。
 * selectedKey 驱动导航选中态；hubMode 决定账号弹窗形态（改密码 + 运行时重启）。
 */
export interface ChatSidebarProps {
  selectedKey?: string;
  hubMode?: boolean;
}

/**
 * 新聊天侧边栏壳体（PLAN-V2 P2）。
 *
 * 结构：aside = resizer + sidebarMain(智能体行 / 新建 / 插件槽 / 导航 /
 * 滚动区 / 管理员入口) + sidebarFoot(用户行 / 收起侧栏钮 / 快捷设置)。
 * 顶部品牌区已按用户裁决（2026-10-27）移除，折叠开关下移到底栏。
 * 阶段：P2 完成壳体；P3 填充 list 视图会话列表，P4 填充 dir 视图与后端字段。
 * 约束：无浮动停靠（S2）；零橘色（S1）；折叠动画纯 CSS 驱动（S3）；纯桌面（Q-E）。
 */
export default function ChatSidebar({
  selectedKey = "",
  hubMode = false,
}: ChatSidebarProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const language = i18n.resolvedLanguage ?? i18n.language;

  const { width, persistWidth } = useSidebarWidthPreference();
  const [collapsed, setCollapsed] = useState(getSidebarCollapsedPreference);
  const { authEnabled, hubAdmin, hubUsername, authUsername, localAvatar } =
    useSidebarAuth();
  // 版本号（2026-11-05）：品牌区上移顶栏后，侧栏仅设置面板「关于」区消费
  const version = useAppVersion();
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasPendingApprovals, setHasPendingApprovals] = useState(false);
  /** 未读状态拉取的并发守卫：请求在途时不叠加，只排队一次补拉 */
  const unreadInFlightRef = useRef(false);
  const unreadRefreshQueuedRef = useRef(false);
  /** 待处理审批原文（会话行待审批/待确认标识数据源，随轮询刷新） */
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>(
    [],
  );

  const rootRef = useRef<HTMLElement | null>(null);
  const resizerRef = useRef<HTMLDivElement | null>(null);

  // ── 导航数据管线（复用旧 Sidebar 的 registry 五步链路，仅视图重写）──────────
  const { focusItemIds, hiddenPluginItemIds } = useSidebarStore();
  const { selectedAgent, agents } = useAgentStore();
  const currentAgent = agents.find((agent) => agent.id === selectedAgent);
  const backendCapabilities = useMemo(
    () =>
      currentAgent
        ? {
            ...currentAgent.backend_capabilities,
            workspace_ui:
              currentAgent.backend === "qwenpaw"
                ? currentAgent.backend_capabilities?.workspace_ui ?? true
                : false,
          }
        : undefined,
    [currentAgent],
  );

  const rawAgentMenu = useMenuItems("primary.agentScoped");
  const rawSettingsMenu = useMenuItems("primary.settings");
  const routes = useRoutes();

  const visibleAgentMenu = useMemo(
    () => filterMenuForAgentCapabilities(rawAgentMenu, backendCapabilities),
    [backendCapabilities, rawAgentMenu],
  );
  // 白名单项并入 focus 集合：绕过「仅固定项/勾选项可见」的过滤（技能等默认不在勾选集）
  const focusItemIdSet = useMemo(
    () => new Set([...focusItemIds, ...SIDEBAR_NAV_ALLOWLIST]),
    [focusItemIds],
  );
  const hiddenPluginItemIdSet = useMemo(
    () => new Set(hiddenPluginItemIds),
    [hiddenPluginItemIds],
  );
  const agentMenu = useMemo(
    () =>
      filterSidebarMenuItems(
        visibleAgentMenu,
        focusItemIdSet,
        hiddenPluginItemIdSet,
      ),
    [focusItemIdSet, hiddenPluginItemIdSet, visibleAgentMenu],
  );
  const selectedSettingsMenu = useMemo(
    () =>
      filterSidebarMenuItems(
        rawSettingsMenu,
        focusItemIdSet,
        hiddenPluginItemIdSet,
      ),
    [focusItemIdSet, hiddenPluginItemIdSet, rawSettingsMenu],
  );
  const selectedFlatNav = useMemo(() => {
    const entries = [
      ...flattenMenu(agentMenu, routes, 16),
      ...flattenMenu(selectedSettingsMenu, routes, 16),
    ];
    const uniqueEntries = [
      ...new Map(entries.map((entry) => [entry.key, entry])).values(),
    ];
    // 只保留白名单三项，按白名单声明顺序稳定排列（不受工作台排序偏好影响）
    const allowOrder = new Map<string, number>(
      SIDEBAR_NAV_ALLOWLIST.map((key, index) => [key, index]),
    );
    return orderSidebarEntries(uniqueEntries, focusItemIds)
      .filter((entry) => SIDEBAR_NAV_ALLOWLIST_IDS.has(entry.key))
      .sort(
        (a, b) => (allowOrder.get(a.key) ?? 0) - (allowOrder.get(b.key) ?? 0),
      );
    // language 触发本地化标签重算（flattenMenu 读取全局 i18n 状态）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentMenu, focusItemIds, language, routes, selectedSettingsMenu]);

  // ── 收件箱状态（6s 轮询 + 事件即时校正，双向）────────────────────────────
  // 2026-10-28：收件箱入口迁入底栏通知钮后，轮询结果（未读数 / 待审批）由本组件
  // 生产、经 SidebarFoot 消费（红点 + approvals tab 跳转）。
  // [ZzNo1|2026-11-11] 原因：收件箱内处理完未读后，红点要等下一轮轮询才消失
  // 概述：收件箱侧派发 `qwenpaw:inbox-read`（detail.all 表示全部已读），本组件
  // 监听后立即重拉状态；全部已读时先把未读置 0 做即时反馈，再以服务端结果校正。
  // [ZzNo1|2026-11-12] 原因：反向（新未读点亮红点）此前只有 6s 轮询一条路，而后台
  // 标签的定时器会被节流到分钟级，回前台时红点会明显滞后
  // 概述：①监听 `qwenpaw:inbox-unread`（收件箱页发现未读增长时派发）立即重拉；
  // ②窗口重新聚焦 / 页面重回可见时立即校正一次，抵消后台节流。
  const loadUnreadState = useCallback(async () => {
    if (unreadInFlightRef.current) {
      unreadRefreshQueuedRef.current = true;
      return;
    }
    unreadInFlightRef.current = true;
    try {
      // [ZzNo1|2026-11-23] 原因：侧栏未读统计包含收件箱刻意隐藏的
      // ACL-pending 邮件事件，删除可见消息后红点无法熄灭；口径需与
      // 收件箱可操作列表对齐。概述：限定 PUSH_MESSAGE_SOURCES 并让
      // 后端排除 acl_status=pending 的邮件事件。
      const [inboxResult, pushResult] = await Promise.allSettled([
        api.getInboxEvents({
          unread_only: true,
          limit: 1,
          source_types: [...PUSH_MESSAGE_SOURCES],
          exclude_acl_pending: true,
        }),
        api.getPushMessages(),
      ]);
      if (
        inboxResult.status === "rejected" ||
        pushResult.status === "rejected"
      ) {
        return;
      }
      const inboxRes = inboxResult.value;
      const pushRes = pushResult.value;
      const hasUnreadEvents = (inboxRes?.events?.length || 0) > 0;
      const approvals = pushRes?.pending_approvals || [];
      // 内容守卫（性能，2026-11-05）：同内容沿用旧引用，避免每 6s 一次
      // 无意义的 pendingApprovals 变更引发全列表行重渲染
      setPendingApprovals((prev) => {
        const unchanged =
          pendingApprovalsSignature(prev) ===
          pendingApprovalsSignature(approvals);
        return unchanged ? prev : approvals;
      });
      setUnreadCount(
        inboxRes?.unread_count ?? inboxRes?.total ?? (hasUnreadEvents ? 1 : 0),
      );
      setHasPendingApprovals(approvals.length > 0);
    } catch {
      // 轮询失败时保持上一次状态（与旧行为一致）
    } finally {
      unreadInFlightRef.current = false;
      if (unreadRefreshQueuedRef.current) {
        unreadRefreshQueuedRef.current = false;
        void loadUnreadState();
      }
    }
  }, []);

  useEffect(() => {
    void loadUnreadState();
    const timer = window.setInterval(() => {
      void loadUnreadState();
    }, INBOX_BADGE_POLLING_MS);

    const handleInboxRead = (event: Event) => {
      const all = (event as CustomEvent<{ all?: boolean }>).detail?.all;
      if (all) setUnreadCount(0);
      void loadUnreadState();
    };
    /** 新未读 / 窗口回焦共用：只需重拉，不做乐观值（数量由服务端定） */
    const handleRefresh = () => {
      void loadUnreadState();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") handleRefresh();
    };

    window.addEventListener(INBOX_READ_EVENT, handleInboxRead);
    window.addEventListener(INBOX_UNREAD_EVENT, handleRefresh);
    window.addEventListener("focus", handleRefresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(INBOX_READ_EVENT, handleInboxRead);
      window.removeEventListener(INBOX_UNREAD_EVENT, handleRefresh);
      window.removeEventListener("focus", handleRefresh);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadUnreadState]);

  // ── 会话预取：保证挂载时 store 已有数据（P3 列表直接消费）──────────────────
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const list = await sessionApi.getSessionList();
        if (!cancelled && list.length > 0) {
          syncSessionsGlobal(list as ExtendedSession[]);
        }
      } catch {
        // 尽力而为：列表组件挂载后会自行重试（沿用旧行为）
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * 折叠联动事件监听（既有协议：任一入口写入偏好后广播 `qwenpaw:sidebar-collapsed-changed`）。
   * [ZzNo1|2026-10-30] 初版为顶栏收起钮联动；
   * [ZzNo1|2026-11-05] 收起钮从顶栏迁入底栏（用户裁决）后，事件发起方变为
   * 本组件 `handleToggleCollapsed`，监听保留以维持既有事件契约（未来入口复用）。
   */
  useEffect(() => {
    const handleExternalCollapsedChange = () => {
      setCollapsed(getSidebarCollapsedPreference());
    };
    window.addEventListener(
      "qwenpaw:sidebar-collapsed-changed",
      handleExternalCollapsedChange,
    );
    return () =>
      window.removeEventListener(
        "qwenpaw:sidebar-collapsed-changed",
        handleExternalCollapsedChange,
      );
  }, []);

  /**
   * 收起 / 展开侧边栏（2026-11-05 用户裁决：入口从 TopBar 迁入底栏动作组）。
   * 写偏好 → 派发联动事件 → 同步本地 state；折叠态下底栏只保留展开钮
   * （通知 / 设置按 2026-10-29 裁决隐藏），保证始终有展开入口。
   */
  const handleToggleCollapsed = useCallback(() => {
    const nextCollapsed = !getSidebarCollapsedPreference();
    setSidebarCollapsedPreference(nextCollapsed);
    setCollapsed(nextCollapsed);
    window.dispatchEvent(new CustomEvent("qwenpaw:sidebar-collapsed-changed"));
  }, []);

  /**
   * 新建对话：聊天页派发事件开启空白输入；其他页写入意图后跳转 /chat。
   *
   * `preserveProjectDir`（2026-10-26 用户裁决）：
   * - false（默认，菜单项「新建任务」）→ 清除 pending 工作目录，新会话不关联任何项目
   * - true（项目行「在此新建」）→ 保留刚写入的 pending 目录
   */
  const openNewChat = useCallback(
    (options?: { preserveProjectDir?: boolean }) => {
      if (!options?.preserveProjectDir) {
        const agentId = useAgentStore.getState().selectedAgent ?? "default";
        setPendingProjectDirectory(agentId, "new", null);
        // 通知已挂载的目录选择器重读（回到默认工作目录状态）
        window.dispatchEvent(new Event("qwenpaw:pending-project-dir-changed"));
      }
      const onChatPage = location.pathname.startsWith("/chat");
      if (onChatPage) {
        window.dispatchEvent(new CustomEvent("qwenpaw:sidebar-new-chat"));
      } else {
        sessionStorage.setItem("qwenpaw_pending_new_chat", "1");
        navigate("/chat");
      }
    },
    [location.pathname, navigate],
  );

  /** 菜单项「新建任务」：默认状态，不关联任何工作目录 */
  const handleNewChat = useCallback(() => openNewChat(), [openNewChat]);

  /** 项目行「在此新建」：保留 pending 目录（由 ChatSessionList 先行写入） */
  const handleNewChatKeepProject = useCallback(
    () => openNewChat({ preserveProjectDir: true }),
    [openNewChat],
  );

  /**
   * 会话点击：直接导航（不依赖 ChatSessionInitializer）。
   * 以 realId（后端 UUID）拼路由，避免本地时间戳 id 暴露在 URL（迁移自旧侧栏）。
   */
  const handleSidebarSessionClick = useCallback(
    (sessionId: string) => {
      const effectiveId = sessionApi.getEffectiveSessionId(sessionId);
      navigate(buildChatPath(effectiveId));
    },
    [navigate],
  );

  /** 读取 CSS 令牌定义的拖拽范围；不可读时回落常量兜底 */
  const readWidthBounds = useCallback(() => {
    const root = rootRef.current;
    if (root) {
      const computed = window.getComputedStyle(root);
      const min = Number.parseFloat(
        computed.getPropertyValue("--sb-width-min"),
      );
      const max = Number.parseFloat(
        computed.getPropertyValue("--sb-width-max"),
      );
      if (Number.isFinite(min) && Number.isFinite(max)) {
        return { min, max };
      }
    }
    return { min: SIDEBAR_WIDTH_MIN, max: SIDEBAR_WIDTH_MAX };
  }, []);

  /**
   * 拖拽调宽（折叠态禁用）：pointer capture + 拖拽中直改 DOM（避免逐帧重渲染），
   * 松手时一次性同步 state 与偏好。
   */
  const handleResizerPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      if (collapsed) return;
      const resizer = resizerRef.current;
      const root = rootRef.current;
      if (!resizer || !root) return;
      resizer.setPointerCapture(event.pointerId);
      root.classList.add(styles.isDragging);
      const startX = event.clientX;
      const startWidth = width;
      const { min, max } = readWidthBounds();

      const handleMove = (moveEvent: PointerEvent) => {
        const next = Math.min(
          max,
          Math.max(min, startWidth + moveEvent.clientX - startX),
        );
        root.style.width = `${next}px`;
      };
      const handleUp = (upEvent: PointerEvent) => {
        resizer.releasePointerCapture(upEvent.pointerId);
        root.classList.remove(styles.isDragging);
        resizer.removeEventListener("pointermove", handleMove);
        resizer.removeEventListener("pointerup", handleUp);
        const finalWidth = Number.parseFloat(root.style.width);
        if (Number.isFinite(finalWidth)) persistWidth(finalWidth);
      };
      resizer.addEventListener("pointermove", handleMove);
      resizer.addEventListener("pointerup", handleUp);
    },
    [collapsed, persistWidth, readWidthBounds, width],
  );

  const siderWidth = collapsed ? SIDEBAR_WIDTH_COLLAPSED : width;

  return (
    <aside
      ref={rootRef}
      className={`${styles.chatSidebar} ${collapsed ? styles.isCollapsed : ""}`}
      style={{ width: `${siderWidth}px` }}
    >
      <div
        ref={resizerRef}
        role="separator"
        aria-orientation="vertical"
        aria-label={t("cpd.sidebar.resizeLabel", "Resize sidebar width")}
        className={styles.sbResizer}
        onPointerDown={handleResizerPointerDown}
      />

      {/* 品牌区（2026-11-05 用户裁决）：Logo / 系统名称 / 版本号整体迁至 TopBar，
          侧栏不再渲染品牌区块；收起钮同期迁入底栏动作组 */}

      <div className={styles.sidebarMain}>
        {/* 顶行：智能体选择器（收起钮 2026-11-05 迁至底栏） */}
        <div className={styles.sbTopRow}>
          <AgentSelectorRow />
        </div>

        {/* 品牌紫 CTA：新侧栏内除下拉勾选外唯一的品牌色场景（S1） */}
        <button type="button" className={styles.sbNew} onClick={handleNewChat}>
          <MessageCirclePlus size={16} aria-hidden />
          <span className={styles.sbLabel}>
            {t("chat.newTask", "New task")}
          </span>
        </button>

        <div className={styles.sbPluginSlot}>
          <Slot name="sider.top" kind="fill" />
        </div>

        <SidebarNav
          entries={selectedFlatNav}
          selectedKey={selectedKey}
          collapsed={collapsed}
        />

        <div className={styles.sbScroll}>
          <ChatSessionList
            onSessionClick={handleSidebarSessionClick}
            // C2：项目内新建——pending 目录已由列表写入，这里打开空白 composer
            onNewInProject={handleNewChatKeepProject}
            // 待审批/待确认标识（用户裁决 2026-10-29）：与底栏通知钮同源轮询数据
            pendingApprovals={pendingApprovals}
          />
        </div>

        <div className={styles.sbPluginSlot}>
          <Slot name="sider.bottom" kind="fill" />
        </div>

        {authEnabled && hubAdmin && !collapsed && (
          <button
            type="button"
            className={`${styles.sbNavItem} ${styles.sbAdminEntry}`}
            onClick={() => navigate("/hub/admin")}
          >
            <span className={styles.sbNavIcon}>
              <ShieldCheck size={16} aria-hidden />
            </span>
            <span className={styles.sbLabel}>{t("hub.brand.title")}</span>
          </button>
        )}
      </div>

      <SidebarFoot
        version={version}
        collapsed={collapsed}
        onToggleCollapsed={handleToggleCollapsed}
        hubMode={hubMode}
        authEnabled={authEnabled}
        authUsername={authUsername}
        hubUsername={hubUsername}
        localAvatar={localAvatar}
        // 收件箱入口迁入底栏通知钮（用户裁决 2026-10-28）：联动数据与旧导航徽标同源
        unreadCount={unreadCount}
        hasPendingApprovals={hasPendingApprovals}
      />
    </aside>
  );
}
