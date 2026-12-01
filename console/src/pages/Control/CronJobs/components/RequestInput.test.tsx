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
    // [ZzNo1|2026-12-01] 默认文本模式：单文本请求直接以可编辑文案展示。
    expect(selectedMode()).toBe("cronJobs.textMode");
    expect(input().value).toBe("杭州今天天气如何？");
    expect(JSON.parse(saved())).toEqual(original);
    fireEvent.click(screen.getByText("cronJobs.jsonMode"));
    expect(JSON.parse(input().value)).toEqual(original);
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    expect(JSON.parse(saved())).toEqual(original);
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

  // [ZzNo1|2026-12-01] 原因：请求内容默认模式改回文本模式（便于直接填写
  // 自然语言任务），只有无法无损解包的结构才进 JSON 模式。概述：单文本
  // 存量任务、新建预填骨架、空值三种取值初始均应进文本模式。
  it("opens text mode for legacy single-text tasks", () => {
    const serialized = JSON.stringify(wrap("存量单文本任务"), null, 2);
    render(<Editor initial={serialized} />);
    expect(selectedMode()).toBe("cronJobs.textMode");
    expect(input().value).toBe("存量单文本任务");
  });

  it("opens text mode showing the prefilled default skeleton", () => {
    const skeleton = JSON.stringify(
      wrap("cpd.cronDrawer.defaultRequestText"),
      null,
      2,
    );
    render(<Editor initial={skeleton} />);
    expect(selectedMode()).toBe("cronJobs.textMode");
    expect(input().value).toBe("cpd.cronDrawer.defaultRequestText");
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
    fireEvent.click(screen.getByText("cronJobs.jsonMode"));
    expect(JSON.parse(input().value)).toEqual(
      wrap("cpd.cronDrawer.defaultRequestText"),
    );
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    expect(input().value).toBe("cpd.cronDrawer.defaultRequestText");
  });

  it("defaults to text mode with the task placeholder for empty values", () => {
    render(<Editor />);
    expect(selectedMode()).toBe("cronJobs.textMode");
    expect(input().value).toBe("");
    expect(input().placeholder).toBe("cronJobs.requestTextPlaceholder");
  });

  // [ZzNo1|2026-12-01] 原因：模式控件按设计规范要求文本在左、JSON 在右，
  // 顺序调整后易被后续改动回退。概述：断言两个选项的渲染顺序。
  it("renders text mode on the left and JSON mode on the right", () => {
    render(<Editor />);
    const labels = Array.from(
      document.querySelectorAll(".ant-segmented-item-label"),
    ).map((node) => node.textContent);
    expect(labels).toEqual(["cronJobs.textMode", "cronJobs.jsonMode"]);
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
    // 默认已是文本模式，先切到 JSON 再输入非法内容
    fireEvent.click(screen.getByText("cronJobs.jsonMode"));
    fireEvent.change(input(), { target: { value: "{unfinished" } });
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    expect(input().value).toBe("{unfinished");
    expect(messageMock.warning).toHaveBeenCalled();
    fireEvent.change(input(), { target: { value: "" } });
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    expect(input().value).toBe("");
    expect(saved()).toBe("");
  });

  it("re-enters text mode when the form resets the value to empty", () => {
    const onChange = vi.fn();
    const serialized = JSON.stringify(wrap("旧任务"), null, 2);
    const { rerender } = render(
      <Controlled value={serialized} onChange={onChange} />,
    );
    expect(input().value).toBe("旧任务");
    rerender(<Controlled value="" onChange={onChange} />);
    expect(selectedMode()).toBe("cronJobs.textMode");
    expect(input().value).toBe("");
  });
});
