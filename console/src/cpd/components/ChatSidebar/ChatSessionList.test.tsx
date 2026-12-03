// @vitest-environment jsdom
/**
 * ChatSessionList P3 测试：分区与统计数 / 无置顶整区不渲染 / 搜索平铺与过滤 /
 * 会话点击 / 行尾互斥槽位（pin / loading / more）/ 重命名编辑态。
 * 数据管线（useSessionListData）与虚拟列表在测试中受控 mock：
 * 前者提供确定性分区数据，后者展开渲染全部行（jsdom 无真实滚动）。
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import type { PendingApproval } from "@/api/modules/console";
import ChatSessionList from "./ChatSessionList";
import { renderWithProviders } from "@/test/common_setup";

const mocks = vi.hoisted(() => ({
  sessionData: {
    sortedSessions: [] as unknown[],
    loading: false,
    editingSessionId: null as string | null,
    editValue: "",
    handleSessionClick: vi.fn(),
    handleEditStart: vi.fn(),
    handleDelete: vi.fn(),
    handleArchiveToggle: vi.fn(),
    handlePinToggle: vi.fn(),
    handleEditChange: vi.fn(),
    handleEditSubmit: vi.fn(),
    handleEditCancel: vi.fn(),
  },
  /** store 里的会话（列表数据源） */
  storeSessions: [] as unknown[],
  setPendingProjectDirectory: vi.fn(),
  /** 未查看结果的会话集合（完成态标识用例可控） */
  unseenIds: new Set<string>(),
  /**
   * 虚拟列表 onScroll 句柄（R46 吸顶用例）：jsdom 无真实滚动，mock 把组件的
   * 滚动回调暴露给测试，用手动 scrollOffset 驱动吸顶状态机。
   */
  listScrollHandler: null as
    | ((args: {
        scrollOffset: number;
        scrollDirection: "forward" | "backward";
        scrollUpdateWasRequested: boolean;
      }) => void)
    | null,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (
      key: string,
      fallback?: string | { defaultValue?: string; count?: number },
    ) => {
      if (typeof fallback === "string") return fallback;
      if (fallback && typeof fallback === "object") {
        // 搜索浮层（SessionSearch）用对象签名传 count/defaultValue
        return (fallback.defaultValue ?? key).replace(
          "{{count}}",
          String(fallback.count ?? ""),
        );
      }
      return key;
    },
    // 搜索浮层读取 locale 决定日期格式，mock 需提供
    i18n: { language: "en", resolvedLanguage: "en" },
  }),
}));

vi.mock("@/pages/Chat/sessionApi", () => ({
  default: {
    getSessionList: vi.fn().mockResolvedValue([]),
    getEffectiveSessionId: (id: string) => id,
  },
}));

vi.mock("@/layouts/useSidebarSessionListData", () => ({
  useSessionListData: () => mocks.sessionData,
}));

vi.mock("@/stores/sessionListStore", () => ({
  useSessionListStore: (selector?: (state: unknown) => unknown) => {
    const state = { sessions: mocks.storeSessions };
    return selector ? selector(state) : state;
  },
  syncSessionsGlobal: vi.fn(),
}));

vi.mock("@/stores/agentStore", () => {
  const state = { selectedAgent: "agent-1" };
  return {
    useAgentStore: Object.assign(
      (selector?: (s: unknown) => unknown) =>
        selector ? selector(state) : state,
      { getState: () => state },
    ),
  };
});

vi.mock("@/features/project-directory/pendingProjectDirectory", () => ({
  setPendingProjectDirectory: mocks.setPendingProjectDirectory,
}));

vi.mock("@/hooks/useSessionAttention", () => ({
  useSessionAttention: () => mocks.unseenIds,
}));

// react-window 虚拟列表展开为普通列表（jsdom 无滚动容器高度）
// 行组件为 memo 组件（children）+ itemData 模式，mock 需按组件方式渲染
vi.mock("react-window", async () => {
  const React = await import("react");
  return {
    VariableSizeList: React.forwardRef(function MockVariableSizeList(
      props: {
        itemCount: number;
        itemData?: unknown;
        onScroll?: (args: {
          scrollOffset: number;
          scrollDirection: "forward" | "backward";
          scrollUpdateWasRequested: boolean;
        }) => void;
        children: React.ComponentType<{
          index: number;
          style: object;
          data?: unknown;
        }>;
      },
      _ref: unknown,
    ) {
      // forwardRef 需要两参签名（否则 React 告警）；ref 在 mock 中不消费
      void _ref;
      const Row = props.children;
      // R46 吸顶用例：把滚动回调暴露给测试（jsdom 无真实滚动事件）
      React.useEffect(() => {
        mocks.listScrollHandler = props.onScroll ?? null;
        return () => {
          mocks.listScrollHandler = null;
        };
      }, [props.onScroll]);
      return React.createElement(
        "div",
        null,
        Array.from({ length: props.itemCount }, (_, index) =>
          React.createElement(Row, {
            key: index,
            index,
            style: {},
            data: props.itemData,
          }),
        ),
      );
    }),
  };
});

const makeSession = (
  id: string,
  name: string,
  extra: Record<string, unknown> = {},
) => ({
  id,
  name,
  updatedAt: "2026-10-25T10:00:00Z",
  pinned: false,
  archived: false,
  generating: false,
  ...extra,
});

describe("ChatSessionList P3", () => {
  beforeEach(() => {
    // 视图偏好等均存 localStorage：逐用例清空，避免 dir 用例污染后续断言
    window.localStorage.clear();
    // [ZzNo1|2026-11-11] 原因：默认视图改为目录视图后，多数用例仍以列表视图为基线
    // 概述：显式写入 list 作为测试基线；目录视图用例会在用例内覆盖为 dir
    window.localStorage.setItem("cpd.sidebar.view", "list");
    mocks.sessionData.sortedSessions = [];
    mocks.sessionData.loading = false;
    mocks.sessionData.editingSessionId = null;
    mocks.sessionData.editValue = "";
    mocks.sessionData.handleSessionClick.mockClear();
    mocks.storeSessions = [];
    mocks.setPendingProjectDirectory.mockClear();
    mocks.unseenIds = new Set<string>();
    mocks.listScrollHandler = null;
    // jsdom 无 ResizeObserver / 布局高度：提供最小 mock 让列表完成测量
    class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    window.ResizeObserver =
      MockResizeObserver as unknown as typeof ResizeObserver;
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get: () => 600,
    });
  });

  it("分区渲染：置顶任务(n) + 会话(n=非置顶数)", () => {
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Pinned alpha", { pinned: true }),
      makeSession("s2", "Beta"),
      makeSession("s3", "Gamma"),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    const heads = screen.getAllByTestId("session-group-head");
    expect(heads).toHaveLength(2);
    expect(heads[0].textContent).toContain("Pinned(1)");
    expect(heads[1].textContent).toContain("Sessions(2)");
    expect(screen.getByText("Pinned alpha")).toBeTruthy();
    expect(screen.getByText("Beta")).toBeTruthy();
  });

  it("无置顶时「置顶任务」整区不渲染", () => {
    mocks.sessionData.sortedSessions = [makeSession("s1", "Beta")];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    const heads = screen.getAllByTestId("session-group-head");
    expect(heads).toHaveLength(1);
    expect(heads[0].textContent).toContain("Sessions(1)");
  });

  // [ZzNo1|2026-11-13] R46 数据割裂回归：标题行回归列表后，置顶标题必须
  // 紧跟置顶数据，不能再被视图标题隔开（R42 拆离导致的问题）
  it("R46 相邻回归：置顶标题 → 置顶数据 → 视图标题 → 视图数据", () => {
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Pinned alpha", { pinned: true }),
      makeSession("s2", "Beta"),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    const heads = screen.getAllByTestId("session-group-head");
    expect(heads).toHaveLength(2);
    const pinnedRow = screen.getByText("Pinned alpha");
    const betaRow = screen.getByText("Beta");
    // 置顶标题 → 置顶会话 → 会话标题 → 普通会话（DOM 先后关系）
    expect(
      heads[0].compareDocumentPosition(pinnedRow) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      pinnedRow.compareDocumentPosition(heads[1]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      heads[1].compareDocumentPosition(betaRow) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  // [ZzNo1|2026-11-13] R46 吸顶浮层：真实标题滚出顶部后由浮层接管
  //（内容同源同回调），被覆盖的真实标题行 aria-hidden 规避读屏双份
  it("R46 吸顶浮层：滚出标题后浮层出现，真实标题 aria-hidden", () => {
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Pinned alpha", { pinned: true }),
      makeSession("s2", "Beta"),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    // 行序：[0]置顶标题(0-32) [1]置顶会话(32-66) [2]会话标题(66-98) [3]Beta
    // scrollOffset 76 → 会话标题已滚出顶部（66 < 76），吸顶且无压顶位移
    act(() => {
      mocks.listScrollHandler?.({
        scrollOffset: 76,
        scrollDirection: "forward",
        scrollUpdateWasRequested: false,
      });
    });

    // DOM 顺序：吸顶浮层在列表容器最前 → heads[0] 即吸附副本
    const heads = screen.getAllByTestId("session-group-head");
    expect(heads).toHaveLength(3);
    expect(heads[0].textContent).toContain("Sessions(1)");
    // 流内会话标题行被浮层完全覆盖 → 行包裹层 aria-hidden
    expect(heads[2].closest('[aria-hidden="true"]')).not.toBeNull();
    // 置顶标题未被覆盖：不标记 aria-hidden
    expect(heads[1].closest('[aria-hidden="true"]')).toBeNull();
  });

  it("分区折叠：会话整组收起/展开，刷新后恢复默认展开", () => {
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Pinned alpha", { pinned: true }),
      makeSession("s2", "Beta"),
    ];
    const { unmount } = renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    // 收起「会话」：非置顶行隐藏，置顶分区不受影响
    fireEvent.click(screen.getByRole("button", { name: "Sessions(1)" }));
    expect(screen.queryByText("Beta")).toBeNull();
    expect(screen.getByText("Pinned alpha")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Sessions(1)" })
        .getAttribute("aria-expanded"),
    ).toBe("false");

    // 再次点击展开
    fireEvent.click(screen.getByRole("button", { name: "Sessions(1)" }));
    expect(screen.getByText("Beta")).toBeTruthy();

    // 仅内存态：收起后重新挂载（模拟刷新）恢复展开
    fireEvent.click(screen.getByRole("button", { name: "Sessions(1)" }));
    expect(screen.queryByText("Beta")).toBeNull();
    unmount();
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );
    expect(screen.getByText("Beta")).toBeTruthy();
  });

  it("切换视图后三区统一展开（用户裁决 2026-11-03）", () => {
    mocks.sessionData.sortedSessions = [makeSession("s1", "Beta")];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    // 先收起「会话」分区
    fireEvent.click(screen.getByRole("button", { name: "Sessions(1)" }));
    expect(screen.queryByText("Beta")).toBeNull();

    // 切到目录视图，再切回列表视图
    fireEvent.click(
      screen.getByRole("button", { name: "Switch session view" }),
    );
    fireEvent.click(screen.getByText("Directory view"));
    fireEvent.click(
      screen.getByRole("button", { name: "Switch session view" }),
    );
    fireEvent.click(screen.getByText("List view"));

    // 切换后分区恢复展开
    expect(
      screen
        .getByRole("button", { name: "Sessions(1)" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    expect(screen.getByText("Beta")).toBeTruthy();
  });

  it("置顶任务分区可折叠，非置顶会话不受影响", () => {
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Pinned alpha", { pinned: true }),
      makeSession("s2", "Beta"),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Pinned(1)" }));
    expect(screen.queryByText("Pinned alpha")).toBeNull();
    expect(screen.getByText("Beta")).toBeTruthy();
  });

  it("dir 视图：工作目录分区整体收起项目行，标题与视图切换钮保留", () => {
    window.localStorage.setItem("cpd.sidebar.view", "dir");
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Alpha", {
        projectDir: "/work/proj-a",
        projectDirSource: "session",
        projectDirLabel: "Proj A",
      }),
      makeSession("s2", "Beta"),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    expect(screen.getAllByTestId("project-row")).toHaveLength(2);
    fireEvent.click(
      screen.getByRole("button", { name: "Working directories(2)" }),
    );
    expect(screen.queryAllByTestId("project-row")).toHaveLength(0);
    expect(screen.queryByText("Alpha")).toBeNull();
    expect(screen.getByTestId("session-group-head").textContent).toContain(
      "Working directories(2)",
    );
    expect(
      screen.getByRole("button", { name: "Switch session view" }),
    ).toBeTruthy();
  });

  // [ZzNo1|2026-12-01] 用户反馈：自定义目录内唯一会话被置顶后整组消失，
  // 「在此新建」入口随之丢失；修复后组保留、计数 0、组内显示「暂无任务」
  it("dir 视图：目录内会话全部置顶时保留分组与新建入口（占位暂无任务）", () => {
    window.localStorage.setItem("cpd.sidebar.view", "dir");
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Pinned only", {
        pinned: true,
        projectDir: "/work/proj-a",
        projectDirSource: "session",
        projectDirLabel: "Proj A",
      }),
      makeSession("s2", "Beta"),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    // 目录组仍在（Proj A + 默认工作区），置顶区仍展示该会话
    expect(screen.getAllByTestId("project-row")).toHaveLength(2);
    expect(screen.getByText("Proj A")).toBeTruthy();
    expect(screen.getByText("Pinned only")).toBeTruthy();
    // 组内空占位 + 「在此新建」入口保留（两组各一个）
    expect(screen.getByText("No tasks")).toBeTruthy();
    expect(screen.getAllByLabelText("New chat here")).toHaveLength(2);
  });

  it("dir 视图：取消置顶后会话回到所属目录组，占位消失", () => {
    window.localStorage.setItem("cpd.sidebar.view", "dir");
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Nested one", {
        projectDir: "/work/proj-a",
        projectDirSource: "session",
        projectDirLabel: "Proj A",
      }),
      makeSession("s2", "Beta"),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    expect(screen.getByText("Proj A")).toBeTruthy();
    expect(screen.getByText("Nested one")).toBeTruthy();
    expect(screen.queryByText("No tasks")).toBeNull();
    expect(screen.getAllByLabelText("New chat here")).toHaveLength(2);
  });

  it("搜索框已隐藏（用户裁决 2026-10-29）：列表头不渲染搜索输入", () => {
    mocks.sessionData.sortedSessions = [makeSession("s1", "Beta")];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    // 开关 SHOW_SESSION_SEARCH=false：输入框与「搜索结果」分区均不出现
    expect(screen.queryByRole("textbox")).toBeNull();
    const heads = screen.getAllByTestId("session-group-head");
    expect(heads).toHaveLength(1);
    expect(heads[0].textContent).toContain("Sessions(1)");
  });

  it("点击会话行触发 handleSessionClick(sessionId)", () => {
    mocks.sessionData.sortedSessions = [makeSession("s1", "Alpha")];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    fireEvent.click(screen.getByText("Alpha"));
    expect(mocks.sessionData.handleSessionClick).toHaveBeenCalledWith("s1");
  });

  it("行尾互斥槽位：置顶显示 pin / 运行中显示 loading / 普通行显示 more", () => {
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Pinned alpha", { pinned: true }),
      makeSession("s2", "Generating beta", { generating: true }),
      makeSession("s3", "Normal gamma"),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    // 置顶图钉
    expect(screen.getByLabelText("Pinned")).toBeTruthy();
    // 运行中 loading 常驻（more 不渲染）；按 aria-label 定位而非 role——
    // dnd-kit 的屏幕阅读器公告区同样使用 role="status"，role 选择器会撞车
    expect(screen.getByLabelText("In progress")).toBeTruthy();
    // 普通行 more 按钮
    expect(
      screen.getAllByLabelText("More actions").length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("执行中口径：status=running（generating 未设置）同样点亮 loading", () => {
    // 回归背景（2026-10-28）：chatSpecToSession 从不设置 generating，侧栏必须
    // 依赖后端列表的 status 字段判定执行中（对齐旧组件 SessionItem 双口径）
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Running alpha", { status: "running" }),
      makeSession("s2", "Idle beta", { status: "idle" }),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    // running 会话：spinner 点亮；全列表仅一个（idle 行不点亮）
    expect(screen.getAllByLabelText("In progress")).toHaveLength(1);
    // running 行 more 不渲染（结构互斥）；idle 行 more 在 DOM（CSS 悬浮显隐）
    expect(screen.getAllByLabelText("More actions")).toHaveLength(1);
  });

  it("完成态：未查看结果渲染成功色勾选标识", () => {
    mocks.unseenIds = new Set(["s1"]);
    mocks.sessionData.sortedSessions = [makeSession("s1", "Done alpha")];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    expect(screen.getByLabelText("New result")).toBeTruthy();
  });

  // [ZzNo1|2026-11-13] failed/canceled 拆分降级（用户裁决）：两种终态各自
  // 渲染独立图标，且行尾不再被独占——more 按钮照常渲染（菜单可达）
  // [ZzNo1|2026-11-25] 用户裁决取消态不再展示图标：canceled 行按正常行
  // 渲染（无状态标识），悬浮 more 照常可达
  it("失败渲染图标、取消无图标：more 按钮均共存可达", () => {
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Failed alpha", { lastTurnOutcome: "failed" }),
      makeSession("s2", "Canceled beta", { lastTurnOutcome: "canceled" }),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    // failed → 红圈叉；canceled → 无任何状态图标
    expect(screen.getByLabelText("Last turn failed")).toBeTruthy();
    expect(screen.queryByLabelText("Last turn canceled")).toBeNull();
    // 降级共存：两行 more 均渲染（不再被状态图标独占，菜单可达）
    expect(screen.getAllByLabelText("More actions")).toHaveLength(2);
  });

  // [ZzNo1|2026-11-16] 终态互斥回归：取消的会话重新发消息进入运行中后，
  // 取消图标不得与 Loader 同屏（用户验证反馈的回归）
  it("运行中不展示终态图标：取消会话重启后只显示 Loader", () => {
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Running canceled", {
        status: "running",
        lastTurnOutcome: "canceled",
      }),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    expect(screen.getByLabelText("In progress")).toBeTruthy();
    // 取消态 2026-11-25 起本就无图标；运行中 more 亦不可达（既有互斥）
    expect(screen.queryByLabelText("Last turn canceled")).toBeNull();
    expect(screen.queryByLabelText("More actions")).toBeNull();
  });

  // [ZzNo1|2026-11-16] 终态三选一：failed/canceled 优先于「完成待查看」
  // [ZzNo1|2026-11-25] 取消分支落位 normal：canceled 行连「完成待查看」
  // 绿勾也不出现（取消回合推动过 lastFinishedAt 时需压制）
  it("终态三选一：失败仍优先完成态，取消则整体无图标", () => {
    mocks.unseenIds = new Set(["s1", "s2"]);
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Failed unseen", { lastTurnOutcome: "failed" }),
      makeSession("s2", "Canceled unseen", { lastTurnOutcome: "canceled" }),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    expect(screen.getByLabelText("Last turn failed")).toBeTruthy();
    // 取消 + 未查看：无取消图标、也不得被 unseen 补位出绿勾
    expect(screen.queryByLabelText("Last turn canceled")).toBeNull();
    expect(screen.queryByLabelText("New result")).toBeNull();
    expect(screen.getAllByLabelText("More actions")).toHaveLength(2);
  });

  // [ZzNo1|2026-11-16] 全状态矩阵守卫：rowStatus 单一状态机——
  // 待审批/待确认 > 运行中 > 失败 > 完成待查看 > 正常（取消自 2026-11-25
  // 起落位 normal、无图标）；一行至多一个状态图标，槽位独占态
  // （警示/运行中）不渲染 more。
  it("状态矩阵：优先级单一状态，禁止状态图标叠加", () => {
    mocks.unseenIds = new Set(["s1", "s2", "s4", "s5", "s6"]);
    mocks.sessionData.sortedSessions = [
      // 待审批 + 失败 + 未查看 → 警示优先，终态被抑制
      makeSession("s1", "Approval failed", {
        realId: "chat-1",
        lastTurnOutcome: "failed",
      }),
      // 待确认 + 运行中 + 取消 → 待确认优先（可操作）
      makeSession("s2", "Confirm running", {
        realId: "chat-2",
        status: "running",
        lastTurnOutcome: "canceled",
      }),
      // 运行中 + 失败 → Loader 独占
      makeSession("s3", "Running failed", {
        status: "running",
        lastTurnOutcome: "failed",
      }),
      // 失败 + 未查看 → 失败优先
      makeSession("s4", "Failed unseen", { lastTurnOutcome: "failed" }),
      // 取消 + 未查看 → 无图标（canceled 落位 normal 并压制 unseen）
      makeSession("s5", "Canceled unseen", { lastTurnOutcome: "canceled" }),
      // 完成 + 未查看 → 绿勾
      makeSession("s6", "Completed unseen", {
        lastTurnOutcome: "completed",
      }),
      // 正常 + 置顶 → pin + more
      makeSession("s7", "Pinned normal", { pinned: true }),
    ];
    const approvals = [
      {
        request_id: "r1",
        session_id: "chat-1",
        root_session_id: "chat-1",
        agent_id: "agent-1",
        source_type: "tool_guard",
      },
      {
        request_id: "r2",
        session_id: "chat-2",
        root_session_id: "chat-2",
        agent_id: "agent-1",
        source_type: "driver_policy",
      },
    ] as unknown as PendingApproval[];

    renderWithProviders(
      <ChatSessionList
        onSessionClick={vi.fn()}
        onNewInProject={vi.fn()}
        pendingApprovals={approvals}
      />,
    );

    // 槽位独占态各 1：待审批 / 待确认 / 运行中
    expect(screen.getByLabelText("Awaiting approval")).toBeTruthy();
    expect(screen.getByLabelText("Awaiting confirmation")).toBeTruthy();
    expect(screen.getAllByLabelText("In progress")).toHaveLength(1);
    // 终态标识只来自未被抑制的行（s4 / s6 各 1）；取消行（s5）无图标
    expect(screen.getAllByLabelText("Last turn failed")).toHaveLength(1);
    expect(screen.queryByLabelText("Last turn canceled")).toBeNull();
    expect(screen.getAllByLabelText("New result")).toHaveLength(1);
    expect(screen.getByLabelText("Pinned")).toBeTruthy();
    // more 仅普通/终态行渲染（s4–s7 = 4）；警示 / 运行中行不可达
    expect(screen.getAllByLabelText("More actions")).toHaveLength(4);
  });

  it("待审批 / 待确认：按根会话匹配并渲染对应警示图标", () => {
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Approval alpha", { realId: "chat-1" }),
      makeSession("s2", "Confirm beta", { realId: "chat-2" }),
    ];
    const approvals = [
      {
        request_id: "r1",
        session_id: "chat-1",
        root_session_id: "chat-1",
        agent_id: "agent-1",
        source_type: "tool_guard",
      },
      {
        request_id: "r2",
        session_id: "chat-2",
        root_session_id: "chat-2",
        agent_id: "agent-1",
        source_type: "driver_policy",
      },
    ] as unknown as PendingApproval[];

    renderWithProviders(
      <ChatSessionList
        onSessionClick={vi.fn()}
        onNewInProject={vi.fn()}
        pendingApprovals={approvals}
      />,
    );

    expect(screen.getByLabelText("Awaiting approval")).toBeTruthy();
    expect(screen.getByLabelText("Awaiting confirmation")).toBeTruthy();
    // 互斥回归（2026-11-13 拆分后仅剩的两种独占态之一）：待审批/待确认
    // 行尾被警示图标独占，more 不渲染、菜单不可达
    expect(screen.queryByLabelText("More actions")).toBeNull();
  });

  // [ZzNo1|2026-11-18] 真实形态回归：控制台会话 realId（chat UUID）与运行时
  // sessionId 是两个值，审批只带运行时 id；同时验证 owner_agent_id（子 agent
  // 请求、根 agent 持有）优先于 agent_id 的归属口径。
  it("待审批匹配真实双 ID：realId 与运行时 sessionId 不同仍命中", () => {
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Runtime id session", {
        realId: "chat-uuid-1",
        sessionId: "1750000000000-abc1234",
      }),
    ];
    const approvals = [
      {
        request_id: "r1",
        session_id: "1750000000000-abc1234",
        root_session_id: "1750000000000-abc1234",
        agent_id: "agent-2",
        owner_agent_id: "agent-1",
        source_type: "tool_guard",
      },
    ] as unknown as PendingApproval[];

    renderWithProviders(
      <ChatSessionList
        onSessionClick={vi.fn()}
        onNewInProject={vi.fn()}
        pendingApprovals={approvals}
      />,
    );

    expect(screen.getByLabelText("Awaiting approval")).toBeTruthy();
    // 独占态：more 不渲染（与其它待审批行一致）
    expect(screen.queryByLabelText("More actions")).toBeNull();
  });

  // [ZzNo1|2026-11-18] 跨 agent 隔离：后端 push-messages 返回全部 agent 的审批，
  // 侧栏只展示当前 agent 的会话——他 agent 的审批不得点亮本侧栏（否则出现
  // 「侧栏亮待审批、聊天页无卡片」的幽灵状态）。
  it("跨 agent 审批不污染当前侧栏：同一 session 身份也不显示待审批", () => {
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Other agent session", {
        realId: "chat-uuid-2",
        sessionId: "1750000000001-def5678",
      }),
    ];
    const approvals = [
      {
        request_id: "r1",
        session_id: "1750000000001-def5678",
        root_session_id: "1750000000001-def5678",
        agent_id: "agent-2",
        source_type: "tool_guard",
      },
    ] as unknown as PendingApproval[];

    renderWithProviders(
      <ChatSessionList
        onSessionClick={vi.fn()}
        onNewInProject={vi.fn()}
        pendingApprovals={approvals}
      />,
    );

    expect(screen.queryByLabelText("Awaiting approval")).toBeNull();
    // 未被占用 → 普通行，more 照常渲染
    expect(screen.getAllByLabelText("More actions")).toHaveLength(1);
  });

  it("重命名编辑态：渲染输入框并支持提交", () => {
    mocks.sessionData.sortedSessions = [makeSession("s1", "Alpha")];
    mocks.sessionData.editingSessionId = "s1";
    mocks.sessionData.editValue = "Alpha renamed";
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    const input = screen.getByRole("textbox", {
      name: "Rename",
    }) as HTMLInputElement;
    expect(input.value).toBe("Alpha renamed");
    fireEvent.change(input, { target: { value: "Beta" } });
    expect(mocks.sessionData.handleEditChange).toHaveBeenCalledWith("Beta");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mocks.sessionData.handleEditSubmit).toHaveBeenCalled();
  });

  it("dir 视图：按有效工作目录分组（label/basename/默认工作目录）", () => {
    window.localStorage.setItem("cpd.sidebar.view", "dir");
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Alpha", {
        projectDir: "/work/proj-a",
        projectDirSource: "session",
        projectDirLabel: "Proj A",
      }),
      makeSession("s2", "Beta", {
        projectDir: "/work/proj-b",
        projectDirSource: "session",
      }),
      makeSession("s3", "Gamma"),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    const heads = screen.getAllByTestId("session-group-head");
    expect(heads).toHaveLength(1);
    expect(heads[0].textContent).toContain("Working directories(3)");
    // 组名：override 用 label，无 label 用 basename，无 override 归默认工作目录
    // （按项目行 testid 取文本：模拟 Dropdown 的移动子菜单也含组名文本）
    const projectRowTexts = screen
      .getAllByTestId("project-row")
      .map((row) => row.textContent ?? "");
    expect(projectRowTexts.some((text) => text.includes("Proj A"))).toBe(true);
    expect(projectRowTexts.some((text) => text.includes("proj-b"))).toBe(true);
    expect(
      projectRowTexts.some((text) =>
        text.includes("Default working directory"),
      ),
    ).toBe(true);
    expect(screen.getByText("Gamma")).toBeTruthy();
  });

  it("dir 视图：一键收起 / 展开全部项目（2026-11-05 新增）", () => {
    window.localStorage.setItem("cpd.sidebar.view", "dir");
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Alpha", {
        projectDir: "/work/proj-a",
        projectDirSource: "session",
        projectDirLabel: "Proj A",
      }),
      makeSession("s2", "Beta", {
        projectDir: "/work/proj-b",
        projectDirSource: "session",
        projectDirLabel: "Proj B",
      }),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    // 默认全部展开 → 按钮语义为「收起全部项目」
    fireEvent.click(
      screen.getByRole("button", { name: "Collapse all projects" }),
    );
    expect(screen.queryByText("Alpha")).toBeNull();
    expect(screen.queryByText("Beta")).toBeNull();
    expect(
      JSON.parse(
        window.localStorage.getItem("cpd.sidebar.projectCollapsed") ?? "[]",
      ),
    ).toEqual(expect.arrayContaining(["/work/proj-a", "/work/proj-b"]));

    // 收起后按钮切换为「展开全部项目」，点击恢复全部可见
    fireEvent.click(
      screen.getByRole("button", { name: "Expand all projects" }),
    );
    expect(screen.getByText("Alpha")).toBeTruthy();
    expect(screen.getByText("Beta")).toBeTruthy();
    expect(
      JSON.parse(
        window.localStorage.getItem("cpd.sidebar.projectCollapsed") ?? "[]",
      ),
    ).toEqual([]);
  });

  it("dir 视图：点击项目行折叠/展开组内会话", async () => {
    window.localStorage.setItem("cpd.sidebar.view", "dir");
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Alpha", {
        projectDir: "/work/proj-a",
        projectDirSource: "session",
        projectDirLabel: "Proj A",
      }),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    expect(screen.getByText("Alpha")).toBeTruthy();
    fireEvent.click(screen.getAllByTestId("project-row")[0]);
    // 收起带 140ms 退场动画（用户裁决 2026-10-27），提交后才移除行
    await waitFor(() => {
      expect(screen.queryByText("Alpha")).toBeNull();
    });
    fireEvent.click(screen.getAllByTestId("project-row")[0]);
    expect(screen.getByText("Alpha")).toBeTruthy();
  });

  it("搜索钮（2026-11-05）：视图分区标题行渲染，点击打开搜索浮层", async () => {
    mocks.sessionData.sortedSessions = [makeSession("s1", "Alpha")];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    // 列表视图「会话」标题行（带视图切换钮）才有搜索入口
    const searchButton = screen.getByRole("button", {
      name: "Search sessions",
    });
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(searchButton);
    await waitFor(() => {
      expect(
        screen.getByRole("dialog", { name: "Search sessions" }),
      ).toBeTruthy();
    });
  });

  it("置顶分区标题行不渲染搜索钮（仅视图分区提供入口）", () => {
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Pinned alpha", { pinned: true }),
      makeSession("s2", "Beta"),
    ];
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    // 两个分区标题行，仅「会话」行有搜索钮
    expect(screen.getAllByTestId("session-group-head")).toHaveLength(2);
    expect(
      screen.getAllByRole("button", { name: "Search sessions" }),
    ).toHaveLength(1);
  });

  it("空态：无会话时仍渲染分区标题（视图切换入口常驻）并展示提示文案", () => {
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    const heads = screen.getAllByTestId("session-group-head");
    expect(heads).toHaveLength(1);
    expect(heads[0].textContent).toContain("Sessions(0)");
    expect(screen.getByText("No conversations")).toBeTruthy();
  });

  it("C2：项目行悬浮新建钮写入 pending 目录并触发父级新建（不触发展开）", () => {
    window.localStorage.setItem("cpd.sidebar.view", "dir");
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Alpha", {
        projectDir: "/work/proj-a",
        projectDirSource: "session",
        projectDirLabel: "Proj A",
      }),
      makeSession("s2", "Beta"), // 默认工作目录组（2026-11-05 补齐新建钮）
    ];
    const onNewInProject = vi.fn();
    const dispatchSpy = vi.spyOn(window, "dispatchEvent");
    renderWithProviders(
      <ChatSessionList
        onSessionClick={vi.fn()}
        onNewInProject={onNewInProject}
      />,
    );

    // override 项目组与默认工作目录组都渲染悬浮新建钮
    // （2026-11-05 用户裁决：默认组补齐，修复悬浮时统计数消失且无钮补位）
    const newButtons = screen.getAllByRole("button", { name: "New chat here" });
    expect(newButtons).toHaveLength(2);

    // override 组：写入 pending 目录
    fireEvent.click(newButtons[0]);
    expect(mocks.setPendingProjectDirectory).toHaveBeenCalledWith(
      "agent-1",
      "new",
      [{ path: "/work/proj-a", label: "Proj A" }],
    );
    expect(onNewInProject).toHaveBeenCalledTimes(1);
    // 点击新建钮不得触发行折叠：组内会话仍可见
    expect(screen.getByText("Alpha")).toBeTruthy();

    // 默认工作目录组：清除 pending（null）+ 广播事件
    // （与菜单「新建任务」/ WorkingDirectoryPicker「不指定工作目录」同语义）
    mocks.setPendingProjectDirectory.mockClear();
    dispatchSpy.mockClear();
    fireEvent.click(newButtons[1]);
    expect(mocks.setPendingProjectDirectory).toHaveBeenCalledWith(
      "agent-1",
      "new",
      null,
    );
    expect(onNewInProject).toHaveBeenCalledTimes(2);
    expect(
      dispatchSpy.mock.calls.some(
        ([event]) =>
          (event as Event).type === "qwenpaw:pending-project-dir-changed",
      ),
    ).toBe(true);

    dispatchSpy.mockRestore();
  });

  it("dir 视图：项目折叠状态持久化（重新挂载后保持）", async () => {
    window.localStorage.setItem("cpd.sidebar.view", "dir");
    mocks.sessionData.sortedSessions = [
      makeSession("s1", "Alpha", {
        projectDir: "/work/proj-a",
        projectDirSource: "session",
        projectDirLabel: "Proj A",
      }),
    ];
    const { unmount } = renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    expect(screen.getByText("Alpha")).toBeTruthy();
    fireEvent.click(screen.getAllByTestId("project-row")[0]);
    // 收起带 140ms 退场动画（用户裁决 2026-10-27），动画结束后提交折叠并持久化
    await waitFor(() => {
      expect(screen.queryByText("Alpha")).toBeNull();
    });
    expect(
      window.localStorage.getItem("cpd.sidebar.projectCollapsed"),
    ).toContain("/work/proj-a");

    // 重新挂载（模拟刷新）：折叠态从 localStorage 恢复
    unmount();
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );
    expect(screen.queryByText("Alpha")).toBeNull();
  });
});
