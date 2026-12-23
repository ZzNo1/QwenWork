/**
 * LazyAccordion.tsx — 上游折叠组件的「折叠 + 耗时统计」扩展版。
 *
 * 变更记录：
 * - [WorkBuddy|2026-10-22] 原因：块级折叠耗时功能合并重构（此前任务） 概述：新增 timing prop / phase 覆盖 vendor status / 展开优先级 / 徽章注入 title（本次 cpd 迁移补记留痕）
 */
import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Accordion } from "@agentscope-ai/chat";
// [WorkBuddy|2026-10-22] 原因：块级折叠耗时功能迁入 cpd 隔离区 概述：activityTiming / ActivityElapsed / timing 样式 import 改指向 @/cpd（接线点，组件逻辑零改动）
import {
  useActivityTiming,
  type ActivityPhase,
  type ActivityTimingInput,
} from "@/cpd/pages/Chat/BlockDuration/activityTiming";
import ActivityElapsed from "@/cpd/pages/Chat/BlockDuration/ActivityElapsed";
import styles from "@/cpd/pages/Chat/BlockDuration/timing.module.less";

type AccordionProps = React.ComponentProps<typeof Accordion>;

interface LazyAccordionProps
  extends Omit<AccordionProps, "children" | "defaultOpen" | "open"> {
  className?: string;
  defaultOpen?: boolean;
  renderChildren: () => React.ReactElement;
  /**
   * Enables the activity-timing extension (state machine + elapsed badge).
   * When provided, the internal phase (working/completed/failed/canceled)
   * overrides the vendor ``status`` icon and an elapsed badge is injected
   * into the vendor header title, right after the step count and before
   * the expand icon. When omitted the component behaves exactly like the
   * upstream fold-only accordion.
   */
  timing?: ActivityTimingInput;
}

const HEADER_SELECTOR =
  '[class*="-accordion-group-header-open"], [class*="-accordion-group-header-close"]';
const MESSAGE_SCROLL_SELECTOR =
  '[class*="chat-anywhere-message-list-bubble-scroll"]';

type VendorStatus = AccordionProps["status"];

const PHASE_TO_VENDOR_STATUS: Record<ActivityPhase, VendorStatus> = {
  working: "generating",
  completed: "finished",
  failed: "error",
  canceled: "interrupted",
};

// Neutral input for the fold-only path: never latches, never ticks, so
// the timing hook stays inert and the accordion behaves like upstream.
const TIMING_DISABLED: ActivityTimingInput = {
  items: [],
  generating: false,
  settled: true,
  hasFollowingContent: true,
};

/**
 * Adds destroy-on-close semantics to the vendor Accordion.
 *
 * The vendor component always mounts its children and hides them with
 * `height: 0`. Keeping this adapter controlled lets closed process groups
 * avoid rendering reasoning, Markdown, and tool-card subtrees altogether.
 *
 * With ``timing`` the accordion also drives the activity-group state
 * machine: a multi-step ReAct turn stays ONE timing unit (latch + grace
 * timer), the elapsed badge renders right after the step count in the
 * header title (before the expand icon), the working phase colors the
 * title text + badge with the primary in-progress color, and the
 * default expansion follows the phase unless the user overrides it.
 */
export default function LazyAccordion({
  className,
  defaultOpen = false,
  renderChildren,
  timing,
  ...accordionProps
}: LazyAccordionProps) {
  const activity = useActivityTiming(timing ?? TIMING_DISABLED);
  const [userOverride, setUserOverride] = useState<boolean | null>(null);
  const phaseDefault = timing ? activity.phaseDefaultOpen : null;
  const open = userOverride ?? phaseDefault ?? defaultOpen;
  const rootRef = useRef<HTMLDivElement>(null);
  const pendingHeaderTopRef = useRef<number | null>(null);
  const pendingScrollerRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const previousTop = pendingHeaderTopRef.current;
    const scroller = pendingScrollerRef.current;
    pendingHeaderTopRef.current = null;
    pendingScrollerRef.current = null;
    if (previousTop === null || !scroller) return;

    const header = rootRef.current?.querySelector(HEADER_SELECTOR);
    if (!header) return;
    const topDelta = header.getBoundingClientRect().top - previousTop;
    if (Math.abs(topDelta) > 0.5) scroller.scrollTop += topDelta;
  }, [open]);

  const handleClick = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (!(event.target instanceof Element)) return;
    const header = event.target.closest(HEADER_SELECTOR);

    // The vendor contract exposes open/close header classes, but its wrapper
    // depth is not stable. Only the first (outer) header controls this group;
    // later headers belong to nested tool/reasoning accordions.
    if (
      !header ||
      header !== event.currentTarget.querySelector(HEADER_SELECTOR)
    )
      return;
    pendingHeaderTopRef.current = header.getBoundingClientRect().top;
    pendingScrollerRef.current = header.closest<HTMLElement>(
      MESSAGE_SCROLL_SELECTOR,
    );
    setUserOverride(!open);
  }, [open]);

  const vendorStatus = timing
    ? PHASE_TO_VENDOR_STATUS[activity.phase]
    : accordionProps.status;

  // The vendor header lays out [icon][title][expand icon][spacer]
  // [rightChildren] — there is no slot between the title text and the
  // expand icon, so the badge rides inside the title element itself to
  // sit right after the step count, before the expand icon. While the
  // group works, the title text and the badge share the primary
  // in-progress color; finalized groups fall back to the vendor
  // header's muted text color (uniform title + elapsed run).
  const vendorTitle = timing ? (
    <>
      <span
        data-activity-title={activity.phase}
        className={activity.phase === "working" ? styles.working : undefined}
      >
        {accordionProps.title}
      </span>
      <span className={styles.titleSuffix}>
        <ActivityElapsed timing={activity} />
      </span>
    </>
  ) : (
    accordionProps.title
  );

  return (
    <div ref={rootRef} className={className} onClick={handleClick}>
      <Accordion
        {...accordionProps}
        status={vendorStatus}
        title={vendorTitle}
        open={open}
      >
        <>{open ? renderChildren() : null}</>
      </Accordion>
    </div>
  );
}
