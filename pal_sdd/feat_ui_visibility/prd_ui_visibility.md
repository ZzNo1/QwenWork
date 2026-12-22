# 界面栏位收敛：智能体列表后端名列 + 设置中心通用页桌面模式 / 语言选项

> **改哪里**：`console/src/pages/Settings/Agents/components/AgentGallery.{tsx,module.less}`、`console/src/pages/SettingsCenter/{GeneralSettings.tsx,settingsSearch.ts}`、`console/src/constants/languageList.tsx`、`console/src/components/LanguageSwitcher/index.tsx`
> **验收怎么判**：列表行内看不到后端名字面量、状态点/置顶/拖拽照旧；通用页无「桌面模式」行；语言下拉只剩 English / 简体中文（顶栏、侧栏、Hub 同步）；设置搜索搜不到「桌面模式」
> **参照哪份规范**：`rules/qwenpaw-coding-conventions.md`、`rules/code-craft-and-readability.md`、`console/src/cpd/docs/vibe-coding-guide.md` §4（存量留痕与死代码）

## 为什么

列表每行最左的「绿点 + QwenPaw」占了一整列宽（164px），信息量低却挤压名称列；设置中心通用页的「桌面模式」入口在桌面端产品口径下暂不对外；界面语言暂时只做中文 / 英文两套维护成本。

## 做什么

1. 隐藏智能体列表行内的后端名文案，保留状态圆点、置顶、拖拽手柄，首列由固定 164px 改为内容自适应。
2. 删除通用页「桌面模式」设置行，连同 `getOsRootHref` 导入一起移除，不再提供进入桌面工作区的入口。
3. 语言清单 `LANGUAGE_LIST` 收敛为 en / zh，所有读这份常量的入口（设置中心、侧栏快捷设置、顶栏、Hub）自动同步。
4. 同步移除设置搜索里的 `sidebar.settings.desktopMode` 关键词，避免搜到却跳不到。
5. 为历史选择过其它语言的用户补一个图标兜底，避免顶栏语言按钮渲染成空白。

## 不做什么

- **不动**智能体配置页的「语言」下拉（`ReactAgentCard`，语义是智能体输出语言，不是界面语言）。
- **不删** i18n 资源（`i18n.ts` 仍保留 7 种 locale），也**不改**任何已存的本地 / 服务端语言偏好——老用户界面仍按原语言渲染，只是不能再从列表里选回。
- **不删** `components/LanguageBadge`（本次收敛后暂无引用，属临时屏蔽期的恢复件，删除会在恢复时增加工作）。
- 不动 `console/src/cpd/` 下的设置侧栏（并行任务）。

## 裁剪登记

本特性裁剪 `design_` 与 `test_` 两份文档，只保留本文与 `acceptance_`：

- **裁了哪份**：`design_ui_visibility.md`、`test_ui_visibility.md`。
- **为什么裁**：改动全部是既有页面的展示层收敛，无新增交互、无新增接口、无新增状态机，设计维度没有可展开内容。
- **并入了哪里**：改造范围、影响分析与测试矩阵并入 `acceptance_ui_visibility.md`，执行记录含真实命令与结果。
