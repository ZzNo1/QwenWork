// @vitest-environment jsdom
/**
 * TopBar 测试（2026-11-05 修订）：
 * 左区改为常驻品牌信息（Logo / 系统名称 / 版本号）——用户裁决把收起与搜索
 * 入口迁入聊天侧栏，顶栏不再承载操作按钮，也不再区分设置页；
 * 右区窗口三键常驻与占位点击行为不变。
 */
import { describe, it, expect, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import TopBar from "./index";
import { renderWithProviders } from "@/test/common_setup";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
  }),
}));

vi.mock("@/api", () => ({
  default: {
    getVersion: vi.fn().mockResolvedValue({ version: "1.0.0" }),
  },
}));

describe("TopBar", () => {
  it("左区渲染品牌信息：Logo + 系统名称 + 版本号", async () => {
    renderWithProviders(<TopBar />);

    expect(screen.getByTestId("topbar-logo")).toBeTruthy();
    expect(screen.getByTestId("topbar-name")).toBeTruthy();
    // 系统名称图片的可访问名（品牌名，不译）
    expect(screen.getByAltText("ClawPartner")).toBeTruthy();
    // 版本号异步拉取后渲染（v2 前缀沿用旧侧栏品牌区样式）
    await waitFor(() => {
      expect(screen.getByText("v1.0.0")).toBeTruthy();
    });
  });

  it("不再渲染收起 / 搜索按钮（入口已迁入聊天侧栏）", () => {
    renderWithProviders(<TopBar />);

    expect(
      screen.queryByRole("button", { name: "Collapse sidebar" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Search sessions" }),
    ).toBeNull();
  });

  it("侧栏折叠态：顶栏切换 isSidebarCollapsed 类（品牌区左内边距 13→11px）", () => {
    renderWithProviders(<TopBar />);
    const bar = screen.getByTestId("topbar");
    expect(bar.className).not.toContain("isSidebarCollapsed");

    localStorage.setItem("qwenpaw_sidebar_collapsed", "true");
    act(() => {
      window.dispatchEvent(
        new CustomEvent("qwenpaw:sidebar-collapsed-changed"),
      );
    });
    expect(bar.className).toContain("isSidebarCollapsed");

    localStorage.removeItem("qwenpaw_sidebar_collapsed");
    act(() => {
      window.dispatchEvent(
        new CustomEvent("qwenpaw:sidebar-collapsed-changed"),
      );
    });
    expect(bar.className).not.toContain("isSidebarCollapsed");
  });

  it("窗口三键无条件渲染且带 a11y 标签", () => {
    renderWithProviders(<TopBar />);
    expect(screen.getByRole("button", { name: "os.minimize" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "os.zoom" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "common.close" })).toBeTruthy();
    expect(
      screen.getByRole("group", { name: "cpd.topbar.window" }),
    ).toBeTruthy();
  });

  it("无桌面桥时窗口三键降级为占位 console.log（Web / Tauri 环境）", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    renderWithProviders(<TopBar />);
    fireEvent.click(screen.getByRole("button", { name: "os.minimize" }));
    fireEvent.click(screen.getByRole("button", { name: "os.zoom" }));
    fireEvent.click(screen.getByRole("button", { name: "common.close" }));
    expect(logSpy).toHaveBeenCalledTimes(3);
    logSpy.mockRestore();
  });

  it("存在 Electron 桥时窗口三键调用桥方法且不再打日志（2026-11-09）", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const desktop = {
      selectDirectory: vi.fn(),
      minimizeWindow: vi.fn(),
      toggleMaximizeWindow: vi.fn(),
      closeWindow: vi.fn(),
    };
    window.qwenpawDesktop = desktop;

    renderWithProviders(<TopBar />);
    fireEvent.click(screen.getByRole("button", { name: "os.minimize" }));
    fireEvent.click(screen.getByRole("button", { name: "os.zoom" }));
    fireEvent.click(screen.getByRole("button", { name: "common.close" }));

    expect(desktop.minimizeWindow).toHaveBeenCalledTimes(1);
    expect(desktop.toggleMaximizeWindow).toHaveBeenCalledTimes(1);
    expect(desktop.closeWindow).toHaveBeenCalledTimes(1);
    expect(logSpy).not.toHaveBeenCalled();

    delete window.qwenpawDesktop;
    logSpy.mockRestore();
  });

  it("webview 手动拖拽：按下/抬起/双击生效，三键区不启动拖拽（2026-11-10）", () => {
    const desktop = {
      selectDirectory: vi.fn(),
      minimizeWindow: vi.fn(),
      toggleMaximizeWindow: vi.fn(),
      closeWindow: vi.fn(),
      startWindowDrag: vi.fn(),
      endWindowDrag: vi.fn(),
    };
    window.qwenpawDesktop = desktop;

    renderWithProviders(<TopBar />);
    const bar = screen.getByTestId("topbar");
    // 手动拖拽模式显式退出 CSS 拖拽区（避免 guest 吞事件）
    expect(bar.getAttribute("data-manual-drag")).toBe("true");

    // 顶栏空白/品牌区按下 → 带上屏幕坐标启动手动拖拽
    fireEvent.mouseDown(bar, { button: 0, screenX: 120, screenY: 40 });
    expect(desktop.startWindowDrag).toHaveBeenCalledWith(120, 40);

    // 鼠标抬起（window 监听）→ 结束拖拽
    fireEvent.mouseUp(document.body);
    expect(desktop.endWindowDrag).toHaveBeenCalledTimes(1);

    // 双击 → 手动模式下自行切换最大化（原生模式由 Electron 处理，不触发该分支）
    fireEvent.doubleClick(bar);
    expect(desktop.toggleMaximizeWindow).toHaveBeenCalledTimes(1);

    // 三键区带 data-no-drag：按下不启动拖拽
    desktop.startWindowDrag.mockClear();
    fireEvent.mouseDown(screen.getByRole("button", { name: "os.minimize" }), {
      button: 0,
      screenX: 320,
      screenY: 40,
    });
    expect(desktop.startWindowDrag).not.toHaveBeenCalled();

    delete window.qwenpawDesktop;
  });
});
