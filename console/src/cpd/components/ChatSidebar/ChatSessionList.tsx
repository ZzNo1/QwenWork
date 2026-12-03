import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ListChildComponentProps, ListOnScrollProps } from "react-window";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { VariableSizeList } from "react-window";
import { Spin } from "antd";
import { Search, X } from "lucide-react";
import type { PendingApproval } from "@/api/modules/console";
import { setPendingProjectDirectory } from "@/features/project-directory/pendingProjectDirectory";
import { useSidebarViewPreference } from "@/cpd/hooks/useSidebarViewPreference";
import type { SidebarViewMode } from "@/cpd/hooks/useSidebarViewPreference";
import { buildSessionListSignature } from "@/cpd/utils/sessionListSignature";
import {
  resolveStickyHeader,
  type HeaderAnchor,
  type StickyHeaderState,
} from "@/cpd/utils/sidebarStickyHeader";
import SessionSearch from "@/cpd/components/SessionSearch";
import { useSessionAttention } from "@/hooks/useSessionAttention";
import {
  useSessionListData,
  type ExtendedChatSession,
} from "@/layouts/useSidebarSessionListData";
import { useAgentStore } from "@/stores/agentStore";
import {
  syncSessionsGlobal,
  useSessionListStore,
  type ExtendedSession,
} from "@/stores/sessionListStore";
import { getSessionIdFromPath } from "@/utils/sessionRoute";
import ProjectRow from "./ProjectRow";
import SectionHeader from "./SectionHeader";
import SessionRow from "./SessionRow";
import styles from "./index.module.less";

/**
 * 虚拟列表行高（SPEC §1）：会话行 32px + 行距 2px = 34；空态占位行 60px；
 * 分区标题行 32px（`--sb-group-head-pad` 3 上 + 3 下 + 按钮组 26，2026-11-11
 * 内边距裁决）。CSS 必须严格复现外层高度，否则相邻行的悬浮背景会粘连。
 */
const SESSION_ROW_HEIGHT = 34;
/**
 * [ZzNo1|2026-11-13] 原因：R42 把标题行抽离虚拟列表后，置顶标题与置顶数据
 * 被视图标题隔开（数据割裂，用户反馈）。概述：标题行回归列表，行高恢复
 * 常量参与虚拟列表定位（CSS `.sbGroupHead` = 3+26+3 = 32，两处必须一致）。
 */
const HEADER_ROW_HEIGHT = 32;
const EMPTY_ROW_HEIGHT = 60;
/** 高度测量失败时的兜底高度：数据存在必须可见，宁可近似滚动也不留空白 */
const FALLBACK_LIST_HEIGHT = 320;

/** 列表头搜索框开关（用户裁决 2026-10-29：侧栏暂不展示搜索区，实现保留待恢复） */
const SHOW_SESSION_SEARCH = false;

/** dir 视图「默认工作区」分组键（D10：source != session 的会话归此组） */
const DEFAULT_PROJECT_KEY = "__default__";

/** 项目折叠状态持久化键（R-V4：cpd 命名空间；存折叠集，新组默认展开） */
const PROJECT_COLLAPSED_KEY = "cpd.sidebar.projectCollapsed";

/**
 * 可折叠分区键（用户裁决 2026-11-02）：
 * 置顶 / 会话 / 工作目录三区统一支持折叠，仅内存态（刷新恢复展开）。
 * 未来「协作项目」分区新增一个 key 即可复用同一套标题与折叠机制。
 */
type SidebarSectionKey = "pinned" | "sessions" | "projects";

/** 扁平化行：分区标题 / 会话 / 分区内空态 / 项目行 */
type FlatRow =
  | {
      kind: "header";
      key: string;
      label: string;
      count: number;
      showViewToggle: boolean;
      /** 可折叠分区的标识；搜索结果等临时分区不传 */
      sectionKey?: SidebarSectionKey;
      /** 折叠态（仅可折叠分区有效） */
      collapsed?: boolean;
    }
  | {
      kind: "session";
      session: ExtendedChatSession;
      nested: boolean;
      animate?: "enter" | "exit";
    }
  | {
      kind: "empty";
      key: string;
      message: string;
      /**
       * [ZzNo1|2026-12-01] 原因：目录内会话全部置顶后组保留，需要组内占位行
       * 概述：nested=true 渲染为缩进小行（34px，与 nested 会话行同缘），
       * 区别于分区级空态（60px 居中）
       */
      nested?: boolean;
    }
  | {
      kind: "project";
      key: string;
      name: string;
      /** 目录路径（C2 pending 写入与 C3 落区键） */
      path: string | null;
      /** 目录 label 原值（不含翻译；默认组为 null） */
      label: string | null;
      count: number;
      expanded: boolean;
    };

/** 行高取值（虚拟列表 itemSize 与吸顶偏移表共用同一口径，CSS 必须同步） */
function rowHeightOf(row: FlatRow): number {
  if (row.kind === "header") return HEADER_ROW_HEIGHT;
  if (row.kind === "empty") {
    return row.nested ? SESSION_ROW_HEIGHT : EMPTY_ROW_HEIGHT;
  }
  return SESSION_ROW_HEIGHT;
}

/**
 * 分区标题行：R46（2026-11-13）起回归虚拟列表、与所属数据保持相邻，
 * 吸顶由 `.sbStickyHead` 浮层在「真实标题滚出顶部」后接管。
 */
type HeaderRow = Extract<FlatRow, { kind: "header" }>;

/** 虚拟行共享数据（memo 行组件经 itemData 读取，避免每次渲染重挂载行） */
interface SessionRowData {
  rows: FlatRow[];
  currentSessionId: string | undefined;
  unseenSessionIds: ReadonlySet<string>;
  editingSessionId: string | null;
  editValue: string;
  fallbackName: string;
  onToggleProject: (key: string) => void;
  /** path=null 表示默认工作目录组（清除 pending 回落默认链） */
  onNewInProject: (path: string | null, label: string | null) => void;
  /** 会话 → 待处理语义（approval=工具审批 / confirm=策略确认），按根会话上浮 */
  pendingBySession: ReadonlyMap<string, "approval" | "confirm">;
  /** 分区标题渲染器（流内标题与吸顶浮层共用，回调随行索引闭包传入） */
  renderHeader: (row: HeaderRow) => React.ReactNode;
  /** 当前吸顶标题的行索引（被浮层完全覆盖的真实标题需 aria-hidden） */
  stickyHeaderIndex: number | null;
  onSelect: (sessionId: string) => void;
  onEditStart: (sessionId: string, currentName: string) => void;
  onDelete: (sessionId: string) => void;
  onArchiveToggle: (sessionId: string) => void;
  onPinToggle: (sessionId: string, pinned: boolean) => void;
  onEditChange: (value: string) => void;
  onEditSubmit: () => void;
  onEditCancel: () => void;
}

const VirtualRow = React.memo(function VirtualRow({
  index,
  style,
  data,
}: ListChildComponentProps<SessionRowData>) {
  const row = data.rows[index];
  if (!row) return null;

  if (row.kind === "header") {
    // [ZzNo1|2026-11-13] 标题行回归列表（R42 抽离导致置顶标题与置顶数据
    // 被视图标题隔开）；吸顶期间真实标题被浮层完全覆盖 → aria-hidden，
    // 避免读屏与 Tab 序列出现双份标题。
    const isSticky = data.stickyHeaderIndex === index;
    return (
      <div style={style} aria-hidden={isSticky || undefined}>
        {data.renderHeader(row)}
      </div>
    );
  }

  if (row.kind === "empty") {
    return (
      <div style={style}>
        <div
          className={`${styles.sbListState} ${
            row.nested ? styles.sbListStateNested : ""
          }`}
        >
          {row.message}
        </div>
      </div>
    );
  }

  if (row.kind === "project") {
    return (
      <div style={style}>
        <ProjectRow
          name={row.name}
          count={row.count}
          expanded={row.expanded}
          onToggle={() => data.onToggleProject(row.key)}
          // C2 项目内新建：override 组写入 pending 目录；默认组（path=null，
          // 2026-11-05 用户裁决补齐）清除 pending、回落 agent 默认目录，
          // 与菜单「新建任务」同语义（此前默认组无钮且悬浮时统计数凭空消失）
          onNewHere={() => data.onNewInProject(row.path, row.label)}
        />
      </div>
    );
  }

  const session = row.session;
  // 待审批 / 待确认匹配（用户裁决 2026-10-29）：审批归属根会话树。
  // [ZzNo1|2026-11-18] 原因：审批记录的键是**运行时 session_id**（tool_guard 的
  // request_context.session_id / driver_policy 的 ctx.session_id），不是后端 chat
  // UUID；此前只按 realId 匹配，控制台会话（realId≠sessionId）永远命中不了，侧栏
  // 停留在"运行中"。概述：匹配链补 session.sessionId（realId → sessionId →
  // rootSessionId），rootSessionId 继续承担子会话审批上浮。
  const pendingKind =
    data.pendingBySession.get(session.realId ?? session.id) ??
    (session.sessionId
      ? data.pendingBySession.get(session.sessionId)
      : undefined) ??
    (session.rootSessionId
      ? data.pendingBySession.get(session.rootSessionId)
      : undefined) ??
    null;
  return (
    <div style={style}>
      <SessionRow
        name={session.name || data.fallbackName}
        // 必须先守卫 currentSessionId：否则 undefined === undefined 会让
        // 所有无 realId 的会话被误判为选中（P3 验证反馈回归）
        active={
          session.id === data.currentSessionId ||
          (!!data.currentSessionId && session.realId === data.currentSessionId)
        }
        pinned={!!session.pinned}
        // [ZzNo1|2026-10-28] 原因：会话行执行中标识未点亮——sessionApi 的
        // chatSpecToSession 只映射后端 status（idle/running）而从不设置 generating，
        // applyChatsToSessionList 的 carry-over 又仅在旧值已为 true 时保留，侧栏读到的
        // generating 恒为 falsy，spinner 永不出现（旧组件 SessionItem 以
        // generating||status==="running" 双口径展示，原型有此能力而新侧栏丢失）。
        // 概述：消费点补 status==="running" 口径对齐旧组件；仅影响侧栏行渲染，
        // 数据层与其他 generating 消费方（Chat 页流式判定等）零改动。
        generating={!!session.generating || session.status === "running"}
        pendingKind={pendingKind}
        // [ZzNo1|2026-11-13] 原因：failed 与 canceled 共用一个 error 布尔，
        // 两种终态同图标无法区分，且行尾被独占导致 more 菜单不可达。
        // 概述：按 lastTurnOutcome 原值拆传两个独立 prop（后端字段本就区分
        // 三值，此前在消费点布尔塌缩）；两者降级为非阻塞标识与 more 共存。
        // [ZzNo1|2026-11-25] 补充：canceled 不再渲染图标（用户裁决），仍照传
        // 供 SessionRow 状态机落位 normal 并压制 unseen 完成态绿勾。
        failed={session.lastTurnOutcome === "failed"}
        canceled={session.lastTurnOutcome === "canceled"}
        unseen={data.unseenSessionIds.has(session.id)}
        archived={!!session.archived}
        editing={data.editingSessionId === session.id}
        nested={row.nested}
        animate={row.animate}
        channel={session.channel || undefined}
        updatedAt={session.updatedAt ?? session.createdAt ?? null}
        projectDir={session.projectDir ?? null}
        editValue={
          data.editingSessionId === session.id ? data.editValue : undefined
        }
        onSelect={() => data.onSelect(session.id)}
        onEditStart={() =>
          data.onEditStart(session.id, session.name || data.fallbackName)
        }
        onDelete={() => data.onDelete(session.id)}
        onArchiveToggle={() => data.onArchiveToggle(session.id)}
        onPinToggle={(pinned) => data.onPinToggle(session.id, pinned)}
        onEditChange={data.onEditChange}
        onEditSubmit={data.onEditSubmit}
        onEditCancel={data.onEditCancel}
      />
    </div>
  );
});

/** 取路径末段作为项目组名（组名 = label ?? basename(path)，D10） */
function basename(path: string): string {
  const segments = path.split(/[\\/]/).filter(Boolean);
  return segments.length > 0 ? segments[segments.length - 1] : path;
}

export interface ChatSessionListProps {
  /** 点击会话时由父级导航（路由拼接与 realId 解析在父级完成） */
  onSessionClick: (sessionId: string) => void;
  /**
   * 项目内新建（C2）：写入 pending 目录后调用（父级触发打开空白 composer，
   * 首条消息创建时 pending 经 onSessionCreated 迁移自动绑定目录）
   */
  onNewInProject: () => void;
  /** 当前待处理审批（壳体 6s 轮询下发；行尾待审批/待确认标识数据源） */
  pendingApprovals?: PendingApproval[];
}

/** 读取持久化的项目折叠集（异常一律回落空集：全部展开） */
function readCollapsedProjects(): Set<string> {
  try {
    const raw = window.localStorage.getItem(PROJECT_COLLAPSED_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((item): item is string => typeof item === "string"),
    );
  } catch {
    return new Set();
  }
}

/**
 * 会话列表（PLAN-V2 P3/P4）：
 * - 视图：list（分区平铺）/ dir（按有效项目目录分组，D10 口径）——
 *   切换入口固定在各分区标题行末（ViewToggle），空态下同样可见
 * - 分区：置顶任务(n)（无置顶不渲染）；list 视图「会话(n)」/ dir 视图「工作目录(n)」
 * - 分区折叠（用户裁决 2026-11-02）：置顶 / 会话 / 工作目录三区可收起展开，
 *   仅内存态（刷新恢复展开）；折叠只隐藏分区内行，标题与视图切换钮保留
 * - 搜索时视图语义让位搜索：平铺「搜索结果(n)」，输入只更新列表区
 * - C2：项目行悬浮新建钮 → pending 目录 + 父级新建；默认工作目录组
 *   （2026-11-05 补齐）→ 清除 pending 回落默认链（与菜单「新建任务」同语义）
 * - 会话搜索入口（2026-11-05）：视图分区标题行悬浮显形 → 打开居中搜索浮层
 * - C3 已移除（项目 = 工作目录，会话选定后不可变更）
 * - 虚拟滚动 + 高度兜底；数据管线完全复用（useSessionListData 等）；
 *   轮询引用稳定化见 stableSessions（性能 2026-11-05）
 */
export default function ChatSessionList({
  onSessionClick,
  onNewInProject,
  pendingApprovals = [],
}: ChatSessionListProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const currentSessionId = getSessionIdFromPath(location.pathname) ?? undefined;
  const [searchQuery, setSearchQuery] = useState("");
  /** 会话搜索浮层开关（2026-11-05：入口从 TopBar 迁入视图分区标题行） */
  const [searchOpen, setSearchOpen] = useState(false);
  const handleOpenSearch = useCallback(() => setSearchOpen(true), []);
  const { viewMode, persistViewMode } = useSidebarViewPreference();
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(
    readCollapsedProjects,
  );
  /**
   * 分区折叠集（用户裁决 2026-11-02：仅内存态，刷新后恢复全部展开）：
   * 置顶 / 会话 / 工作目录三区独立记忆，切视图互不影响。
   */
  const [collapsedSections, setCollapsedSections] = useState<
    Set<SidebarSectionKey>
  >(() => new Set());
  /**
   * 切换视图后三区统一展开（用户裁决 2026-11-03）：
   * 只在 viewMode 真正变化时重置，首次挂载不多跑一次 setState。
   */
  const previousViewModeRef = useRef<SidebarViewMode>(viewMode);
  useEffect(() => {
    if (previousViewModeRef.current === viewMode) return;
    previousViewModeRef.current = viewMode;
    setCollapsedSections(new Set());
  }, [viewMode]);
  /** 分区展开/收起（未来协作项目分区复用同一入口） */
  const toggleSection = useCallback((key: SidebarSectionKey) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);
  /** 项目展开/收起过渡状态（用户裁决 2026-10-27）：行进出场动画的驱动源 */
  const [enteringProject, setEnteringProject] = useState<string | null>(null);
  const [closingProject, setClosingProject] = useState<string | null>(null);
  const projectAnimTimerRef = useRef<number | null>(null);

  const storeSessionsRaw = useSessionListStore((state) => state.sessions);
  const storeSessions = storeSessionsRaw as ExtendedChatSession[];
  /**
   * 轮询引用稳定化（性能，2026-11-05 用户反馈大数据量动画卡顿）：
   * 3s 轮询每次写入新对象数组（内容可能没变），引用全变会让下游 memo 链
   * （resolvedSessions → sortedSessions → effectiveSessions → attention
   * Set → dirGroups/rowLayout/rowData）全部失效，可视区全部行重渲染，悬浮
   * 滚动 / 折叠动画周期性掉帧。以内容签名为判据：签名相同沿用旧数组引用，
   * 数据真正变化（状态/名称/目录/时间等）时才放行新引用。
   */
  const stableSessionsRef = useRef<{
    signature: string;
    sessions: ExtendedChatSession[];
  }>({ signature: "", sessions: [] });
  const stableSessions = useMemo(() => {
    const signature = buildSessionListSignature(storeSessions);
    if (signature === stableSessionsRef.current.signature) {
      return stableSessionsRef.current.sessions;
    }
    stableSessionsRef.current = { signature, sessions: storeSessions };
    return storeSessions;
  }, [storeSessions]);
  const setSessions = useCallback((sessions: ExtendedChatSession[]) => {
    syncSessionsGlobal(sessions as ExtendedSession[]);
  }, []);

  const {
    sortedSessions,
    loading,
    editingSessionId,
    editValue,
    handleSessionClick,
    handleEditStart,
    handleDelete,
    handleArchiveToggle,
    handlePinToggle,
    handleEditChange,
    handleEditSubmit,
    handleEditCancel,
    refreshSessions,
  } = useSessionListData(stableSessions, setSessions, {
    active: true,
    currentSessionId,
    onSessionClick,
  });

  /**
   * 空态防抖（2026-10-29 用户反馈：从菜单页点会话回聊天页时列表先闪「暂无会话」）：
   * agent / owner 切换会同步清空 sessionListStore（store 订阅清空），而侧栏要等
   * 下一次轮询才恢复——中间空窗直接渲染空态就是闪烁。此处缓存最近一次非空列表，
   * 空窗 1.2s 内继续展示快照，同时主动补一次刷新缩短恢复时间。
   */
  const lastNonEmptyRef = useRef<ExtendedChatSession[]>([]);
  if (sortedSessions.length > 0) lastNonEmptyRef.current = sortedSessions;
  const [emptyConfirmed, setEmptyConfirmed] = useState(false);

  useEffect(() => {
    if (sortedSessions.length > 0) {
      setEmptyConfirmed(false);
      return;
    }
    const timer = window.setTimeout(() => setEmptyConfirmed(true), 1200);
    return () => window.clearTimeout(timer);
  }, [sortedSessions.length]);

  /** 空窗期主动刷新一次，避免等待 3s 轮询周期（agent 切换后恢复更快） */
  useEffect(() => {
    if (sortedSessions.length > 0) return;
    const timer = window.setTimeout(() => {
      void refreshSessions();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [sortedSessions.length, refreshSessions]);

  /** 渲染数据源：空窗期回落上一次非空快照，确认空态后才真正置空 */
  const effectiveSessions =
    sortedSessions.length === 0 &&
    !emptyConfirmed &&
    lastNonEmptyRef.current.length > 0
      ? lastNonEmptyRef.current
      : sortedSessions;

  const selectedAgent = useAgentStore((state) => state.selectedAgent);
  const unseenSessionIds = useSessionAttention(
    selectedAgent ?? "",
    effectiveSessions,
    currentSessionId,
  );

  /**
   * 待处理映射（用户裁决 2026-10-29）：pending_approvals 归属根会话树，
   * 按 root_session_id（缺失回退 session_id）建索引；source_type=tool_guard
   * 为工具执行审批（approval），其余（如 driver_policy）视为策略确认（confirm）。
   * 同一会话多审批时 confirm 优先展示（需用户决策的语义更强）。
   *
   * [ZzNo1|2026-11-18] 原因：`/console/push-messages` 返回进程内**全部** agent 的
   * 待审批（后端不按 X-Agent-Id 过滤），而侧栏列表只含当前 agent 的会话——跨 agent
   * 的审批一旦撞上同一会话身份，会出现「侧栏亮待审批、聊天页无卡片」的幽灵状态
   * （聊天页 isApprovalInCurrentScope 按 ownerAgentId 过滤）。概述：建图前按
   * `owner_agent_id`（缺失回退 `agent_id`）与当前 selectedAgent 对齐，与聊天页同
   * 口径；selectedAgent 尚未就绪时不裁剪，避免初始化期把所有状态清空。
   */
  const pendingBySession = useMemo(() => {
    const map = new Map<string, "approval" | "confirm">();
    for (const approval of pendingApprovals) {
      const ownerAgentId = approval.owner_agent_id || approval.agent_id;
      if (selectedAgent && ownerAgentId !== selectedAgent) continue;
      const key = approval.root_session_id || approval.session_id;
      if (!key) continue;
      const kind: "approval" | "confirm" =
        approval.source_type === "tool_guard" ? "approval" : "confirm";
      const existing = map.get(key);
      if (!existing || kind === "confirm") map.set(key, kind);
    }
    return map;
  }, [pendingApprovals, selectedAgent]);

  // 搜索过滤（名称匹配，沿用旧列表口径）；数据源用空窗防抖后的 effectiveSessions
  const filteredSessions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return effectiveSessions;
    return effectiveSessions.filter((session) =>
      (session.name || "").toLowerCase().includes(query),
    );
  }, [effectiveSessions, searchQuery]);

  const isSearching = !!searchQuery.trim();
  const pinnedSessions = useMemo(
    () => filteredSessions.filter((session) => session.pinned),
    [filteredSessions],
  );
  const unpinnedSessions = useMemo(
    () => filteredSessions.filter((session) => !session.pinned),
    [filteredSessions],
  );

  /**
   * dir 视图分组（D10）：仅 source === "session"（存在 override）的会话按
   * projectDir 分组，组名 = label ?? basename；其余统一归「默认工作区」。
   * 组序 = 组内最新会话时间降序（会话已按时间降序，取每组首条比较）。
   * label 存原值（不含翻译）供 C2 pending 写入与 C3 落区提示复用。
   *
   * [ZzNo1|2026-12-01] 原因：置顶会把会话从「非置顶集合」抽走——目录内会话
   * 全部被置顶时组内为空、整组消失，「在此新建」入口随之丢失（用户反馈）。
   * 概述：建组来源改为 filteredSessions（含置顶）——组的存在性只取决于
   * 「目录是否有关联会话」，与 O9「零会话目录不出现」一致；组内仍只收集
   * 未置顶会话（置顶已在上方置顶区展示，不重复），计数同口径（全置顶即 0）。
   */
  const dirGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        name: string;
        label: string | null;
        latest: string;
        sessions: ExtendedChatSession[];
      }
    >();
    for (const session of filteredSessions) {
      const hasOverride =
        session.projectDirSource === "session" && !!session.projectDir;
      const key = hasOverride ? session.projectDir! : DEFAULT_PROJECT_KEY;
      let group = groups.get(key);
      if (!group) {
        if (hasOverride) {
          const label = session.projectDirLabel ?? null;
          group = {
            key,
            name: label || basename(session.projectDir!),
            label,
            latest: session.updatedAt ?? session.createdAt ?? "",
            sessions: [],
          };
        } else {
          group = {
            key,
            name: t(
              "cpd.sidebar.defaultWorkspace",
              "Default working directory",
            ),
            label: null,
            latest: session.updatedAt ?? session.createdAt ?? "",
            sessions: [],
          };
        }
        groups.set(key, group);
      }
      if (!session.pinned) group.sessions.push(session);
    }
    return [...groups.values()].sort((a, b) =>
      a.latest < b.latest ? 1 : a.latest > b.latest ? -1 : 0,
    );
  }, [t, filteredSessions]);

  /** 扁平化行（含标题行）：搜索 > dir > list 三种口径 */
  const allRows = useMemo<FlatRow[]>(() => {
    const rows: FlatRow[] = [];
    const emptyMessage = isSearching
      ? t(
          "chat.sessionPanel.noMatchingConversations",
          "No matching conversations",
        )
      : t("chat.sessionPanel.noConversations", "No conversations");

    if (isSearching) {
      rows.push({
        kind: "header",
        key: "search",
        label: t("cpd.sidebar.searchResults", "Search results"),
        count: filteredSessions.length,
        showViewToggle: false,
      });
      if (filteredSessions.length === 0) {
        rows.push({
          kind: "empty",
          key: "search-empty",
          message: emptyMessage,
        });
      } else {
        for (const session of filteredSessions) {
          rows.push({ kind: "session", session, nested: false });
        }
      }
      return rows;
    }

    if (pinnedSessions.length > 0) {
      const pinnedCollapsed = collapsedSections.has("pinned");
      rows.push({
        kind: "header",
        key: "pinned",
        label: t("cpd.sidebar.pinnedSection", "Pinned"),
        count: pinnedSessions.length,
        showViewToggle: false,
        sectionKey: "pinned",
        collapsed: pinnedCollapsed,
      });
      if (!pinnedCollapsed) {
        for (const session of pinnedSessions) {
          rows.push({ kind: "session", session, nested: false });
        }
      }
    }

    if (viewMode === "dir") {
      const projectsCollapsed = collapsedSections.has("projects");
      rows.push({
        kind: "header",
        key: "projects",
        label: t("cpd.sidebar.projectsSection", "Working directories"),
        count: dirGroups.length,
        showViewToggle: true,
        sectionKey: "projects",
        collapsed: projectsCollapsed,
      });
      if (dirGroups.length === 0) {
        rows.push({
          kind: "empty",
          key: "projects-empty",
          message: emptyMessage,
        });
        return rows;
      }
      if (projectsCollapsed) return rows;
      for (const group of dirGroups) {
        const expanded = !collapsedProjects.has(group.key);
        rows.push({
          kind: "project",
          key: group.key,
          name: group.name,
          path: group.key === DEFAULT_PROJECT_KEY ? null : group.key,
          label: group.label,
          count: group.sessions.length,
          expanded,
        });
        if (expanded) {
          if (group.sessions.length === 0) {
            // [ZzNo1|2026-12-01] 组内会话全部置顶：保留组与「在此新建」入口，
            // 用一行缩进占位说明（计数 0，用户裁决不做含置顶计数）
            rows.push({
              kind: "empty",
              key: `${group.key}::no-tasks`,
              message: t("cpd.sidebar.projectNoTasks", "No tasks"),
              nested: true,
            });
          } else {
            for (const session of group.sessions) {
              rows.push({
                kind: "session",
                session,
                nested: true,
                animate:
                  group.key === closingProject
                    ? "exit"
                    : group.key === enteringProject
                    ? "enter"
                    : undefined,
              });
            }
          }
        }
      }
      return rows;
    }

    const sessionsCollapsed = collapsedSections.has("sessions");
    rows.push({
      kind: "header",
      key: "sessions",
      label: t("cpd.sidebar.sessionsSection", "Sessions"),
      count: unpinnedSessions.length,
      showViewToggle: true,
      sectionKey: "sessions",
      collapsed: sessionsCollapsed,
    });
    if (unpinnedSessions.length === 0) {
      rows.push({
        kind: "empty",
        key: "sessions-empty",
        message: emptyMessage,
      });
    } else if (!sessionsCollapsed) {
      for (const session of unpinnedSessions) {
        rows.push({ kind: "session", session, nested: false });
      }
    }
    return rows;
  }, [
    collapsedProjects,
    collapsedSections,
    closingProject,
    dirGroups,
    enteringProject,
    filteredSessions,
    isSearching,
    pinnedSessions,
    t,
    unpinnedSessions,
    viewMode,
  ]);

  /**
   * [ZzNo1|2026-11-13] 原因：R42 将标题行整体抽离虚拟列表后，置顶标题与
   * 置顶数据被视图标题隔开（数据割裂），顶部固定区还恒占两行高度。
   * 概述：行高前缀和预计算——虚拟列表 itemSize 与吸顶判定共用同一口径
   * （header 32 / session·project 34 / empty 60），标题锚点供 O(log n)
   * 二分查询当前分区。
   */
  const rowLayout = useMemo(() => {
    const headers: HeaderAnchor[] = [];
    let offset = 0;
    for (let index = 0; index < allRows.length; index++) {
      const row = allRows[index];
      if (row.kind === "header") headers.push({ index, top: offset });
      offset += rowHeightOf(row);
    }
    return { headers };
  }, [allRows]);

  /** 行高计算：标题 32 / 会话与项目 34 / 空态行 60（与 rowLayout 同口径） */
  const getRowHeight = useCallback(
    (index: number) => {
      const row = allRows[index];
      return row ? rowHeightOf(row) : SESSION_ROW_HEIGHT;
    },
    [allRows],
  );

  /** 提交折叠集合并同步持久化（动画时序结束后调用） */
  const commitProjectCollapsed = useCallback(
    (key: string, collapsed: boolean) => {
      setCollapsedProjects((prev) => {
        const next = new Set(prev);
        if (collapsed) next.add(key);
        else next.delete(key);
        try {
          window.localStorage.setItem(
            PROJECT_COLLAPSED_KEY,
            JSON.stringify([...next]),
          );
        } catch {
          // 持久化失败不影响交互态
        }
        return next;
      });
    },
    [],
  );

  /**
   * 一键展开 / 收起全部项目（2026-11-05 用户裁决新增；dir 视图标题行悬浮按钮）：
   * 图标与动作由「是否全部展开」决定——全部展开 → 收起全部（Minimize2）；
   * 存在折叠组 → 展开全部（Maximize2）。直接提交折叠集合并持久化，
   * 不做逐组进出场动画（批量场景下动画叠加反而卡顿）。
   */
  const allProjectsExpanded = useMemo(
    () => dirGroups.every((group) => !collapsedProjects.has(group.key)),
    [collapsedProjects, dirGroups],
  );

  const toggleAllProjects = useCallback(() => {
    setCollapsedProjects((prev) => {
      const expandAll = dirGroups.some((group) => prev.has(group.key));
      const next = expandAll
        ? new Set<string>()
        : new Set(dirGroups.map((group) => group.key));
      try {
        window.localStorage.setItem(
          PROJECT_COLLAPSED_KEY,
          JSON.stringify([...next]),
        );
      } catch {
        // 持久化失败不影响交互态
      }
      return next;
    });
  }, [dirGroups]);

  /**
   * 项目展开 / 收起（用户裁决 2026-10-27：增加过渡动画）：
   * - 收起：先播 140ms 退场动画（行标记 exit），再提交折叠状态；
   * - 展开：立即提交（行标记 enter），220ms 后清除标记。
   * 虚拟列表不做高度动画（避免逐帧重排卡顿），用行级进出场动画表达层级变化。
   */
  const toggleProject = useCallback(
    (key: string) => {
      const isExpanded = !collapsedProjects.has(key);
      if (projectAnimTimerRef.current) {
        window.clearTimeout(projectAnimTimerRef.current);
        projectAnimTimerRef.current = null;
      }
      if (isExpanded) {
        setEnteringProject(null);
        setClosingProject(key);
        projectAnimTimerRef.current = window.setTimeout(() => {
          setClosingProject(null);
          commitProjectCollapsed(key, true);
        }, 140);
        return;
      }
      setClosingProject(null);
      commitProjectCollapsed(key, false);
      setEnteringProject(key);
      projectAnimTimerRef.current = window.setTimeout(() => {
        setEnteringProject(null);
      }, 220);
    },
    [collapsedProjects, commitProjectCollapsed],
  );

  /** 卸载时清理动画定时器 */
  useEffect(
    () => () => {
      if (projectAnimTimerRef.current) {
        window.clearTimeout(projectAnimTimerRef.current);
      }
    },
    [],
  );

  // ── C2 项目内新建：pending 目录写入 + 父级打开空白 composer ───────────────
  /**
   * pending 键用空 composer 的约定 sessionId "new"（queueSessionId = chatId ?? "new"，
   * Chat 页同源约定）；首条消息创建会话时 sessionApi.onSessionCreated 回调会把
   * pending("new") 迁移到真实 sessionId 并随 request_context 持久化（链路零改动）。
   *
   * 默认工作目录组（path=null，2026-11-05 用户裁决补齐）：清除 pending，
   * 新会话回落 agent 默认目录 → workspace 兜底，落库后归「默认工作目录」组；
   * Chat 页 WorkingDirectoryPicker 监听广播事件重读，触发器显示「默认工作目录」
   * （与该组件「不指定工作目录」操作同语义，picker 侧零改动）。
   */
  const handleNewInProject = useCallback(
    (path: string | null, label: string | null) => {
      const agentId = useAgentStore.getState().selectedAgent ?? "default";
      setPendingProjectDirectory(
        agentId,
        "new",
        path ? [{ path, label }] : null,
      );
      // 联动右侧聊天区工作目录：目录选择器的 refresh 只依赖 scope 字段值，
      // 感知不到 sessionStorage 的 pending 变更，需广播事件让它重读
      // （监听方：WorkingDirectoryPicker / 原 SessionProjectDirectory）
      window.dispatchEvent(new Event("qwenpaw:pending-project-dir-changed"));
      onNewInProject();
    },
    [onNewInProject],
  );

  // ── 虚拟列表高度测量（ResizeObserver + 首帧 clientHeight + 兜底）──────────
  const [listHeight, setListHeight] = useState(0);
  const listRef = useRef<VariableSizeList>(null);
  const observerRef = useRef<ResizeObserver | null>(null);

  const listWrapperRef = useCallback((node: HTMLDivElement | null) => {
    if (observerRef.current) {
      observerRef.current.disconnect();
      observerRef.current = null;
    }
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const height = entry.contentRect.height;
        if (height > 0) setListHeight(height);
      }
    });
    observer.observe(node);
    observerRef.current = observer;
    const initialHeight = node.clientHeight;
    if (initialHeight > 0) setListHeight(initialHeight);
  }, []);

  /** 行结构变化后重置行高缓存（虚拟列表要求） */
  useEffect(() => {
    listRef.current?.resetAfterIndex(0);
  }, [allRows]);

  /** 当前会话滚动到可视区（以最后滚动过的 id 防抖，轮询刷新不抢夺滚动位置） */
  const lastScrolledSessionRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentSessionId) return;
    if (lastScrolledSessionRef.current === currentSessionId) return;
    const index = allRows.findIndex(
      (row) =>
        row.kind === "session" &&
        (row.session.id === currentSessionId ||
          row.session.realId === currentSessionId),
    );
    if (index < 0) return;
    lastScrolledSessionRef.current = currentSessionId;
    listRef.current?.scrollToItem(index, "smart");
  }, [currentSessionId, allRows, listHeight]);

  /** 分区标题渲染器（流内标题与吸顶浮层共用同一套回调，仅一处定义） */
  const renderSectionHeader = useCallback(
    (row: HeaderRow) => {
      const sectionKey = row.sectionKey;
      return (
        <SectionHeader
          key={row.key}
          label={row.label}
          count={row.count}
          collapsed={sectionKey ? row.collapsed : undefined}
          onToggle={sectionKey ? () => toggleSection(sectionKey) : undefined}
          showViewToggle={row.showViewToggle}
          viewMode={viewMode}
          onViewModeChange={persistViewMode}
          onSearch={row.showViewToggle ? handleOpenSearch : undefined}
          onToggleAllProjects={
            row.showViewToggle && viewMode === "dir"
              ? toggleAllProjects
              : undefined
          }
          allProjectsExpanded={allProjectsExpanded}
        />
      );
    },
    [
      viewMode,
      persistViewMode,
      toggleSection,
      handleOpenSearch,
      toggleAllProjects,
      allProjectsExpanded,
    ],
  );

  // ── 分区标题吸顶（R46）：滚动偏移 + 行偏移表 → 浮层状态 ────────────────
  const [stickyHeader, setStickyHeader] = useState<StickyHeaderState | null>(
    null,
  );
  const lastScrollOffsetRef = useRef(0);

  /**
   * 吸顶状态更新（内容相同不触发重渲染）：分区内正常滚动零 setState，
   * 仅「吸顶标题变化」与「压顶位移（32px 窗口内）」时更新——避免大数据量
   * 下滚动逐帧重渲染。
   */
  const applyStickyState = useCallback(
    (scrollOffset: number) => {
      lastScrollOffsetRef.current = scrollOffset;
      const next = resolveStickyHeader(
        rowLayout.headers,
        scrollOffset,
        HEADER_ROW_HEIGHT,
      );
      setStickyHeader((prev) => {
        if (!prev && !next) return prev;
        if (
          prev &&
          next &&
          prev.index === next.index &&
          prev.translateY === next.translateY
        ) {
          return prev;
        }
        return next;
      });
    },
    [rowLayout],
  );

  const handleListScroll = useCallback(
    ({ scrollOffset }: ListOnScrollProps) => applyStickyState(scrollOffset),
    [applyStickyState],
  );

  /** 行结构变化（折叠 / 切视图 / 搜索）后按最近偏移重算，避免浮层残留 */
  useEffect(() => {
    applyStickyState(lastScrollOffsetRef.current);
  }, [applyStickyState]);

  /** 稳定 itemData：行组件 memo 化，仅在数据/回调变化时重渲染 */
  const rowData = useMemo<SessionRowData>(
    () => ({
      rows: allRows,
      currentSessionId,
      unseenSessionIds,
      editingSessionId,
      editValue,
      fallbackName: t("chat.newChat", "New Chat"),
      onToggleProject: toggleProject,
      onNewInProject: handleNewInProject,
      pendingBySession,
      renderHeader: renderSectionHeader,
      stickyHeaderIndex: stickyHeader?.index ?? null,
      onSelect: handleSessionClick,
      onEditStart: handleEditStart,
      onDelete: handleDelete,
      onArchiveToggle: handleArchiveToggle,
      onPinToggle: handlePinToggle,
      onEditChange: handleEditChange,
      onEditSubmit: handleEditSubmit,
      onEditCancel: handleEditCancel,
    }),
    [
      editingSessionId,
      editValue,
      allRows,
      currentSessionId,
      toggleProject,
      handleNewInProject,
      unseenSessionIds,
      pendingBySession,
      renderSectionHeader,
      stickyHeader?.index,
      t,
      handleSessionClick,
      handleEditStart,
      handleDelete,
      handleArchiveToggle,
      handlePinToggle,
      handleEditChange,
      handleEditSubmit,
      handleEditCancel,
    ],
  );

  const effectiveHeight = listHeight > 0 ? listHeight : FALLBACK_LIST_HEIGHT;

  return (
    <div className={styles.chatSessionList}>
      {/* 搜索框：用户裁决 2026-10-29 暂时隐藏（实现保留，开关切换即可恢复） */}
      {SHOW_SESSION_SEARCH && (
        <div className={styles.sbSearchWrap}>
          <Search size={14} className={styles.sbSearchIcon} aria-hidden />
          <input
            className={styles.sbSearchInput}
            value={searchQuery}
            aria-label={t(
              "chat.sessionPanel.searchConversations",
              "Search conversations",
            )}
            placeholder={t(
              "chat.sessionPanel.searchConversations",
              "Search conversations",
            )}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className={styles.sbSearchClear}
              aria-label={t("common.clear", "Clear")}
              onClick={() => setSearchQuery("")}
            >
              <X size={12} />
            </button>
          )}
        </div>
      )}

      <div className={styles.sbListBody} ref={listWrapperRef}>
        {/* [ZzNo1|2026-11-13] 分区标题吸顶浮层：仅当真实标题滚出顶部时出现
            （内容与流内标题同源同回调），下一个标题进入顶部时向上位移压走 */}
        {stickyHeader && allRows[stickyHeader.index]?.kind === "header" && (
          <div
            className={styles.sbStickyHead}
            style={
              stickyHeader.translateY !== 0
                ? { transform: `translateY(${stickyHeader.translateY}px)` }
                : undefined
            }
          >
            {renderSectionHeader(allRows[stickyHeader.index] as HeaderRow)}
          </div>
        )}
        {loading && effectiveSessions.length === 0 ? (
          <div className={styles.sbListState}>
            <Spin size="small" />
          </div>
        ) : (
          <VariableSizeList
            ref={listRef}
            className={styles.sbVirtualList}
            height={effectiveHeight}
            width="100%"
            itemCount={allRows.length}
            itemSize={getRowHeight}
            itemData={rowData}
            onScroll={handleListScroll}
            /* [ZzNo1|2026-11-05] 性能：10→6 收窄预渲染行数（每行 ~25 个
               DOM 节点，折叠/展开宽度动画期间逐帧 reflow 的子树规模随之缩小）；
               6 行 ≈ 204px 缓冲，快速滚动挂载频率仍在可接受范围 */
            overscanCount={6}
          >
            {VirtualRow}
          </VariableSizeList>
        )}
      </div>

      {/* 会话搜索浮层（2026-11-05 用户裁决：入口从 TopBar 迁入分区标题行，
          点击后仍打开居中搜索弹窗，交互逻辑不变） */}
      {searchOpen && <SessionSearch onClose={() => setSearchOpen(false)} />}
    </div>
  );
}
