// @vitest-environment jsdom
/**
 * 视图切换下拉测试（2026-10-30 用户裁决）：
 * - 下拉顶部带分组小标题「视图」（对齐参考图）
 * - 选项为「列表视图 / 目录视图」两档
 * - 点击「目录视图」回调 dir；当前视图不重复触发
 *
 * 测试环境无 i18n 实例，`t(key, fallback)` 走组件内 fallback，故断言英文 fallback 文案（zh 文案由 locale 提供）。
 */
import { describe, it, expect, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import ViewToggle from "./ViewToggle";
import { renderWithProviders } from "@/test/common_setup";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
  }),
}));

describe("ViewToggle 视图切换下拉", () => {
  it("下拉包含「视图」小标题与两个视图选项", async () => {
    renderWithProviders(<ViewToggle viewMode="list" onChange={vi.fn()} />);

    fireEvent.click(
      screen.getByRole("button", { name: "Switch session view" }),
    );

    // 分组小标题（antd group title）
    expect(await screen.findByText("View")).toBeTruthy();
    expect(screen.getByText("List view")).toBeTruthy();
    expect(screen.getByText("Directory view")).toBeTruthy();
    // 已移除旧文案「工作目录视图」
    expect(screen.queryByText("Working directory view")).toBeNull();
  });

  it("点击「目录视图」回调 dir；点击当前视图不重复回调", async () => {
    const onChange = vi.fn();
    renderWithProviders(<ViewToggle viewMode="list" onChange={onChange} />);

    fireEvent.click(
      screen.getByRole("button", { name: "Switch session view" }),
    );
    fireEvent.click(await screen.findByText("Directory view"));
    expect(onChange).toHaveBeenCalledWith("dir");

    fireEvent.click(
      screen.getByRole("button", { name: "Switch session view" }),
    );
    fireEvent.click(await screen.findByText("List view"));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
