import type { IAgentScopeRuntimeWebUIMessage } from "@agentscope-ai/chat";

/** Metadata key written by the backend onto the turn-closing assistant. */
export const BLOCK_DURATIONS_META_KEY = "qwenpaw_block_durations";

/** Metadata key for the persisted whole-turn wall duration (int ms). */
export const TURN_DURATION_META_KEY = "qwenpaw_turn_duration";

/** Prefix for persisted reasoning entries (keyed by agentscope msg id). */
export const REASONING_KEY_PREFIX = "reasoning:";

const CARD_RESPONSE = "AgentScopeRuntimeResponseCard";

function parseDurationMap(raw: unknown): Record<string, number> | null {
  if (!raw || typeof raw !== "object") return null;
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      out[key] = value;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function parseDurationValue(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
    return raw;
  }
  return null;
}

/**
 * Read a metadata value, trying the direct payload first, then the
 * history wrapper shape ``{ original_id, metadata: { ... } }``.
 * Returns the first candidate that ``parse`` accepts.
 */
function readBackendMetaValue<T>(
  meta: unknown,
  key: string,
  parse: (raw: unknown) => T | null,
): T | null {
  if (!meta || typeof meta !== "object") return null;
  const wrapper = meta as Record<string, unknown>;
  const direct = parse(wrapper[key]);
  if (direct !== null) return direct;
  const inner = wrapper.metadata;
  if (inner && typeof inner === "object") {
    return parse((inner as Record<string, unknown>)[key]);
  }
  return null;
}

/**
 * Read ``qwenpaw_block_durations`` from backend message metadata.
 * Handles both the direct payload and the history wrapper shape
 * ``{ original_id, metadata: { qwenpaw_block_durations, ... } }``.
 */
export function extractBlockDurationsFromBackendMetadata(
  meta: unknown,
): Record<string, number> | null {
  return readBackendMetaValue(meta, BLOCK_DURATIONS_META_KEY, parseDurationMap);
}

/**
 * Read the persisted whole-turn wall duration ``qwenpaw_turn_duration``
 * (int ms) from a response card's output items. The backend writes it
 * into the turn-closing assistant item metadata (same shapes as the
 * block durations); the live SSE stream does not carry it. Returns
 * null when no valid value is recorded.
 */
export function extractTurnDurationFromResponse(
  data: { output?: unknown } | null | undefined,
): number | null {
  const output = data?.output;
  if (!Array.isArray(output)) return null;
  for (const item of output) {
    const value = readBackendMetaValue(
      (item as { metadata?: unknown })?.metadata,
      TURN_DURATION_META_KEY,
      parseDurationValue,
    );
    if (value !== null) return value;
  }
  return null;
}

/**
 * Collect persisted block durations from every assistant response card in
 * a history message list. Keys are globally unique per block, so merging
 * all turns into one flat map is safe.
 */
export function extractBlockDurationsFromCards(
  messages: IAgentScopeRuntimeWebUIMessage[],
): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const msg of messages) {
    if (msg.role !== "assistant") continue;
    const card = (
      msg.cards as
        | Array<{ code?: string; data?: Record<string, unknown> }>
        | undefined
    )?.find((c) => c?.code === CARD_RESPONSE);
    const output = card?.data?.output;
    if (!Array.isArray(output)) continue;
    for (const item of output) {
      const map = extractBlockDurationsFromBackendMetadata(
        (item as { metadata?: unknown })?.metadata,
      );
      if (map) Object.assign(merged, map);
    }
  }
  return merged;
}

/** Format milliseconds as ``Xs`` or ``XmYYs`` (e.g. ``8m12s``). */
export function formatBlockDuration(durationMs: number): string {
  const totalSeconds = Math.max(1, Math.floor(durationMs / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m${String(seconds).padStart(2, "0")}s`;
}

/**
 * Whether a ``block_duration`` SSE event belongs to a session other
 * than the currently active one. A stream from a previously viewed
 * session can still deliver buffered events after the user switched
 * away (session load resets the store but cannot stop the old stream);
 * such events must not pollute the newly loaded session's durations.
 * Missing/empty ids never count as stale (keep the permissive legacy
 * behaviour when the backend or session identity is unavailable).
 */
export function isStaleBlockDurationEvent(
  eventSessionId: unknown,
  activeSessionId: unknown,
): boolean {
  return (
    typeof eventSessionId === "string" &&
    eventSessionId !== "" &&
    typeof activeSessionId === "string" &&
    activeSessionId !== "" &&
    eventSessionId !== activeSessionId
  );
}

/**
 * Candidate duration-store keys for a response output item. Reasoning
 * blocks prefer the explicit ``metadata.duration_key`` written by the
 * backend history converter (stable 1:1 mapping); when absent (live
 * items, legacy persisted sessions) fall back to the live envelope msg
 * id / the persisted ``reasoning:<agentscope_msg_id>`` key derived from
 * history ``metadata.original_id``. ``occurrence`` disambiguates
 * multiple thinking blocks that share one agentscope msg id (``#1``,
 * ``#2`` suffixes, matching the backend). Tool blocks are keyed by
 * their ``call_id``.
 */
export function durationKeysForItem(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  item: any,
  occurrence = 0,
): string[] {
  if (item?.type === "reasoning") {
    // Explicit key wins exclusively: falling through to the derived
    // keys could resolve a different block's duration.
    const explicit = item?.metadata?.duration_key;
    if (typeof explicit === "string" && explicit) {
      return [explicit];
    }
    const keys: string[] = [];
    if (item.id) keys.push(String(item.id));
    const originalId = item?.metadata?.original_id;
    if (originalId) {
      const suffix = occurrence > 0 ? `#${occurrence}` : "";
      keys.push(`${REASONING_KEY_PREFIX}${String(originalId)}${suffix}`);
    }
    return keys;
  }
  for (const content of item?.content ?? []) {
    const callId = content?.data?.call_id;
    if (callId) return [String(callId)];
  }
  return [];
}
