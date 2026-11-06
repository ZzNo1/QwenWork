import { describe, expect, it, vi } from "vitest";
import defaultConfig, {
  configProvider,
  getDefaultConfig,
} from "./defaultConfig";

// A t() that echoes the key makes the substituted values easy to assert.
const t = ((key: string) => key) as unknown as Parameters<
  typeof getDefaultConfig
>[0];

describe("defaultConfig static shape", () => {
  it("carries the brand theme defaults", () => {
    // [ZzNo1|2026-10-27] 原因：默认品牌色由橘改紫（对齐设计规范） 概述：断言 colorPrimary 更新为 #4B3FE3（本文件两处）
    expect(defaultConfig.theme.colorPrimary).toBe("#4B3FE3");
    expect(defaultConfig.theme.darkMode).toBe(false);
    expect(defaultConfig.theme.prefix).toBe("qwenpaw");
    expect(defaultConfig.theme.leftHeader).toEqual({
      logo: "",
      title: "Work with QwenPaw",
    });
    expect(defaultConfig.theme.bubbleList.userMessageAnchors.variant).toBe(
      "navigator",
    );
  });

  it("carries the sender defaults including the long-text upload flag", () => {
    expect(defaultConfig.sender.attachments).toBe(true);
    expect(defaultConfig.sender).not.toHaveProperty("maxLength");
    expect(defaultConfig.sender.longTextUpload).toBe(false);
    // [ZzNo1|2026-11-06] 原因：输入框下方改为元信息行 概述：断言 disclaimer 标语配置已移除
    expect(defaultConfig.sender).not.toHaveProperty("disclaimer");
  });

  it("carries the welcome defaults with two prompts and an api stub", () => {
    expect(defaultConfig.welcome.avatar).toBe("/online.svg");
    expect(defaultConfig.welcome.prompts).toHaveLength(2);
    expect(defaultConfig.api).toEqual({ baseURL: "", token: "" });
  });
});

describe("configProvider i18n accessors", () => {
  it("maps the greeting and description to their i18n keys", () => {
    expect(configProvider.getGreeting(t)).toBe("chat.greeting");
    expect(configProvider.getDescription(t)).toBe("chat.description");
  });

  it("builds two prompts from the i18n keys", () => {
    expect(configProvider.getPrompts(t)).toEqual([
      { value: "chat.prompt1" },
      { value: "chat.prompt2" },
    ]);
  });
});

describe("getDefaultConfig", () => {
  it("overrides the translatable welcome fields while keeping the rest", () => {
    // [ZzNo1|2026-11-06] 原因：sender 不再有 disclaimer 配置 概述：移除该断言，保留其余 welcome 覆盖断言
    const cfg = getDefaultConfig(t);
    expect(cfg.welcome.greeting).toBe("chat.greeting");
    expect(cfg.welcome.description).toBe("chat.description");
    expect(cfg.welcome.prompts).toEqual([
      { value: "chat.prompt1" },
      { value: "chat.prompt2" },
    ]);
    // Untouched defaults survive the spread.
    expect(cfg.sender).not.toHaveProperty("maxLength");
    expect(cfg.theme.colorPrimary).toBe("#4B3FE3");
    expect(cfg.welcome.avatar).toBe("/online.svg");
    expect(cfg.api).toEqual({ baseURL: "", token: "" });
  });

  it("does not mutate the shared defaultConfig object", () => {
    // [ZzNo1|2026-11-06] 原因：disclaimer 已移除 概述：不再断言该字段不被 mutate
    getDefaultConfig(t);
    expect(defaultConfig.welcome.greeting).toBe(
      "Hello, how can I help you today?",
    );
  });

  it("reflects whatever the translate function returns", () => {
    const zh = vi.fn((key: string) => `ZH:${key}`) as unknown as typeof t;
    // [ZzNo1|2026-11-06] 原因：disclaimer 已移除 概述：移除 ZH:chat.disclaimer 断言
    const cfg = getDefaultConfig(zh);
    expect(cfg.welcome.greeting).toBe("ZH:chat.greeting");
    expect(zh).toHaveBeenCalledWith("chat.greeting");
  });
});
