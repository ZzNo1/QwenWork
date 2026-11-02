// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
} from "@/cpd/constants/sidebarTokens";
import { renderWithProviders } from "@/test/common_setup";

import SettingsSidebar, { type SettingsSidebarGroup } from "./index";

const STORAGE_KEY = "cpd.sidebar.width";

/* jsdom 未实现 pointer capture，拖拽用例需要桩（先例：ChatSidebar/index.test.tsx） */
Element.prototype.setPointerCapture = vi.fn();
Element.prototype.releasePointerCapture = vi.fn();

function makeGroups(): SettingsSidebarGroup[] {
  return [
    {
      key: "application",
      label: "应用设置",
      pages: [
        {
          key: "general",
          label: "通用",
          icon: <span data-testid="icon-general" />,
          isActive: true,
        },
        { key: "nav", label: "侧边栏", isActive: false },
      ],
    },
    {
      key: "agent-configuration",
      label: "智能体配置",
      pages: [{ key: "channels", label: "频道", isActive: false }],
    },
    {
      key: "extensions",
      label: "扩展",
      pages: [
        {
          key: "extension-pet",
          label: "Example extension",
          icon: <span data-testid="icon-ext" />,
          isActive: false,
        },
      ],
    },
  ];
}

describe("SettingsSidebar", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("渲染分组标题与页面项", () => {
    renderWithProviders(
      <SettingsSidebar
        groups={makeGroups()}
        onBack={vi.fn()}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "应用设置" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "智能体配置" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "扩展" })).toBeVisible();
    expect(screen.getByRole("button", { name: "通用" })).toBeVisible();
    expect(screen.getByRole("button", { name: "侧边栏" })).toBeVisible();
    expect(screen.getByRole("button", { name: "频道" })).toBeVisible();
  });

  it("插件扩展项与图标节点正常渲染", () => {
    renderWithProviders(
      <SettingsSidebar
        groups={makeGroups()}
        onBack={vi.fn()}
        onSelect={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Example extension" }),
    ).toBeVisible();
    expect(screen.getByTestId("icon-general")).toBeInTheDocument();
    expect(screen.getByTestId("icon-ext")).toBeInTheDocument();
  });

  it("选中项唯一且带 aria-current=page", () => {
    renderWithProviders(
      <SettingsSidebar
        groups={makeGroups()}
        onBack={vi.fn()}
        onSelect={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "通用" }).getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen.getByRole("button", { name: "频道" }).getAttribute("aria-current"),
    ).toBeNull();
    expect(document.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
  });

  it("点击页面项触发 onSelect 并回传 key", async () => {
    const onSelect = vi.fn();
    renderWithProviders(
      <SettingsSidebar
        groups={makeGroups()}
        onBack={vi.fn()}
        onSelect={onSelect}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "频道" }));
    expect(onSelect).toHaveBeenCalledWith("channels");
  });

  it("返回行触发 onBack", async () => {
    const onBack = vi.fn();
    renderWithProviders(
      <SettingsSidebar
        groups={makeGroups()}
        onBack={onBack}
        onSelect={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Back to app" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("智能体选择器插槽仅出现在 agent-configuration 分组内", () => {
    const { rerender } = renderWithProviders(
      <SettingsSidebar
        groups={makeGroups()}
        onBack={vi.fn()}
        onSelect={vi.fn()}
        agentSelectorSlot={<div data-testid="agent-slot" />}
      />,
    );

    const slot = screen.getByTestId("agent-slot");
    const section = slot.closest("section");
    expect(section).not.toBeNull();
    expect(section?.querySelector("h2")?.textContent).toBe("智能体配置");

    rerender(
      <SettingsSidebar
        groups={makeGroups()}
        onBack={vi.fn()}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.queryByTestId("agent-slot")).not.toBeInTheDocument();
  });

  it("拖拽调宽：钳制在 200-300 且松手后持久化", () => {
    renderWithProviders(
      <SettingsSidebar
        groups={makeGroups()}
        onBack={vi.fn()}
        onSelect={vi.fn()}
      />,
    );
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

  it("空分组不崩溃且仅保留返回行", () => {
    renderWithProviders(
      <SettingsSidebar groups={[]} onBack={vi.fn()} onSelect={vi.fn()} />,
    );

    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Back to app" })).toBeVisible();
  });
});
