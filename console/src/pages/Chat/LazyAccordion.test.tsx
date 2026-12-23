/**
 * LazyAccordion 单测。
 *
 * 变更记录：
 * - [WorkBuddy|2026-10-22] 原因：块级折叠耗时功能合并重构（此前任务） 概述：新增 activity timing 6 用例（phase 覆盖 / live 徽章 / 优先级链 / 默认展开折叠 / override / 徽章位置）（本次 cpd 迁移补记留痕）
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import LazyAccordion from "./LazyAccordion";

vi.mock("@agentscope-ai/chat", () => ({
  Accordion: ({
    children,
    open,
    title,
    status,
    rightChildren,
  }: {
    children: React.ReactNode;
    open: boolean;
    title: React.ReactNode;
    status?: string;
    rightChildren?: React.ReactNode;
  }) => (
    <div data-testid="vendor-shell">
      <div
        className={`sdk-accordion-group sdk-accordion-group-${
          open ? "open" : "close"
        }`}
      >
        <button
          className={`sdk-accordion-group-header-${open ? "open" : "close"}`}
          type="button"
          data-status={status}
        >
          {/* Mirrors the vendor header layout: the expand icon follows
              the title; rightChildren sit behind a flex spacer at the
              far right (aria-hidden keeps the accessible name intact). */}
          <span data-testid="header-title">{title}</span>
          <span data-testid="header-arrow" aria-hidden="true">
            ▼
          </span>
          <span data-testid="header-right">{rightChildren}</span>
        </button>
        <div>{children}</div>
      </div>
    </div>
  ),
}));

describe("LazyAccordion", () => {
  it("does not render process children until the closed group is opened", () => {
    const renderChildren = vi.fn(() => <div>expensive process content</div>);

    render(<LazyAccordion title="4 steps" renderChildren={renderChildren} />);

    expect(renderChildren).not.toHaveBeenCalled();
    expect(screen.queryByText("expensive process content")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "4 steps" }));

    expect(renderChildren).toHaveBeenCalledTimes(1);
    expect(screen.getByText("expensive process content")).toBeInTheDocument();
  });

  it("does not depend on the vendor group being a direct wrapper child", () => {
    render(
      <LazyAccordion
        title="Wrapped group"
        renderChildren={() => <div>wrapped content</div>}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Wrapped group" }));

    expect(screen.getByText("wrapped content")).toBeInTheDocument();
  });

  it("unmounts process children when the group closes again", () => {
    const renderChildren = vi.fn(() => <div>process content</div>);

    render(
      <LazyAccordion
        defaultOpen
        title="Running"
        renderChildren={renderChildren}
      />,
    );
    expect(screen.getByText("process content")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Running" }));

    expect(screen.queryByText("process content")).toBeNull();
  });

  it("ignores clicks on an accordion nested inside process content", () => {
    render(
      <LazyAccordion
        defaultOpen
        title="Outer steps"
        renderChildren={() => (
          <div className="sdk-accordion-group">
            <button className="sdk-accordion-group-header-close" type="button">
              Nested tool
            </button>
          </div>
        )}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Nested tool" }));

    expect(screen.getByRole("button", { name: "Nested tool" })).toBeVisible();
  });

  it("keeps the clicked header anchored when opening shifts its position", () => {
    const rect = (top: number) =>
      ({
        top,
        bottom: top + 20,
        left: 0,
        right: 100,
        width: 100,
        height: 20,
        x: 0,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect;
    const getBoundingClientRect = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockReturnValueOnce(rect(100))
      .mockReturnValue(rect(160));

    render(
      <div
        className="chat-anywhere-message-list-bubble-scroll"
        data-testid="message-scroller"
      >
        <LazyAccordion
          title="Anchored steps"
          renderChildren={() => <div>expanded content</div>}
        />
      </div>,
    );
    const scroller = screen.getByTestId("message-scroller");
    scroller.scrollTop = 40;

    fireEvent.click(screen.getByRole("button", { name: "Anchored steps" }));

    expect(scroller.scrollTop).toBe(100);
    getBoundingClientRect.mockRestore();
  });
});

describe("LazyAccordion activity timing", () => {
  const timingBase = {
    items: [{ id: "r1", type: "reasoning", metadata: {} }],
    generating: true,
    settled: false,
    hasFollowingContent: false,
  };

  it("overrides the vendor status from the internal phase", () => {
    const { rerender } = render(
      <LazyAccordion
        title="steps"
        renderChildren={() => <div>content</div>}
        timing={timingBase}
      />,
    );
    expect(
      screen.getByRole("button", { name: /steps/ }).getAttribute("data-status"),
    ).toBe("generating");

    rerender(
      <LazyAccordion
        title="steps"
        renderChildren={() => <div>content</div>}
        timing={{ ...timingBase, generating: false, settled: true, hasFollowingContent: true }}
      />,
    );
    expect(
      screen.getByRole("button", { name: /steps/ }).getAttribute("data-status"),
    ).toBe("finished");
  });

  it("renders the live elapsed badge while working and defaults to expanded", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    try {
      const { rerender } = render(
        <LazyAccordion
          title="steps"
          renderChildren={() => <div>content</div>}
          timing={timingBase}
        />,
      );
      act(() => {
        vi.setSystemTime(5000);
        rerender(
          <LazyAccordion
            title="steps"
            renderChildren={() => <div>content</div>}
            timing={timingBase}
          />,
        );
      });
      // Working group: expanded by default, live badge in the title slot.
      expect(screen.getByText("content")).toBeInTheDocument();
      const badge = screen.getByText("5s");
      expect(badge.getAttribute("data-activity-elapsed")).toBe("working");
      // The badge rides inside the header title (after the step count,
      // before the expand icon), not in the far-right slot.
      expect(badge.closest('[data-testid="header-title"]')).not.toBeNull();
      expect(badge.closest('[data-testid="header-right"]')).toBeNull();
      // Working phase: the title text span carries the working state
      // (drives the primary in-progress color).
      const titleSpan = screen.getByText("steps");
      expect(titleSpan.getAttribute("data-activity-title")).toBe("working");
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders the finalized elapsed badge from the priority chain", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    try {
      const { rerender } = render(
        <LazyAccordion
          title="steps"
          renderChildren={() => <div>content</div>}
          timing={timingBase}
        />,
      );
      act(() => {
        vi.setSystemTime(2000);
      });
      rerender(
        <LazyAccordion
          title="steps"
          renderChildren={() => <div>content</div>}
          timing={{
            ...timingBase,
            generating: false,
            settled: true,
            hasFollowingContent: true,
            turnWallDurationMs: 91_000,
          }}
        />,
      );
      expect(screen.getByText("1m31s")).toBeInTheDocument();
      // Finalized badge keeps the same title-slot placement.
      expect(
        screen.getByText("1m31s").closest('[data-testid="header-title"]'),
      ).not.toBeNull();
      // Finalized phase: the title span drops the working state (falls
      // back to the muted header text color).
      expect(screen.getByText("steps").getAttribute("data-activity-title")).toBe(
        "completed",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("collapses by default once completed and expands on header click", () => {
    const renderChildren = vi.fn(() => <div>content</div>);
    render(
      <LazyAccordion
        title="steps"
        renderChildren={renderChildren}
        timing={{
          ...timingBase,
          generating: false,
          settled: true,
          hasFollowingContent: true,
        }}
      />,
    );
    expect(renderChildren).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /steps/ }));
    expect(renderChildren).toHaveBeenCalledTimes(1);
    expect(screen.getByText("content")).toBeInTheDocument();
  });

  it("keeps the user override when the phase changes afterwards", () => {
    const renderChildren = vi.fn(() => <div>content</div>);
    const { rerender } = render(
      <LazyAccordion
        title="steps"
        renderChildren={renderChildren}
        timing={timingBase}
      />,
    );
    expect(screen.getByText("content")).toBeInTheDocument();

    // User collapses the working group manually.
    fireEvent.click(screen.getByRole("button", { name: /steps/ }));
    expect(screen.queryByText("content")).toBeNull();

    // The turn settles: the manual override must NOT be flipped back open.
    rerender(
      <LazyAccordion
        title="steps"
        renderChildren={renderChildren}
        timing={{ ...timingBase, generating: false, settled: true, hasFollowingContent: true }}
      />,
    );
    expect(screen.queryByText("content")).toBeNull();
  });

  it("keeps the caller's rightChildren while the badge sits in the title", () => {
    render(
      <LazyAccordion
        title="steps"
        renderChildren={() => <div>content</div>}
        rightChildren={<span>extra</span>}
        timing={{
          ...timingBase,
          generating: false,
          settled: true,
          hasFollowingContent: true,
          turnWallDurationMs: 3000,
        }}
      />,
    );
    // The caller's own rightChildren stay in the far-right slot; the
    // elapsed badge lives in the title slot, before the expand icon.
    expect(screen.getByText("extra")).toBeInTheDocument();
    expect(
      screen.getByText("extra").closest('[data-testid="header-right"]'),
    ).not.toBeNull();
    const badge = screen.getByText("3s");
    expect(badge.closest('[data-testid="header-title"]')).not.toBeNull();
    expect(badge.closest('[data-testid="header-right"]')).toBeNull();
  });
});
