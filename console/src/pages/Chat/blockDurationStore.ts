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
  setBlockDuration: (key: string, durationMs: number) => void;
  setBlockDurations: (entries: Record<string, number>) => void;
  reset: () => void;
}

export const useBlockDurationStore = create<BlockDurationStore>((set) => ({
  durations: {},
  setBlockDuration: (key, durationMs) =>
    set((state) => ({
      durations: { ...state.durations, [key]: durationMs },
    })),
  setBlockDurations: (entries) =>
    set((state) => ({
      durations: { ...state.durations, ...entries },
    })),
  reset: () => set({ durations: {} }),
}));
