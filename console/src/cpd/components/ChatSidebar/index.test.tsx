// @vitest-environment jsdom
/**
 * ChatSidebar P2 壳体测试：结构渲染 / 智能体下拉切换 / 新建对话派发 / 折叠与
 * 持久化 / 拖拽调宽 clamp 与持久化。
 * jsdom 未加载 CSS（令牌读取走常量兜底）且未实现 Pointer Capture（mock 后事件
 * 分发直连监听器），两者均与实现的防御路径一致。
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import api from "@/api";
import ChatSidebar from "./index";
import { renderWithProviders } from "@/test/common_setup";
import { setSidebarCollapsedPreference } from "@/utils/sidebarCollapsedPreference";
import {
  SIDEBAR_WIDTH,
  SIDEBAR_WIDTH_COLLAPSED,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
} from "@/cpd/constants/sidebarTokens";

const STORAGE_KEY = "cpd.sidebar.width";

const mocks = vi.hoisted(() => ({
  setSelectedAgent: vi.fn(),
  refreshAgents: vi.fn().mockResolvedValue(undefined),
  /** 新建任务时清除 pending 工作目录（默认不关联项目） */
  setPendingProjectDirectory: vi.fn(),
  /** 导航拍平项（白名单测试用：含 3 项白名单 + 2 项应被隐藏） */
  navEntries: [] as Array<{
    key: string;
    label: string;
    icon: null;
    path: string;
  }>,
  agents: [
    {
      id: "agent-1",
      name: "Agent One",
      enabled: true,
      startup_status: "running",
      backend: "qwenpaw",
      backend_capabilities: {},
    },
    {
      id: "agent-2",
      name: "Agent Two",
      enabled: true,
      startup_status: "stopped",
      backend: "qwenpaw",
      backend_capabilities: {},
    },
  ],
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
    i18n: {
      get language() {
        return "en";
      },
      get resolvedLanguage() {
        return "en";
      },
    },
  }),
}));

vi.mock("@/stores/agentStore", () => ({
  // sessionListStore 在模块级订阅 useAgentStore.subscribe，mock 需补齐静态方法；
  // getState 供「新建任务清除 pending 目录」读取当前智能体
  useAgentStore: Object.assign(
    () => ({
      selectedAgent: "agent-1",
      agents: mocks.agents,
      setSelectedAgent: mocks.setSelectedAgent,
      refreshAgents: mocks.refreshAgents,
    }),
    {
      subscribe: vi.fn(() => () => {}),
      getState: () => ({ selectedAgent: "agent-1" }),
    },
  ),
}));

vi.mock("@/stores/sidebarStore", () => ({
  useSidebarStore: () => ({ focusItemIds: [], hiddenPluginItemIds: [] }),
}));

vi.mock("@/plugins/registry/hooks", () => ({
  useMenuItems: () => [],
  useRoutes: () => [],
}));

// 导航白名单测试：直接注入拍平后的菜单项，隔离 menu 树 → FlatMenuEntry 转换
vi.mock("@/layouts/registry/adapter", () => ({
  flattenMenu: () => mocks.navEntries,
}));

vi.mock("@/layouts/registry/sidebarEntries", () => ({
  filterSidebarMenuItems: (items: unknown[]) => items,
  orderSidebarEntries: (entries: unknown[]) => entries,
}));

vi.mock("@/plugins/registry/Slot", () => ({
  Slot: () => null,
}));

vi.mock("@/layouts/SidebarSettingsPanel", () => ({
  default: () => <div>quick-settings</div>,
}));

vi.mock("./AccountModal", () => ({
  default: () => null,
}));

vi.mock("@/components/AgentStatusIndicator", () => ({
  AgentStatusIndicator: () => <span data-testid="agent-status" />,
}));

vi.mock("@/components/interaction/NotificationBell", () => ({
  NotificationBell: () => <span data-testid="notification-bell" />,
}));

vi.mock("@/cpd/hooks/useSidebarAuth", () => ({
  useSidebarAuth: () => ({
    authEnabled: false,
    hubAdmin: false,
    hubUsername: "",
    authUsername: "",
    localAvatar: "avatar.png",
  }),
}));

vi.mock("@/hooks/useInboxWobble", () => ({
  useInboxWobble: () => [false],
}));

vi.mock("@/features/project-directory/pendingProjectDirectory", () => ({
  setPendingProjectDirectory: mocks.setPendingProjectDirectory,
}));

vi.mock("@/api", () => ({
  default: {
    getVersion: vi.fn().mockResolvedValue({ version: "1.0.0" }),
    getInboxEvents: vi.fn().mockResolvedValue({ events: [], unread_count: 0 }),
    getPushMessages: vi.fn().mockResolvedValue({ pending_approvals: [] }),
  },
}));

vi.mock("@/pages/Chat/sessionApi", () => ({
  default: {
    getSessionList: vi.fn().mockResolvedValue([]),
    getEffectiveSessionId: (id: string) => id,
  },
}));

// P3 会话列表：数据管线以空集 mock，避免真实 hook 的轮询依赖链
vi.mock("@/layouts/useSidebarSessionListData", () => ({
  useSessionListData: () => ({
    sortedSessions: [],
    loading: false,
    editingSessionId: null,
    editValue: "",
    handleSessionClick: vi.fn(),
    handleEditStart: vi.fn(),
    handleDelete: vi.fn(),
    handleArchiveToggle: vi.fn(),
    handlePinToggle: vi.fn(),
    handleEditChange: vi.fn(),
    handleEditSubmit: vi.fn(),
    handleEditCancel: vi.fn(),
    // 空态防抖的 250ms 主动刷新会调用该回调；补齐 mock 避免测试卸载后
    // 定时器触发未捕获异常（2026-11-02 专项门禁暴露）
    refreshSessions: vi.fn(),
  }),
}));

vi.mock("@/hooks/useSessionAttention", () => ({
  useSessionAttention: () => new Set<string>(),
}));

describe("ChatSidebar P2 壳体", () => {
  beforeEach(() => {
    window.localStorage.clear();
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
    mocks.setSelectedAgent.mockClear();
    mocks.setPendingProjectDirectory.mockClear();
    mocks.navEntries = [
      { key: "core.cron-jobs", label: "定时任务", icon: null, path: "/tasks" },
      { key: "core.files", label: "文件", icon: null, path: "/files" },
      { key: "core.skills", label: "技能", icon: null, path: "/skills" },
      {
        key: "core.knowledge-base",
        label: "知识库",
        icon: null,
        path: "/knowledge-base",
      },
      { key: "core.projects", label: "项目", icon: null, path: "/projects" },
      { key: "core.inbox", label: "收件箱", icon: null, path: "/inbox" },
      { key: "core.models", label: "模型", icon: null, path: "/models" },
    ];
    // jsdom 无 ResizeObserver：列表测高走空实现（高度保持 0，不渲染虚拟行）
    class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    window.ResizeObserver =
      MockResizeObserver as unknown as typeof ResizeObserver;
  });

  it("导航白名单：定时任务 / 技能 / 工作区 / 知识库 / 项目，收件箱移出导航", () => {
    renderWithProviders(<ChatSidebar selectedKey="core.chat" />);

    const nav = screen.getByRole("navigation");
    expect(nav.textContent).toContain("定时任务");
    expect(nav.textContent).toContain("技能");
    // [ZzNo1|2026-11-09] 原因：文件入口迁回聊天侧栏并改名「工作区」
    // 概述：展示名走 i18n 覆盖（测试环境取英文 fallback "Workspace"），原「文件」文案不再出现
    expect(nav.textContent).toContain("Workspace");
    expect(nav.textContent).not.toContain("文件");
    expect(document.querySelector(".lucide-layout-grid")).toBeTruthy();
    // 2026-11-03 用户裁决：技能后追加两个占位入口
    expect(nav.textContent).toContain("知识库");
    expect(nav.textContent).toContain("项目");
    // 收件箱已迁入底栏通知钮（用户裁决 2026-10-28），导航内不再出现
    expect(nav.textContent).not.toContain("收件箱");
    // 非白名单项（模型）不渲染
    expect(nav.textContent).not.toContain("模型");
    // 底栏通知 / 设置快捷入口已就位
    expect(screen.getByRole("button", { name: "Notifications" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open settings" })).toBeTruthy();
    // 导航图标替换（2026-11-05 用户裁决）：四项分别使用 lucide 指定图标
    expect(document.querySelector(".lucide-alarm-clock-check")).toBeTruthy();
    expect(document.querySelector(".lucide-sparkles")).toBeTruthy();
    expect(document.querySelector(".lucide-book-open-text")).toBeTruthy();
    expect(document.querySelector(".lucide-users")).toBeTruthy();
  });

  it("收件箱已读事件：红点立即消失，不再等下一轮轮询（2026-11-11）", async () => {
    vi.mocked(api.getInboxEvents).mockResolvedValue({
      events: [],
      unread_count: 7,
    });
    renderWithProviders(<ChatSidebar selectedKey="core.chat" />);

    await waitFor(() => expect(screen.getByTestId("notify-dot")).toBeTruthy());

    // 收件箱处理完未读 → 服务端归零 + 派发已读事件
    vi.mocked(api.getInboxEvents).mockResolvedValue({
      events: [],
      unread_count: 0,
    });
    act(() => {
      window.dispatchEvent(
        new CustomEvent("qwenpaw:inbox-read", { detail: { all: true } }),
      );
    });

    await waitFor(() => expect(screen.queryByTestId("notify-dot")).toBeNull());
  });

  it("新未读：收件箱派发 inbox-unread 后红点立即重新点亮（2026-11-12）", async () => {
    vi.mocked(api.getInboxEvents).mockResolvedValue({
      events: [],
      unread_count: 0,
    });
    renderWithProviders(<ChatSidebar selectedKey="core.chat" />);
    await waitFor(() => expect(api.getInboxEvents).toHaveBeenCalled());
    expect(screen.queryByTestId("notify-dot")).toBeNull();

    // 收件箱页轮询到未读增长 → 派发事件；侧栏立即重拉，不等 6s 轮询
    vi.mocked(api.getInboxEvents).mockResolvedValue({
      events: [],
      unread_count: 3,
    });
    act(() => {
      window.dispatchEvent(new CustomEvent("qwenpaw:inbox-unread"));
    });

    await waitFor(() => expect(screen.getByTestId("notify-dot")).toBeTruthy());
    // 不污染后续用例（该 mock 未被全局重置）
    vi.mocked(api.getInboxEvents).mockResolvedValue({
      events: [],
      unread_count: 0,
    });
  });

  it("新未读：窗口重新聚焦时立即校正，抵消后台定时器节流（2026-11-12）", async () => {
    vi.mocked(api.getInboxEvents).mockResolvedValue({
      events: [],
      unread_count: 0,
    });
    renderWithProviders(<ChatSidebar selectedKey="core.chat" />);
    await waitFor(() => expect(api.getInboxEvents).toHaveBeenCalled());

    // 应用在后台期间来了新消息（轮询被浏览器节流）→ 回焦后立即补拉
    vi.mocked(api.getInboxEvents).mockResolvedValue({
      events: [],
      unread_count: 2,
    });
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });

    await waitFor(() => expect(screen.getByTestId("notify-dot")).toBeTruthy());
    vi.mocked(api.getInboxEvents).mockResolvedValue({
      events: [],
      unread_count: 0,
    });
  });

  it("未读查询排除 ACL-pending 邮件并对齐来源口径（2026-11-23）", async () => {
    vi.mocked(api.getInboxEvents).mockResolvedValue({
      events: [],
      unread_count: 0,
    });
    renderWithProviders(<ChatSidebar selectedKey="core.chat" />);

    await waitFor(() =>
      expect(api.getInboxEvents).toHaveBeenCalledWith(
        expect.objectContaining({
          unread_only: true,
          exclude_acl_pending: true,
          source_types: expect.arrayContaining(["mail", "cron"]),
        }),
      ),
    );
  });

  it("渲染 aside / 拖拽热区 / 智能体行 / 新建对话 / 导航 / 底栏", () => {
    renderWithProviders(<ChatSidebar selectedKey="core.chat" />);

    const aside = screen.getByRole("complementary") as HTMLElement;
    expect(aside.style.width).toBe(`${SIDEBAR_WIDTH}px`);
    expect(screen.getByRole("separator").getAttribute("aria-orientation")).toBe(
      "vertical",
    );
    // 品牌区已整体迁至 TopBar（2026-11-05 用户裁决）：侧栏内不再渲染 Logo / 版本号
    expect(screen.queryByAltText("ClawPartner")).toBeNull();
    // 收起/展开钮迁入底栏（2026-11-05）：展开态渲染收起钮
    expect(
      screen.getByRole("button", { name: "Collapse sidebar" }),
    ).toBeTruthy();
    // 智能体行展示当前选中智能体
    expect(screen.getByRole("button", { name: /Agent One/ })).toBeTruthy();
    // 新建对话按钮
    expect(screen.getByRole("button", { name: /New task/ })).toBeTruthy();
    // 导航容器
    expect(screen.getByRole("navigation")).toBeTruthy();
    // 底栏快捷设置入口（title 定位：按钮内容文本优先于 title 参与可访问名计算）
    expect(screen.getByTitle("Settings")).toBeTruthy();
  });

  it("智能体下拉：展示可用智能体，点击切换并关闭浮层", async () => {
    renderWithProviders(<ChatSidebar selectedKey="core.chat" />);

    fireEvent.click(screen.getByRole("button", { name: /Agent One/ }));
    expect(screen.getAllByRole("menuitemradio")).toHaveLength(2);
    expect(
      screen
        .getByRole("menuitemradio", { name: /Agent One/ })
        .getAttribute("aria-checked"),
    ).toBe("true");

    fireEvent.click(screen.getByRole("menuitemradio", { name: /Agent Two/ }));
    expect(mocks.setSelectedAgent).toHaveBeenCalledWith("agent-2");
    await waitFor(() => {
      expect(screen.queryByRole("menuitemradio")).toBeNull();
    });
  });

  it("新建对话：聊天页内派发事件，并清除 pending 工作目录（默认不关联项目）", () => {
    const dispatchSpy = vi.spyOn(window, "dispatchEvent");
    renderWithProviders(<ChatSidebar selectedKey="core.chat" />);

    fireEvent.click(screen.getByRole("button", { name: /New task/ }));
    const events = dispatchSpy.mock.calls.map(([event]) => event);
    expect(
      events.some(
        (event) => (event as CustomEvent).type === "qwenpaw:sidebar-new-chat",
      ),
    ).toBe(true);
    // 菜单项新建任务 = 默认状态：清除 pending 目录（null）
    expect(mocks.setPendingProjectDirectory).toHaveBeenCalledWith(
      "agent-1",
      "new",
      null,
    );
    dispatchSpy.mockRestore();
  });

  it("折叠联动：监听折叠事件并同步宽度（事件契约保留）", async () => {
    renderWithProviders(<ChatSidebar selectedKey="core.chat" />);
    const aside = screen.getByRole("complementary") as HTMLElement;
    expect(aside.style.width).toBe(`${SIDEBAR_WIDTH}px`);

    // 任一入口写入偏好后派发事件（当前发起方为底栏收起钮）
    setSidebarCollapsedPreference(true);
    act(() => {
      window.dispatchEvent(
        new CustomEvent("qwenpaw:sidebar-collapsed-changed"),
      );
    });
    await waitFor(() => {
      expect(aside.style.width).toBe(`${SIDEBAR_WIDTH_COLLAPSED}px`);
    });

    setSidebarCollapsedPreference(false);
    act(() => {
      window.dispatchEvent(
        new CustomEvent("qwenpaw:sidebar-collapsed-changed"),
      );
    });
    await waitFor(() => {
      expect(aside.style.width).toBe(`${SIDEBAR_WIDTH}px`);
    });
  });

  it("底栏收起钮（2026-11-05 迁入）：点击写入偏好并折叠 / 展开侧栏", async () => {
    renderWithProviders(<ChatSidebar selectedKey="core.chat" />);
    const aside = screen.getByRole("complementary") as HTMLElement;
    expect(aside.style.width).toBe(`${SIDEBAR_WIDTH}px`);

    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    await waitFor(() => {
      expect(aside.style.width).toBe(`${SIDEBAR_WIDTH_COLLAPSED}px`);
    });
    expect(localStorage.getItem("qwenpaw_sidebar_collapsed")).toBe("true");

    // 折叠态下底栏保留展开钮（唯一展开入口）
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    await waitFor(() => {
      expect(aside.style.width).toBe(`${SIDEBAR_WIDTH}px`);
    });
    expect(localStorage.getItem("qwenpaw_sidebar_collapsed")).toBeNull();
  });

  it("拖拽调宽：钳制在 200-300 且松手后持久化", () => {
    renderWithProviders(<ChatSidebar selectedKey="core.chat" />);
    const aside = screen.getByRole("complementary") as HTMLElement;
    const resizer = screen.getByRole("separator");

    fireEvent.pointerDown(resizer, { clientX: 300, pointerId: 1 });
    fireEvent.pointerMove(resizer, { clientX: 900, pointerId: 1 });
    expect(aside.style.width).toBe(`${SIDEBAR_WIDTH_MAX}px`);
    fireEvent.pointerUp(resizer, { clientX: 900, pointerId: 1 });
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(
      String(SIDEBAR_WIDTH_MAX),
    );

    fireEvent.pointerDown(resizer, { clientX: 300, pointerId: 1 });
    fireEvent.pointerMove(resizer, { clientX: 0, pointerId: 1 });
    expect(aside.style.width).toBe(`${SIDEBAR_WIDTH_MIN}px`);
    fireEvent.pointerUp(resizer, { clientX: 0, pointerId: 1 });
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(
      String(SIDEBAR_WIDTH_MIN),
    );
  });
});
