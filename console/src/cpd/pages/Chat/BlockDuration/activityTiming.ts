/**
 * useActivityTiming — collapsible activity-group timing state machine.
 *
 * Single source of the fork ActivityGroup semantics: a think/tool group is
 * ONE timing unit. While the response is still streaming the group stays
 * "working" — even when text is already printing after it, because that
 * text may still turn out to be an intermediate ReAct output that folds
 * back into the group. Only a hard terminal state of the response
 * (completed/failed/canceled), or the grace timer after the stream
 * stopped with NOTHING following the group, finalizes it. A conservative
 * latch keeps the group working through transient `generating` dips
 * between model calls of a multi-step turn.
 *
 * The finalized elapsed follows a priority chain: the backend-persisted
 * whole-turn wall duration (`qwenpaw_turn_duration`), then the frozen
 * live clock (the SSE stream does not carry the persisted field), then
 * the sum of precise per-block durations (legacy history data).
 *
 * UI-free by design: both the chat consumer (LazyAccordion via vendor
 * Accordion) and the share consumer (ShareActivityGroup self-drawn
 * header) mount `<ActivityElapsed>` with the same className contract.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useBlockDurationStore } from "./blockDurationStore";
import { durationKeysForItem } from "./blockDurations";

export type ActivityPhase = "working" | "completed" | "failed" | "canceled";

export interface ActivityTimingInput {
  /** Messages inside the group (drives the precise sum and the live-clock key). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  items: any[];
  /** Live-clock key in the store; defaults to ``items[0].id``. */
  activityGroupKey?: string;
  /**
   * Card-level duration-key resolver. When provided, occurrence counting
   * for thinking blocks is scoped to the whole response card (not per
   * group), so blocks split across groups by interleaved text keep
   * incrementing their ``#n`` suffix correctly.
   */
  resolveDurationKeys?: (item: unknown) => string[];
  /** Whether the whole response is still streaming (in_progress/created). */
  generating: boolean;
  /** Hard terminal state of the response (completed/failed/canceled). */
  settled: boolean;
  /** Whether formal content already follows this group (grace gate only). */
  hasFollowingContent: boolean;
  /** Whether an ERROR block follows this group — marks the group failed. */
  hasFollowingError?: boolean;
  /** Raw response status; "canceled" renders the canceled state. */
  responseStatus?: string;
  /** Persisted whole-turn wall duration (ms) from ``qwenpaw_turn_duration``. */
  turnWallDurationMs?: number | null;
  /**
   * Wall-clock timestamp (Date.now) of the response's settle transition,
   * supplied by the consumer that survives the settle remount. The steps
   * accordion remounts at the settle render (its React key embeds the
   * display mode + status, both flip), so the in-place working →
   * finalized observation cannot run there — without this timestamp the
   * finalized badge would drop to the per-block sum and visibly jump
   * DOWN from the live counter (the sum excludes the final answer's
   * print time). Null for history replay (no transition observed).
   */
  settleAtMs?: number | null;
  /** Static duration map; when provided the zustand store is bypassed. */
  staticDurations?: Record<string, number>;
}

export interface ActivityTiming {
  phase: ActivityPhase;
  /** Milliseconds to display: live value while working, priority-chain result once finalized; null when nothing is recorded. */
  elapsed: number | null;
  /** Phase-driven default expansion (user overrides live in the consumer). */
  phaseDefaultOpen: boolean;
  /** Whether the live clock is ticking (consumer may mount a 1s interval). */
  ticking: boolean;
}

// Empirical grace period, not a spec value: must stay longer than the
// longest stream silence between model calls of a multi-step turn, or a
// still-resumable group finalizes early. Lowering it risks that flicker;
// raising it only delays finalize for genuinely abandoned streams.
const GRACE_SETTLE_MS = 5000;

export function useActivityTiming(input: ActivityTimingInput): ActivityTiming {
  const {
    items,
    activityGroupKey,
    resolveDurationKeys,
    generating,
    settled,
    hasFollowingContent,
    hasFollowingError,
    responseStatus,
    turnWallDurationMs,
    settleAtMs,
    staticDurations,
  } = input;

  const storeDurations = useBlockDurationStore((s) => s.durations);
  const durations = staticDurations ?? storeDurations;

  // Latch: once observed working, transient `generating` dips between
  // model calls of a multi-step turn must not flicker the group to
  // "completed". Released only by terminal states.
  const latchRef = useRef(false);
  // Safety net: if streaming stops and nothing ever follows the group,
  // finalize after a grace period instead of spinning forever.
  const [graceSettled, setGraceSettled] = useState(false);

  if (generating && !settled) latchRef.current = true;

  // Conservative working state: while the stream is alive the group is
  // ALWAYS in progress — following text may still fold back in — so
  // hasFollowingContent no longer participates here (it only gates the
  // grace timer). Only a hard terminal state (settled / grace settle)
  // finalizes the group.
  const working = latchRef.current && !settled && !graceSettled;

  // Terminal outcome: an ERROR block after the group marks failure; a
  // canceled response marks cancellation. Both take precedence over the
  // completed presentation.
  const failed = hasFollowingError ?? false;
  const canceled = !failed && settled && responseStatus === "canceled";

  useEffect(() => {
    // Arm the settle timer only while latched with the stream stopped
    // and no following content yet (turn may still resume between model
    // calls). Normal turns finalize via the settled terminal state;
    // content following the group keeps the timer disarmed.
    if (generating || hasFollowingContent || settled || !latchRef.current) {
      return undefined;
    }
    const id = window.setTimeout(() => setGraceSettled(true), GRACE_SETTLE_MS);
    return () => window.clearTimeout(id);
  }, [generating, hasFollowingContent, settled]);

  // The stream resumed after a transient stop (multi-step turn,
  // reconnect): roll back the grace settle so the group re-opens.
  useEffect(() => {
    if (generating) {
      setGraceSettled(false);
    }
  }, [generating]);

  // Sum of precise backend-measured durations; null when nothing recorded.
  const preciseTotal = useMemo(() => {
    let total = 0;
    let found = false;
    // Legacy fallback (no card-level resolver): per-group occurrence
    // counting. Multiple thinking blocks can share one agentscope msg
    // id; the #n occurrence suffix keeps each block's duration distinct
    // (backend persists the same scheme).
    const occurrenceByOriginalId: Record<string, number> = {};
    for (const item of items) {
      let keys: string[];
      if (resolveDurationKeys) {
        keys = resolveDurationKeys(item);
      } else {
        let occurrence = 0;
        if (item?.type === "reasoning") {
          const originalId = item?.metadata?.original_id;
          if (originalId) {
            occurrence = occurrenceByOriginalId[originalId] ?? 0;
            occurrenceByOriginalId[originalId] = occurrence + 1;
          }
        }
        keys = durationKeysForItem(item, occurrence);
      }
      for (const key of keys) {
        const value = durations[key];
        if (typeof value === "number") {
          total += value;
          found = true;
          break;
        }
      }
    }
    return found ? total : null;
  }, [items, durations, resolveDurationKeys]);

  // The live clock starts ONCE when the group mounts and is never reset:
  // individual think/tool blocks finishing must not restart the counter.
  // On a plain first mount there is nothing recorded yet and Date.now()
  // is used; after switching back to a still-streaming session the
  // consumer re-mounts and resumes from the persisted start (captured at
  // the group's first in_progress delta), so the live counter does not
  // restart at the reconnect moment.
  const groupKey =
    activityGroupKey ?? String((items[0] as { id?: unknown })?.id ?? "");
  const persistedStart = useBlockDurationStore((s) =>
    s.activityStartedAt.get(groupKey),
  );
  const startedAtRef = useRef<number>(
    typeof persistedStart === "number" ? persistedStart : Date.now(),
  );
  // When working flips true -> false (terminal state / grace settle) we
  // freeze the elapsed time at that boundary so the finalized header has
  // a fallback if the backend block_duration events haven't landed yet.
  // The settle freeze also covers the accordion REMOUNT case: the block
  // key changes at the settle render, so a replacement instance mounts
  // straight into the finalized state and freezes from ``settleAtMs``.
  // When working flips back to true (stream resumed after a grace
  // settle), the stale freeze is dropped so the clock re-freezes at the
  // NEW end time.
  const frozenElapsedRef = useRef<number | null>(null);
  const prevWorkingRef = useRef(working);
  if (working) {
    frozenElapsedRef.current = null;
  } else if (frozenElapsedRef.current === null) {
    // Freeze at the moment the group stops working: observed in place
    // (previous render still working — e.g. the grace timer finalizing a
    // stalled stream), or at the consumer-supplied settle timestamp when
    // the accordion REMOUNTS straight into the finalized state — the
    // settle render changes the block key (display mode + status flip),
    // so the in-place observation never runs there. Without a freeze
    // source (history replay) the value stays null and the chain falls
    // through to the persisted / summed values.
    const endAt = settleAtMs ?? (prevWorkingRef.current ? Date.now() : null);
    if (endAt !== null) {
      frozenElapsedRef.current = Math.max(endAt - startedAtRef.current, 0);
    }
  }
  prevWorkingRef.current = working;

  // The live counter needs the 1s tick while working (it always ticks —
  // including while following text prints, since that text may still be
  // an intermediate ReAct output and the turn keeps running).
  const ticking = working;
  const [, forceTick] = useState(0);
  useEffect(() => {
    if (!ticking) return undefined;
    const id = window.setInterval(() => forceTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [ticking]);

  const workingElapsed = Math.max(Date.now() - startedAtRef.current, 0);
  // Priority chain: persisted whole-turn wall duration > frozen live
  // wall clock > summed precise block durations.
  const completedElapsed =
    turnWallDurationMs ??
    (frozenElapsedRef.current !== null
      ? frozenElapsedRef.current
      : preciseTotal);

  const phase: ActivityPhase = working
    ? "working"
    : failed
    ? "failed"
    : canceled
    ? "canceled"
    : "completed";

  return {
    phase,
    elapsed: working ? workingElapsed : completedElapsed,
    phaseDefaultOpen: working || failed || canceled,
    ticking,
  };
}
