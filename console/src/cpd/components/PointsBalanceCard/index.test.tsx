// @vitest-environment jsdom
/**
 * 积分余额卡测试（用户裁决 2026-10-30）：
 * - 挂载即拉取一次余额；成功显示千分位金额
 * - 请求失败兜底显示 0（不抛错、不留白）
 * - 点「刷新」再次拉取
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import PointsBalanceCard from "./index";

const mocks = vi.hoisted(() => ({ fetchPointsBalance: vi.fn() }));

vi.mock("@/cpd/api/pointsBalance", () => ({
  fetchPointsBalance: mocks.fetchPointsBalance,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
  }),
}));

describe("PointsBalanceCard", () => {
  beforeEach(() => {
    mocks.fetchPointsBalance.mockReset();
  });

  it("挂载即拉取余额并格式化为千分位", async () => {
    mocks.fetchPointsBalance.mockResolvedValue(3206.78);
    render(<PointsBalanceCard />);

    expect(await screen.findByText("3,206.78")).toBeTruthy();
    expect(mocks.fetchPointsBalance).toHaveBeenCalledTimes(1);
    // 标题图标与菜单项同规格（lucide sparkle）
    expect(document.querySelector(".lucide-sparkle")).toBeTruthy();
    // 跳转地址暂为空：数字渲染为不可跳转的链接占位（填充地址后自动生效）
    const value = screen.getByText("3,206.78");
    expect(value.getAttribute("href")).toBeNull();
    expect(value.getAttribute("aria-disabled")).toBe("true");
  });

  it("查询中展示骨架条，不出现占位符「—」", async () => {
    let resolveBalance: (value: number) => void = () => {};
    mocks.fetchPointsBalance.mockReturnValue(
      new Promise<number>((resolve) => {
        resolveBalance = resolve;
      }),
    );
    const { container } = render(<PointsBalanceCard />);

    expect(container.querySelector('[class*="pointsSkeleton"]')).toBeTruthy();
    expect(screen.queryByText("—")).toBeNull();

    resolveBalance(1200);
    expect(await screen.findByText("1,200")).toBeTruthy();
    expect(container.querySelector('[class*="pointsSkeleton"]')).toBeNull();
  });

  it("请求失败兜底显示 0", async () => {
    mocks.fetchPointsBalance.mockRejectedValue(new Error("network down"));
    render(<PointsBalanceCard />);

    expect(await screen.findByText("0")).toBeTruthy();
  });

  it("点刷新再拉取一次", async () => {
    mocks.fetchPointsBalance.mockResolvedValue(1200);
    render(<PointsBalanceCard />);
    expect(await screen.findByText("1,200")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "刷新" }));
    await waitFor(() => {
      expect(mocks.fetchPointsBalance).toHaveBeenCalledTimes(2);
    });
  });
});
