// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ActivityElapsed from "./ActivityElapsed";
import type { ActivityTiming } from "./activityTiming";

function timing(overrides: Partial<ActivityTiming> = {}): ActivityTiming {
  return {
    phase: "completed",
    elapsed: 8_000,
    phaseDefaultOpen: false,
    ticking: false,
    ...overrides,
  };
}

describe("ActivityElapsed", () => {
  it("renders nothing when no duration is recorded", () => {
    const { container } = render(
      <ActivityElapsed timing={timing({ elapsed: null })} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("marks the working phase and formats the live value", () => {
    render(
      <ActivityElapsed
        timing={timing({ phase: "working", elapsed: 65_000, ticking: true })}
      />,
    );
    const badge = screen.getByText("1m05s");
    expect(badge.getAttribute("data-activity-elapsed")).toBe("working");
  });

  it("marks finalized phases without the working state", () => {
    for (const phase of ["completed", "failed", "canceled"] as const) {
      const { unmount } = render(
        <ActivityElapsed timing={timing({ phase, elapsed: 800 })} />,
      );
      const badge = screen.getByText("1s");
      expect(badge.getAttribute("data-activity-elapsed")).toBe("final");
      unmount();
    }
  });
});
