// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useActivityTiming, type ActivityTimingInput } from "./activityTiming";
import { useBlockDurationStore } from "./blockDurationStore";

const baseInput: ActivityTimingInput = {
  items: [{ id: "r1", type: "reasoning", metadata: {} }],
  generating: false,
  settled: false,
  hasFollowingContent: false,
};

function renderTiming(input: Partial<ActivityTimingInput> = {}) {
  return renderHook((props: ActivityTimingInput) => useActivityTiming(props), {
    initialProps: { ...baseInput, ...input },
  });
}

describe("useActivityTiming", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    useBlockDurationStore.getState().reset();
    // reset() intentionally keeps activityStartedAt (production
    // semantics); clear it directly for test isolation.
    useBlockDurationStore.setState({ activityStartedAt: new Map() });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("stays working while streaming, then grace-settles when the stream stops", () => {
    const { result, rerender } = renderTiming({ generating: true });
    expect(result.current.phase).toBe("working");

    // Stream stops with no following content: the latch keeps the group
    // working, then the 5s grace timer finalizes it.
    act(() => {
      vi.setSystemTime(2000);
    });
    rerender({ ...baseInput, generating: false });
    expect(result.current.phase).toBe("working");
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current.phase).toBe("completed");
  });

  it("re-opens and re-freezes the clock when the stream resumes after a grace settle", () => {
    const { result, rerender } = renderTiming({ generating: true });

    // Stop at t=2000; grace settles at t=7000 with frozen elapsed 7s.
    act(() => {
      vi.setSystemTime(2000);
    });
    rerender({ ...baseInput, generating: false });
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current.phase).toBe("completed");
    expect(result.current.elapsed).toBe(7000);

    // Regression (fork fix 3): resuming the stream must roll back the
    // grace settle — the group re-opens instead of staying "completed".
    act(() => {
      vi.setSystemTime(10000);
    });
    rerender({ ...baseInput, generating: true });
    expect(result.current.phase).toBe("working");

    // Stop again at t=15000; the new frozen elapsed (20s from mount)
    // replaces the stale 7s fallback.
    act(() => {
      vi.setSystemTime(15000);
    });
    rerender({ ...baseInput, generating: false });
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current.phase).toBe("completed");
    expect(result.current.elapsed).toBe(20000);
  });

  it("uses the card-level resolveDurationKeys for the precise total", () => {
    useBlockDurationStore.getState().setBlockDuration("reasoning:msg-1", 3000);
    useBlockDurationStore
      .getState()
      .setBlockDuration("reasoning:msg-1#1", 4000);

    const { result } = renderTiming({
      items: [
        {
          id: "a",
          type: "reasoning",
          metadata: { duration_key: "reasoning:msg-1" },
        },
        {
          id: "b",
          type: "reasoning",
          metadata: { duration_key: "reasoning:msg-1#1" },
        },
      ],
      settled: true,
      hasFollowingContent: true,
      resolveDurationKeys: (item) => [
        (item as { metadata: { duration_key: string } }).metadata.duration_key,
      ],
    });

    expect(result.current.phase).toBe("completed");
    // Precise backend-measured total (3s + 4s), not a frozen fallback.
    expect(result.current.elapsed).toBe(7000);
  });

  it("prefers turnWallDuration over the frozen clock and the store sum", () => {
    useBlockDurationStore.getState().setBlockDuration("r1", 3000);
    const { result, rerender } = renderTiming({ generating: true });

    // The turn settles at t=2000 with text following the group: the
    // frozen clock (2s) and the store sum (3s) both exist, but the
    // persisted whole-turn wall duration (1m31s) wins.
    act(() => {
      vi.setSystemTime(2000);
    });
    rerender({
      ...baseInput,
      generating: false,
      settled: true,
      hasFollowingContent: true,
      turnWallDurationMs: 91_000,
    });
    expect(result.current.phase).toBe("completed");
    expect(result.current.elapsed).toBe(91_000);
  });

  it("prefers the frozen clock over the store sum when no turn duration is present", () => {
    useBlockDurationStore.getState().setBlockDuration("r1", 3000);
    const { result, rerender } = renderTiming({ generating: true });

    // The turn settles at t=2000: the frozen wall clock (2s) is
    // preferred over the precise store sum (3s) for live turns.
    act(() => {
      vi.setSystemTime(2000);
    });
    rerender({
      ...baseInput,
      generating: false,
      settled: true,
      hasFollowingContent: true,
    });
    expect(result.current.phase).toBe("completed");
    expect(result.current.elapsed).toBe(2000);
  });

  it("falls back to the precise store sum for legacy data without the field", () => {
    // History mount: never working, so no frozen clock exists either.
    useBlockDurationStore.getState().setBlockDuration("r1", 3000);
    const { result } = renderTiming({
      settled: true,
      hasFollowingContent: true,
    });
    expect(result.current.phase).toBe("completed");
    expect(result.current.elapsed).toBe(3000);
  });

  it("resumes the live clock from the persisted start after a re-mount (session switch back)", () => {
    // The group's first in_progress delta arrived at t=1000 and was
    // recorded by the response parser (markActivityStarted).
    act(() => {
      vi.setSystemTime(1000);
      useBlockDurationStore.getState().markActivityStarted("r1");
    });

    // User switches back at t=6000: the consumer re-mounts. The live
    // counter must show 5s (resume), not restart at 0.
    act(() => {
      vi.setSystemTime(6000);
    });
    const { result, rerender } = renderTiming({ generating: true });
    expect(result.current.elapsed).toBe(5000);

    // The clock keeps ticking from the resumed start.
    act(() => {
      vi.setSystemTime(8000);
      rerender({ ...baseInput, generating: true });
    });
    expect(result.current.elapsed).toBe(7000);
  });

  it("falls back to mount-time when no start was recorded (plain first mount)", () => {
    const { result, rerender } = renderTiming({ generating: true });
    act(() => {
      vi.setSystemTime(500);
      rerender({ ...baseInput, generating: true });
    });
    // formatBlockDuration clamps to a 1s minimum; the raw ms is 500.
    expect(result.current.elapsed).toBe(500);
  });

  it("freezes the live clock across the settle remount via settleAtMs (real-UI path)", () => {
    // Real UI: the accordion's React key embeds the display mode + the
    // response status, BOTH of which flip when the turn settles — the
    // component unmounts and a replacement mounts straight into the
    // finalized state. The in-place working → finalized observation can
    // never run there, so HostBubbles supplies the settle timestamp.
    const items = [
      { id: "r1", type: "reasoning", metadata: {} },
      {
        id: "m1",
        type: "message",
        content: [{ type: "text", text: "final answer" }],
      },
    ];
    // The group's start anchored at t=1000 (first in_progress delta).
    act(() => {
      vi.setSystemTime(1000);
      useBlockDurationStore.getState().markActivityStarted("r1");
    });
    useBlockDurationStore.getState().setBlockDuration("r1", 3000);

    // Working phase ticks through the answer printing (t=6000).
    const first = renderTiming({ items, generating: true });
    act(() => {
      vi.setSystemTime(6000);
      first.rerender({
        ...baseInput,
        items,
        generating: true,
        hasFollowingContent: true,
      });
    });
    expect(first.result.current.phase).toBe("working");
    expect(first.result.current.elapsed).toBe(5000);

    // The turn settles at t=8000: the old instance unmounts WITHOUT a
    // finalized render; the replacement mounts settled with settleAtMs.
    act(() => {
      vi.setSystemTime(8000);
    });
    first.unmount();
    const second = renderTiming({
      items,
      generating: false,
      settled: true,
      hasFollowingContent: true,
      settleAtMs: 8000,
    });
    expect(second.result.current.phase).toBe("completed");
    // 7s live wall clock (t=1000 → t=8000, answer print time INCLUDED),
    // NOT the 3s per-block sum — the badge must not visibly jump DOWN
    // from the number the live counter just showed.
    expect(second.result.current.elapsed).toBe(7000);
  });

  it("keeps ticking while the answer prints mid-stream, then freezes at the settle boundary", () => {
    const items = [
      { id: "r1", type: "reasoning", metadata: {} },
      {
        id: "m1",
        type: "message",
        content: [{ type: "text", text: "folded detail" }],
      },
    ];
    const { result, rerender } = renderTiming({
      items,
      generating: true,
      hasFollowingContent: false,
    });
    expect(result.current.phase).toBe("working");

    // The answer starts printing below the group at t=2000 (stream
    // still running): the group STAYS working and the number keeps
    // ticking (the text may still fold back in).
    act(() => {
      vi.setSystemTime(2000);
    });
    rerender({
      ...baseInput,
      items,
      generating: true,
      hasFollowingContent: true,
    });
    expect(result.current.phase).toBe("working");
    expect(result.current.elapsed).toBe(2000);

    // The number keeps ticking while the text prints (6s at t=6000).
    act(() => {
      vi.setSystemTime(6000);
      rerender({
        ...baseInput,
        items,
        generating: true,
        hasFollowingContent: true,
      });
    });
    expect(result.current.phase).toBe("working");
    expect(result.current.elapsed).toBe(6000);

    // The turn settles at t=8000: completed, and the number freezes at
    // the settle boundary (8s — the final answer's own print time IS
    // included, matching the backend qwenpaw_turn_duration boundary).
    act(() => {
      vi.setSystemTime(8000);
    });
    rerender({
      ...baseInput,
      items,
      generating: false,
      settled: true,
      hasFollowingContent: true,
    });
    expect(result.current.phase).toBe("completed");
    expect(result.current.elapsed).toBe(8000);
  });

  it("ticks straight through intermediate outputs and freezes at the settle boundary", () => {
    const { result, rerender } = renderTiming({ generating: true });
    expect(result.current.phase).toBe("working");

    // An intermediate output starts printing at t=2000.
    act(() => {
      vi.setSystemTime(2000);
    });
    rerender({ ...baseInput, generating: true, hasFollowingContent: true });
    expect(result.current.phase).toBe("working");
    expect(result.current.elapsed).toBe(2000);

    // A new think/tool block folds the message back into the group: the
    // number keeps ticking from the original start (no stop, no jump).
    act(() => {
      vi.setSystemTime(6000);
    });
    rerender({ ...baseInput, generating: true, hasFollowingContent: false });
    expect(result.current.elapsed).toBe(6000);

    // The FINAL answer prints at t=8000...t=10000; the number keeps
    // ticking through the answer's own print time.
    act(() => {
      vi.setSystemTime(8000);
    });
    rerender({ ...baseInput, generating: true, hasFollowingContent: true });
    expect(result.current.elapsed).toBe(8000);
    act(() => {
      vi.setSystemTime(10000);
      rerender({ ...baseInput, generating: true, hasFollowingContent: true });
    });
    expect(result.current.elapsed).toBe(10000);

    // ...until the settle at t=12000: frozen at 12s — the whole turn
    // INCLUDING the answer's print time (the backend persists the same
    // boundary).
    act(() => {
      vi.setSystemTime(12000);
    });
    rerender({
      ...baseInput,
      generating: false,
      settled: true,
      hasFollowingContent: true,
    });
    expect(result.current.phase).toBe("completed");
    expect(result.current.elapsed).toBe(12000);
  });

  it("stays working through a transient generating dip between model calls", () => {
    const { result, rerender } = renderTiming({ generating: true });
    expect(result.current.phase).toBe("working");

    // generating briefly dips without a terminal state (multi-step turn
    // between model calls): the latch keeps the group working and the
    // live clock keeps ticking.
    act(() => {
      vi.setSystemTime(3000);
    });
    rerender({ ...baseInput, generating: false });
    expect(result.current.phase).toBe("working");
    expect(result.current.elapsed).toBe(3000);
  });

  it("does not grace-finalize while content follows the group", () => {
    const { result, rerender } = renderTiming({ generating: true });

    // Stream stops but content follows the group: the grace timer must
    // NOT arm — the group stays working well past 5s.
    act(() => {
      vi.setSystemTime(2000);
    });
    rerender({ ...baseInput, generating: false, hasFollowingContent: true });
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(result.current.phase).toBe("working");
  });

  it("marks failed with a frozen number and expanded default when an error follows the group", () => {
    const { result, rerender } = renderTiming({ generating: true });
    expect(result.current.phase).toBe("working");

    // The turn fails at t=3000: an ERROR block follows the group.
    act(() => {
      vi.setSystemTime(3000);
    });
    rerender({
      ...baseInput,
      generating: false,
      settled: true,
      hasFollowingError: true,
    });
    expect(result.current.phase).toBe("failed");
    // Failed groups stay expanded so the failure context stays visible.
    expect(result.current.phaseDefaultOpen).toBe(true);
    // No turnWallDuration on the error path: the frozen live clock.
    expect(result.current.elapsed).toBe(3000);
  });

  it("marks canceled and expanded when the response was canceled", () => {
    const { result, rerender } = renderTiming({ generating: true });
    expect(result.current.phase).toBe("working");

    // The turn is canceled at t=4000 with nothing following the group.
    act(() => {
      vi.setSystemTime(4000);
    });
    rerender({
      ...baseInput,
      generating: false,
      settled: true,
      responseStatus: "canceled",
    });
    expect(result.current.phase).toBe("canceled");
    expect(result.current.phaseDefaultOpen).toBe(true);
    expect(result.current.elapsed).toBe(4000);
  });

  it("uses staticDurations instead of the store when provided (share mode)", () => {
    useBlockDurationStore.getState().setBlockDuration("r1", 9999);
    const { result } = renderTiming({
      items: [{ id: "r1", type: "reasoning", metadata: {} }],
      settled: true,
      hasFollowingContent: true,
      staticDurations: { r1: 3000 },
    });
    expect(result.current.phase).toBe("completed");
    expect(result.current.elapsed).toBe(3000);
  });
});
