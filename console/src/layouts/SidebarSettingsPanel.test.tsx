import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ThemeProvider } from "@/contexts/ThemeContext";
import { renderWithProviders } from "@/test/common_setup";

const mocks = vi.hoisted(() => ({
  openExternalLink: vi.fn(),
  updateLanguage: vi.fn(() => Promise.resolve()),
  fetchPointsBalance: vi.fn(() => Promise.resolve(3206.78)),
}));

vi.mock("../utils/openExternalLink", () => ({
  openExternalLink: mocks.openExternalLink,
}));

vi.mock("../api/modules/language", () => ({
  settingsApi: { updateLanguage: mocks.updateLanguage },
}));

// 积分卡挂载即请求网关：测试中统一 mock，避免真实网络与超时
vi.mock("@/cpd/api/pointsBalance", () => ({
  fetchPointsBalance: mocks.fetchPointsBalance,
}));

import SidebarSettingsPanel, {
  QUICK_SETTINGS_VISIBLE,
} from "./SidebarSettingsPanel";

function last<T>(items: T[]): T {
  return items[items.length - 1];
}

describe("SidebarSettingsPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.removeItem("qwenpaw_tool_display_mode");
    localStorage.removeItem("qwenpaw_assistant_message_display_mode");
    localStorage.removeItem("qwenpaw_show_thinking");
    localStorage.removeItem("qwenpaw_chat_wide_mode");
  });

  it("keeps Settings as an action and hides the temporarily disabled entries", async () => {
    const onClose = vi.fn();
    const onOpenSettings = vi.fn();
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          version="2.2.0b3"
          onClose={onClose}
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={onOpenSettings}
        />
      </ThemeProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onOpenSettings).toHaveBeenCalledOnce();

    // 2026-10-30 用户裁决：头像管理 / 功能演示 / GitHub / 关于 QwenPaw 暂时隐藏
    // （测试环境无 i18n 实例，未带 fallback 的 key 直接渲染原文）
    expect(
      screen.queryByRole("button", { name: /About QwenPaw/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("v2.2.0b3")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "sidebar.changeAvatar" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "header.featureDemos" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "header.github" }),
    ).not.toBeInTheDocument();
  });

  it.runIf(QUICK_SETTINGS_VISIBLE.about)(
    "opens the About page and shows the current version",
    async () => {
      renderWithProviders(
        <ThemeProvider>
          <SidebarSettingsPanel
            version="2.2.0b3"
            onOpenDesktopMode={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        </ThemeProvider>,
      );

      expect(screen.getByText("v2.2.0b3")).toBeVisible();
      await userEvent.click(
        screen.getByRole("button", { name: /About QwenPaw/ }),
      );
      expect(mocks.openExternalLink).toHaveBeenCalledWith(
        "https://qwenpaw.agentscope.io/",
      );
    },
  );

  it("积分卡：展开面板即拉取余额，点刷新再次拉取", async () => {
    mocks.fetchPointsBalance.mockClear();
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    expect(await screen.findByText("3,206.78")).toBeInTheDocument();
    expect(mocks.fetchPointsBalance).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "刷新" }));
    await waitFor(() => {
      expect(mocks.fetchPointsBalance).toHaveBeenCalledTimes(2);
    });
  });

  it("uses cascading appearance controls without dropdowns", async () => {
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          version="2.2.0b3"
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    const appearanceButton = screen.getByRole("button", {
      name: "Appearance",
    });
    expect(appearanceButton).toHaveAttribute("aria-haspopup", "menu");
    expect(appearanceButton).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(appearanceButton);
    expect(appearanceButton).toHaveClass("ant-popover-open");
    expect(appearanceButton).toHaveAttribute("aria-expanded", "true");
    const language = last(await screen.findAllByText("Language"));
    const appearance = within(language.closest(".ant-popover")!);
    expect(appearance.getByText("Language")).toBeInTheDocument();
    expect(appearance.getByText("Theme")).toBeInTheDocument();
    expect(appearance.queryByText("Message width")).not.toBeInTheDocument();
    // 2026-10-30 用户裁决：外观二级里的「桌面模式」暂时隐藏
    expect(appearance.queryByText("Desktop mode")).not.toBeInTheDocument();
    expect(document.querySelector(".ant-select")).not.toBeInTheDocument();
    expect(document.querySelector(".ant-segmented")).not.toBeInTheDocument();

    await userEvent.click(appearance.getByRole("button", { name: "Language" }));
    expect(appearanceButton).toHaveClass("ant-popover-open");
    const english = last(await screen.findAllByText("English"));
    const languages = within(english.closest(".ant-popover")!);
    expect(languages.getByText("简体中文")).toBeInTheDocument();
    // 2026-11-15 用户裁决：界面语言暂只提供中文 / 英文，其余语言不再出现在菜单里
    expect(languages.queryByText("Português (Brasil)")).not.toBeInTheDocument();
  });

  it("opens cascading controls on hover", async () => {
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    await userEvent.hover(screen.getByRole("button", { name: "Appearance" }));
    const language = last(
      await screen.findAllByRole("button", { name: "Language" }),
    );
    await userEvent.hover(language);

    const simplifiedChinese = last(await screen.findAllByText("简体中文"));
    expect(simplifiedChinese.closest(".ant-popover")).not.toHaveClass(
      "ant-popover-hidden",
    );
  });

  it.runIf(QUICK_SETTINGS_VISIBLE.desktopMode)(
    "opens desktop mode from appearance",
    async () => {
      const onClose = vi.fn();
      const onOpenDesktopMode = vi.fn();
      renderWithProviders(
        <ThemeProvider>
          <SidebarSettingsPanel
            onClose={onClose}
            onOpenDesktopMode={onOpenDesktopMode}
            onOpenSettings={vi.fn()}
          />
        </ThemeProvider>,
      );

      await userEvent.click(screen.getByRole("button", { name: "Appearance" }));
      await userEvent.click(
        last(await screen.findAllByRole("button", { name: "Desktop mode" })),
      );

      expect(onOpenDesktopMode).toHaveBeenCalledOnce();
      expect(onClose).toHaveBeenCalledOnce();
    },
  );

  it("exposes the four message display controls", async () => {
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Message display" }),
    );
    const thinking = last(
      await screen.findAllByRole("button", { name: "Show thinking" }),
    );
    const messageDisplay = within(thinking.closest(".ant-popover")!);

    expect(messageDisplay.getByText("Message width")).toBeInTheDocument();
    expect(messageDisplay.getByText("Tool display")).toBeInTheDocument();
    expect(
      messageDisplay.getByText("Assistant message collapse"),
    ).toBeInTheDocument();
  });

  it("persists message width changes from quick settings", async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          onClose={onClose}
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    await userEvent.hover(
      screen.getByRole("button", { name: "Message display" }),
    );
    const messageWidth = last(
      await screen.findAllByRole("button", { name: "Message width" }),
    );
    await userEvent.hover(messageWidth);
    await userEvent.click(last(await screen.findAllByText("Wide")));

    expect(localStorage.getItem("qwenpaw_chat_wide_mode")).toBe("true");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("shows the compact documentation links", () => {
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          version="2.2.0b3"
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    expect(screen.getByRole("button", { name: "Tutorial" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Changelog" })).toBeVisible();
    expect(screen.getByRole("button", { name: "FAQ" })).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Feature demos" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "GitHub" }),
    ).not.toBeInTheDocument();
  });

  it("shows account actions only when authentication is enabled", async () => {
    const onClose = vi.fn();
    const onOpenAccount = vi.fn();
    const onLogout = vi.fn();
    const { rerender } = renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          onClose={onClose}
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    expect(
      screen.queryByRole("button", { name: "Account" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Logout" }),
    ).not.toBeInTheDocument();

    rerender(
      <ThemeProvider>
        <SidebarSettingsPanel
          authEnabled
          onClose={onClose}
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
          onOpenAccount={onOpenAccount}
          onLogout={onLogout}
        />
      </ThemeProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Account" }));
    expect(onOpenAccount).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole("button", { name: "Logout" }));
    expect(onLogout).toHaveBeenCalledOnce();
  });
});
