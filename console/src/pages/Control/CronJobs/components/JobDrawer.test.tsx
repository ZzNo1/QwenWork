// @vitest-environment jsdom
/**
 * JobDrawer render tests — regression family: cron job create/edit form.
 * Covers the conditional schedule blocks (cron/once, cronType variants),
 * the save_result_to_inbox auto-default logic, dispatch target option
 * merging/filtering and the submit/cancel footer actions.
 *
 * @agentscope-ai/design is globally aliased to a thin stub (see
 * src/test/design-mock.ts) that lacks Drawer/Select/Checkbox and a real
 * Form, so this file re-mocks the package: the design Form is replaced by
 * the real antd Form (the design one is a styled wrapper around it, so
 * shouldUpdate render props and Form.useWatch behave exactly like in
 * production), DatePicker/TimePicker become plain inputs because jsdom has
 * no layout engine, and Select becomes a native <select> that stays form
 * bindable while exposing its rendered options for assertions.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  act,
  waitFor,
} from "@testing-library/react";
import React from "react";
import { Form } from "antd";
import type { FormInstance } from "antd";
import type {
  CronJobSpecOutput,
  CronDispatchTargetItem,
} from "../../../../api/types";

// ---- Hoisted mocks ---------------------------------------------------------

const capturedSelects = vi.hoisted(() => new Map<string, unknown[]>());

// [ZzNo1|2026-11-23] 原因：JobDrawer 关闭阻塞反馈需要断言 message.warning
// 的调用，原有 mock 每次渲染重建 vi.fn 无法引用。概述：改为 hoisted 单例
// mock（destroy/error/warning），供组件调用与用例断言共用。
const messageMock = vi.hoisted(() => ({
  destroy: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
}));

vi.mock("../../../../hooks/useAppMessage", () => ({
  useAppMessage: () => ({ message: messageMock }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", resolvedLanguage: "en" },
  }),
}));

vi.mock("antd", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("antd");
  return {
    ...actual,
    AutoComplete: (props: Record<string, unknown>) => {
      capturedSelects.set(
        String(props.placeholder ?? ""),
        (props.options ?? []) as unknown[],
      );
      return React.createElement(
        actual.AutoComplete as React.ComponentType<Record<string, unknown>>,
        props,
      );
    },
    DatePicker: (props: Record<string, unknown>) => (
      <input
        data-testid="date-picker"
        placeholder={String(props.placeholder ?? "")}
      />
    ),
    TimePicker: (props: Record<string, unknown>) => (
      <input
        data-testid="time-picker"
        placeholder={String(props.placeholder ?? "")}
      />
    ),
  };
});

vi.mock("@agentscope-ai/design", async () => {
  // importActual resolves through the test alias to src/test/design-mock.ts;
  // reuse its Button/Input/Switch stubs, replace the rest with functional
  // equivalents so the real form logic stays under test.
  const stub = await vi.importActual<Record<string, unknown>>(
    "@agentscope-ai/design",
  );
  const antdActual = await vi.importActual<Record<string, unknown>>("antd");
  const AntdForm = antdActual.Form as Record<string, unknown>;
  const AntdCheckbox = antdActual.Checkbox as Record<string, unknown>;

  const Drawer = ({
    open,
    title,
    footer,
    children,
  }: {
    open?: boolean;
    title?: React.ReactNode;
    footer?: React.ReactNode;
    children?: React.ReactNode;
  }) =>
    open ? (
      <div role="dialog">
        <div>{title}</div>
        {children}
        <div>{footer}</div>
      </div>
    ) : null;

  interface OptionLike {
    value: string;
    label: React.ReactNode;
  }

  const SelectOption = ({
    value,
    children,
  }: {
    value: string;
    children?: React.ReactNode;
  }) => <option value={value}>{children}</option>;

  const Select = Object.assign(
    ({
      value,
      onChange,
      onBlur,
      onSearch,
      options = [],
      placeholder,
      children,
    }: {
      value?: string;
      onChange?: (value: string) => void;
      onBlur?: () => void;
      onSearch?: (value: string) => void;
      options?: OptionLike[];
      placeholder?: string;
      children?: React.ReactNode;
    }) => {
      capturedSelects.set(placeholder ?? "", options);
      return (
        <>
          {onSearch ? (
            <input
              data-testid={`search-${placeholder}`}
              onChange={(e) => onSearch(e.target.value)}
            />
          ) : null}
          <select
            value={value ?? ""}
            data-placeholder={placeholder}
            onChange={(e) => onChange?.(e.target.value)}
            onBlur={onBlur}
          >
            <option value="">{placeholder}</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {String(o.label)}
              </option>
            ))}
            {children}
          </select>
        </>
      );
    },
    { Option: SelectOption },
  );

  return {
    ...stub,
    Drawer,
    Select,
    Checkbox: AntdCheckbox,
    Form: AntdForm,
  };
});

vi.mock("@/components/interaction/SettingsDrawer", () => ({
  SettingsDrawer: ({
    open,
    title,
    children,
    footer,
    onClose,
  }: {
    open: boolean;
    title: React.ReactNode;
    children: React.ReactNode;
    footer: React.ReactNode;
    onClose?: () => void;
  }) =>
    open ? (
      <div>
        {title}
        {children}
        {footer}
        {onClose ? (
          <button type="button" onClick={onClose}>
            mock-close
          </button>
        ) : null}
      </div>
    ) : null,
}));
vi.mock("@/components/interaction/DurationWheel", () => ({
  DurationWheel: () => <input data-testid="time-picker" />,
}));

import { JobDrawer } from "./JobDrawer";
import { wrapRequestText } from "./constants";

// ---- Fixtures --------------------------------------------------------------

const TARGET_ITEMS: CronDispatchTargetItem[] = [
  { channel: "console", user_id: "u1", session_id: "s1" },
  { channel: "console", user_id: "u2", session_id: "s2" },
  { channel: "telegram", user_id: "u3", session_id: "s3" },
] as unknown as CronDispatchTargetItem[];

interface DrawerOverrides {
  editingJob?: CronJobSpecOutput | null;
  targetItems?: CronDispatchTargetItem[];
  targetChannels?: string[];
  onClose?: () => void;
  onSubmit?: (values: CronJobSpecOutput) => void;
  onReloadTargets?: () => Promise<void>;
}

function Harness({
  overrides = {},
  onReady,
}: {
  overrides?: DrawerOverrides;
  onReady?: (form: FormInstance) => void;
}) {
  const [form] = Form.useForm();
  React.useEffect(() => {
    onReady?.(form as unknown as FormInstance);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <JobDrawer
      open
      editingJob={overrides.editingJob ?? null}
      form={form as never}
      saving={false}
      targetItems={overrides.targetItems ?? TARGET_ITEMS}
      targetChannels={overrides.targetChannels ?? ["console"]}
      targetsLoading={false}
      onReloadTargets={overrides.onReloadTargets ?? (async () => undefined)}
      onClose={overrides.onClose ?? (() => undefined)}
      onSubmit={overrides.onSubmit ?? (() => undefined)}
    />
  );
}

function renderDrawer(overrides: DrawerOverrides = {}) {
  const onClose = overrides.onClose ?? vi.fn();
  const onSubmit = overrides.onSubmit ?? vi.fn();
  const onReloadTargets =
    overrides.onReloadTargets ?? vi.fn().mockResolvedValue(undefined);
  let formRef: FormInstance | undefined;
  const view = render(
    <Harness
      overrides={{ ...overrides, onClose, onSubmit, onReloadTargets }}
      onReady={(f) => {
        formRef = f;
      }}
    />,
  );
  const getForm = () => formRef as FormInstance;
  return { view, getForm, onClose, onSubmit, onReloadTargets };
}

// ---- Tests -----------------------------------------------------------------

describe("JobDrawer open lifecycle", () => {
  it("renders the create title, base fields and reloads targets on open", async () => {
    const { onReloadTargets } = renderDrawer();
    expect(await screen.findByText("cronJobs.createJob")).toBeInTheDocument();
    expect(screen.getByText("cronJobs.name")).toBeInTheDocument();
    expect(screen.getByText("cronJobs.enabled")).toBeInTheDocument();
    expect(screen.getByText("cronJobs.saveResultToInbox")).toBeInTheDocument();
    await waitFor(() => expect(onReloadTargets).toHaveBeenCalledTimes(1));
  });

  it("keeps the technical id out of the editor", () => {
    const job = { id: "job-1", name: "n" } as unknown as CronJobSpecOutput;
    renderDrawer({ editingJob: job });
    expect(screen.getByText("cronJobs.editJob")).toBeInTheDocument();
    expect(screen.queryByText("cronJobs.id")).not.toBeInTheDocument();
    expect(screen.queryByText("common.create")).not.toBeInTheDocument();
  });

  it("renders nothing when closed", () => {
    function ClosedHarness() {
      const [form] = Form.useForm();
      return (
        <JobDrawer
          open={false}
          editingJob={null}
          form={form as never}
          saving={false}
          targetItems={[]}
          targetChannels={[]}
          targetsLoading={false}
          onReloadTargets={async () => undefined}
          onClose={() => undefined}
          onSubmit={() => undefined}
        />
      );
    }
    const { container } = render(<ClosedHarness />);
    expect(container.textContent).not.toContain("cronJobs.createJob");
  });

  it("logs (does not throw) when reloading targets rejects", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    renderDrawer({
      onReloadTargets: () => Promise.reject(new Error("boom")),
    });
    await waitFor(() => expect(errSpy).toHaveBeenCalled());
    errSpy.mockRestore();
  });
});

describe("JobDrawer schedule blocks", () => {
  it("shows the daily cron time picker by default and weekly day checkboxes after switching", async () => {
    const { getForm } = renderDrawer();
    expect(await screen.findByTestId("time-picker")).toBeInTheDocument();

    act(() => {
      getForm().setFieldValue("cronType", "weekly");
    });
    await waitFor(() =>
      expect(screen.getByText("cronJobs.cronDaysOfWeek")).toBeInTheDocument(),
    );
    expect(screen.getByText("cronJobs.cronDayMon")).toBeInTheDocument();
    expect(screen.getByText("cronJobs.cronDaySun")).toBeInTheDocument();
  });

  it("keeps custom cron syntax available without inline explanation", async () => {
    const { getForm } = renderDrawer();
    act(() => {
      getForm().setFieldValue("cronType", "custom");
    });
    await waitFor(() =>
      expect(
        screen.getByText("cronJobs.cronCustomExpression"),
      ).toBeInTheDocument(),
    );
    expect(screen.getByPlaceholderText("0 9 * * *")).toBeInTheDocument();
  });

  it("switches to once mode: run-at picker plus repeat controls that follow end type", async () => {
    const { getForm } = renderDrawer();
    act(() => {
      getForm().setFieldsValue({ scheduleType: "once" });
    });
    await waitFor(() =>
      expect(screen.getByText("cronJobs.onceRunAt")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("date-picker")).toBeInTheDocument();

    act(() => {
      getForm().setFieldsValue({ onceRepeatEnabled: true });
    });
    await waitFor(() =>
      expect(screen.getByText("cronJobs.repeatFrequency")).toBeInTheDocument(),
    );
    expect(screen.getByText("cronJobs.repeatEndType")).toBeInTheDocument();

    act(() => {
      getForm().setFieldsValue({ onceRepeatEndType: "until" });
    });
    await waitFor(() =>
      expect(screen.getByText("cronJobs.repeatUntil")).toBeInTheDocument(),
    );

    act(() => {
      getForm().setFieldsValue({ onceRepeatEndType: "count" });
    });
    await waitFor(() =>
      expect(screen.getByText("cronJobs.repeatCount")).toBeInTheDocument(),
    );
  });

  it("hides the cron-only time picker in once mode", async () => {
    const { getForm } = renderDrawer();
    await screen.findByTestId("time-picker");
    act(() => {
      getForm().setFieldsValue({ scheduleType: "once" });
    });
    await waitFor(() =>
      expect(screen.getByText("cronJobs.onceRunAt")).toBeInTheDocument(),
    );
    expect(screen.queryByTestId("time-picker")).not.toBeInTheDocument();
  });
});

describe("JobDrawer save_result_to_inbox auto default", () => {
  it("is off for text+cron jobs (the message itself is the deliverable)", async () => {
    const { getForm } = renderDrawer();
    act(() => {
      getForm().setFieldsValue({ task_type: "text" });
    });
    await waitFor(() =>
      expect(getForm().getFieldValue("save_result_to_inbox")).toBe(false),
    );
  });

  it("flips back to on when the task type returns to agent", async () => {
    const { getForm } = renderDrawer();
    act(() => {
      getForm().setFieldsValue({ task_type: "text" });
    });
    await waitFor(() =>
      expect(getForm().getFieldValue("save_result_to_inbox")).toBe(false),
    );
    act(() => {
      getForm().setFieldsValue({ task_type: "agent" });
    });
    await waitFor(() =>
      expect(getForm().getFieldValue("save_result_to_inbox")).toBe(true),
    );
  });

  it("stops overriding after the user touched the switch", async () => {
    const { getForm } = renderDrawer();
    act(() => {
      getForm().setFieldsValue({ task_type: "text" });
    });
    await waitFor(() =>
      expect(getForm().getFieldValue("save_result_to_inbox")).toBe(false),
    );
    // click the switch under the save_result_to_inbox field: the stub
    // renders it as a checkbox input inside the ant form item
    const label = screen.getByText("cronJobs.saveResultToInbox");
    const item = label.closest(".ant-form-item") as HTMLElement;
    const checkbox = item.querySelector('input[type="checkbox"]');
    expect(checkbox).toBeTruthy();
    act(() => {
      fireEvent.click(checkbox as HTMLElement);
    });
    await waitFor(() =>
      expect(getForm().getFieldValue("save_result_to_inbox")).toBe(true),
    );
    // even though text+cron would force it off, the touched flag wins
    await new Promise((r) => setTimeout(r, 50));
    expect(getForm().getFieldValue("save_result_to_inbox")).toBe(true);
  });
});

describe("JobDrawer dispatch target options", () => {
  const optionLabels = (placeholder: string) =>
    (capturedSelects.get(placeholder) ?? []).map(
      (o) => (o as { label: string }).label,
    );

  beforeEach(() => {
    capturedSelects.clear();
  });

  it("accepts typed user and session IDs without selecting an option", async () => {
    const { getForm } = renderDrawer();
    fireEvent.click(screen.getByRole("tab", { name: "heartbeat.target" }));
    fireEvent.change(
      screen.getByRole("combobox", { name: /cronJobs.dispatchTargetUserId/ }),
      {
        target: { value: "custom-user" },
      },
    );
    fireEvent.blur(
      screen.getByRole("combobox", { name: /cronJobs.dispatchTargetUserId/ }),
    );
    fireEvent.change(
      screen.getByRole("combobox", {
        name: /cronJobs.dispatchTargetSessionId/,
      }),
      {
        target: { value: "custom-session" },
      },
    );
    fireEvent.blur(
      screen.getByRole("combobox", {
        name: /cronJobs.dispatchTargetSessionId/,
      }),
    );
    expect(getForm().getFieldValue(["dispatch", "target", "user_id"])).toBe(
      "custom-user",
    );
    expect(getForm().getFieldValue(["dispatch", "target", "session_id"])).toBe(
      "custom-session",
    );
  });

  it("selects an existing ID from the real autocomplete menu", async () => {
    const { getForm } = renderDrawer();
    fireEvent.click(screen.getByRole("tab", { name: "heartbeat.target" }));
    fireEvent.mouseDown(
      screen.getByRole("combobox", { name: /cronJobs.dispatchTargetUserId/ }),
    );
    fireEvent.change(
      screen.getByRole("combobox", { name: /cronJobs.dispatchTargetUserId/ }),
      {
        target: { value: "u" },
      },
    );
    fireEvent.click(
      await screen.findByText("u1", {
        selector: ".ant-select-item-option-content",
      }),
    );
    expect(getForm().getFieldValue(["dispatch", "target", "user_id"])).toBe(
      "u1",
    );
  });

  it("lists backend channels in the channel select", async () => {
    renderDrawer();
    await screen.findByText("cronJobs.createJob");
    await waitFor(() => expect(optionLabels("console")).toContain("console"));
  });

  it("filters user options by the selected channel", async () => {
    renderDrawer();
    await screen.findByText("cronJobs.createJob");
    await waitFor(() => expect(capturedSelects.get("admin")).toBeDefined());
    expect(optionLabels("admin")).toEqual(expect.arrayContaining(["u1", "u2"]));
    expect(optionLabels("admin")).not.toContain("u3");
  });

  it("filters session options by channel and selected user", async () => {
    const { getForm } = renderDrawer();
    await screen.findByText("cronJobs.createJob");
    act(() => {
      getForm().setFieldValue(["dispatch", "target", "user_id"], "u1");
    });
    await waitFor(() => expect(optionLabels("default")).toEqual(["s1"]));
  });

  it("keeps a user-typed channel option merged into the list", async () => {
    const { getForm } = renderDrawer();
    await screen.findByText("cronJobs.createJob");
    act(() => {
      getForm().setFieldValue(["dispatch", "channel"], "my-custom-channel");
    });
    await waitFor(() =>
      expect(optionLabels("console")).toContain("my-custom-channel"),
    );
  });

  it("merges a typed search term into the channel option list", async () => {
    renderDrawer();
    await screen.findByText("cronJobs.createJob");
    fireEvent.click(screen.getByRole("tab", { name: "heartbeat.target" }));
    // Free text is a committed form value, not an uncommitted search query.
    const searchInput = screen.getByRole("combobox", {
      name: /cronJobs.dispatchChannel/,
    });
    act(() => {
      fireEvent.change(searchInput, { target: { value: "typed-channel" } });
    });
    await waitFor(() =>
      expect(optionLabels("console")).toContain("typed-channel"),
    );
  });
});

describe("JobDrawer request input validation", () => {
  it("submits a plain-text task as a user message without requiring JSON input", async () => {
    const onSubmit = vi.fn();
    const { getForm } = renderDrawer({ onSubmit });
    await screen.findByText("cronJobs.createJob");
    act(() => {
      getForm().setFieldsValue({
        name: "weather",
        task_type: "agent",
        dispatch: {
          channel: "console",
          target: { user_id: "u1", session_id: "s1" },
        },
      });
    });
    // [ZzNo1|2026-11-26] 原因：空值默认 JSON 模式（新设计），纯文本输入
    // 需先切到文本模式。概述：先点"文本模式"再填写，断言包装提交不变。
    fireEvent.click(screen.getByText("cronJobs.textMode"));
    fireEvent.change(
      screen.getByPlaceholderText("cronJobs.requestTextPlaceholder"),
      {
        target: { value: "杭州今天天气如何？" },
      },
    );
    fireEvent.click(screen.getByText("common.create"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(JSON.parse(onSubmit.mock.calls[0][0].request.input)).toEqual([
      { role: "user", content: [{ type: "text", text: "杭州今天天气如何？" }] },
    ]);
    expect(screen.queryByText("cronJobs.requestInputExample")).toBeNull();
  });

  it("accepts valid JSON and rejects malformed JSON for agent tasks", async () => {
    const onSubmit = vi.fn();
    const { getForm } = renderDrawer({ onSubmit });
    await screen.findByText("cronJobs.createJob");

    // malformed JSON: submission is blocked with the validator error
    act(() => {
      getForm().setFieldsValue({
        name: "j",
        task_type: "agent",
        request: { input: "{not-json", user_id: "", session_id: "" },
        dispatch: {
          channel: "console",
          target: { user_id: "u1", session_id: "s1" },
        },
      });
    });
    fireEvent.click(screen.getByText("common.create"));
    await waitFor(() =>
      expect(
        screen.getByText("cronJobs.invalidJsonFormat"),
      ).toBeInTheDocument(),
    );
    expect(onSubmit).not.toHaveBeenCalled();

    // valid JSON: the validator lets the form through
    act(() => {
      getForm().setFieldValue(["request", "input"], '[{"role":"user"}]');
    });
    fireEvent.click(screen.getByText("common.create"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  // [ZzNo1|2026-11-26] 原因：请求内容新建入口预填默认骨架后，未修改直接
  // 创建会把模板文案当真实任务内容提交。概述：request.input 等于默认骨架
  // 时拦截创建并提示替换为实际内容（预填在 index.tsx 入口，抽屉单测需
  // 显式注入骨架值）。
  it("blocks creating an agent task whose request is the untouched skeleton", async () => {
    const onSubmit = vi.fn();
    const { getForm } = renderDrawer({ onSubmit });
    await screen.findByText("cronJobs.createJob");
    const skeleton = JSON.stringify(
      [
        {
          content: [
            { text: "cpd.cronDrawer.defaultRequestText", type: "text" },
          ],
          role: "user",
        },
      ],
      null,
      2,
    );
    act(() => {
      getForm().setFieldsValue({
        name: "j",
        task_type: "agent",
        request: { input: skeleton },
        dispatch: {
          channel: "console",
          target: { user_id: "u1", session_id: "s1" },
        },
      });
    });
    fireEvent.click(screen.getByText("common.create"));
    await waitFor(() =>
      expect(
        screen.getByText("cpd.cronDrawer.modifyDefaultRequest"),
      ).toBeInTheDocument(),
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("JobDrawer task type effects", () => {
  it("forces silent off and disables the switch when the task type is text", async () => {
    const { getForm } = renderDrawer();
    // silent delivery only makes sense for agent tasks
    act(() => {
      getForm().setFieldValue(["dispatch", "silent"], true);
    });
    act(() => {
      getForm().setFieldsValue({ task_type: "text" });
    });
    await waitFor(() =>
      expect(getForm().getFieldValue(["dispatch", "silent"] as never)).toBe(
        false,
      ),
    );
  });
});

// [ZzNo1|2026-11-27] 原因：编辑/切换任务类型时内容字段此前互不相通——text
// 切 agent 请求内容为空只有 placeholder，agent 切 text 已填写的消息内容不
// 延续，用户需要复制粘贴。概述：双向带入——text 切 agent：input 为空或未
// 修改骨架时用 text 内容包装填入（两侧空才填骨架）；agent 切 text：text
// 字段为空且 input 可无损解包（排除骨架占位）时解包回填；两侧已有实际内
// 容不覆盖。
describe("JobDrawer task type content carry-over", () => {
  it("fills the default skeleton when a text task switches to agent with no text", async () => {
    const { getForm } = renderDrawer();
    await screen.findByText("cronJobs.createJob");
    act(() => {
      getForm().setFieldsValue({ task_type: "text", text: "" });
    });
    act(() => {
      getForm().setFieldValue("task_type", "agent");
    });
    await waitFor(() =>
      expect(getForm().getFieldValue(["request", "input"])).toBe(
        wrapRequestText("cpd.cronDrawer.defaultRequestText"),
      ),
    );
  });

  it("carries the text message into the request when switching text to agent", async () => {
    const { getForm } = renderDrawer();
    await screen.findByText("cronJobs.createJob");
    act(() => {
      getForm().setFieldsValue({ task_type: "text", text: "查天气" });
    });
    act(() => {
      getForm().setFieldValue("task_type", "agent");
    });
    await waitFor(() =>
      expect(getForm().getFieldValue(["request", "input"])).toBe(
        wrapRequestText("查天气"),
      ),
    );
  });

  it("does not overwrite an existing request when switching to agent", async () => {
    const { getForm } = renderDrawer();
    await screen.findByText("cronJobs.createJob");
    const existing = JSON.stringify([{ role: "user", content: [] }], null, 2);
    act(() => {
      getForm().setFieldsValue({
        task_type: "text",
        text: "新文本",
        request: { input: existing },
      });
    });
    act(() => {
      getForm().setFieldValue("task_type", "agent");
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(getForm().getFieldValue(["request", "input"])).toBe(existing);
  });

  // [ZzNo1|2026-11-27] 原因：agent→text 改完消息内容再切回 agent 时，旧守
  // 卫把非空单文本请求当成「已有实际内容」跳过，请求内容栏仍展示旧值，
  // 而消息内容已经改过，用户看到两栏不一致。概述：单文本可无损解包的请求
  // 以消息内容为准重新派生；解包不了的（高级 JSON）保持不动。
  it("re-derives the single-text request from edited message content when switching back to agent", async () => {
    const { getForm } = renderDrawer();
    await screen.findByText("cronJobs.createJob");
    // 真实序列：agent 单文本请求 → 切 text（带入）→ 改消息内容 → 切回 agent
    act(() => {
      getForm().setFieldsValue({
        task_type: "agent",
        text: "",
        request: { input: wrapRequestText("AAA") },
      });
    });
    act(() => {
      getForm().setFieldValue("task_type", "text");
    });
    await waitFor(() => expect(getForm().getFieldValue("text")).toBe("AAA"));
    act(() => {
      getForm().setFieldValue("text", "BBB");
    });
    act(() => {
      getForm().setFieldValue("task_type", "agent");
    });
    await waitFor(() =>
      expect(getForm().getFieldValue(["request", "input"])).toBe(
        wrapRequestText("BBB"),
      ),
    );
  });

  it("keeps a single-text request when the message field is cleared", async () => {
    const { getForm } = renderDrawer();
    await screen.findByText("cronJobs.createJob");
    act(() => {
      getForm().setFieldsValue({
        task_type: "agent",
        text: "",
        request: { input: wrapRequestText("AAA") },
      });
    });
    act(() => {
      getForm().setFieldValue("task_type", "text");
    });
    await waitFor(() => expect(getForm().getFieldValue("text")).toBe("AAA"));
    // 用户在 text 态清空消息内容后切回 agent：不清空已有请求内容
    act(() => {
      getForm().setFieldValue("text", "");
    });
    act(() => {
      getForm().setFieldValue("task_type", "agent");
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(getForm().getFieldValue(["request", "input"])).toBe(
      wrapRequestText("AAA"),
    );
  });

  it("carries the unwrapped request text back into the message field when switching to text", async () => {
    const { getForm } = renderDrawer();
    await screen.findByText("cronJobs.createJob");
    act(() => {
      getForm().setFieldsValue({
        task_type: "agent",
        text: "",
        request: { input: wrapRequestText("解包文本") },
      });
    });
    act(() => {
      getForm().setFieldValue("task_type", "text");
    });
    await waitFor(() =>
      expect(getForm().getFieldValue("text")).toBe("解包文本"),
    );
  });

  // [ZzNo1|2026-11-27] 原因：切到 text 时若消息内容非空就跳过，而上一次
  // 带入留下的旧值恰好非空，导致在 agent JSON 模式改完请求内容再切 text
  // 时消息内容仍是老值。概述：切到 text 时以刚编辑过的请求内容为准覆盖
  // 旧消息内容；高级 JSON（无法无损解包）保持消息内容不动。
  it("refreshes stale message content when switching to text after editing the JSON", async () => {
    const { getForm } = renderDrawer();
    await screen.findByText("cronJobs.createJob");
    // 真实序列：切 text 带入旧值 → 切回 agent → 改 JSON → 再切 text
    act(() => {
      getForm().setFieldsValue({
        task_type: "agent",
        text: "",
        request: { input: wrapRequestText("旧值") },
      });
    });
    act(() => {
      getForm().setFieldValue("task_type", "text");
    });
    await waitFor(() => expect(getForm().getFieldValue("text")).toBe("旧值"));
    act(() => {
      getForm().setFieldValue("task_type", "agent");
    });
    await waitFor(() =>
      expect(getForm().getFieldValue(["request", "input"])).toBe(
        wrapRequestText("旧值"),
      ),
    );
    act(() => {
      getForm().setFieldValue(["request", "input"], wrapRequestText("新值"));
    });
    act(() => {
      getForm().setFieldValue("task_type", "text");
    });
    await waitFor(() => expect(getForm().getFieldValue("text")).toBe("新值"));
  });

  it("keeps message content when switching to text from advanced JSON", async () => {
    const { getForm } = renderDrawer();
    await screen.findByText("cronJobs.createJob");
    const advanced = JSON.stringify([
      { role: "user", content: [{ type: "image", image_url: "example" }] },
    ]);
    act(() => {
      getForm().setFieldsValue({
        task_type: "agent",
        text: "手写消息",
        request: { input: advanced },
      });
    });
    act(() => {
      getForm().setFieldValue("task_type", "text");
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(getForm().getFieldValue("text")).toBe("手写消息");
  });

  it("does not carry the untouched skeleton into the message field", async () => {
    const { getForm } = renderDrawer();
    await screen.findByText("cronJobs.createJob");
    act(() => {
      getForm().setFieldsValue({
        task_type: "agent",
        text: "",
        request: {
          input: wrapRequestText("cpd.cronDrawer.defaultRequestText"),
        },
      });
    });
    act(() => {
      getForm().setFieldValue("task_type", "text");
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(getForm().getFieldValue("text")).toBe("");
  });

  // [ZzNo1|2026-11-30] 原因：带入逻辑曾在弹窗装载时执行，agent 任务残留的
  // text（它还是 text 任务时的内容）会覆盖真实 request.input，编辑后保存即
  // 把库里的请求内容改成残留值。概述：回归用例——装载时同时存在 text 残留
  // 与 request，请求内容保持原值不被动改。
  it("keeps the stored request on initial load when text is stale residue", async () => {
    let formRef: FormInstance | undefined;
    function LoadHarness() {
      const [form] = Form.useForm();
      const [open, setOpen] = React.useState(false);
      React.useEffect(() => {
        form.setFieldsValue({
          name: "loaded",
          task_type: "agent",
          text: "残留消息",
          request: { input: wrapRequestText("真实请求") },
          dispatch: {
            channel: "console",
            target: { user_id: "u1", session_id: "s1" },
          },
        });
        formRef = form as unknown as FormInstance;
        setOpen(true);
      }, [form]);
      return (
        <JobDrawer
          open={open}
          editingJob={{ id: "existing", name: "loaded" } as CronJobSpecOutput}
          form={form as never}
          saving={false}
          targetItems={TARGET_ITEMS}
          targetChannels={["console"]}
          targetsLoading={false}
          onReloadTargets={async () => undefined}
          onClose={() => undefined}
          onSubmit={() => undefined}
        />
      );
    }
    render(<LoadHarness />);
    await screen.findByText("cronJobs.editJob");
    await new Promise((r) => setTimeout(r, 50));
    expect(formRef!.getFieldValue(["request", "input"])).toBe(
      wrapRequestText("真实请求"),
    );
    expect(formRef!.getFieldValue("text")).toBe("残留消息");
  });
});

describe("JobDrawer footer actions", () => {
  it("reveals required fields on hidden tabs when creation is blocked", async () => {
    const { getForm, onSubmit } = renderDrawer();
    act(() => getForm().setFieldValue("name", "new task"));
    fireEvent.click(screen.getByText("common.create"));
    await waitFor(() =>
      expect(
        screen.getByRole("tab", { name: "cronJobs.taskType" }),
      ).toHaveAttribute("aria-selected", "true"),
    );
    expect(onSubmit).not.toHaveBeenCalled();
    act(() =>
      getForm().setFieldValue(["request", "input"], '[{"role":"user"}]'),
    );
    fireEvent.click(screen.getByText("common.create"));
    await waitFor(() =>
      expect(
        screen.getByRole("tab", { name: "heartbeat.target" }),
      ).toHaveAttribute("aria-selected", "true"),
    );
    expect(onSubmit).not.toHaveBeenCalled();
    act(() =>
      getForm().setFieldsValue({
        dispatch: {
          channel: "console",
          target: { user_id: "u1", session_id: "s1" },
        },
      }),
    );
    fireEvent.click(screen.getByText("common.create"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
  });

  it("cancel calls onClose", () => {
    const onClose = vi.fn();
    renderDrawer({ onClose });
    fireEvent.click(screen.getByText("common.cancel"));
    expect(onClose).toHaveBeenCalled();
  });

  it("save submits the form and hands the values to onSubmit", async () => {
    const onSubmit = vi.fn();
    const { getForm } = renderDrawer({ onSubmit });
    await screen.findByText("cronJobs.createJob");
    act(() => {
      getForm().setFieldsValue({
        name: "my-job",
        task_type: "text",
        text: "say hi",
        dispatch: {
          channel: "console",
          target: { user_id: "u1", session_id: "s1" },
        },
      });
    });
    fireEvent.click(screen.getByText("common.create"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      name: "my-job",
      task_type: "text",
      text: "say hi",
    });
  });
});

describe("JobDrawer automatic edits", () => {
  it("saves an existing task without dismissing its editor", async () => {
    const { getForm, onSubmit, onClose } = renderDrawer({
      editingJob: { id: "existing", name: "Before" } as CronJobSpecOutput,
    });
    act(() =>
      getForm().setFieldsValue({
        id: "existing",
        name: "Before",
        task_type: "text",
        text: "Reminder",
        dispatch: {
          channel: "console",
          target: { user_id: "admin", session_id: "default" },
        },
      }),
    );
    fireEvent.change(
      screen.getByPlaceholderText("cronJobs.jobNamePlaceholder"),
      {
        target: { value: "After" },
      },
    );
    await waitFor(
      () =>
        expect(onSubmit).toHaveBeenCalledWith(
          expect.objectContaining({
            id: "existing",
            name: "After",
            text: "Reminder",
          }),
        ),
      { timeout: 2500 },
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByText("common.create")).not.toBeInTheDocument();
  });
});

// [ZzNo1|2026-11-23] 原因：编辑模式关闭弹窗时若存在校验报错，flush 校验失败
// 曾静默阻塞关闭且无任何反馈。概述：覆盖关闭阻塞反馈——不关闭 + 警告提示 +
// 自动切换到首个报错栏位所在的 tab。
describe("JobDrawer close blocked by validation errors", () => {
  beforeEach(() => {
    messageMock.warning.mockClear();
    messageMock.destroy.mockClear();
  });

  async function renderValidEditor() {
    const harness = renderDrawer({
      editingJob: { id: "existing", name: "Before" } as CronJobSpecOutput,
    });
    act(() =>
      harness.getForm().setFieldsValue({
        id: "existing",
        name: "Before",
        task_type: "text",
        text: "Reminder",
        dispatch: {
          channel: "console",
          target: { user_id: "admin", session_id: "default" },
        },
      }),
    );
    return harness;
  }

  it("keeps the editor open and warns instead of closing silently", async () => {
    const { onClose } = await renderValidEditor();
    fireEvent.change(
      screen.getByPlaceholderText("cronJobs.jobNamePlaceholder"),
      {
        target: { value: "" },
      },
    );
    fireEvent.click(screen.getByText("mock-close"));
    await waitFor(
      () =>
        expect(messageMock.warning).toHaveBeenCalledWith(
          expect.objectContaining({
            key: "cron-drawer-validation",
            content: "cpd.cronDrawer.fixErrorsBeforeClose",
          }),
        ),
      { timeout: 2500 },
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(await screen.findByText("cronJobs.editJob")).toBeInTheDocument();
  });

  it("switches to the tab that holds the first invalid field", async () => {
    const { onClose } = await renderValidEditor();
    // 到投递 tab 清空渠道制造校验错误，再切回调度 tab 后关闭，
    // 验证关闭被阻塞时会自动跳回报错栏位所在的 tab。
    fireEvent.click(screen.getByRole("tab", { name: "heartbeat.target" }));
    fireEvent.change(
      screen.getByRole("combobox", { name: /cronJobs.dispatchChannel/ }),
      {
        target: { value: "" },
      },
    );
    fireEvent.click(screen.getByRole("tab", { name: "cronJobs.scheduleType" }));
    fireEvent.click(screen.getByText("mock-close"));
    await waitFor(
      () =>
        expect(
          screen.getByRole("tab", { selected: true, name: "heartbeat.target" }),
        ).toBeTruthy(),
      { timeout: 2500 },
    );
    expect(messageMock.warning).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("visual recurring schedules", () => {
  it("offers intervals and monthly dates without exposing a Cron input", async () => {
    const { getForm } = renderDrawer();
    expect(screen.queryByPlaceholderText("0 9 * * *")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("radio", { name: "cronJobs.cronTypeMinutes" }),
    );
    expect(
      await screen.findByText("cronJobs.intervalMinutes"),
    ).toBeInTheDocument();
    expect(getForm().getFieldValue("cronInterval")).toBe(5);
    fireEvent.click(
      screen.getByRole("radio", { name: "cronJobs.cronTypeMonthly" }),
    );
    expect(await screen.findByText("cronJobs.monthDay")).toBeInTheDocument();
    expect(screen.getByText("cronJobs.shortMonthHint")).toBeInTheDocument();
    expect(getForm().getFieldValue("cronMonthDay")).toBe(1);
    expect(screen.queryByPlaceholderText("0 9 * * *")).not.toBeInTheDocument();
  });
});
