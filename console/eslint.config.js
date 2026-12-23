import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // [WorkBuddy|2026-10-22] 原因：cpd 云端分享服务迁移（src/cpd/cloud/share-app 为独立 TS/Python 工程，自带 eslint 基线）
  // 概述：ignores 增补 src/cpd/cloud，防止 console lint 规则误扫独立工程
  // ⚠️ 强调：后续云端分享服务拆分为独立项目时，需回收此 ignore 配置
  // ⚠️ 强调：不得借此 ignore 掩盖 console 自身代码的 lint 报错（详见 console/docs/vibe-coding-guide.md §6.3）
  { ignores: ["dist", "src/cpd/cloud"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
    },
  },
);
