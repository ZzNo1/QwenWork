import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Grid } from "antd";
import type { ComponentType } from "react";
import { useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "@/test/common_setup";
import { themeApi } from "@/api/modules/theme";
import { ThemeProvider, useTheme } from "@/contexts/ThemeContext";
import type { MenuItem } from "@/plugins/registry/types";
import { DEFAULT_FOCUS_ITEM_IDS, useSidebarStore } from "@/stores/sidebarStore";
import { useAgentStore } from "@/stores/agentStore";

// JSDOM cannot run NumberFlow's custom-element animation lifecycle.
vi.mock("@number-flow/react", () => ({
  default: ({ value, suffix }: { value: number; suffix?: string }) => (
    <span>
      {value}
      {suffix}
    </span>
  ),
}));

// Verify editor state separately from Motion's browser-only exit lifecycle.
vi.mock("@/components/interaction/SharedModal", () => ({
  SharedModal: ({ open, onCancel, children }: import("antd").ModalProps) =>
    open ? (
      <div role="dialog">
        <button onClick={onCancel}>Close</button>
        {children}
      </div>
    ) : null,
}));

const registry = vi.hoisted(() => ({
  routes: [] as Array<{
    id: string;
    path: string;
    Component: ComponentType;
  }>,
  agentMenu: [] as MenuItem[],
  settingsMenu: [] as MenuItem[],
  pluginLoading: false,
}));

vi.mock("@/plugins/registry/hooks", () => ({
  useRoutes: () => registry.routes,
  useMenuItems: (location: string) => {
    if (location === "primary.agentScoped") return registry.agentMenu;
    if (location === "primary.settings") return registry.settingsMenu;
    return [];
  },
}));

vi.mock("@/plugins/PluginContext", () => ({
  usePlugins: () => ({ loading: registry.pluginLoading }),
}));

import SettingsCenter from ".";

function LocationProbe() {
  return <output data-testid="location">{useLocation().pathname}</output>;
}

describe("SettingsCenter", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(Grid, "useBreakpoint").mockReturnValue({ md: true });
    registry.routes = [];
    registry.agentMenu = [];
    registry.settingsMenu = [];
    registry.pluginLoading = false;
    useAgentStore.setState({
      selectedAgent: "native",
      agents: ["qwenpaw", "codex", "qoder"].map((backend) => ({
        id: backend === "qwenpaw" ? "native" : backend,
        name: `${backend} target`,
        description: "",
        workspace_dir: "",
        enabled: true,
        backend,
      })),
    });
    localStorage.removeItem("qwenpaw_chat_wide_mode");
    localStorage.removeItem("qwenpaw_tool_calls_default_expanded");
    localStorage.removeItem("qwenpaw_tool_display_mode");
    localStorage.removeItem("qwenpaw_assistant_message_display_mode");
    localStorage.removeItem("qwenpaw_show_thinking");
    localStorage.removeItem("qwenpaw-theme");
    useSidebarStore.setState({
      focusItemIds: DEFAULT_FOCUS_ITEM_IDS,
      hiddenPluginItemIds: [],
    });
  });

  it("uses dark preset swatches when dark theme is active", async () => {
    localStorage.setItem("qwenpaw-theme", "dark");

    const { container } = renderWithProviders(
      <ThemeProvider>
        <SettingsCenter />
      </ThemeProvider>,
      { initialEntries: ["/settings/general"] },
    );

    expect(container.querySelector('[data-theme="dark"]')).not.toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Custom theme" }));
    await userEvent.click(
      screen.getByRole("combobox", { name: "Theme palette" }),
    );

    const swatches = Array.from(
      document.querySelectorAll<HTMLElement>('[aria-hidden="true"]'),
    ).filter((element) => element.textContent === "Aa");
    expect(swatches.length).toBeGreaterThanOrEqual(6);
    expect(
      swatches.every(
        (swatch) => swatch.style.background !== "rgb(255, 255, 255)",
      ),
    ).toBe(true);
  });

  it("flushes an edited theme when the editor closes", async () => {
    vi.spyOn(themeApi, "get").mockResolvedValue({ radius: "8px" });
    const update = vi
      .spyOn(themeApi, "update")
      .mockImplementation(async (theme) => theme);
    function ThemeProbe() {
      const { previewTheme } = useTheme();
      return <output data-testid="theme-preview">{previewTheme.radius}</output>;
    }
    renderWithProviders(
      <ThemeProvider>
        <SettingsCenter />
        <ThemeProbe />
      </ThemeProvider>,
      { initialEntries: ["/settings/general"] },
    );
    await waitFor(() =>
      expect(screen.getByTestId("theme-preview")).toHaveTextContent("8px"),
    );
    await userEvent.click(screen.getByRole("button", { name: "Custom theme" }));
    fireEvent.keyDown(screen.getByRole("slider"), {
      key: "ArrowRight",
      keyCode: 39,
    });
    expect(screen.getByTestId("theme-preview")).toHaveTextContent("9px");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(update).toHaveBeenCalledWith({ radius: "9px" }));
    expect(screen.getByTestId("theme-preview")).toHaveTextContent("9px");
  });

  it("persists the standard and wide message widths", async () => {
    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    const appearance = screen
      .getByRole("heading", { name: "Appearance & language" })
      .closest("section");
    const messageDisplay = screen
      .getByRole("heading", { name: "Message display" })
      .closest("section");
    expect(appearance).not.toBeNull();
    expect(messageDisplay).not.toBeNull();
    await waitFor(() =>
      expect(within(messageDisplay!).getByText("Message width")).toBeVisible(),
    );
    // 2026-11-15 用户裁决：通用页隐藏「桌面模式」配置，不再提供进入入口
    expect(
      within(appearance!).queryByText("Desktop Mode"),
    ).not.toBeInTheDocument();
    expect(
      within(appearance!).queryByRole("button", { name: "Open" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Desktop app" }),
    ).not.toBeInTheDocument();
    const thinkingDisplay = within(messageDisplay!).getByText("Show thinking");
    const toolDisplay = within(messageDisplay!).getByText("Tool display");
    expect(
      thinkingDisplay.compareDocumentPosition(toolDisplay) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const standard = within(messageDisplay!).getByText("Standard");
    const wide = within(messageDisplay!).getByText("Wide");

    await userEvent.click(wide);

    expect(localStorage.getItem("qwenpaw_chat_wide_mode")).toBe("true");

    await userEvent.click(standard);

    expect(localStorage.getItem("qwenpaw_chat_wide_mode")).toBeNull();
  });

  it("offers color palettes without font controls", async () => {
    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    await userEvent.click(screen.getByRole("button", { name: "Custom theme" }));
    const palette = screen.getByRole("combobox", {
      name: "Theme palette",
    });
    await userEvent.click(palette);

    const swatches = Array.from(
      document.querySelectorAll<HTMLElement>('[aria-hidden="true"]'),
    ).filter((element) => element.textContent === "Aa");
    expect(swatches.length).toBeGreaterThanOrEqual(6);
    expect(
      swatches.every(
        (swatch) => swatch.style.background === "rgb(255, 255, 255)",
      ),
    ).toBe(true);

    for (const name of [
      "QwenPaw",
      "Codex",
      "Ayu",
      "Catppuccin",
      "Dracula",
      "Everforest",
    ]) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText("Font family")).not.toBeInTheDocument();
    expect(screen.queryByText("Monospace family")).not.toBeInTheDocument();

    await userEvent.click(screen.getByText("Dracula"));

    expect(
      screen
        .getAllByText("Dracula")
        .some((element) => element.closest(".ant-select-selection-item")),
    ).toBe(true);
  });

  it("persists message display preferences", async () => {
    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    await waitFor(() => expect(screen.getByText("Card view")).toBeVisible());
    const thinkingSwitch = screen.getByRole("switch");
    expect(thinkingSwitch).toBeChecked();
    await userEvent.click(thinkingSwitch);
    await userEvent.click(screen.getByText("Raw parameters"));

    await userEvent.click(screen.getByText("Collapse process"));

    expect(localStorage.getItem("qwenpaw_tool_display_mode")).toBe(
      "raw-input-output",
    );
    expect(localStorage.getItem("qwenpaw_show_thinking")).toBe("false");
    const storedMode = localStorage.getItem(
      "qwenpaw_assistant_message_display_mode",
    );
    expect(storedMode).toBe("process-collapsed");
  });

  it("returns to the page that opened settings", async () => {
    renderWithProviders(
      <>
        <SettingsCenter />
        <LocationProbe />
      </>,
      {
        initialEntries: [
          {
            pathname: "/settings/general",
            state: { settingsReturnTo: "/files" },
          },
        ],
      },
    );

    await userEvent.click(screen.getByRole("button", { name: "Back to app" }));

    expect(screen.getByTestId("location")).toHaveTextContent("/files");
  });

  it("redirects an unknown settings page while preserving the return path", async () => {
    renderWithProviders(
      <>
        <SettingsCenter />
        <LocationProbe />
      </>,
      {
        initialEntries: [
          {
            pathname: "/settings/unknown-page",
            state: { settingsReturnTo: "/files" },
          },
        ],
      },
    );

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/settings/general",
      );
    });
    expect(screen.getByRole("heading", { name: "General" })).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "Back to app" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/files");
  });

  it("does not redirect a potential plugin deep link while plugins load", async () => {
    registry.pluginLoading = true;
    const view = renderWithProviders(
      <>
        <SettingsCenter />
        <LocationProbe />
      </>,
      { initialEntries: ["/settings/plugin-account"] },
    );

    expect(screen.getByTestId("location")).toHaveTextContent(
      "/settings/plugin-account",
    );
    expect(screen.queryByRole("heading", { name: "General" })).toBeNull();

    registry.pluginLoading = false;
    view.rerender(
      <>
        <SettingsCenter />
        <LocationProbe />
      </>,
    );
    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/settings/general",
      );
    });
  });

  it("includes scheduled tasks in agent settings", () => {
    const EmptyPage = () => null;
    registry.routes = [
      { id: "core.security", path: "/security", Component: EmptyPage },
      { id: "core.channels", path: "/channels", Component: EmptyPage },
      { id: "core.cron-jobs", path: "/cron-jobs", Component: EmptyPage },
      { id: "core.heartbeat", path: "/heartbeat", Component: EmptyPage },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    const globalGroup = screen
      .getByRole("heading", { name: "Global settings" })
      .closest("section");
    const agentGroup = screen
      .getByRole("heading", { name: "Agent configuration" })
      .closest("section");
    expect(globalGroup).not.toBeNull();
    expect(agentGroup).not.toBeNull();
    expect(within(globalGroup!).getByText("Security")).toBeVisible();
    expect(within(globalGroup!).queryByText("Channels")).toBeNull();
    expect(within(globalGroup!).queryByText("Cron Jobs")).toBeNull();
    expect(within(globalGroup!).queryByText("Heartbeat")).toBeNull();
    expect(within(agentGroup!).getByText("Channels")).toBeVisible();
    expect(within(agentGroup!).getByText("Cron Jobs")).toBeVisible();
    expect(within(agentGroup!).getByText("Heartbeat")).toBeVisible();
  });

  it("keeps sidebar customization out of General settings", async () => {
    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    expect(
      screen.queryByRole("heading", { name: "Settings" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to app" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "General" })).toBeVisible();
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Appearance & language" }),
      ).toBeVisible(),
    );
    expect(screen.getByText("Language")).toBeVisible();
    await waitFor(() => expect(screen.getByText("Theme")).toBeVisible());
    expect(screen.getByText("Message width")).toBeVisible();
    expect(screen.queryByText("Sidebar content")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sidebar" }),
    ).not.toBeInTheDocument();
    // [ZzNo1|2026-11-07] 原因：用户裁决暂时隐藏「侧边栏」配置模块 概述：断言由存在改为不存在
    expect(
      screen.queryByRole("heading", { name: "Sidebar", level: 3 }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Language, theme and application behavior"),
    ).not.toBeInTheDocument();
  });

  it("expands agent pages and keeps their sidebar controls", async () => {
    const EmptyPage = () => null;
    const ImportPage = () => <div>PawPort import workflow</div>;
    const agentPages = [
      ["core.channels", "/channels", "Channels"],
      ["core.heartbeat", "/heartbeat", "Heartbeat"],
      ["core.skills", "/skills", "Skills"],
      ["core.tools", "/tools", "Tools"],
      ["core.mcp", "/mcp", "MCP"],
      ["core.acp", "/acp", "ACP"],
      ["core.import", "/imports", "Import"],
      ["core.agent-config", "/agent-config", "Configuration"],
    ] as const;
    const operationalPages = [
      ["core.sessions", "/sessions"],
      ["core.cron-jobs", "/cron-jobs"],
      ["core.files", "/files"],
      ["core.agent-stats", "/agent-stats"],
      ["core.checkpoints", "/checkpoints"],
    ] as const;
    registry.routes = [
      { id: "core.marketplace", path: "/market", Component: EmptyPage },
      ...agentPages.map(([id, path]) => ({
        id,
        path,
        Component: id === "core.import" ? ImportPage : EmptyPage,
      })),
      ...operationalPages.map(([id, path]) => ({
        id,
        path,
        Component: EmptyPage,
      })),
    ];
    registry.agentMenu = [
      {
        id: "core.marketplace",
        location: "primary.agentScoped",
        label: "Marketplace",
        route: "core.marketplace",
      },
      {
        id: "core.sessions",
        location: "primary.agentScoped",
        label: "Sessions",
        route: "core.sessions",
      },
      {
        id: "core.cron-jobs",
        location: "primary.agentScoped",
        label: "Cron Jobs",
        route: "core.cron-jobs",
      },
    ];

    renderWithProviders(
      <>
        <SettingsCenter />
        <LocationProbe />
      </>,
      { initialEntries: ["/settings/general"] },
    );

    const agentGroup = screen
      .getByRole("heading", { name: "Agent configuration" })
      .closest("section");
    expect(agentGroup).not.toBeNull();
    for (const [, , label] of agentPages) {
      expect(
        within(agentGroup!).getByRole("button", { name: label }),
      ).toBeVisible();
    }
    expect(
      within(agentGroup!)
        .getAllByRole("button", { name: /^(ACP|Import|Configuration)$/ })
        .map((button) => button.textContent),
    ).toEqual(["ACP", "Import", "Configuration"]);
    expect(useSidebarStore.getState().focusItemIds).not.toContain(
      "core.import",
    );
    expect(screen.getByRole("button", { name: "Extension" })).toBeVisible();
    // [ZzNo1|2026-11-07] 原因：聊天侧栏白名单化后四个运营页移入设置中心
    // 概述：断言由“不在 Agent 分组”改为“按规定分组可见”——Agent 统计/检查点
    //   跟随所选智能体（智能体配置组），会话为跨智能体全局视图（全局设置组）；
    //   「文件」2026-11-09 迁回聊天侧栏（工作区），2026-11-27 设置侧栏也补回该入口
    for (const label of ["Agent Statistics", "Checkpoints"]) {
      expect(
        within(agentGroup!).getByRole("button", { name: label }),
      ).toBeVisible();
    }
    // [ZzNo1|2026-11-27] 原因：用户裁决设置侧栏补「工作区」入口 概述：入口落在智能体配置组
    expect(
      within(agentGroup!).getByRole("button", { name: "Workspace" }),
    ).toBeVisible();
    const globalGroup = screen
      .getByRole("heading", { name: "Global settings" })
      .closest("section");
    expect(globalGroup).not.toBeNull();
    expect(
      within(globalGroup!).getByRole("button", { name: "Sessions" }),
    ).toBeVisible();
    // 语音转写按用户裁决隐藏（2026-11-07）
    expect(
      within(globalGroup!).queryByRole("button", {
        name: "Voice Transcription",
      }),
    ).not.toBeInTheDocument();

    await userEvent.click(
      within(agentGroup!).getByRole("button", { name: "Tools" }),
    );
    expect(screen.getByTestId("location")).toHaveTextContent("/settings/tools");

    await userEvent.click(
      within(agentGroup!).getByRole("button", { name: "Import" }),
    );
    expect(screen.getByTestId("location")).toHaveTextContent(
      "/settings/import",
    );
    expect(screen.getByText("PawPort import workflow")).toBeVisible();

    await userEvent.click(
      within(agentGroup!).getByRole("button", { name: "Workspace" }),
    );
    expect(screen.getByTestId("location")).toHaveTextContent("/settings/files");

    // [ZzNo1|2026-10-27] 原因：设置侧栏重构 概述：桌面搜索框不迁移，搜索过滤断言删除

    // [ZzNo1|2026-11-07] 原因：用户裁决暂时隐藏「侧边栏」配置模块（新侧栏走白名单）
    // 概述：依赖侧栏编辑态（Edit / Move xxx 按钮）的断言随模块一并下线，恢复模块时同步恢复
  });

  it.each(["codex", "qoder"])(
    "hides Import for %s while preserving the route and restoring it for QwenPaw",
    async (backend) => {
      registry.routes = [
        { id: "core.acp", path: "/acp", Component: () => null },
        { id: "core.import", path: "/imports", Component: () => null },
      ];
      renderWithProviders(
        <>
          <SettingsCenter />
          <LocationProbe />
        </>,
        { initialEntries: ["/settings/import"] },
      );

      expect(screen.getByRole("button", { name: "Import" })).toBeVisible();
      act(() => useAgentStore.setState({ selectedAgent: backend }));
      expect(screen.queryByRole("button", { name: "Import" })).toBeNull();
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/settings/import",
      );

      // [ZzNo1|2026-10-27] 原因：设置侧栏重构 概述：桌面搜索框与空结果态不迁移，相关断言删除
      act(() => useAgentStore.setState({ selectedAgent: "native" }));
      expect(screen.getByRole("button", { name: "Import" })).toBeVisible();
    },
  );

  it("moves resource management pages into Global settings", () => {
    const EmptyPage = () => null;
    registry.routes = [
      { id: "core.agents", path: "/agents", Component: EmptyPage },
      { id: "core.models", path: "/models", Component: EmptyPage },
      { id: "core.skill-pool", path: "/skill-pool", Component: EmptyPage },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    expect(
      screen.queryByRole("heading", { name: "Resource management" }),
    ).not.toBeInTheDocument();
    const globalGroup = screen
      .getByRole("heading", { name: "Global settings" })
      .closest("section");
    expect(globalGroup).not.toBeNull();
    expect(within(globalGroup!).getByText("Agent Management")).toBeVisible();
    expect(within(globalGroup!).getByText("Models")).toBeVisible();
    expect(within(globalGroup!).getByText("Skill Pool")).toBeVisible();
  });

  it("reuses sidebar registry icons for matching settings routes", () => {
    const ChannelIcon = () => <svg data-testid="sidebar-channel-icon" />;
    registry.routes = [
      { id: "core.channels", path: "/channels", Component: () => null },
    ];
    registry.agentMenu = [
      {
        id: "core.channels",
        location: "primary.agentScoped",
        label: "Channels",
        route: "core.channels",
        icon: ChannelIcon,
      },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    expect(
      within(screen.getByRole("button", { name: "Channels" })).getByTestId(
        "sidebar-channel-icon",
      ),
    ).toBeVisible();
  });

  it("keeps the workspace entry on the chat-sidebar icon", () => {
    const RegistryFileIcon = () => <svg data-testid="registry-file-icon" />;
    registry.routes = [
      { id: "core.files", path: "/files", Component: () => null },
    ];
    registry.agentMenu = [
      {
        id: "core.files",
        location: "primary.agentScoped",
        label: "Files",
        route: "core.files",
        icon: RegistryFileIcon,
      },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    const workspace = screen.getByRole("button", { name: "Workspace" });
    // [ZzNo1|2026-11-27] 原因：工作区行要与聊天侧栏同图标（LayoutGrid）
    // 概述：页面自带图标优先，registry 的「文件」图标不得覆盖
    expect(within(workspace).queryByTestId("registry-file-icon")).toBeNull();
    expect(workspace.querySelector(".lucide-layout-grid")).not.toBeNull();
  });

  it("shows only allow-listed plugin settings in Extensions", async () => {
    registry.routes = [
      {
        id: "legacy:qwenpaw-pet:plugin/qwenpaw-pet/pets",
        path: "/plugin/qwenpaw-pet/pets",
        Component: () => <div>Pet configuration</div>,
      },
      {
        id: "legacy:other-plugin:settings",
        path: "/plugin/other-plugin/settings",
        Component: () => null,
      },
    ];
    // 真实链路里插件项挂在 plugins-group 下，这里保留分组结构以覆盖 flattenMenu 递归
    const petMenuItem: MenuItem = {
      id: "legacy:qwenpaw-pet:plugin/qwenpaw-pet/pets",
      location: "primary.settings",
      label: "Pets",
      route: "legacy:qwenpaw-pet:plugin/qwenpaw-pet/pets",
    };
    const otherMenuItem: MenuItem = {
      id: "legacy:other-plugin:settings",
      location: "primary.settings",
      label: "Other plugin",
      route: "legacy:other-plugin:settings",
    };
    registry.settingsMenu = [
      Object.assign<MenuItem, { __children: MenuItem[] }>(
        {
          id: "plugins-group",
          location: "primary.settings",
          label: "Plugins",
          isGroup: true,
        },
        { __children: [petMenuItem, otherMenuItem] },
      ),
    ];

    renderWithProviders(
      <>
        <SettingsCenter />
        <LocationProbe />
      </>,
      { initialEntries: ["/settings/general"] },
    );

    const extensions = screen
      .getByRole("heading", { name: "Extensions" })
      .closest("section");
    expect(extensions).not.toBeNull();
    expect(
      within(extensions!).getByRole("button", { name: "Pets" }),
    ).toBeVisible();
    // [ZzNo1|2026-11-27] 用户裁决：只放开宠物插件，其它插件设置入口继续屏蔽
    expect(
      within(extensions!).queryByRole("button", { name: "Other plugin" }),
    ).toBeNull();

    await userEvent.click(
      within(extensions!).getByRole("button", { name: "Pets" }),
    );
    // [ZzNo1|2026-11-30] 原因：白名单插件设置页改为设置内容卡内嵌渲染
    // 概述：断言 URL 停留在 /settings/extension-<encoded>、插件组件在设置内容区渲染、
    //   侧栏项高亮（不再 legacyPath 跳出到 /plugin/<id> 的聊天布局）
    expect(screen.getByTestId("location")).toHaveTextContent(
      `/settings/extension-${encodeURIComponent(
        "legacy:qwenpaw-pet:plugin/qwenpaw-pet/pets",
      )}`,
    );
    expect(screen.getByText("Pet configuration")).toBeVisible();
    expect(
      within(extensions!).getByRole("button", { name: "Pets" }),
    ).toHaveAttribute("aria-current", "page");
  });

  // [ZzNo1|2026-11-30] 原因：内嵌渲染后 extension 页可经 URL 直达（此前直达内容区空白）
  // 概述：直达 /settings/extension-<encoded> 时插件组件在设置内容区渲染且侧栏项高亮
  it("renders an allow-listed plugin settings page via deep link", () => {
    registry.routes = [
      {
        id: "legacy:qwenpaw-pet:plugin/qwenpaw-pet/pets",
        path: "/plugin/qwenpaw-pet/pets",
        Component: () => <div>Pet configuration</div>,
      },
    ];
    registry.settingsMenu = [
      {
        id: "legacy:qwenpaw-pet:plugin/qwenpaw-pet/pets",
        location: "primary.settings",
        label: "Pets",
        route: "legacy:qwenpaw-pet:plugin/qwenpaw-pet/pets",
      },
    ];

    renderWithProviders(
      <>
        <SettingsCenter />
        <LocationProbe />
      </>,
      {
        initialEntries: [
          `/settings/extension-${encodeURIComponent(
            "legacy:qwenpaw-pet:plugin/qwenpaw-pet/pets",
          )}`,
        ],
      },
    );

    expect(screen.getByText("Pet configuration")).toBeVisible();
    // [ZzNo1|2026-11-30] 原因：检视修正 概述：URL 断言用全量 key（只查前缀捕获不了编码回归）
    expect(screen.getByTestId("location")).toHaveTextContent(
      `/settings/extension-${encodeURIComponent(
        "legacy:qwenpaw-pet:plugin/qwenpaw-pet/pets",
      )}`,
    );
    const extensions = screen
      .getByRole("heading", { name: "Extensions" })
      .closest("section");
    expect(extensions).not.toBeNull();
    expect(
      within(extensions!).getByRole("button", { name: "Pets" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("drops the Extensions group when no allow-listed plugin registers", () => {
    registry.routes = [
      {
        id: "legacy:other-plugin:settings",
        path: "/plugin/other-plugin/settings",
        Component: () => null,
      },
    ];
    registry.settingsMenu = [
      {
        id: "legacy:other-plugin:settings",
        location: "primary.settings",
        label: "Other plugin",
        route: "legacy:other-plugin:settings",
      },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    expect(
      screen.queryByRole("heading", { name: "Extensions" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Other plugin" }),
    ).not.toBeInTheDocument();
  });

  it("allows a plugin settings page registered under its plugin path", () => {
    registry.routes = [
      {
        id: "qwenpaw-pet.settings",
        path: "/plugin/qwenpaw-pet/settings",
        Component: () => null,
      },
    ];
    registry.settingsMenu = [
      {
        id: "qwenpaw-pet.settings",
        location: "primary.settings",
        label: "Pet settings",
        route: "qwenpaw-pet.settings",
      },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    // 非 legacy 菜单 id 也要能靠 /plugin/<id>/ 路径命中白名单
    expect(screen.getByRole("button", { name: "Pet settings" })).toBeVisible();
  });

  it("does not treat a similarly named plugin id as allow-listed", () => {
    registry.routes = [
      {
        id: "legacy:qwenpaw-pet2:plugin/qwenpaw-pet2/settings",
        path: "/plugin/qwenpaw-pet2/settings",
        Component: () => null,
      },
    ];
    registry.settingsMenu = [
      {
        id: "legacy:qwenpaw-pet2:plugin/qwenpaw-pet2/settings",
        location: "primary.settings",
        label: "Pet two",
        route: "legacy:qwenpaw-pet2:plugin/qwenpaw-pet2/settings",
      },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    expect(
      screen.queryByRole("button", { name: "Pet two" }),
    ).not.toBeInTheDocument();
  });

  // [ZzNo1|2026-11-09] 原因：扩展配置分组当时整组隐藏 概述：依赖该分组渲染的用例随分组 skip
  // [ZzNo1|2026-11-27] 更新：分组改为插件白名单（当前仅 qwenpaw-pet），示例插件仍不在白名单，保持 skip
  it.skip("opens plugin settings at the original registered path", async () => {
    const PluginSettings = () => <div>Plugin configuration form</div>;
    registry.routes = [
      {
        id: "example.settings",
        path: "/example-settings",
        Component: PluginSettings,
      },
    ];
    registry.settingsMenu = [
      {
        id: "example.settings.menu",
        location: "primary.settings",
        label: "Example extension",
        route: "example.settings",
      },
    ];

    renderWithProviders(
      <>
        <SettingsCenter />
        <LocationProbe />
      </>,
      { initialEntries: ["/settings/general"] },
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Example extension" }),
    );
    expect(screen.getByTestId("location")).toHaveTextContent(
      "/example-settings",
    );
    expect(
      screen.queryByText("Plugin configuration form"),
    ).not.toBeInTheDocument();
  });

  it("allows a plugin settings page registered under its plugin path", () => {
    registry.routes = [
      {
        id: "qwenpaw-pet.settings",
        path: "/plugin/qwenpaw-pet/settings",
        Component: () => null,
      },
    ];
    registry.settingsMenu = [
      {
        id: "qwenpaw-pet.settings",
        location: "primary.settings",
        label: "Pet settings",
        route: "qwenpaw-pet.settings",
      },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    // 非 legacy 菜单 id 也要能靠 /plugin/<id>/ 路径命中白名单
    expect(screen.getByRole("button", { name: "Pet settings" })).toBeVisible();
  });

  it("does not treat a similarly named plugin id as allow-listed", () => {
    registry.routes = [
      {
        id: "legacy:qwenpaw-pet2:plugin/qwenpaw-pet2/settings",
        path: "/plugin/qwenpaw-pet2/settings",
        Component: () => null,
      },
    ];
    registry.settingsMenu = [
      {
        id: "legacy:qwenpaw-pet2:plugin/qwenpaw-pet2/settings",
        location: "primary.settings",
        label: "Pet two",
        route: "legacy:qwenpaw-pet2:plugin/qwenpaw-pet2/settings",
      },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    expect(
      screen.queryByRole("button", { name: "Pet two" }),
    ).not.toBeInTheDocument();
  });

  // [ZzNo1|2026-11-09] 原因：扩展配置分组当时整组隐藏 概述：依赖该分组渲染的用例随分组 skip
  // [ZzNo1|2026-11-27] 更新：分组改为插件白名单（当前仅 qwenpaw-pet），示例插件仍不在白名单，保持 skip
  it.skip("preserves href-only plugin settings", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    registry.settingsMenu = [
      {
        id: "example.external-settings",
        location: "primary.settings",
        label: "External settings",
        href: "https://example.com/settings",
      },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });
    await userEvent.click(
      screen.getByRole("button", { name: "External settings" }),
    );

    expect(open).toHaveBeenCalledWith(
      "https://example.com/settings",
      "_blank",
      "noopener,noreferrer",
    );
  });

  // [ZzNo1|2026-11-07] 原因：用户裁决暂时隐藏「侧边栏」配置模块 概述：该用例依赖侧栏编辑态，随模块 skip，恢复模块时同步恢复
  it.skip("allows a plugin shortcut to be selected for the sidebar", async () => {
    registry.routes = [
      {
        id: "example.settings",
        path: "/example-settings",
        Component: () => null,
      },
    ];
    registry.settingsMenu = [
      {
        id: "example.settings.menu",
        location: "primary.settings",
        label: "Example extension",
        route: "example.settings",
      },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Remove Example extension" }),
    );
    expect(useSidebarStore.getState().hiddenPluginItemIds).not.toContain(
      "example.settings.menu",
    );
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(useSidebarStore.getState().hiddenPluginItemIds).toContain(
      "example.settings.menu",
    );
    expect(screen.getAllByText("Example extension").length).toBeGreaterThan(0);
  });

  // [ZzNo1|2026-11-07] 原因：用户裁决暂时隐藏「侧边栏」配置模块 概述：该用例依赖侧栏编辑态，随模块 skip，恢复模块时同步恢复
  it.skip("allows a global settings page to be added to the sidebar", async () => {
    registry.routes = [
      {
        id: "core.security",
        path: "/security",
        Component: () => null,
      },
    ];
    registry.settingsMenu = [
      {
        id: "core.security",
        location: "primary.settings",
        label: "Security",
        route: "core.security",
      },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    expect(
      screen.queryByRole("heading", { level: 3, name: "Global settings" }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { level: 3, name: "Global settings" }),
      ).toBeVisible(),
    );
    await userEvent.click(screen.getByRole("button", { name: "Add Security" }));
    expect(useSidebarStore.getState().focusItemIds).not.toContain(
      "core.security",
    );
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(useSidebarStore.getState().focusItemIds).toContain("core.security");
  });

  // [ZzNo1|2026-10-27] 原因：设置侧栏重构 概述：桌面搜索深链随搜索框移除，原 finds nested settings 用例删除；移动端 Select 深链保持存量行为
  // [ZzNo1|2026-11-07] 原因：用户裁决暂时隐藏「侧边栏」配置模块 概述：该用例依赖侧栏编辑态，随模块 skip，恢复模块时同步恢复
  it.skip("controls built-in and plugin shortcuts independently by section", async () => {
    registry.routes = [
      { id: "core.security", path: "/security", Component: () => null },
      {
        id: "example.settings",
        path: "/example-settings",
        Component: () => null,
      },
    ];
    registry.settingsMenu = [
      {
        id: "core.security",
        location: "primary.settings",
        label: "Security",
        route: "core.security",
      },
      {
        id: "example.settings.menu",
        location: "primary.settings",
        label: "Example extension",
        route: "example.settings",
      },
    ];

    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });

    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("button", { name: "Add Security" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Remove Example extension" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(useSidebarStore.getState().focusItemIds).toContain("core.security");
    expect(useSidebarStore.getState().hiddenPluginItemIds).toContain(
      "example.settings.menu",
    );
  });
});
