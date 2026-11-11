// @vitest-environment jsdom
/**
 * SidebarFoot 快捷动作组测试（用户裁决 2026-10-28 / 2026-10-29）：
 * - 收件箱入口从导航迁入底栏通知钮：图标固定 Bell，未读 / 待审批仅叠加红点（2026-11-11）
 * - 通知点击跳转收件箱页（待审批时直达 approvals tab，与原导航行为一致）
 * - 设置钮快捷进入设置页（携带 returnTo state）
 * - 折叠钮已于 2026-10-29 上移至顶行，底栏不再包含（见 index.test 折叠用例）
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import SidebarFoot from "./SidebarFoot";
import { renderWithProviders } from "@/test/common_setup";

const mocks = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
  }),
}));

// 保留真实 Router 能力（renderWithProviders 提供 MemoryRouter），仅替换 navigate
vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock("@/layouts/SidebarSettingsPanel", () => ({ default: () => null }));
vi.mock("@/api/config", () => ({ clearAuthToken: vi.fn() }));

const baseProps = {
  hubMode: false,
  authEnabled: false,
  authUsername: "",
  hubUsername: "",
  localAvatar: "avatar.png",
  unreadCount: 0,
  hasPendingApprovals: false,
  collapsed: false,
  onToggleCollapsed: vi.fn(),
};

describe("SidebarFoot 快捷动作组", () => {
  beforeEach(() => {
    mocks.navigate.mockClear();
  });

  it("无未读：Bell 图标，点击跳转收件箱", () => {
    renderWithProviders(<SidebarFoot {...baseProps} />);

    const bell = screen.getByRole("button", { name: "Notifications" });
    // lucide 图标类名 kebab-case：Bell → .lucide-bell
    expect(bell.querySelector(".lucide-bell")).toBeTruthy();
    expect(bell.querySelector(".lucide-bell-dot")).toBeNull();
    // 无未读不渲染通知红点（2026-11-05 补强的视觉通知样式）
    expect(screen.queryByTestId("notify-dot")).toBeNull();

    fireEvent.click(bell);
    expect(mocks.navigate).toHaveBeenCalledWith("/inbox");
  });

  it("有未读 / 待审批：图标仍为 Bell，仅叠加通知红点，并跳转 approvals tab", () => {
    renderWithProviders(
      <SidebarFoot {...baseProps} unreadCount={2} hasPendingApprovals />,
    );

    const bell = screen.getByRole("button", { name: "Notifications" });
    // 2026-11-11 用户裁决：不再切换 BellDot，仅靠红点表达状态
    expect(bell.querySelector(".lucide-bell")).toBeTruthy();
    expect(bell.querySelector(".lucide-bell-dot")).toBeNull();
    expect(screen.getByTestId("notify-dot")).toBeTruthy();
    expect(bell.contains(screen.getByTestId("notify-dot"))).toBe(true);

    fireEvent.click(bell);
    expect(mocks.navigate).toHaveBeenCalledWith("/inbox?tab=approvals");
  });

  it("仅待审批（未读数为 0）同样显示通知红点", () => {
    renderWithProviders(<SidebarFoot {...baseProps} hasPendingApprovals />);

    expect(screen.getByTestId("notify-dot")).toBeTruthy();
  });

  it("设置钮：快捷进入设置页并携带 returnTo", () => {
    renderWithProviders(<SidebarFoot {...baseProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
    expect(mocks.navigate).toHaveBeenCalledWith(
      "/settings/general",
      expect.objectContaining({
        state: expect.objectContaining({
          settingsReturnTo: expect.stringContaining("/chat"),
        }),
      }),
    );
  });

  it("收起/展开钮（2026-11-05 从 TopBar 迁入）：展开态为收起 label，点击回调", () => {
    const onToggleCollapsed = vi.fn();
    renderWithProviders(
      <SidebarFoot {...baseProps} onToggleCollapsed={onToggleCollapsed} />,
    );

    const collapse = screen.getByRole("button", { name: "Collapse sidebar" });
    // 图标固定 panel-left，不随折叠态切换（用户裁决 2026-11-05）
    expect(collapse.querySelector(".lucide-panel-left")).toBeTruthy();
    fireEvent.click(collapse);
    expect(onToggleCollapsed).toHaveBeenCalledTimes(1);
  });

  it("折叠态：展示展开钮（唯一展开入口）并切换 label，图标仍为 panel-left", () => {
    renderWithProviders(<SidebarFoot {...baseProps} collapsed />);

    const expand = screen.getByRole("button", { name: "Expand sidebar" });
    expect(expand.querySelector(".lucide-panel-left")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Collapse sidebar" }),
    ).toBeNull();
  });

  it("快捷动作组顺序：通知 → 设置 → 收起", () => {
    renderWithProviders(<SidebarFoot {...baseProps} />);

    const actions = screen
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.title)
      .filter((label) =>
        ["Notifications", "Open settings", "Collapse sidebar"].includes(
          label ?? "",
        ),
      );
    expect(actions).toEqual([
      "Notifications",
      "Open settings",
      "Collapse sidebar",
    ]);
  });
});
