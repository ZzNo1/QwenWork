// @vitest-environment jsdom
/**
 * SidebarFoot 快捷动作组测试（用户裁决 2026-10-28 / 2026-10-29）：
 * - 收件箱入口从导航迁入底栏通知钮：无未读 Bell / 有未读或待审批 BellDot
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

    fireEvent.click(bell);
    expect(mocks.navigate).toHaveBeenCalledWith("/inbox");
  });

  it("有未读 / 待审批：BellDot 图标并跳转 approvals tab", () => {
    renderWithProviders(
      <SidebarFoot {...baseProps} unreadCount={2} hasPendingApprovals />,
    );

    const bell = screen.getByRole("button", { name: "Notifications" });
    expect(bell.querySelector(".lucide-bell-dot")).toBeTruthy();

    fireEvent.click(bell);
    expect(mocks.navigate).toHaveBeenCalledWith("/inbox?tab=approvals");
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

  it("底栏不再包含折叠钮（折叠入口已统一迁至 TopBar）", () => {
    renderWithProviders(<SidebarFoot {...baseProps} />);

    expect(
      screen.queryByRole("button", { name: /Collapse sidebar/ }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: /Expand sidebar/ })).toBeNull();
  });
});
