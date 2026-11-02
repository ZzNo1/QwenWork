// @vitest-environment jsdom
/**
 * TopBar 行为测试（PLAN 决策 12 / 13）：
 * 左区两功能按钮 a11y 契约、收起联动（偏好写入 + 事件派发 + label 切换）、
 * 设置页禁用态、搜索按钮唤起浮层、窗口三键常驻与 console.log 占位点击。
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import TopBar from "./index";
import { renderWithProviders } from "@/test/common_setup";

const COLLAPSED_EVENT = "qwenpaw:sidebar-collapsed-changed";
const STORAGE_KEY = "qwenpaw_sidebar_collapsed";

const mocks = vi.hoisted(() => ({
  getSessionList: vi.fn().mockResolvedValue([]),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: unknown) => {
      if (typeof options === "string") return options;
      if (options && typeof options === "object" && "defaultValue" in options) {
        const opts = options as { defaultValue?: string; count?: number };
        return (opts.defaultValue ?? key).replace(
          "{{count}}",
          String(opts.count ?? ""),
        );
      }
      return key;
    },
    i18n: {
      get language() {
        return "zh";
      },
      get resolvedLanguage() {
        return "zh";
      },
    },
  }),
}));

vi.mock("@/pages/Chat/sessionApi", () => ({
  default: {
    getSessionList: mocks.getSessionList,
    getEffectiveSessionId: (id: string) => id,
  },
}));

vi.mock("@/stores/sessionListStore", () => ({
  useSessionListStore: (selector: (state: { sessions: [] }) => unknown) =>
    selector({ sessions: [] }),
  syncSessionsGlobal: vi.fn(),
}));

describe("TopBar", () => {
  beforeEach(() => {
    mocks.getSessionList.mockClear();
    localStorage.removeItem(STORAGE_KEY);
  });

  it("左区渲染收起侧边栏与会话搜索两个功能按钮（带 a11y 标签）", () => {
    renderWithProviders(<TopBar />);
    expect(
      screen.getByRole("button", { name: "Collapse sidebar" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Search sessions" }),
    ).toBeTruthy();
  });

  it("点击收起按钮写入偏好、派发联动事件并切换为展开 label", () => {
    const listener = vi.fn();
    window.addEventListener(COLLAPSED_EVENT, listener);
    renderWithProviders(<TopBar />);

    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));

    expect(localStorage.getItem(STORAGE_KEY)).toBe("true");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(
      screen.getByRole("button", { name: "Collapse sidebar" }),
    ).toBeTruthy();

    window.removeEventListener(COLLAPSED_EVENT, listener);
  });

  it("设置页（actionsDisabled）时两个入口均禁用", () => {
    renderWithProviders(<TopBar actionsDisabled />);
    const collapse = screen.getByRole("button", {
      name: "Collapse sidebar",
    }) as HTMLButtonElement;
    const search = screen.getByRole("button", {
      name: "Search sessions",
    }) as HTMLButtonElement;
    expect(collapse.disabled).toBe(true);
    expect(search.disabled).toBe(true);

    fireEvent.click(search);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("点击搜索按钮唤起会话搜索浮层（含遮罩）", () => {
    renderWithProviders(<TopBar />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Search sessions" }));
    expect(
      screen.getByRole("dialog", { name: "Search sessions" }),
    ).toBeTruthy();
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
