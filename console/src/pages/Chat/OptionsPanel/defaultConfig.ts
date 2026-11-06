import type { TFunction } from "i18next";

const defaultConfig = {
  theme: {
    // The upstream chat theme generator parses this value as a HEX color.
    // Runtime theme colors are normalized before they are passed to it.
    // [ZzNo1|2026-10-27] 原因：默认品牌色由橘改紫（与全局 accent 对齐，CPD brand-600） 概述：聊天主题主色默认值 #FF7F16→#4B3FE3（需保持 HEX 形态供上游解析）
    colorPrimary: "#4B3FE3",
    darkMode: false,
    prefix: "qwenpaw",
    leftHeader: {
      logo: "",
      title: "Work with QwenPaw",
    },
    bubbleList: {
      userMessageAnchors: {
        variant: "navigator",
      },
    },
  },
  sender: {
    attachments: true,
    // The host handles long pastes without replacing or truncating drafts.
    longTextUpload: false,
    // [ZzNo1|2026-11-06] 原因：输入框下方改为工作目录/模型选择器元信息行 概述：移除 disclaimer 标语配置（Chat 页不再消费该文案）
  },
  welcome: {
    greeting: "Hello, how can I help you today?",
    description:
      "I am a helpful assistant that can help you with your questions.",
    avatar: "/online.svg",
    prompts: [
      {
        value: "Let's start a new journey!",
      },
      {
        value: "Can you tell me what skills you have?",
      },
    ],
  },
  api: {
    baseURL: "",
    token: "",
  },
} as const;

class ChatConfigProvider {
  getGreeting(t: TFunction): string {
    return t("chat.greeting");
  }

  getDescription(t: TFunction): string {
    return t("chat.description");
  }

  getPrompts(t: TFunction): Array<{ value: string }> {
    return [{ value: t("chat.prompt1") }, { value: t("chat.prompt2") }];
  }

  // [ZzNo1|2026-11-06] 原因：sender 不再承载可翻译标语 概述：移除 getConfig 对 sender/disclaimer 的覆盖
  getConfig(t: TFunction) {
    return {
      ...defaultConfig,
      welcome: {
        ...defaultConfig.welcome,
        greeting: this.getGreeting(t),
        description: this.getDescription(t),
        prompts: this.getPrompts(t),
      },
    };
  }
}

const configProvider = new ChatConfigProvider();

export function getDefaultConfig(t: TFunction) {
  return configProvider.getConfig(t);
}

export default defaultConfig;

export type DefaultConfig = typeof defaultConfig;

// Export provider for extension
export { configProvider };
