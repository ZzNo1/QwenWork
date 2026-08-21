/**
 * Pure grouping logic for the chat activity-group collapse feature.
 *
 * Consecutive REASONING / tool-family output items are aggregated into
 * "activity" segments so the renderer can wrap them in a collapsible
 * group. MESSAGE (formal answer text), ERROR and MCP approval requests
 * stay outside groups.
 */

/** Message types that belong to the collapsible activity group. */
export const ACTIVITY_ITEM_TYPES: ReadonlySet<string> = new Set([
  "reasoning",
  "plugin_call",
  "plugin_call_output",
  "tool_call",
  "tool_call_output",
  "function_call",
  "function_call_output",
  "component_call",
  "component_call_output",
  "mcp_call",
  "mcp_call_output",
]);

export type ActivitySegment<T> =
  | { kind: "activity"; items: T[] }
  | { kind: "single"; item: T };

/**
 * Decide whether an activity group is still "working".
 *
 * The group is ONE timing unit. It stays in progress until formal answer
 * content is rendered after it, or the turn reaches a hard terminal
 * state. Individual block statuses must NOT drive this — between one
 * block finishing and the next arriving the group would otherwise
 * flicker to "Completed" and reset its live counter.
 *
 * ``wasEverWorking`` is a latch owned by the component: some runtimes
 * briefly flip the response status to ``completed`` between two model
 * calls of a multi-step ReAct turn; once the group has been observed
 * working, transient ``generating`` dips keep it working. The component
 * additionally arms a settle timer so a turn that ends without any
 * following content cannot spin forever.
 */
export function isActivityGroupWorking(opts: {
  /** The response as a whole is still streaming (in_progress/created). */
  generating: boolean;
  /** Formal content (MESSAGE etc.) already rendered after this group. */
  hasFollowingContent: boolean;
  /** Hard terminal state (failed/canceled/settled) — always finalizes. */
  settled?: boolean;
  /** Latch: the group was observed working earlier in this mount. */
  wasEverWorking?: boolean;
}): boolean {
  if (opts.settled) return false;
  if (opts.hasFollowingContent) return false;
  return opts.generating || Boolean(opts.wasEverWorking);
}

/**
 * Split an ordered item list into segments of consecutive activity items
 * and pass-through single items. HEARTBEAT items are dropped (vendor
 * renders null for them).
 */
export function groupActivitySegments<T extends { type?: string }>(
  items: T[],
): Array<ActivitySegment<T>> {
  const segments: Array<ActivitySegment<T>> = [];
  let current: T[] | null = null;
  for (const item of items) {
    if (item?.type === "heartbeat") continue;
    if (item?.type && ACTIVITY_ITEM_TYPES.has(item.type)) {
      if (!current) {
        current = [];
        segments.push({ kind: "activity", items: current });
      }
      current.push(item);
    } else {
      current = null;
      segments.push({ kind: "single", item });
    }
  }
  return segments;
}
