// @vitest-environment jsdom
/**
 * 插件页占位组件（用户裁决 2026-11-03）：
 * 渲染标题 + 建设中说明 + 插件接入提示；标题 key 与菜单复用。
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Library } from "lucide-react";
import PlaceholderPage from "./index";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
  }),
}));

describe("PlaceholderPage", () => {
  it("展示标题、建设中说明与插件提示", () => {
    render(
      <PlaceholderPage
        icon={Library}
        titleKey="nav.knowledgeBase"
        defaultTitle="知识库"
      />,
    );

    expect(screen.getByRole("heading", { name: "知识库" })).toBeTruthy();
    expect(screen.getByText("功能建设中，敬请期待")).toBeTruthy();
    expect(screen.getByText("该页面后续将以插件形式接入")).toBeTruthy();
    expect(document.querySelector(".lucide-library")).toBeTruthy();
  });
});
