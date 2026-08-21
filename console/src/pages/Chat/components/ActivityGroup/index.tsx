/**
 * ActivityGroup — collapsible wrapper around consecutive think/tool blocks.
 *
 * The group is treated as ONE timing unit. While the response is still
 * streaming and no formal answer has arrived after the group, it stays
 * expanded with a loading spinner and a live-ticking elapsed counter that
 * starts once at mount and never resets between individual blocks. Only
 * when the formal answer arrives (or streaming ends) does it collapse to
 * a single "Completed · elapsed" header; clicking the header expands it.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CaretRightOutlined, LoadingOutlined } from "@ant-design/icons";
import VendorReasoningOriginal from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Reasoning";
import VendorToolOriginal from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Tool";
import { isActivityGroupWorking } from "../../activityGrouping";
import { useBlockDurationStore } from "../../blockDurationStore";
import {
  durationKeysForItem,
  formatBlockDuration,
} from "../../blockDurations";
import styles from "./index.module.less";

const VendorReasoning = VendorReasoningOriginal as React.ComponentType<{
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
}>;
const VendorTool = VendorToolOriginal as React.ComponentType<{
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
}>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ActivityItem = any;

export function ActivityGroup(props: {
  items: ActivityItem[];
  /** Whether the whole response is still streaming (in_progress/created). */
  generating: boolean;
  /** Hard terminal state of the response (failed/canceled). */
  settled: boolean;
  /** Whether formal content (MESSAGE etc.) already follows this group. */
  hasFollowingContent: boolean;
}) {
  const { items, generating, settled, hasFollowingContent } = props;
  const { t } = useTranslation();
  const durations = useBlockDurationStore((s) => s.durations);

  // Latch: once observed working, transient `generating` dips between
  // model calls of a multi-step turn must not flicker the group to
  // "Completed". Released only by following content / terminal states.
  const latchRef = useRef(false);
  // Safety net: if streaming stops and nothing ever follows the group,
  // finalize after a grace period instead of spinning forever.
  const [graceSettled, setGraceSettled] = useState(false);

  const live = generating && !hasFollowingContent && !settled;
  if (live) latchRef.current = true;

  const working = isActivityGroupWorking({
    generating,
    hasFollowingContent,
    settled: settled || graceSettled,
    wasEverWorking: latchRef.current,
  });

  useEffect(() => {
    // Arm the settle timer only while latched with the stream stopped
    // and no following content yet (turn may still resume between model
    // calls). Normal turns resolve via hasFollowingContent long before.
    if (generating || hasFollowingContent || settled || !latchRef.current) {
      return undefined;
    }
    const id = window.setTimeout(() => setGraceSettled(true), 5000);
    return () => window.clearTimeout(id);
  }, [generating, hasFollowingContent, settled]);

  // Sum of precise backend-measured durations; null when nothing recorded.
  const preciseTotal = useMemo(() => {
    let total = 0;
    let found = false;
    // Multiple thinking blocks can share one agentscope msg id; the #n
    // occurrence suffix keeps each block's duration distinct (backend
    // persists the same scheme). Items of one assistant message are
    // consecutive, so per-group counting stays aligned.
    const occurrenceByOriginalId: Record<string, number> = {};
    for (const item of items) {
      let occurrence = 0;
      if (item?.type === "reasoning") {
        const originalId = item?.metadata?.original_id;
        if (originalId) {
          occurrence = occurrenceByOriginalId[originalId] ?? 0;
          occurrenceByOriginalId[originalId] = occurrence + 1;
        }
      }
      for (const key of durationKeysForItem(item, occurrence)) {
        const value = durations[key];
        if (typeof value === "number") {
          total += value;
          found = true;
          break;
        }
      }
    }
    return found ? total : null;
  }, [items, durations]);

  // null = follow the automatic behaviour (expanded while working,
  // collapsed once done); boolean = explicit user override.
  const [manualExpanded, setManualExpanded] = useState<boolean | null>(null);
  const expanded = manualExpanded ?? working;

  // The live clock starts ONCE when the group mounts and is never reset:
  // individual think/tool blocks finishing must not restart the counter.
  const startedAtRef = useRef<number>(Date.now());
  // When working flips true -> false we freeze the elapsed time so the
  // completed header has a fallback if the backend block_duration SSE
  // events haven't landed yet.
  const frozenElapsedRef = useRef<number | null>(null);
  const prevWorkingRef = useRef(working);
  if (prevWorkingRef.current && !working && frozenElapsedRef.current === null) {
    frozenElapsedRef.current = Math.max(Date.now() - startedAtRef.current, 0);
  }
  prevWorkingRef.current = working;

  const [, forceTick] = useState(0);
  useEffect(() => {
    if (!working) return undefined;
    const id = window.setInterval(() => forceTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [working]);

  const liveElapsed = working ? Date.now() - startedAtRef.current : 0;
  const completedElapsed =
    preciseTotal !== null
      ? preciseTotal
      : frozenElapsedRef.current !== null
        ? frozenElapsedRef.current
        : null;

  const toggle = () => setManualExpanded(!expanded);

  return (
    <div className={styles.activityGroup}>
      <div
        className={`${styles.header} ${working ? styles.headerWorking : ""}`}
        role="button"
        tabIndex={0}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          }
        }}
      >
        {working ? (
          <LoadingOutlined spin className={styles.statusIcon} />
        ) : (
          <CaretRightOutlined
            className={`${styles.arrow} ${
              expanded ? styles.arrowOpen : ""
            }`}
          />
        )}
        <span>
          {working
            ? t("chat.activityWorking", "Working")
            : t("chat.activityDone", "Completed")}
        </span>
        {working ? (
          <span
            className={`${styles.elapsed} ${styles.elapsedWorking}`}
          >
            {formatBlockDuration(liveElapsed)}
          </span>
        ) : (
          completedElapsed !== null && (
            <span className={styles.elapsed}>
              {formatBlockDuration(completedElapsed)}
            </span>
          )
        )}
      </div>
      {expanded && (
        <div className={styles.content}>
          {items.map((item) =>
            item?.type === "reasoning" ? (
              <VendorReasoning key={item.id} data={item} />
            ) : (
              <VendorTool key={item.id} data={item} />
            ),
          )}
        </div>
      )}
    </div>
  );
}
