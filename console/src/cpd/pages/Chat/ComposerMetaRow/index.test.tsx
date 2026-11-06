// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ComposerMetaRow from "./index";

describe("ComposerMetaRow", () => {
  it("renders the leading and trailing controls", () => {
    render(
      <ComposerMetaRow
        leading={<span>默认工作目录</span>}
        trailing={<span>Kilo Auto</span>}
      />,
    );

    expect(screen.getByText("默认工作目录")).toBeInTheDocument();
    expect(screen.getByText("Kilo Auto")).toBeInTheDocument();
  });

  it("renders nothing when both slots are empty", () => {
    const { container } = render(<ComposerMetaRow />);
    expect(container.firstChild).toBeNull();
  });
});
