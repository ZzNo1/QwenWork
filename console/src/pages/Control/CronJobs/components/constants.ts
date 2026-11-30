import dayjs from "dayjs";

// [ZzNo1|2026-11-27] 原因：请求内容的空值预填骨架与「未修改默认值」校验
// 拦截必须共用同一份 JSON 包装格式，分别实现极易漂移导致校验误判。
// 概述：导出 wrapRequestText，RequestInput 预填与 JobDrawer 校验共用。
export const wrapRequestText = (text: string) =>
  JSON.stringify(
    [{ content: [{ text, type: "text" }], role: "user" }],
    null,
    2,
  );

// [ZzNo1|2026-11-27] 原因：JobDrawer 的任务类型切换需要「请求内容可无损
// 解包为单条文本」的判定来决定是否把请求内容解包回填到消息内容字段，
// 与 RequestInput 的模式切换判定必须是同一份实现，否则两侧口径漂移会
// 出现一边能解包另一边不能的矛盾行为。概述：从 RequestInput 移入共享。
// Only unwrap messages that can round-trip without losing other fields.
export function readText(value: string): string | null {
  if (!value) return "";
  try {
    const input = JSON.parse(value);
    if (typeof input === "string") return input;
    if (!Array.isArray(input) || input.length !== 1) return null;
    const entry = input[0];
    if (
      entry?.role !== "user" ||
      Object.keys(entry).some((key) => !["role", "content"].includes(key)) ||
      !Array.isArray(entry.content) ||
      entry.content.length !== 1
    )
      return null;
    const block = entry.content[0];
    return block?.type === "text" &&
      typeof block.text === "string" &&
      Object.keys(block).every((key) => ["type", "text"].includes(key))
      ? block.text
      : null;
  } catch {
    return null;
  }
}

// [ZzNo1|2026-11-30] 原因：列表副标题需要从 request.input（消息数组）里取
// 一段可读文案，而 input 类型为 unknown，调用方各自解析容易口径漂移。
// 概述：取首条消息中的首个非空 text 块作为预览，取不到返回空串。
export function getRequestPreview(input: unknown): string {
  if (!Array.isArray(input)) return "";
  for (const message of input) {
    const content = (message as { content?: unknown })?.content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      const { type, text } = (block ?? {}) as { type?: string; text?: unknown };
      if (type === "text" && typeof text === "string" && text.trim()) {
        return text.trim();
      }
    }
  }
  return "";
}

export const DEFAULT_FORM_VALUES = {
  enabled: false,
  save_result_to_inbox: true,
  scheduleType: "cron" as const,
  schedule: {
    type: "cron" as const,
    cron: "0 9 * * *",
    timezone: "UTC",
  },
  onceRunAt: dayjs().add(1, "hour"),
  onceRepeatEnabled: false,
  onceRepeatEveryDays: 1,
  onceRepeatEndType: "never" as const,
  onceRepeatUntil: dayjs().add(7, "day"),
  onceRepeatCount: 2,
  cronType: "daily",
  cronTime: dayjs().hour(9).minute(0),
  task_type: "agent" as const,
  request: {
    model_slot_override: undefined,
    input: "",
    session_id: "",
    user_id: "",
  },
  text: "",
  dispatch: {
    type: "channel" as const,
    channel: "console",
    target: {
      user_id: "",
      session_id: "",
    },
    mode: "stream" as const,
    silent: false,
  },
  runtime: {
    share_session: false,
    max_concurrency: 1,
    timeout_seconds: 120,
    misfire_grace_seconds: 600,
    tool_safety: false,
  },
};
