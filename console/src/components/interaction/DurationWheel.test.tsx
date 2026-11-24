import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DurationWheel } from "./DurationWheel";

const preferences = vi.hoisted(() => ({ reduced: false }));
vi.mock("motion/react", () => ({
  useReducedMotion: () => preferences.reduced,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "scrollTo");
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => true);
});
afterEach(() => {
  vi.restoreAllMocks();
  preferences.reduced = false;
});

function settle(element: HTMLElement, row: number) {
  fireEvent.wheel(element, { deltaY: 72 });
  element.scrollTop = row * 72;
  fireEvent.scroll(element);
  act(() => element.dispatchEvent(new Event("scrollend")));
}

describe("DurationWheel", () => {
  it("initializes without saving and animates external selections without emitting edits", () => {
    const onChange = vi.fn();
    const view = render(<DurationWheel value={300} onChange={onChange} />);
    const hour = view.getAllByRole("spinbutton")[0];
    expect(hour.scrollTop).toBe(29 * 72);
    view.rerender(<DurationWheel value={720} onChange={onChange} />);
    expect(hour.scrollTo).toHaveBeenCalledWith({
      top: 36 * 72,
      behavior: "smooth",
    });
    act(() => hour.dispatchEvent(new Event("scrollend")));
    expect(onChange).not.toHaveBeenCalled();
    view.rerender(<DurationWheel value={180} onChange={onChange} />);
    expect(hour).toHaveAttribute("aria-valuenow", "3");
  });

  it("commits only the settled selection and wraps minutes without changing hours", () => {
    const onChange = vi.fn();
    const view = render(<DurationWheel value={359} onChange={onChange} />);
    const minute = view.getAllByRole("spinbutton")[1];
    fireEvent.wheel(minute, { deltaY: 72 });
    minute.scrollTop = 120 * 72;
    fireEvent.scroll(minute);
    expect(onChange).not.toHaveBeenCalled();
    act(() => minute.dispatchEvent(new Event("scrollend")));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(300);
    expect(minute.scrollTop).toBe(60 * 72);
    act(() => minute.dispatchEvent(new Event("scrollend")));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("commits a settled scroll even when scrollend never fires", async () => {
    // [ZzNo1|2026-11-23] 原因：桌面壳 WebView 可能不支持 scrollend，
    // 滚轮值会停留在视觉层不回写表单。概述：验证 scroll 防抖兜底提交。
    const onChange = vi.fn();
    const view = render(<DurationWheel value={300} onChange={onChange} />);
    const hour = view.getAllByRole("spinbutton")[0];
    fireEvent.wheel(hour, { deltaY: 72 });
    hour.scrollTop = 31 * 72;
    fireEvent.scroll(hour);
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 160));
    });
    expect(onChange).toHaveBeenCalledExactlyOnceWith(420);
    expect(hour.scrollTop).toBe((24 + 7) * 72);
  });

  it("re-aligns to the current value once the wheel regains layout", () => {
    // [ZzNo1|2026-11-23] 原因：弹窗挂载时滚轮无布局，初始 scrollTo 会失效，
    // 视觉停在 00:xx。概述：验证重新获得布局后按当前值回正滚动位置。
    const fires: Array<() => void> = [];
    const Original = global.ResizeObserver;
    global.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        fires.push(() => callback([], this as unknown as ResizeObserver));
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    } as unknown as typeof ResizeObserver;

    try {
      const onChange = vi.fn();
      const view = render(<DurationWheel value={195} onChange={onChange} />);
      const hour = view.getAllByRole("spinbutton")[0];
      // 模拟隐藏期间滚动位置被浏览器重置
      hour.scrollTop = 0;
      Object.defineProperty(hour, "offsetHeight", {
        configurable: true,
        value: 162,
      });
      act(() => fires.forEach((fire) => fire()));
      expect(hour.scrollTop).toBe((24 + 3) * 72);
      expect(onChange).not.toHaveBeenCalled();
    } finally {
      global.ResizeObserver = Original;
    }
  });

  it("allows user scrolling to interrupt an external selection", () => {
    const onChange = vi.fn();
    const view = render(<DurationWheel value={300} onChange={onChange} />);
    view.rerender(<DurationWheel value={720} onChange={onChange} />);
    settle(view.getAllByRole("spinbutton")[0], 31);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(420);
  });

  it("supports keyboard wrap, long intervals, and disabled values", () => {
    const onChange = vi.fn();
    const view = render(<DurationWheel value={0} onChange={onChange} />);
    fireEvent.keyDown(view.getAllByRole("spinbutton")[0], { key: "ArrowUp" });
    expect(onChange).toHaveBeenLastCalledWith(1380);
    view.rerender(
      <DurationWheel value={2880} maxHours={48} onChange={onChange} />,
    );
    const hour = view.getAllByRole("spinbutton")[0];
    expect(hour).toHaveAttribute("aria-valuenow", "48");
    fireEvent.keyDown(hour, { key: "ArrowDown" });
    expect(onChange).toHaveBeenLastCalledWith(0);
    view.rerender(<DurationWheel value={2880} maxHours={48} disabled />);
    expect(view.queryAllByRole("spinbutton")).toHaveLength(0);
    expect(view.getByText("48")).toBeVisible();
  });

  it("tracks a held mouse drag, saves on release, and suppresses the trailing click", () => {
    const onChange = vi.fn();
    const view = render(<DurationWheel value={300} onChange={onChange} />);
    const hour = view.getAllByRole("spinbutton")[0];
    fireEvent.pointerDown(hour, {
      pointerType: "mouse",
      pointerId: 1,
      button: 0,
      clientY: 150,
    });
    fireEvent.pointerMove(hour, { pointerId: 1, clientY: 78 });
    expect(hour.scrollTop).toBe(30 * 72);
    act(() => hour.dispatchEvent(new Event("scrollend")));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(hour, { pointerId: 1, clientY: 78 });
    expect(onChange).toHaveBeenCalledExactlyOnceWith(360);
    fireEvent.click(hour.querySelector('[data-value="7"]')!);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("wraps a mouse drag across the minute boundary and cancels without saving", () => {
    const onChange = vi.fn();
    const view = render(<DurationWheel value={359} onChange={onChange} />);
    const minute = view.getAllByRole("spinbutton")[1];
    fireEvent.pointerDown(minute, {
      pointerType: "mouse",
      pointerId: 1,
      button: 0,
      clientY: 150,
    });
    fireEvent.pointerMove(minute, { pointerId: 1, clientY: 78 });
    expect(minute.scrollTop).toBe(60 * 72);
    fireEvent.pointerUp(minute, { pointerId: 1, clientY: 78 });
    expect(onChange).toHaveBeenCalledExactlyOnceWith(300);
    onChange.mockClear();
    fireEvent.pointerDown(minute, {
      pointerType: "mouse",
      pointerId: 2,
      button: 0,
      clientY: 150,
    });
    fireEvent.pointerMove(minute, { pointerId: 2, clientY: 110 });
    fireEvent.pointerCancel(minute, { pointerId: 2 });
    act(() => minute.dispatchEvent(new Event("scrollend")));
    expect(onChange).not.toHaveBeenCalled();
    expect(minute.scrollTop).toBe(119 * 72);
  });

  it("snaps a partial drag before emitting its value", () => {
    const onChange = vi.fn();
    const view = render(<DurationWheel value={300} onChange={onChange} />);
    const hour = view.getAllByRole("spinbutton")[0];
    fireEvent.pointerDown(hour, {
      pointerType: "mouse",
      pointerId: 1,
      button: 0,
      clientY: 150,
    });
    fireEvent.pointerMove(hour, { pointerId: 1, clientY: 105 });
    fireEvent.pointerUp(hour, { pointerId: 1, clientY: 105 });
    expect(onChange).not.toHaveBeenCalled();
    expect(hour.scrollTo).toHaveBeenLastCalledWith({
      top: 30 * 72,
      behavior: "smooth",
    });
    act(() => hour.dispatchEvent(new Event("scrollend")));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(360);
  });

  it("keeps mouse clicks and native touch scrolling available", () => {
    const onChange = vi.fn();
    const view = render(<DurationWheel value={300} onChange={onChange} />);
    const hour = view.getAllByRole("spinbutton")[0];
    const option = hour.querySelector('[data-value="6"]')!;
    fireEvent.pointerDown(option, {
      pointerType: "mouse",
      pointerId: 1,
      button: 0,
      clientY: 150,
    });
    fireEvent.pointerUp(hour, { pointerId: 1, clientY: 150 });
    fireEvent.click(option);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(360);
    onChange.mockClear();
    vi.mocked(hour.setPointerCapture).mockClear();
    fireEvent.pointerDown(hour, {
      pointerType: "touch",
      pointerId: 2,
      clientY: 150,
    });
    expect(hour).not.toHaveAttribute("data-dragging");
    expect(hour.setPointerCapture).not.toHaveBeenCalled();
    hour.scrollTop = 31 * 72;
    fireEvent.pointerUp(hour, { pointerId: 2, clientY: 6 });
    act(() => hour.dispatchEvent(new Event("scrollend")));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(420);
  });

  it("uses instant external scrolling with reduced motion", () => {
    preferences.reduced = true;
    const view = render(<DurationWheel value={300} />);
    view.rerender(<DurationWheel value={720} />);
    expect(
      view.getAllByRole("spinbutton")[0].scrollTo,
    ).toHaveBeenLastCalledWith({ top: 36 * 72, behavior: "instant" });
  });
});
