// @vitest-environment jsdom
/**
 * 分区标题行测试（用户裁决 2026-11-02）：
 * - 标题 + 统计数沿用规范结构，折叠箭头位于标题文字之后；
 * - 标题区整体为按钮，点文字或箭头均可切换，aria-expanded 同步；
 * - 不可折叠分区（搜索结果）不渲染折叠按钮；
 * - 折叠态下视图切换钮仍可见。
 */
import { describe, it, expect, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import SectionHeader from "./SectionHeader";
import { renderWithProviders } from "@/test/common_setup";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
  }),
}));

describe("SectionHeader 分区折叠", () => {
  it("渲染标题与统计数，展开态 aria-expanded=true", () => {
    renderWithProviders(
      <SectionHeader
        label="Sessions"
        count={3}
        collapsed={false}
        onToggle={vi.fn()}
        showViewToggle={false}
        viewMode="list"
        onViewModeChange={vi.fn()}
      />,
    );

    const toggle = screen.getByRole("button", { name: "Sessions(3)" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByTestId("session-group-head").textContent).toContain(
      "Sessions(3)",
    );
  });

  it("收起态 aria-expanded=false，点击标题区再次切换", () => {
    const onToggle = vi.fn();
    renderWithProviders(
      <SectionHeader
        label="Sessions"
        count={3}
        collapsed
        onToggle={onToggle}
        showViewToggle={false}
        viewMode="list"
        onViewModeChange={vi.fn()}
      />,
    );

    const toggle = screen.getByRole("button", { name: "Sessions(3)" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("不传折叠回调时渲染静态标题（搜索结果等临时分区）", () => {
    renderWithProviders(
      <SectionHeader
        label="Search results"
        count={2}
        showViewToggle={false}
        viewMode="list"
        onViewModeChange={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByTestId("session-group-head").textContent).toContain(
      "Search results(2)",
    );
  });

  it("折叠态下视图切换钮仍可见", () => {
    renderWithProviders(
      <SectionHeader
        label="Working directories"
        count={4}
        collapsed
        onToggle={vi.fn()}
        showViewToggle
        viewMode="dir"
        onViewModeChange={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Switch session view" }),
    ).toBeTruthy();
  });

  it("搜索钮（2026-11-05）：位于视图切换钮前方，点击触发 onSearch", () => {
    const onSearch = vi.fn();
    renderWithProviders(
      <SectionHeader
        label="Sessions"
        count={3}
        collapsed={false}
        onToggle={vi.fn()}
        showViewToggle
        viewMode="list"
        onViewModeChange={vi.fn()}
        onSearch={onSearch}
      />,
    );

    // DOM 顺序：折叠标题区 → 搜索 → 视图切换（搜索钮在视图切换钮前方）
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(3);
    expect(buttons[1].getAttribute("aria-label")).toBe("Search sessions");
    expect(buttons[2].getAttribute("aria-label")).toBe("Switch session view");

    fireEvent.click(screen.getByRole("button", { name: "Search sessions" }));
    expect(onSearch).toHaveBeenCalledTimes(1);
  });

  it("不传 onSearch 时不渲染搜索钮（非视图分区 / 搜索结果分区）", () => {
    renderWithProviders(
      <SectionHeader
        label="Pinned"
        count={1}
        collapsed={false}
        onToggle={vi.fn()}
        showViewToggle={false}
        viewMode="list"
        onViewModeChange={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Search sessions" }),
    ).toBeNull();
  });

  it("一键展开/收起（2026-11-05）：位于搜索钮前方，图标与语义随展开态切换", () => {
    const onToggleAllProjects = vi.fn();
    const { rerender } = renderWithProviders(
      <SectionHeader
        label="Working directories"
        count={2}
        collapsed={false}
        onToggle={vi.fn()}
        showViewToggle
        viewMode="dir"
        onViewModeChange={vi.fn()}
        onSearch={vi.fn()}
        onToggleAllProjects={onToggleAllProjects}
        allProjectsExpanded
      />,
    );

    // DOM 顺序：折叠标题区 → 一键展开/收起 → 搜索 → 视图切换
    let buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(4);
    expect(buttons[1].getAttribute("aria-label")).toBe("Collapse all projects");
    expect(buttons[2].getAttribute("aria-label")).toBe("Search sessions");

    // 全部展开态 → Minimize2（收起动作）
    expect(buttons[1].querySelector(".lucide-minimize-2")).toBeTruthy();
    fireEvent.click(buttons[1]);
    expect(onToggleAllProjects).toHaveBeenCalledTimes(1);

    // 存在折叠组 → Maximize2（展开动作）
    rerender(
      <SectionHeader
        label="Working directories"
        count={2}
        collapsed={false}
        onToggle={vi.fn()}
        showViewToggle
        viewMode="dir"
        onViewModeChange={vi.fn()}
        onSearch={vi.fn()}
        onToggleAllProjects={onToggleAllProjects}
        allProjectsExpanded={false}
      />,
    );
    buttons = screen.getAllByRole("button");
    expect(buttons[1].getAttribute("aria-label")).toBe("Expand all projects");
    expect(buttons[1].querySelector(".lucide-maximize-2")).toBeTruthy();
  });
});
