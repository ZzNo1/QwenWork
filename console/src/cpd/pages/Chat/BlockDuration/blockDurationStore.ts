import { create } from "zustand";

/**
 * Precise per-block durations (milliseconds) for the activity-group
 * collapse UI. Keys are stable block identifiers:
 *
 * - Live reasoning blocks: envelope message id (matches ``item.id``).
 * - History reasoning blocks: ``reasoning:<agentscope_msg_id>`` (matches
 *   ``reasoning:<metadata.original_id>`` of history REASONING messages).
 * - Tool calls (live + history): bare ``tool_call_id`` (matches
 *   ``content[].data.call_id``).
 */
interface BlockDurationStore {
  durations: Record<string, number>;
  /**
   * Wall-clock start (Date.now()) of each live activity group, keyed by
   * the group's first envelope message id. Survives session switches
   * (unlike ``durations``) so an ActivityGroup re-mounted after
   * switching back resumes its live clock from the true start instead
   * of restarting at the reconnect moment. Bounded FIFO eviction.
   */
  activityStartedAt: Map<string, number>;
  setBlockDuration: (key: string, durationMs: number) => void;
  setBlockDurations: (entries: Record<string, number>) => void;
  /**
   * Record the start of an activity group. First write wins — replayed
   * in_progress events after a reconnect must NOT overwrite the real
   * start captured when the event first arrived live.
   */
  markActivityStarted: (groupKey: string) => void;
  reset: () => void;
}

const MAX_ACTIVITY_STARTS = 200;

export const useBlockDurationStore = create<BlockDurationStore>((set) => ({
  durations: {},
  activityStartedAt: new Map(),
  setBlockDuration: (key, durationMs) =>
    set((state) => ({
      durations: { ...state.durations, [key]: durationMs },
    })),
  setBlockDurations: (entries) =>
    set((state) => ({
      durations: { ...state.durations, ...entries },
    })),
  markActivityStarted: (groupKey) =>
    set((state) => {
      if (state.activityStartedAt.has(groupKey)) return state;
      const next = new Map(state.activityStartedAt);
      next.set(groupKey, Date.now());
      if (next.size > MAX_ACTIVITY_STARTS) {
        const oldest = next.keys().next().value;
        if (oldest !== undefined) next.delete(oldest);
      }
      return { activityStartedAt: next };
    }),
  // NOTE: intentionally does NOT clear activityStartedAt — it is the
  // in-memory anchor for resuming live clocks after switching back to
  // a still-streaming session; durations are re-hydrated from history,
  // starts are not persisted anywhere else.
  reset: () => set({ durations: {} }),
}));
