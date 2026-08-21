import type { IAgentScopeRuntimeWebUIMessage } from "@agentscope-ai/chat";

/** Metadata key written by the backend onto the turn-closing assistant. */
export const BLOCK_DURATIONS_META_KEY = "qwenpaw_block_durations";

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

/**
 * Read ``qwenpaw_block_durations`` from backend message metadata.
 * Handles both the direct payload and the history wrapper shape
 * ``{ original_id, metadata: { qwenpaw_block_durations, ... } }``.
 */
export function extractBlockDurationsFromBackendMetadata(
  meta: unknown,
): Record<string, number> | null {
  if (!meta || typeof meta !== "object") return null;
  const wrapper = meta as Record<string, unknown>;
  const direct = parseDurationMap(wrapper[BLOCK_DURATIONS_META_KEY]);
  if (direct) return direct;
  const inner = wrapper.metadata;
  if (inner && typeof inner === "object") {
    return parseDurationMap(
      (inner as Record<string, unknown>)[BLOCK_DURATIONS_META_KEY],
    );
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
 * Candidate duration-store keys for a response output item. Reasoning
 * blocks are keyed by the live envelope msg id or the persisted
 * ``reasoning:<agentscope_msg_id>`` (history ``metadata.original_id``);
 * ``occurrence`` disambiguates multiple thinking blocks that share one
 * agentscope msg id (``#1``, ``#2`` suffixes, matching the backend).
 * Tool blocks are keyed by their ``call_id``.
 */
export function durationKeysForItem(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  item: any,
  occurrence = 0,
): string[] {
  if (item?.type === "reasoning") {
    const keys: string[] = [];
    if (item.id) keys.push(String(item.id));
    const originalId = item?.metadata?.original_id;
    if (originalId) {
      const suffix = occurrence > 0 ? `#${occurrence}` : "";
      keys.push(
        `${REASONING_KEY_PREFIX}${String(originalId)}${suffix}`,
      );
    }
    return keys;
  }
  for (const content of item?.content ?? []) {
    const callId = content?.data?.call_id;
    if (callId) return [String(callId)];
  }
  return [];
}
