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

  it("窗口三键点击走占位 console.log（v1 无具体功能）", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    renderWithProviders(<TopBar />);
    fireEvent.click(screen.getByRole("button", { name: "os.minimize" }));
    fireEvent.click(screen.getByRole("button", { name: "os.zoom" }));
    fireEvent.click(screen.getByRole("button", { name: "common.close" }));
    expect(logSpy).toHaveBeenCalledTimes(3);
    logSpy.mockRestore();
  });
});
