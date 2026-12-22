# PRD — 定时任务弹窗交互修复（cron drawer popup fixes）

> **改哪里**：`console/src/components/interaction/SettingsDrawer.module.less`（根因修复）、
> `console/src/pages/Control/CronJobs/components/JobDrawer.tsx`（关闭反馈）、
> `JobDrawer.test.tsx`、`src/locales/{zh,en}.json`
> **验收怎么判**：① 弹窗内下拉点选项能选中且菜单不异常收起；② 编辑态有校验报错时
> 点关闭有提示并定位到报错栏位所在 tab；③ 四门禁通过 + 浏览器回归全过
> **参照哪份规范**：AGENTS.md §3.4/§3.5、rules/cpd-extension-over-core-edit.md（存量留痕）、
> rules/qwenpal-design-system.md（不改色值，仅 pointer-events 行为修复）

## 为什么做 / 给谁做 / 不做什么

- 为什么：创建/编辑任务弹窗内所有下拉类组件（Select/AutoComplete/DatePicker）点击选项
  无法选中且菜单自动收起；编辑态校验报错时点关闭无任何反馈，用户困惑。
- 给谁做：定时任务页面（及所有共用 SettingsDrawer 的设置抽屉）使用者。
- 不做什么：不动 BottomSheet（移动端）路径、不重构弹窗挂载策略、不处理弹窗内滚动时
  弹层跟随错位（现状行为保持，不在本次范围）。
