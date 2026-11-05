// @vitest-environment jsdom
/**
 * useTitleMarquee 测试：溢出判定与恒定速度时长计算。
 * jsdom 无真实布局：Range 量宽与 clientWidth 均以可控 mock 提供，
 * ResizeObserver 用最小空实现（与 ChatSessionList 测试同款）。
 */
import { beforeEach, describe, expect, it } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { useTitleMarquee } from "./useTitleMarquee";

/** 可控的文本宽度（Range 量宽返回值） */
let textWidth = 300;
/** 可用宽度（title.clientWidth 返回值）：可变，用于模拟悬浮让位压缩 */
let availableWidth = 120;
/** 捕获 ResizeObserver 回调，手动触发一次「宽度变化」 */
let triggerResize: (() => void) | null = null;

function Harness({ name }: { name: string }) {
  const { titleRef, trackRef, textRef, overflow, durationMs } =
    useTitleMarquee(name);
  return (
    <div>
      <span ref={titleRef} data-testid="title">
        <span ref={trackRef} data-marquee={overflow ? "on" : undefined}>
          <span ref={textRef}>{name}</span>
          {overflow && <span aria-hidden="true">{name}</span>}
        </span>
      </span>
      <output data-testid="state">
        {overflow ? `on:${durationMs}` : "off"}
      </output>
    </div>
  );
}

beforeEach(() => {
  textWidth = 300;
  availableWidth = 120;
  triggerResize = null;
  class MockResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      triggerResize = () => callback([], this as unknown as ResizeObserver);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver =
    MockResizeObserver as unknown as typeof ResizeObserver;
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => availableWidth,
  });
  Object.defineProperty(Range.prototype, "getBoundingClientRect", {
    configurable: true,
    value: () =>
      ({
        width: textWidth,
        height: 16,
        top: 0,
        left: 0,
        right: textWidth,
        bottom: 16,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect,
  });
});

describe("useTitleMarquee", () => {
  it("溢出时启用滚动：两份副本 + 按恒定速度 40px/s 计算时长", () => {
    render(<Harness name="一个很长很长的会话标题用于触发滚动展示" />);
    // (300 + 24) / 40 * 1000 = 8100ms
    expect(screen.getByTestId("state").textContent).toBe("on:8100");
    expect(document.querySelector('[data-marquee="on"]')).not.toBeNull();
  });

  it("未溢出时关闭滚动且不渲染第二份副本", () => {
    textWidth = 60;
    render(<Harness name="短标题" />);
    expect(screen.getByTestId("state").textContent).toBe("off");
    expect(document.querySelector('[data-marquee="on"]')).toBeNull();
  });

  it("悬浮压缩后重新测量：静止态放得下、压缩后放不下也启用滚动", async () => {
    // 静止态：文本 200 ≤ 可用 240 → 不滚动；鼠标移入行尾槽位展开后压缩到 180
    textWidth = 200;
    availableWidth = 240;
    render(<Harness name="刚好放得下但悬浮会被挤压的标题" />);
    expect(screen.getByTestId("state").textContent).toBe("off");

    availableWidth = 180;
    act(() => triggerResize?.());

    // 回调经 rAF 合并，异步生效
    await waitFor(() => {
      expect(screen.getByTestId("state").textContent).not.toBe("off");
    });
    // (200 + 24) / 40 * 1000 = 5600ms
    expect(screen.getByTestId("state").textContent).toBe("on:5600");
  });

  it("双阈值迟滞（2026-11-05）：阈值附近的宽度波动不翻转溢出态", async () => {
    // 初始溢出：文本 300 > 可用 120 + 1
    textWidth = 300;
    availableWidth = 120;
    render(<Harness name="阈值抖动防护用例" />);
    expect(screen.getByTestId("state").textContent).toBe("on:8100");

    // 宽度恢复到 302：300 < 302（放得下）但未超出退出余量（300 > 302 - 4）
    // → 迟滞保持溢出，不翻转为 off（避免副本反复挂卸）
    availableWidth = 302;
    act(() => triggerResize?.());
    await waitFor(() => {
      expect(screen.getByTestId("state").textContent).toBe("on:8100");
    });

    // 宽度恢复到 305：300 ≤ 305 - 4，余量充分 → 退出溢出
    availableWidth = 305;
    act(() => triggerResize?.());
    await waitFor(() => {
      expect(screen.getByTestId("state").textContent).toBe("off");
    });

    // 反向：从 off 进入需超出 1px——300 > 301 不成立（等于 301 不算）
    availableWidth = 299;
    act(() => triggerResize?.());
    await waitFor(() => {
      expect(screen.getByTestId("state").textContent).toBe("off");
    });

    // 300 > 298 + 1 = 299 成立 → 进入溢出
    availableWidth = 298;
    act(() => triggerResize?.());
    await waitFor(() => {
      expect(screen.getByTestId("state").textContent).toBe("on:8100");
    });
  });
});
