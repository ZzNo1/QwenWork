// @vitest-environment jsdom
/**
 * 桌面壳窗口控制桥（2026-11-09）：有桥调用、无桥降级、桥抛错降级。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  closeWindow,
  minimizeWindow,
  toggleMaximizeWindow,
} from "./desktopWindowControls";

describe("desktopWindowControls", () => {
  afterEach(() => {
    delete window.qwenpawDesktop;
    vi.restoreAllMocks();
  });

  it("无桥（Web / Tauri）：降级为占位日志", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    minimizeWindow();
    toggleMaximizeWindow();
    closeWindow();

    expect(logSpy).toHaveBeenCalledTimes(3);
  });

  it("有桥（Electron）：调用对应方法且不打日志", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const desktop = {
      selectDirectory: vi.fn(),
      minimizeWindow: vi.fn(),
      toggleMaximizeWindow: vi.fn(),
      closeWindow: vi.fn(),
    };
    window.qwenpawDesktop = desktop;

    minimizeWindow();
    toggleMaximizeWindow();
    closeWindow();

    expect(desktop.minimizeWindow).toHaveBeenCalledTimes(1);
    expect(desktop.toggleMaximizeWindow).toHaveBeenCalledTimes(1);
    expect(desktop.closeWindow).toHaveBeenCalledTimes(1);
    expect(logSpy).not.toHaveBeenCalled();
  });

  it("桥方法抛错：记 warning 并回落到占位日志，不冒泡到 UI", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    window.qwenpawDesktop = {
      selectDirectory: vi.fn(),
      minimizeWindow: () => {
        throw new Error("window destroyed");
      },
    };

    expect(() => minimizeWindow()).not.toThrow();
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledTimes(1);
  });
});
