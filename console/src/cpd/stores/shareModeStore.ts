import { create } from "zustand";
import type { ShareLimits } from "@/cpd/api/share";

/**
 * Share-mode state for the Chat page.
 *
 * In share mode the user selects whole conversation rounds (a user
 * message + its assistant reply) via checkboxes injected to the left
 * of each round, then triggers a share channel from the bottom bar.
 *
 * `selectedRoundIds` stores the SDK message id of each selected round's
 * **user message** (the user card id, which is the backend message id
 * preserved by buildUserCard).  The ShareController on the backend
 * resolves these to the full message list server-side.
 */

/**
 * A single conversation round in share mode: one user message + its
 * paired assistant reply.  Stored in `rounds` so both ShareConversationList
 * and ShareChannelBar can read from the same source — avoids the trap of
 * each component independently querying the SDK ref (which is cleared
 * after the WebUI unmounts).
 */
export interface ShareRound {
  id: string;
  userMsg?: {
    id?: string;
    role?: string;
    cards?: Array<{ id?: string; code?: string; data?: unknown }>;
    msgStatus?: "finished" | "generating" | "interrupted" | "error";
  };
  assistantMsg?: {
    id?: string;
    role?: string;
    cards?: Array<{ id?: string; code?: string; data?: unknown }>;
    msgStatus?: "finished" | "generating" | "interrupted" | "error";
  };
}

interface ShareModeState {
  /** Whether share-selection mode is currently active. */
  isShareMode: boolean;
  /** All rounds captured at enter() time.  Source of truth for both
   *  ShareConversationList and ShareChannelBar. */
  rounds: ShareRound[];
  /** Chat name shown in the share-mode header.  Fetched by index.tsx on
   *  enter via chatApi.getChat; cleared on exit. */
  chatName: string;
  /** SDK message ids of the user-card that opens each selected round. */
  selectedRoundIds: string[];
  /** The round id the user clicked the share button on — drives both the
   *  initial scroll in share mode and the restore scroll when exiting back
   *  to chat mode.  Stored separately from selectedRoundIds because the
   *  user may toggle selections without changing the "anchor" round. */
  entryRoundId: string | null;
  /** Remote file keys the user has chosen to exclude from the share. */
  excludedFileKeys: string[];
  /** Absolute paths of file-tracker products (会话产物) the user opted IN to
   *  upload alongside the share.  Empty by default (opt-in). */
  includedArtifactPaths: string[];
  /** Server-side limits (fetched once per share-mode entry). */
  limits: ShareLimits | null;
  /** Total bytes of currently selected files (message files + artifacts). */
  selectedFileBytes: number;
  /** Number of selected files exceeding the single-file limit. */
  selectedOversizedCount: number;
  /** Whether the source session's live context has been compacted. */
  compacted: boolean;
  /** Enter share mode.  The caller passes the precomputed rounds list
   *  (built from the SDK's in-memory messages) and optionally the id
   *  of the round the user clicked. */
  enter: (rounds: ShareRound[], defaultRoundId?: string) => void;
  /** Set the chat name once it's been fetched. */
  setChatName: (name: string) => void;
  /** Exit share mode and clear all selections. */
  exit: () => void;
  /** Toggle a round's checkbox. */
  toggleRound: (userId: string) => void;
  /** Select all rounds (caller passes the full id list). */
  selectAll: (allIds: string[]) => void;
  /** Clear all selections but stay in share mode. */
  clearAll: () => void;
  /** Toggle a file key in/out of the excluded set. */
  toggleFileKey: (key: string) => void;
  /** Reset excluded files (e.g. when round selection changes). */
  clearExcluded: () => void;
  /** Toggle a file-tracker product path in/out of the included (opt-in) set. */
  toggleArtifactPath: (path: string) => void;
  /** Cache the limits returned by GET /shares/limits. */
  setLimits: (limits: ShareLimits) => void;
  /** Update aggregate selection stats (bytes + oversized count). */
  setFileSelectionStats: (bytes: number, oversizedCount: number) => void;
  /** Cache whether the source session is compacted. */
  setCompacted: (compacted: boolean) => void;
}

export const useShareModeStore = create<ShareModeState>((set) => ({
  isShareMode: false,
  rounds: [],
  chatName: "",
  selectedRoundIds: [],
  entryRoundId: null,
  excludedFileKeys: [],
  includedArtifactPaths: [],
  limits: null,
  selectedFileBytes: 0,
  selectedOversizedCount: 0,
  compacted: false,

  enter: (rounds: ShareRound[], defaultRoundId?: string) =>
    set({
      isShareMode: true,
      rounds,
      selectedRoundIds: defaultRoundId ? [defaultRoundId] : [],
      entryRoundId: defaultRoundId ?? null,
      excludedFileKeys: [],
      includedArtifactPaths: [],
      selectedFileBytes: 0,
      selectedOversizedCount: 0,
      compacted: false,
    }),

  setChatName: (name: string) => set({ chatName: name }),

  exit: () =>
    set({
      isShareMode: false,
      rounds: [],
      chatName: "",
      selectedRoundIds: [],
      entryRoundId: null,
      excludedFileKeys: [],
      includedArtifactPaths: [],
      limits: null,
      selectedFileBytes: 0,
      selectedOversizedCount: 0,
      compacted: false,
    }),

  toggleRound: (userId: string) =>
    set((state) => {
      const exists = state.selectedRoundIds.includes(userId);
      return {
        selectedRoundIds: exists
          ? state.selectedRoundIds.filter((id) => id !== userId)
          : [...state.selectedRoundIds, userId],
      };
    }),

  selectAll: (allIds: string[]) => set({ selectedRoundIds: allIds.slice() }),

  clearAll: () => set({ selectedRoundIds: [] }),

  toggleFileKey: (key: string) =>
    set((state) => {
      const exists = state.excludedFileKeys.includes(key);
      return {
        excludedFileKeys: exists
          ? state.excludedFileKeys.filter((k) => k !== key)
          : [...state.excludedFileKeys, key],
      };
    }),

  clearExcluded: () => set({ excludedFileKeys: [] }),

  toggleArtifactPath: (path: string) =>
    set((state) => {
      const exists = state.includedArtifactPaths.includes(path);
      return {
        includedArtifactPaths: exists
          ? state.includedArtifactPaths.filter((p) => p !== path)
          : [...state.includedArtifactPaths, path],
      };
    }),

  setLimits: (limits: ShareLimits) => set({ limits }),

  setFileSelectionStats: (bytes: number, oversizedCount: number) =>
    set({
      selectedFileBytes: bytes,
      selectedOversizedCount: oversizedCount,
    }),

  setCompacted: (compacted: boolean) => set({ compacted }),
}));
