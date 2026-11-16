import type { ReactElement } from "react";
import {
  Languages as SparkChinese02Line,
  Languages as SparkEnglish02Line,
} from "lucide-react";

export interface LanguageConfig {
  key: string;
  label: string;
  icon: ReactElement;
}

// [ZzNo1|2026-11-15] 原因：用户裁决界面语言暂只提供中文 / 英文，其余语言先屏蔽不展示
// 概述：列表收敛为 en / zh 两项（ja、ru、pt-BR、id、vi 的条目随图标一并移除，
//       恢复时从 git 历史取回）；i18n 资源与已存的语言偏好均未改动，
//       历史选择过其它语言的老用户仍按其原语言显示界面
export const LANGUAGE_LIST: LanguageConfig[] = [
  { key: "en", label: "English", icon: <SparkEnglish02Line size="1em" /> },
  { key: "zh", label: "简体中文", icon: <SparkChinese02Line size="1em" /> },
];
