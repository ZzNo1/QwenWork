# 设置侧栏：工作区入口 + 插件扩展白名单

> **改哪里**：`console/src/pages/SettingsCenter/{index.tsx,index.module.less,index.test.tsx}`
> **验收怎么判**：设置侧栏「智能体配置」组内「技能」之后出现「工作区」，点击进入 `/settings/files` 且工作区铺满内容卡、无第二条滚动条；「扩展设置」组只出现「宠物」，其它插件设置入口不出现；未安装宠物插件时整组不显示
> **参照哪份规范**：`docs/design/settings-sidebar/HANDOVER.md`（组件契约与约束）、`docs/design/refactor2/SIDEBAR-SPEC.md`（行规格）、`console/src/cpd/docs/vibe-coding-guide.md`（存量改动留痕、禁注释留码）

## 为什么

1. 聊天侧栏已有「工作区」入口，设置页却没有——用户在设置里管理智能体时无法就近进入其工作文件。
2. 上一版为“先隐藏插件扩展组”加了整组开关（`SHOW_EXTENSION_SETTINGS_GROUP=false`），粒度过粗：宠物插件的设置页被一并藏掉，需要“只放开宠物、其余继续屏蔽”。

## 做什么

1. 在 `SETTINGS_GROUPS` 的 `agent-configuration` 组内、`agent-skills` 之后新增 `files` 页（`routeId: "core.files"`，文案复用 `cpd.sidebar.workspace`，图标 `LayoutGrid` 对齐聊天侧栏）。
2. 图标优先级调整为「页面显式 icon 优先 → registry 菜单图标」，使设置侧栏与聊天侧栏同图标。
3. 工作区页在设置内容卡内 flush 铺满（去内边距、自身滚动），并跳过设置页的 antd 圆角/卡片覆盖。
4. 扩展组改为插件 id 白名单（当前仅 `qwenpaw-pet`）；白名单为空即整组不渲染（与原开关等价）。

## 不做什么

- 不改 `pages/Files`（与 `/files` 路由共用，头部标题「文件」保持原样）。
- 不改插件注册链路（`registerRoutes → menu` 转译）与其它插件直链可达性——只收敛菜单入口。
- 不动 `cpd/components/ChatSidebar/*`，不动 `SETTINGS_GROUPS` 的其它分组与顺序。

## 裁剪登记

裁剪 `design_`、`test_` 两份：改动是菜单计算与一个页面容器标记，无新交互模型可设计；测试矩阵与执行记录并入 `acceptance_settings_workspace_entry.md`。
