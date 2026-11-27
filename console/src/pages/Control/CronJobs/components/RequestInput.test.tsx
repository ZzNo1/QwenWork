// @vitest-environment jsdom
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RequestInput } from "./RequestInput";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

// [ZzNo1|2026-11-26] 原因：阻止降级切换需要断言 message.warning 的调用。
// 概述：hoisted 单例 mock，供组件调用与用例断言共用。
const messageMock = vi.hoisted(() => ({ warning: vi.fn() }));
vi.mock("@/hooks/useAppMessage", () => ({
  useAppMessage: () => ({ message: messageMock }),
}));

const wrap = (text: string) => [
  { content: [{ text, type: "text" }], role: "user" },
];

function Editor({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <RequestInput value={value} onChange={setValue} />
      <output data-testid="saved">{value}</output>
    </>
  );
}

// 外部重置场景（表单 reset / 编辑切换任务）需要受控值。
function Controlled({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return <RequestInput value={value} onChange={onChange} />;
}

const input = () => screen.getByRole("textbox") as HTMLTextAreaElement;
const saved = () => screen.getByTestId("saved").textContent || "";
// [ZzNo1|2026-11-27] 原因：模式控件由单一按钮换成 Segmented 双选项后，
// getByText("cronJobs.textMode") 恒真（两个选项常驻渲染），不能再充当
// 「当前处于 JSON 模式」的断言。概述：改看 Segmented 选中项的文本。
const selectedMode = () =>
  document.querySelector(".ant-segmented-item-selected")?.textContent ?? "";

describe("RequestInput", () => {
  beforeEach(() => {
    messageMock.warning.mockClear();
  });

  it("round-trips a legacy task without nesting its message JSON inside text", () => {
    const original = wrap("杭州今天天气如何？");
    // Mirrors handleEdit's serialization and handleSubmit's JSON.parse.
    const serialized = JSON.stringify(original, null, 2);
    render(<Editor initial={serialized} />);
    // [ZzNo1|2026-11-27] 模式不持久化：编辑进来一律 JSON 模式展示原始结构。
    expect(input().value).toBe(serialized);
    expect(JSON.parse(saved())).toEqual(original);
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    expect(input().value).toBe("杭州今天天气如何？");
    fireEvent.click(screen.getByText("cronJobs.jsonMode"));
    expect(JSON.parse(saved())).toEqual(original);
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    fireEvent.change(input(), { target: { value: "明天的天气呢？" } });
    expect(JSON.parse(saved())).toEqual(wrap("明天的天气呢？"));
  });

  it("preserves all fields of a legacy multi-message request when saved unchanged", () => {
    const original = [
      { role: "system", content: [{ type: "text", text: "保持简洁" }] },
      {
        role: "user",
        content: [{ type: "text", text: "查询天气" }],
        name: "user",
      },
    ];
    render(<Editor initial={JSON.stringify(original, null, 2)} />);
    expect(selectedMode()).toBe("cronJobs.jsonMode");
    expect(JSON.parse(saved())).toEqual(original);
  });

  // [ZzNo1|2026-11-27] 原因：模式不持久化（后端契约无模式字段），此前可无
  // 损解包的存量任务初始进文本模式，用户期望请求内容进来一律 JSON 模式。
  // 概述：新建入口预填骨架、编辑存量单文本任务、空值三种取值初始均断言
  // JSON 模式（选中态 + 展示原始 JSON）；空值回落 placeholder。
  it("opens JSON mode for legacy single-text tasks", () => {
    const serialized = JSON.stringify(wrap("存量单文本任务"), null, 2);
    render(<Editor initial={serialized} />);
    expect(selectedMode()).toBe("cronJobs.jsonMode");
    expect(input().value).toBe(serialized);
  });

  it("opens JSON mode showing the prefilled default skeleton", () => {
    const skeleton = JSON.stringify(
      wrap("cpd.cronDrawer.defaultRequestText"),
      null,
      2,
    );
    render(<Editor initial={skeleton} />);
    expect(selectedMode()).toBe("cronJobs.jsonMode");
    expect(input().value).toBe(skeleton);
    expect(JSON.parse(saved())).toEqual(
      wrap("cpd.cronDrawer.defaultRequestText"),
    );
  });

  it("keeps the prefilled skeleton when switching modes without edits", () => {
    const skeleton = JSON.stringify(
      wrap("cpd.cronDrawer.defaultRequestText"),
      null,
      2,
    );
    render(<Editor initial={skeleton} />);
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    expect(input().value).toBe("cpd.cronDrawer.defaultRequestText");
    fireEvent.click(screen.getByText("cronJobs.jsonMode"));
    expect(JSON.parse(saved())).toEqual(
      wrap("cpd.cronDrawer.defaultRequestText"),
    );
  });

  it("defaults to JSON mode with a skeleton placeholder for empty values", () => {
    render(<Editor />);
    expect(selectedMode()).toBe("cronJobs.jsonMode");
    expect(input().value).toBe("");
    expect(input().placeholder).toBe("cpd.cronDrawer.requestJsonPlaceholder");
  });

  // [ZzNo1|2026-11-27] 原因：模式控件按设计规范要求 JSON 在左、文本在右，
  // 顺序调整后易被后续改动回退。概述：断言两个选项的渲染顺序。
  it("renders JSON mode on the left and text mode on the right", () => {
    render(<Editor />);
    const labels = Array.from(
      document.querySelectorAll(".ant-segmented-item-label"),
    ).map((node) => node.textContent);
    expect(labels).toEqual(["cronJobs.jsonMode", "cronJobs.textMode"]);
  });

  it("wraps plain text for submission from text mode", () => {
    render(<Editor initial={JSON.stringify(wrap(""))} />);
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    const text = '杭州天气？\n包含 "引号" 和 {JSON}';
    fireEvent.change(input(), { target: { value: text } });
    expect(JSON.parse(saved())).toEqual(wrap(text));
    fireEvent.change(input(), { target: { value: "   " } });
    expect(saved()).toBe("");
  });

  it("preserves edits through text to JSON to text and back", () => {
    render(<Editor initial={JSON.stringify(wrap("原始任务"))} />);
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    expect(input().value).toBe("原始任务");
    fireEvent.change(input(), { target: { value: "修改任务" } });
    fireEvent.click(screen.getByText("cronJobs.jsonMode"));
    expect(JSON.parse(input().value)).toEqual(wrap("修改任务"));
    fireEvent.change(input(), {
      target: { value: JSON.stringify(wrap("JSON 修改")) },
    });
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    expect(input().value).toBe("JSON 修改");
    fireEvent.click(screen.getByText("cronJobs.jsonMode"));
    expect(JSON.parse(input().value)).toEqual(wrap("JSON 修改"));
  });

  it("blocks the switch to text mode when JSON cannot unwrap losslessly", () => {
    const advanced = JSON.stringify([
      {
        role: "user",
        content: [
          { type: "text", text: "分析图片" },
          { type: "image", image_url: "example" },
        ],
      },
    ]);
    render(<Editor initial={advanced} />);
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    expect(input().value).toBe(advanced);
    expect(saved()).toBe(advanced);
    expect(messageMock.warning).toHaveBeenCalledWith(
      expect.objectContaining({
        content: "cpd.cronDrawer.cannotSwitchToText",
      }),
    );
  });

  it("lets users clear invalid JSON and then switch to text mode", () => {
    render(<Editor initial={JSON.stringify(wrap("任务"))} />);
    fireEvent.change(input(), { target: { value: "{unfinished" } });
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    expect(input().value).toBe("{unfinished");
    expect(messageMock.warning).toHaveBeenCalled();
    fireEvent.change(input(), { target: { value: "" } });
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    expect(input().value).toBe("");
    expect(saved()).toBe("");
  });

  it("re-enters JSON mode when the form resets the value to empty", () => {
    const onChange = vi.fn();
    const serialized = JSON.stringify(wrap("旧任务"), null, 2);
    const { rerender } = render(
      <Controlled value={serialized} onChange={onChange} />,
    );
    expect(input().value).toBe(serialized);
    rerender(<Controlled value="" onChange={onChange} />);
    expect(selectedMode()).toBe("cronJobs.jsonMode");
    expect(input().value).toBe("");
  });
});
