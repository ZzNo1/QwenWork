// @vitest-environment jsdom
/**
 * ChatSessionList 数据链路集成测试（**不 mock 数据 hook**）：
 * store 为空 → useSessionListData 拉取后端 → 写入 store → 分区渲染历史会话。
 * 用于回归「升级后历史会话不可见」类问题；同时验证空态下分区头常驻。
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import ChatSessionList from "./ChatSessionList";
import { renderWithProviders } from "@/test/common_setup";
import { useSessionListStore } from "@/stores/sessionListStore";

const mocks = vi.hoisted(() => ({
  sessions: [
    { id: "s1", name: "历史会话一", updatedAt: "2026-10-25T10:00:00Z" },
    {
      id: "s2",
      name: "历史会话二",
      updatedAt: "2026-10-24T10:00:00Z",
      pinned: true,
    },
  ],
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
  }),
}));

vi.mock("@/pages/Chat/sessionApi", () => ({
  default: {
    getSessionList: vi.fn(() => Promise.resolve(mocks.sessions)),
    getEffectiveSessionId: (id: string) => id,
    getActiveOwner: () => "owner-1",
    isActiveOwner: () => true,
    isSessionSwitching: false,
  },
}));

vi.mock("@/api/modules/chat", () => ({
  chatApi: {
    updateChat: vi.fn().mockResolvedValue({}),
    deleteChat: vi.fn().mockResolvedValue({}),
    archiveChat: vi.fn().mockResolvedValue({}),
    unarchiveChat: vi.fn().mockResolvedValue({}),
    pinChat: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock("@/stores/agentStore", () => ({
  useAgentStore: Object.assign(
    (selector?: (state: { selectedAgent: string }) => unknown) =>
      selector
        ? selector({ selectedAgent: "agent-1" })
        : { selectedAgent: "agent-1" },
    { subscribe: vi.fn(() => () => {}) },
  ),
}));

vi.mock("react-window", async () => {
  const React = await import("react");
  return {
    VariableSizeList: React.forwardRef(function MockVariableSizeList(props: {
      itemCount: number;
      itemData?: unknown;
      children: React.ComponentType<{
        index: number;
        style: object;
        data?: unknown;
      }>;
    }) {
      const Row = props.children;
      return React.createElement(
        "div",
        null,
        Array.from({ length: props.itemCount }, (_, index) =>
          React.createElement(Row, {
            key: index,
            index,
            style: {},
            data: props.itemData,
          }),
        ),
      );
    }),
  };
});

describe("ChatSessionList 数据链路集成", () => {
  beforeEach(() => {
    // store 是模块单例：每个用例从空列表起步，模拟“刷新页面后 store 为空”
    useSessionListStore.setState({ sessions: [], lastUpdated: 0 });
    // [ZzNo1|2026-11-11] 原因：默认视图改为目录视图 概述：本文件验证数据链路，
    // 断言依赖列表视图分区标题（Pinned / Sessions），显式固定为 list
    window.localStorage.setItem("cpd.sidebar.view", "list");
    class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    window.ResizeObserver =
      MockResizeObserver as unknown as typeof ResizeObserver;
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get: () => 600,
    });
  });

  it("store 为空时从后端拉取并渲染历史会话", async () => {
    renderWithProviders(
      <ChatSessionList onSessionClick={vi.fn()} onNewInProject={vi.fn()} />,
    );

    await waitFor(() => {
      expect(screen.getByText("历史会话一")).toBeTruthy();
      expect(screen.getByText("历史会话二")).toBeTruthy();
    });

    const heads = screen.getAllByTestId("session-group-head");
    expect(heads).toHaveLength(2);
    expect(heads[0].textContent).toContain("Pinned(1)");
    expect(heads[1].textContent).toContain("Sessions(1)");
  });
});
