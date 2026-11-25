/**
 * useInboxData — inbox event mapping, polling lifecycle, read/delete
 * bookkeeping. Regression family: inbox badge accuracy and message
 * lifecycle (read state must stay consistent with unread counters).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  getInboxEvents: vi.fn(),
  markInboxRead: vi.fn(),
  deleteInboxEvent: vi.fn(),
  agents: [] as unknown[],
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts ? `${key}:${JSON.stringify(opts)}` : key,
    i18n: { language: "en" },
  }),
}));

vi.mock("../../../api", () => ({
  default: {
    getInboxEvents: (...a: unknown[]) => mocks.getInboxEvents(...a),
    markInboxRead: (...a: unknown[]) => mocks.markInboxRead(...a),
    deleteInboxEvent: (...a: unknown[]) => mocks.deleteInboxEvent(...a),
  },
}));

vi.mock("../../../stores/agentStore", () => ({
  useAgentStore: (selector?: (s: { agents: unknown[] }) => unknown) =>
    selector ? selector({ agents: mocks.agents }) : { agents: mocks.agents },
}));

import { useInboxData } from "./useInboxData";

function event(overrides: Record<string, unknown> = {}) {
  return {
    id: "e-1",
    source_type: "cron",
    event_type: "cron",
    title: "Job done",
    body: "Ran successfully duration=1234ms.",
    status: "success",
    severity: "info",
    read: false,
    agent_id: "default",
    created_at: 1000,
    payload: {},
    ...overrides,
  };
}

beforeEach(() => {
  mocks.getInboxEvents.mockReset().mockResolvedValue({
    events: [],
    total: 0,
    unread_count: 0,
  });
  mocks.markInboxRead.mockReset().mockResolvedValue({});
  mocks.deleteInboxEvent.mockReset().mockResolvedValue({});
  mocks.agents = [];
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useInboxData", () => {
  it("loads push messages on mount and sorts newest first", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [
        event({ id: "older", created_at: 1000 }),
        event({ id: "newer", created_at: 2000 }),
      ],
      total: 2,
      unread_count: 2,
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.pushMessages.length).toBe(2);
    });
    expect(result.current.pushMessages[0].id).toBe("newer");
    expect(result.current.summary.pushMessages).toEqual({
      total: 2,
      unread: 2,
    });
  });

  // [ZzNo1|2026-11-24] 原因：收件箱徽标与侧栏红点需同口径（用户裁决：
  // 仅 ACL-pending 邮件不计未读）概述：锁定查询必须带该参数，防止回退。
  it("excludes ACL-pending mail from unread counts", async () => {
    renderHook(() => useInboxData());
    await waitFor(() => expect(mocks.getInboxEvents).toHaveBeenCalled());
    expect(mocks.getInboxEvents).toHaveBeenCalledWith(
      expect.objectContaining({
        exclude_acl_pending: true,
        source_types: expect.arrayContaining(["mail", "cron"]),
      }),
    );
  });

  it("filters out non-push and ACL-pending events", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [
        event({ id: "keep", source_type: "cron" }),
        event({ id: "not-push", source_type: "other" }),
        event({
          id: "acl-pending",
          source_type: "mail",
          payload: { acl_status: "pending" },
        }),
      ],
      total: 3,
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.pushMessages.length).toBe(1);
    });
    expect(result.current.pushMessages[0].id).toBe("keep");
  });

  it("maps heartbeat events to a status-specific summary", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [
        event({
          id: "hb",
          source_type: "heartbeat",
          status: "success",
          body: "ignored",
        }),
      ],
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.pushMessages.length).toBe(1);
    });
    const msg = result.current.pushMessages[0];
    expect(msg.content).toBe("inbox.heartbeatSuccess");
    expect(msg.channelType).toBe("heartbeat");
    expect(msg.channelName).toBe("Heartbeat");
  });

  it("strips execution-time text from cron message bodies", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "c", body: "All good duration=1234ms." })],
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.pushMessages.length).toBe(1);
    });
    expect(result.current.pushMessages[0].content).toBe("All good");
  });

  it("marks error severity as high priority and error body text too", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [
        event({ id: "sev", severity: "error", body: "boom" }),
        event({ id: "body", body: "❌ something broke" }),
      ],
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.pushMessages.length).toBe(2);
    });
    const byId = Object.fromEntries(
      result.current.pushMessages.map((m) => [m.id, m]),
    );
    expect(byId.sev.metadata!.priority).toBe("high");
    expect(byId.body.metadata!.priority).toBe("high");
  });

  it("maps skill auto-sync events with a sync summary", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [
        event({
          id: "sync",
          source_type: "skill_autoupdate",
          event_type: "auto_sync",
          body: "fallback",
          payload: {
            synced: [{ skill: "weather", agents: ["a1"] }],
            failed: [{ skill: "broken", agents: ["a2"] }],
          },
        }),
      ],
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.pushMessages.length).toBe(1);
    });
    const msg = result.current.pushMessages[0];
    expect(msg.title).toBe("inbox.skillAutoSyncTitle");
    expect(msg.content).toContain("inbox.skillAutoSynced");
    expect(msg.content).toContain("inbox.skillAutoSyncFailed");
    expect(msg.channelType).toBe("skill");
  });

  it("maps builtin auto-update events separately from auto-sync", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [
        event({
          id: "upd",
          source_type: "skill_autoupdate",
          event_type: "auto_update",
          payload: {
            pool_updated: [{ skill: "s1", from_version: "1", to_version: "2" }],
          },
        }),
      ],
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.pushMessages.length).toBe(1);
    });
    const msg = result.current.pushMessages[0];
    expect(msg.title).toBe("inbox.skillBuiltinAutoUpdateTitle");
    expect(msg.content).toContain("inbox.skillBuiltinUpdated");
  });

  it("resolves the agent display name for known agents", async () => {
    // getAgentDisplayName reads agent.name (fallback: id)
    mocks.agents = [{ id: "agent-9", name: "Help Bot" }];
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "x", agent_id: "agent-9" })],
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.pushMessages.length).toBe(1);
    });
    expect(result.current.pushMessages[0].sender.username).toBe("Help Bot");
  });

  it("falls back to the default agent display name", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "x", agent_id: "default" })],
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.pushMessages.length).toBe(1);
    });
    expect(result.current.pushMessages[0].sender.username).toBe(
      "agent.defaultDisplayName",
    );
  });

  it("falls back to the raw agent id for unknown agents", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "x", agent_id: "mystery-agent" })],
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.pushMessages.length).toBe(1);
    });
    expect(result.current.pushMessages[0].sender.username).toBe(
      "mystery-agent",
    );
  });

  it("polls on an interval while visible", async () => {
    vi.useFakeTimers();
    mocks.getInboxEvents.mockResolvedValue({ events: [], total: 0 });
    renderHook(() => useInboxData());
    await act(async () => {
      await Promise.resolve();
    });
    const initialCalls = mocks.getInboxEvents.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(6000);
    });
    expect(mocks.getInboxEvents.mock.calls.length).toBe(initialCalls + 1);
    vi.useRealTimers();
  });

  it("marks a single message as read and decrements unread", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "m1", read: false })],
      total: 1,
      unread_count: 1,
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.summary.pushMessages.unread).toBe(1);
    });
    act(() => {
      result.current.markMessageAsRead("m1");
    });
    expect(mocks.markInboxRead).toHaveBeenCalledWith({ event_ids: ["m1"] });
    expect(result.current.pushMessages[0].read).toBe(true);
    expect(result.current.summary.pushMessages.unread).toBe(0);
  });

  it("marks all messages as read via the backend all flag", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "m1" }), event({ id: "m2", read: true })],
      total: 2,
      unread_count: 1,
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.pushMessages.length).toBe(2);
    });
    const dispatchSpy = vi.spyOn(window, "dispatchEvent");
    let count = -1;
    await act(async () => {
      count = await result.current.markAllMessagesAsRead();
    });
    expect(mocks.markInboxRead).toHaveBeenCalledWith({ all: true });
    // [ZzNo1|2026-11-11] 侧栏红点即时联动：全部已读后必须派发 inbox-read 事件
    const inboxReadEvent = dispatchSpy.mock.calls
      .map(([event]) => event)
      .find((event) => event.type === "qwenpaw:inbox-read") as
      | CustomEvent<{ all: boolean }>
      | undefined;
    expect(inboxReadEvent?.detail).toEqual({ all: true });
    dispatchSpy.mockRestore();
    expect(count).toBe(1);
    expect(result.current.summary.pushMessages.unread).toBe(0);
    expect(result.current.pushMessages.every((m) => m.read)).toBe(true);
  });

  it("deletes selected messages from the list", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "a", read: false }), event({ id: "b", read: true })],
      total: 2,
      unread_count: 1,
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => {
      expect(result.current.pushMessages.length).toBe(2);
    });
    await act(async () => {
      await result.current.deleteMessages(["a", " a ", ""]);
    });
    expect(mocks.deleteInboxEvent).toHaveBeenCalledWith("a");
    expect(result.current.pushMessages.map((m) => m.id)).toEqual(["b"]);
    // [ZzNo1|2026-11-24] 闭环校验：删除未读后徽标计数应即时扣减，不等 6s 轮询
    expect(result.current.summary.pushMessages).toEqual({
      total: 1,
      unread: 0,
    });
  });

  // [ZzNo1|2026-11-24] 闭环边界：删除失败不得静默消失，需保留并回拉校准。
  it("keeps failed deletions visible and resyncs from server", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "a", read: false })],
      total: 1,
      unread_count: 1,
    });
    mocks.deleteInboxEvent.mockRejectedValue(new Error("network"));
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => expect(result.current.pushMessages.length).toBe(1));
    const callsBefore = mocks.getInboxEvents.mock.calls.length;
    await act(async () => {
      await result.current.deleteMessages(["a"]);
      for (let i = 0; i < 5; i += 1) await Promise.resolve();
    });
    expect(result.current.pushMessages.map((m) => m.id)).toEqual(["a"]);
    expect(result.current.summary.pushMessages.unread).toBe(1);
    expect(mocks.getInboxEvents.mock.calls.length).toBeGreaterThan(callsBefore);
  });

  it("does not decrement unread when marking an already-read message", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "a", read: true })],
      total: 1,
      unread_count: 0,
    });
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => expect(result.current.pushMessages.length).toBe(1));
    act(() => {
      result.current.markMessageAsRead("a");
    });
    expect(mocks.markInboxRead).not.toHaveBeenCalled();
    expect(result.current.summary.pushMessages.unread).toBe(0);
  });

  it("re-syncs list and badge from server data on the next poll after delete", async () => {
    vi.useFakeTimers();
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "a", read: false }), event({ id: "b", read: true })],
      total: 2,
      unread_count: 1,
    });
    const { result } = renderHook(() => useInboxData());
    await act(async () => {
      for (let i = 0; i < 5; i += 1) await Promise.resolve();
    });
    expect(result.current.pushMessages.length).toBe(2);
    // Server state after the deletion: only message b remains.
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "b", read: true })],
      total: 1,
      unread_count: 0,
    });
    await act(async () => {
      await result.current.deleteMessages(["a"]);
    });
    expect(result.current.pushMessages.map((m) => m.id)).toEqual(["b"]);
    // The 6s poll rewrites list and badge from the server response,
    // independent of local setState updater timing.
    await act(async () => {
      vi.advanceTimersByTime(6000);
    });
    expect(result.current.summary.pushMessages).toEqual({
      total: 1,
      unread: 0,
    });
    expect(result.current.pushMessages.map((m) => m.id)).toEqual(["b"]);
    vi.useRealTimers();
  });

  it("returns zero deleted for an empty id list without API calls", async () => {
    const { result } = renderHook(() => useInboxData());
    let deleted = -1;
    await act(async () => {
      deleted = await result.current.deleteMessages(["", "  "]);
    });
    expect(deleted).toBe(0);
    expect(mocks.deleteInboxEvent).not.toHaveBeenCalled();
  });

  it("keeps state when fetching inbox events fails", async () => {
    mocks.getInboxEvents.mockRejectedValue(new Error("offline"));
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = renderHook(() => useInboxData());
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.pushMessages).toEqual([]);
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it("keeps polling across visibility changes", async () => {
    vi.useFakeTimers();
    mocks.getInboxEvents.mockResolvedValue({ events: [], total: 0 });
    renderHook(() => useInboxData());
    await act(async () => {
      await Promise.resolve();
    });
    const callsBefore = mocks.getInboxEvents.mock.calls.length;
    act(() => {
      Object.defineProperty(document, "visibilityState", {
        value: "hidden",
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await act(async () => {
      vi.advanceTimersByTime(12000);
    });
    // Polling stopped while hidden
    expect(mocks.getInboxEvents.mock.calls.length).toBe(callsBefore);
    act(() => {
      Object.defineProperty(document, "visibilityState", {
        value: "visible",
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(6000);
    });
    // Refreshed on visible + one poll tick
    expect(mocks.getInboxEvents.mock.calls.length).toBeGreaterThanOrEqual(
      callsBefore + 2,
    );
    vi.useRealTimers();
  });

  it("未读数增长时派发 inbox-unread，供侧栏立即点亮红点", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "m-1" })],
      total: 1,
      unread_count: 1,
    });
    const dispatchSpy = vi.spyOn(window, "dispatchEvent");
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => expect(result.current.pushMessages.length).toBe(1));

    // 首轮已建立基线（1），下一轮涨到 2 → 说明来了新消息
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "m-1" }), event({ id: "m-2" })],
      total: 2,
      unread_count: 2,
    });
    await act(async () => {
      await result.current.refreshPushMessages();
    });

    const unreadNotices = dispatchSpy.mock.calls
      .map(([fired]) => fired)
      .filter((fired) => fired.type === "qwenpaw:inbox-unread");
    expect(unreadNotices).toHaveLength(1);
  });

  it("未读数未增长（持平或下降）时不派发 inbox-unread", async () => {
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "m-1" })],
      total: 1,
      unread_count: 2,
    });
    const dispatchSpy = vi.spyOn(window, "dispatchEvent");
    const { result } = renderHook(() => useInboxData());
    await waitFor(() => expect(result.current.pushMessages.length).toBe(1));

    // 用户读掉一条 → 未读下降；此时侧栏已由 inbox-read 事件负责，不应再重复通知
    mocks.getInboxEvents.mockResolvedValue({
      events: [event({ id: "m-1", read: true })],
      total: 1,
      unread_count: 1,
    });
    await act(async () => {
      await result.current.refreshPushMessages();
    });

    const unreadNotices = dispatchSpy.mock.calls
      .map(([fired]) => fired)
      .filter((fired) => fired.type === "qwenpaw:inbox-unread");
    expect(unreadNotices).toHaveLength(0);
  });
});
