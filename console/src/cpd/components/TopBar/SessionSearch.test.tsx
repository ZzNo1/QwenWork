// @vitest-environment jsdom
/**
 * SessionSearch 行为测试（PLAN 决策 12）：
 * 会话过滤（排除本地占位 / 归档）、标题与工作目录搜索、键盘 ↑↓ 导航 +
 * Enter 打开跳转、Esc 关闭。
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import SessionSearch from "./SessionSearch";
import { renderWithProviders } from "@/test/common_setup";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  onClose: vi.fn(),
  getSessionList: vi.fn().mockResolvedValue([]),
  sessions: [
    {
      id: "s1",
      name: "开发设置侧边栏重构计划",
      updatedAt: "2026-10-28T10:00:00Z",
      projectDir: "E:\\AI\\github\\QwenPaw",
    },
    {
      id: "s2",
      name: "分析Agent学习计划",
      updatedAt: "2026-10-10T10:00:00Z",
      projectDir: "E:\\Agent\\17109",
    },
    // 本地占位会话（时间戳 + 后缀且无 realId）：应被过滤
    { id: "1730123456-ab12", name: "本地占位会话" },
    // 已归档：应被过滤
    { id: "s3", name: "已归档会话", archived: true },
  ],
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

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock("@/pages/Chat/sessionApi", () => ({
  default: {
    getSessionList: mocks.getSessionList,
    getEffectiveSessionId: (id: string) => id,
  },
}));

vi.mock("@/stores/sessionListStore", () => ({
  useSessionListStore: (
    selector: (state: { sessions: typeof mocks.sessions }) => unknown,
  ) => selector({ sessions: mocks.sessions }),
  syncSessionsGlobal: vi.fn(),
}));

function renderSearch() {
  return renderWithProviders(<SessionSearch onClose={mocks.onClose} />);
}

describe("SessionSearch", () => {
  beforeEach(() => {
    mocks.navigate.mockClear();
    mocks.onClose.mockClear();
    mocks.getSessionList.mockClear();
  });

  it("渲染可搜索会话（排除本地占位与归档）", () => {
    renderSearch();
    expect(screen.getByText("开发设置侧边栏重构计划")).toBeTruthy();
    expect(screen.getByText("分析Agent学习计划")).toBeTruthy();
    expect(screen.queryByText("本地占位会话")).toBeNull();
    expect(screen.queryByText("已归档会话")).toBeNull();
  });

  it("打开时主动刷新会话列表", () => {
    renderSearch();
    expect(mocks.getSessionList).toHaveBeenCalledTimes(1);
  });

  it("会话行元信息展示工作目录（不再展示智能体名）", () => {
    renderSearch();
    expect(screen.getByTitle("E:\\AI\\github\\QwenPaw")).toBeTruthy();
    expect(screen.getByTitle("E:\\Agent\\17109")).toBeTruthy();
  });

  it("打开时锁定页面滚动并在关闭后恢复", () => {
    const previousOverflow = document.body.style.overflow;
    const { unmount } = renderSearch();
    expect(document.body.style.overflow).toBe("hidden");
    unmount();
    expect(document.body.style.overflow).toBe(previousOverflow);
  });

  it("按任务标题过滤", () => {
    renderSearch();
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "侧边栏" },
    });
    expect(screen.getByText("开发设置侧边栏重构计划")).toBeTruthy();
    expect(screen.queryByText("分析Agent学习计划")).toBeNull();
  });

  it("按工作目录过滤", () => {
    renderSearch();
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Agent\\17109" },
    });
    expect(screen.getByText("分析Agent学习计划")).toBeTruthy();
    expect(screen.queryByText("开发设置侧边栏重构计划")).toBeNull();
  });

  it("无匹配时展示空态", () => {
    renderSearch();
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "不存在的关键词" },
    });
    expect(screen.getByText("No matching tasks")).toBeTruthy();
  });

  it("Enter 打开首条会话并关闭浮层", () => {
    renderSearch();
    const input = screen.getByRole("textbox");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mocks.navigate).toHaveBeenCalledWith("/chat/s1");
    expect(mocks.onClose).toHaveBeenCalledTimes(1);
  });

  it("↑↓ 切换高亮项后 Enter 打开对应会话", () => {
    renderSearch();
    const input = screen.getByRole("textbox");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mocks.navigate).toHaveBeenCalledWith("/chat/s2");
  });

  it("↑↓ 到边界后不越界", () => {
    renderSearch();
    const input = screen.getByRole("textbox");
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mocks.navigate).toHaveBeenCalledWith("/chat/s1");
  });

  it("点击会话行跳转并关闭浮层", () => {
    renderSearch();
    fireEvent.click(screen.getByText("分析Agent学习计划"));
    expect(mocks.navigate).toHaveBeenCalledWith("/chat/s2");
    expect(mocks.onClose).toHaveBeenCalledTimes(1);
  });

  it("Esc 关闭浮层", () => {
    renderSearch();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(mocks.onClose).toHaveBeenCalledTimes(1);
  });
});
