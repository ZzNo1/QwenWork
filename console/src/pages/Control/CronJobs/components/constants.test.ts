import { describe, it, expect } from "vitest";
import { DEFAULT_FORM_VALUES, getRequestPreview } from "./constants";

describe("DEFAULT_FORM_VALUES", () => {
  it("has all required top-level keys", () => {
    const keys = [
      "enabled",
      "save_result_to_inbox",
      "scheduleType",
      "schedule",
      "onceRunAt",
      "cronType",
      "task_type",
      "request",
      "dispatch",
      "runtime",
    ];
    for (const key of keys) {
      expect(DEFAULT_FORM_VALUES).toHaveProperty(key);
    }
  });

  it("default schedule.type is 'cron' and schedule.cron is '0 9 * * *'", () => {
    expect(DEFAULT_FORM_VALUES.schedule.type).toBe("cron");
    expect(DEFAULT_FORM_VALUES.schedule.cron).toBe("0 9 * * *");
  });

  it("delivers cron results by default", () => {
    expect(DEFAULT_FORM_VALUES.dispatch.silent).toBe(false);
  });
});

// [ZzNo1|2026-11-30] 原因：列表要展示 agent 任务的消息内容，此前只读
// text 字段。概述：覆盖请求消息数组的预览取数（首个非空 text 块）。
describe("getRequestPreview", () => {
  it("returns the first non-empty text block of the message array", () => {
    expect(
      getRequestPreview([
        { role: "user", content: [{ type: "text", text: "  早上好  " }] },
      ]),
    ).toBe("早上好");
  });

  it("skips non-text blocks and empty text until a readable one", () => {
    expect(
      getRequestPreview([
        {
          role: "user",
          content: [
            { type: "image", image_url: "x" },
            { type: "text", text: "" },
            { type: "text", text: "第二条文本" },
          ],
        },
      ]),
    ).toBe("第二条文本");
  });

  it("returns empty string for non-array or malformed input", () => {
    expect(getRequestPreview(undefined)).toBe("");
    expect(getRequestPreview("plain")).toBe("");
    expect(getRequestPreview([{ role: "user", content: "x" }])).toBe("");
  });
});
