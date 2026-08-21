import { describe, expect, it } from "vitest";

import {
  groupActivitySegments,
  ACTIVITY_ITEM_TYPES,
  isActivityGroupWorking,
} from "./activityGrouping";

describe("groupActivitySegments", () => {
  it("aggregates consecutive reasoning/tool items into one group", () => {
    const items = [
      { type: "reasoning", id: "r1" },
      { type: "plugin_call", id: "t1" },
      { type: "plugin_call_output", id: "t1o" },
      { type: "reasoning", id: "r2" },
    ];
    const segments = groupActivitySegments(items);
    expect(segments).toHaveLength(1);
    expect(segments[0].kind).toBe("activity");
    if (segments[0].kind === "activity") {
      expect(segments[0].items).toHaveLength(4);
    }
  });

  it("splits groups when a MESSAGE interrupts", () => {
    const items = [
      { type: "reasoning", id: "r1" },
      { type: "message", id: "m1" },
      { type: "plugin_call", id: "t1" },
    ];
    const segments = groupActivitySegments(items);
    expect(segments).toHaveLength(3);
    expect(segments[0].kind).toBe("activity");
    expect(segments[1].kind).toBe("single");
    expect(segments[2].kind).toBe("activity");
  });

  it("keeps ERROR and MCP approval requests outside groups", () => {
    const items = [
      { type: "reasoning", id: "r1" },
      { type: "mcp_approval_request", id: "ap1" },
      { type: "error", id: "e1" },
    ];
    const segments = groupActivitySegments(items);
    expect(segments).toHaveLength(3);
    expect(segments[0].kind).toBe("activity");
    expect(segments[1]).toEqual({
      kind: "single",
      item: { type: "mcp_approval_request", id: "ap1" },
    });
    expect(segments[2]).toEqual({ kind: "single", item: { type: "error", id: "e1" } });
  });

  it("drops heartbeat items", () => {
    const items = [
      { type: "heartbeat", id: "h1" },
      { type: "reasoning", id: "r1" },
    ];
    const segments = groupActivitySegments(items);
    expect(segments).toHaveLength(1);
    if (segments[0].kind === "activity") {
      expect(segments[0].items.map((i) => i.id)).toEqual(["r1"]);
    }
  });

  it("wraps a single reasoning block too", () => {
    const segments = groupActivitySegments([{ type: "reasoning", id: "r1" }]);
    expect(segments).toHaveLength(1);
    expect(segments[0].kind).toBe("activity");
  });

  it("covers every collapsible message type", () => {
    expect(ACTIVITY_ITEM_TYPES.has("reasoning")).toBe(true);
    expect(ACTIVITY_ITEM_TYPES.has("plugin_call")).toBe(true);
    expect(ACTIVITY_ITEM_TYPES.has("tool_call_output")).toBe(true);
    expect(ACTIVITY_ITEM_TYPES.has("mcp_call")).toBe(true);
    expect(ACTIVITY_ITEM_TYPES.has("message")).toBe(false);
  });

  it("returns empty for empty input", () => {
    expect(groupActivitySegments([])).toEqual([]);
  });
});

describe("isActivityGroupWorking", () => {
  it("is working while streaming and no content follows the group", () => {
    expect(
      isActivityGroupWorking({ generating: true, hasFollowingContent: false }),
    ).toBe(true);
  });

  it("completes once formal content follows the group", () => {
    expect(
      isActivityGroupWorking({ generating: true, hasFollowingContent: true }),
    ).toBe(false);
  });

  it("stays working through a transient generating dip once latched", () => {
    expect(
      isActivityGroupWorking({
        generating: false,
        hasFollowingContent: false,
        wasEverWorking: true,
      }),
    ).toBe(true);
  });

  it("is not working for history views (never latched, not streaming)", () => {
    expect(
      isActivityGroupWorking({
        generating: false,
        hasFollowingContent: false,
        wasEverWorking: false,
      }),
    ).toBe(false);
  });

  it("settled terminal states always finalize the group", () => {
    expect(
      isActivityGroupWorking({
        generating: true,
        hasFollowingContent: false,
        settled: true,
        wasEverWorking: true,
      }),
    ).toBe(false);
  });

  it("settled wins over following content and latch", () => {
    expect(
      isActivityGroupWorking({
        generating: false,
        hasFollowingContent: true,
        settled: true,
      }),
    ).toBe(false);
  });
});
