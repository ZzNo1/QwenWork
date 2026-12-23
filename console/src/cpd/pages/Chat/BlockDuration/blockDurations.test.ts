import { describe, expect, it, beforeEach } from "vitest";
import type { IAgentScopeRuntimeWebUIMessage } from "@agentscope-ai/chat";

import {
  BLOCK_DURATIONS_META_KEY,
  TURN_DURATION_META_KEY,
  durationKeysForItem,
  extractBlockDurationsFromBackendMetadata,
  extractBlockDurationsFromCards,
  extractTurnDurationFromResponse,
  formatBlockDuration,
  isStaleBlockDurationEvent,
} from "./blockDurations";
import { useBlockDurationStore } from "./blockDurationStore";

describe("formatBlockDuration", () => {
  it("formats seconds below one minute", () => {
    expect(formatBlockDuration(8_000)).toBe("8s");
    expect(formatBlockDuration(59_999)).toBe("59s");
  });

  it("formats minutes with zero-padded seconds (8m12s style)", () => {
    expect(formatBlockDuration((8 * 60 + 12) * 1000)).toBe("8m12s");
    expect(formatBlockDuration(60_000)).toBe("1m00s");
  });

  it("shows at least 1s for sub-second values", () => {
    expect(formatBlockDuration(300)).toBe("1s");
  });
});

describe("extractBlockDurationsFromBackendMetadata", () => {
  it("reads a direct metadata map", () => {
    const meta = { [BLOCK_DURATIONS_META_KEY]: { "call-1": 800 } };
    expect(extractBlockDurationsFromBackendMetadata(meta)).toEqual({
      "call-1": 800,
    });
  });

  it("reads the history wrapper shape (metadata.metadata)", () => {
    const meta = {
      original_id: "agent-msg-1",
      metadata: {
        [BLOCK_DURATIONS_META_KEY]: {
          "call-1": 800,
          "reasoning:agent-msg-1": 321,
        },
      },
    };
    expect(extractBlockDurationsFromBackendMetadata(meta)).toEqual({
      "call-1": 800,
      "reasoning:agent-msg-1": 321,
    });
  });

  it("ignores invalid entries and missing data", () => {
    expect(extractBlockDurationsFromBackendMetadata(null)).toBeNull();
    expect(extractBlockDurationsFromBackendMetadata({})).toBeNull();
    expect(
      extractBlockDurationsFromBackendMetadata({
        [BLOCK_DURATIONS_META_KEY]: { a: "x", b: -1, c: 5 },
      }),
    ).toEqual({ c: 5 });
  });
});

describe("extractTurnDurationFromResponse", () => {
  it("reads a direct metadata payload", () => {
    const data = {
      output: [
        { type: "reasoning", id: "r1", metadata: {} },
        {
          type: "message",
          id: "m1",
          metadata: { [TURN_DURATION_META_KEY]: 61_234 },
        },
      ],
    };
    expect(extractTurnDurationFromResponse(data)).toBe(61_234);
  });

  it("reads the history wrapper shape (metadata.metadata)", () => {
    const data = {
      output: [
        {
          type: "message",
          id: "m1",
          metadata: {
            original_id: "agent-msg-1",
            metadata: { [TURN_DURATION_META_KEY]: 45_000 },
          },
        },
      ],
    };
    expect(extractTurnDurationFromResponse(data)).toBe(45_000);
  });

  it("returns null when the field is missing", () => {
    expect(
      extractTurnDurationFromResponse({ output: [{ metadata: {} }] }),
    ).toBeNull();
    expect(extractTurnDurationFromResponse({ output: [] })).toBeNull();
    expect(extractTurnDurationFromResponse({})).toBeNull();
    expect(extractTurnDurationFromResponse(null)).toBeNull();
  });

  it("ignores invalid values and keeps scanning later items", () => {
    const data = {
      output: [
        { id: "a", metadata: { [TURN_DURATION_META_KEY]: -5 } },
        { id: "b", metadata: { [TURN_DURATION_META_KEY]: "x" } },
        { id: "c", metadata: { [TURN_DURATION_META_KEY]: Number.NaN } },
        { id: "d", metadata: { [TURN_DURATION_META_KEY]: Infinity } },
        {
          id: "e",
          metadata: { metadata: { [TURN_DURATION_META_KEY]: 12_000 } },
        },
      ],
    };
    expect(extractTurnDurationFromResponse(data)).toBe(12_000);
  });
});

describe("durationKeysForItem", () => {
  it("live reasoning: envelope msg id", () => {
    expect(durationKeysForItem({ type: "reasoning", id: "env-1" })).toEqual([
      "env-1",
    ]);
  });

  it("history reasoning: reasoning:<original_id>", () => {
    const item = {
      type: "reasoning",
      id: "frontend-id",
      metadata: { original_id: "agent-msg-9" },
    };
    expect(durationKeysForItem(item)).toEqual([
      "frontend-id",
      "reasoning:agent-msg-9",
    ]);
  });

  it("history reasoning with shared msg id gets #n occurrence suffix", () => {
    const item = {
      type: "reasoning",
      id: "frontend-id",
      metadata: { original_id: "agent-msg-9" },
    };
    expect(durationKeysForItem(item, 1)).toEqual([
      "frontend-id",
      "reasoning:agent-msg-9#1",
    ]);
    expect(durationKeysForItem(item, 2)).toEqual([
      "frontend-id",
      "reasoning:agent-msg-9#2",
    ]);
  });

  it("explicit metadata.duration_key wins exclusively", () => {
    // Backend history converter writes a stable 1:1 key per split
    // thinking block; it must shadow every derived candidate so a
    // duplicate original_id can never resolve another block's duration.
    const item = {
      type: "reasoning",
      id: "frontend-id",
      metadata: {
        original_id: "agent-msg-9",
        duration_key: "reasoning:agent-msg-9#1",
      },
    };
    expect(durationKeysForItem(item, 0)).toEqual(["reasoning:agent-msg-9#1"]);
    // Occurrence is irrelevant once the explicit key exists.
    expect(durationKeysForItem(item, 2)).toEqual(["reasoning:agent-msg-9#1"]);
  });

  it("tool items: call_id from merged content", () => {
    const item = {
      type: "plugin_call_output",
      id: "m1",
      content: [{ data: { call_id: "call-42", name: "search" } }],
    };
    expect(durationKeysForItem(item)).toEqual(["call-42"]);
  });

  it("returns no keys for plain messages", () => {
    expect(durationKeysForItem({ type: "message", id: "m" })).toEqual([]);
  });
});

describe("isStaleBlockDurationEvent", () => {
  it("flags events from a different session", () => {
    expect(isStaleBlockDurationEvent("s-old", "s-active")).toBe(true);
  });

  it("accepts events matching the active session", () => {
    expect(isStaleBlockDurationEvent("s-active", "s-active")).toBe(false);
  });

  it("stays permissive when either id is missing or malformed", () => {
    // Missing ids must keep the legacy accept behaviour: a stream
    // without session ownership info (or before the session identity
    // resolved) is not provably stale.
    expect(isStaleBlockDurationEvent("", "s-active")).toBe(false);
    expect(isStaleBlockDurationEvent(undefined, "s-active")).toBe(false);
    expect(isStaleBlockDurationEvent("s-old", "")).toBe(false);
    expect(isStaleBlockDurationEvent("s-old", undefined)).toBe(false);
    expect(isStaleBlockDurationEvent(123, "s-active")).toBe(false);
  });
});

describe("extractBlockDurationsFromCards", () => {
  const assistantMessage = (
    durations: Record<string, number>,
  ): IAgentScopeRuntimeWebUIMessage =>
    ({
      id: "msg-1",
      role: "assistant",
      cards: [
        {
          code: "AgentScopeRuntimeResponseCard",
          data: {
            output: [
              { type: "reasoning", id: "r1", metadata: {} },
              {
                type: "message",
                id: "m1",
                metadata: {
                  original_id: "agent-1",
                  metadata: { [BLOCK_DURATIONS_META_KEY]: durations },
                },
              },
            ],
          },
        },
      ],
    }) as unknown as IAgentScopeRuntimeWebUIMessage;

  it("collects durations across assistant cards", () => {
    const merged = extractBlockDurationsFromCards([
      assistantMessage({ "call-1": 100 }),
      assistantMessage({ "call-2": 200, "reasoning:agent-2": 50 }),
    ]);
    expect(merged).toEqual({
      "call-1": 100,
      "call-2": 200,
      "reasoning:agent-2": 50,
    });
  });

  it("returns empty without metadata", () => {
    const msg = {
      id: "x",
      role: "assistant",
      cards: [{ code: "AgentScopeRuntimeResponseCard", data: { output: [] } }],
    } as unknown as IAgentScopeRuntimeWebUIMessage;
    expect(extractBlockDurationsFromCards([msg])).toEqual({});
  });
});

describe("blockDurationStore", () => {
  beforeEach(() => {
    useBlockDurationStore.getState().reset();
    useBlockDurationStore.setState({ activityStartedAt: new Map() });
  });

  it("records SSE block durations", () => {
    useBlockDurationStore.getState().setBlockDuration("env-1", 1234);
    expect(useBlockDurationStore.getState().durations["env-1"]).toBe(1234);
  });

  it("hydrates history entries and keeps live entries", () => {
    useBlockDurationStore.getState().setBlockDuration("env-1", 10);
    useBlockDurationStore
      .getState()
      .setBlockDurations({ "reasoning:agent-1": 20, "call-1": 30 });
    expect(useBlockDurationStore.getState().durations).toEqual({
      "env-1": 10,
      "reasoning:agent-1": 20,
      "call-1": 30,
    });
  });

  it("markActivityStarted is first-write-wins", () => {
    useBlockDurationStore.getState().markActivityStarted("r1");
    const first = useBlockDurationStore.getState().activityStartedAt.get("r1");
    expect(typeof first === "number").toBe(true);
    // A replayed in_progress event after reconnect must not move the
    // real start.
    useBlockDurationStore.getState().markActivityStarted("r1");
    expect(useBlockDurationStore.getState().activityStartedAt.get("r1")).toBe(
      first,
    );
  });

  it("evicts the oldest activity start beyond the 200-entry cap", () => {
    for (let i = 0; i < 201; i++) {
      useBlockDurationStore.getState().markActivityStarted(`r${i}`);
    }
    const starts = useBlockDurationStore.getState().activityStartedAt;
    expect(starts.size).toBe(200);
    expect(starts.has("r0")).toBe(false);
    expect(starts.has("r1")).toBe(true);
    expect(starts.has("r200")).toBe(true);
  });

  it("reset clears durations but keeps activity starts", () => {
    useBlockDurationStore.getState().setBlockDuration("env-1", 1234);
    useBlockDurationStore.getState().markActivityStarted("r1");
    useBlockDurationStore.getState().reset();
    // Durations are re-hydrated from history on session switch...
    expect(useBlockDurationStore.getState().durations).toEqual({});
    // ...but the in-memory live-clock anchor must survive the switch,
    // otherwise a re-mounted ActivityGroup restarts its clock.
    expect(useBlockDurationStore.getState().activityStartedAt.has("r1")).toBe(
      true,
    );
  });
});
