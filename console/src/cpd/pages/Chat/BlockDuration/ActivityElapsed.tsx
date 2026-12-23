import { formatBlockDuration } from "./blockDurations";
import type { ActivityTiming } from "./activityTiming";
import styles from "./timing.module.less";

/**
 * Elapsed-time badge shared by the chat accordion (injected into the
 * vendor Accordion title, right after the step count and before the
 * expand icon) and the share-mode header (self-drawn). While the group
 * is working, the badge joins the header title text in the primary
 * in-progress color; once finalized it sets no color of its own and
 * inherits the surrounding header text color, so the elapsed value and
 * the collapse-block title read as one uniform text run.
 */
export default function ActivityElapsed({
  timing,
}: {
  timing: ActivityTiming;
}) {
  if (timing.elapsed === null) return null;
  const working = timing.phase === "working";
  return (
    <span
      data-activity-elapsed={working ? "working" : "final"}
      className={`${styles.elapsed} ${working ? styles.working : ""}`}
    >
      {formatBlockDuration(timing.elapsed)}
    </span>
  );
}
