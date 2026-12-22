# Acceptance — 定时任务「任务类型 ↔ 消息内容/请求内容」联动修复与优化

- 日期：2026-11-26　执行：ZzNo1（AI 辅助）　分支：`zl_222_origin`（未提交，git 由用户管理）
- 评审记录：用户于 2026-11-26 拍板——方案 **A+B 全量**；agent 空值默认 JSON、
  可解包值仍文本；死字段按类型隐藏；载荷残留保留。
- 裁剪说明：四文档裁为三份——`prd_`（背景+判据）、`design_`（缺陷清单+方案）、
  本 `acceptance_`；`test_` 并入本文「验证记录」节。理由：设计评审驱动的小型改造，
  单目录可完整追溯。

## 实施内容（对应 design 缺陷编号）

| 缺陷 | 修复 | 文件 |
|---|---|---|
| D1 [object Object] | `handleSubmit` agent 分支改写前浅拷贝 `request`，隔离表单 store | `index.tsx` |
| D2 JSON 切文本降级丢数据 | `toggleMode` 无法无损解包时**阻止切换**并 `message.warning` 提示（设计微调：原稿"切视图保值"改为阻止——避免陈旧文本视图误导用户继续编辑） | `RequestInput.tsx` |
| D3 示例文案注入 | text→json 只从当前文本派生；空文本保持空值 + JSON 骨架 placeholder | `RequestInput.tsx` |
| D4 死字段 | 按 `task_type` 条件渲染：agent 只见 请求内容、text 只见 消息内容；antd `preserve` 默认保值，类型往返数据不丢；隐藏即注销校验规则 | `JobDrawer.tsx` |
| D5 默认模式 | 空值默认 JSON 模式（骨架 placeholder 引导）；可无损解包的存量值仍进文本模式（外部重置同步同一规则） | `RequestInput.tsx` |

i18n 新增（zh/en，`cpd.cronDrawer.` 前缀）：`cannotSwitchToText`、`requestJsonPlaceholder`。

## 验证记录

- 单测：RequestInput **9/9**（重写 3 个旧行为用例 + 新增阻止/空值/外部重置覆盖）；
  CronJobs 全目录 **159/159**（适配 1 个用例：空值默认 JSON 模式后先切文本再输入）。
- 门禁：eslint 0 error；`tsc -b --noEmit` 通过；prettier 内容级全 clean（LF 归一化判定）。
- 浏览器端到端（Playwright/Edge @ localhost:5888，15 项中 14 过，1 项为脚本 60 字符
  截断误报，已用全值断言复检通过）：
  1. 新建 agent：消息内容隐藏 ✅ 默认 JSON 模式 ✅ 骨架 placeholder ✅
  2. 空文本切 JSON：不注入示例，值为空 ✅
  3. text↔agent 来回切换：字段显隐正确 ✅ 数据不丢 ✅
  4. agent 任务创建 + 编辑回显（文本模式 + 内容还原）✅
  5. **核心回归：切 JSON 模式后静置 2.5s（自动保存往返），无 [object Object]、无校验红** ✅
  6. 复杂 JSON（双消息）点文本模式：切换被阻止 ✅ 警告文案正确 ✅ 值一字不丢（全值比对）✅
  7. 测试数据已清理 ✅
- 未执行项：运行时冒烟由人类复核（自动化回归为无头浏览器）。

## 对照 PRD 验收判据

| 判据 | 结论 |
|---|---|
| agent 编辑态自动保存后无 [object Object]/校验红 | 达成（D1 修复） |
| 复杂 JSON 切模式不丢数据 | 达成（D2 阻止策略） |
| 空文本切 JSON 不注入示例文案 | 达成（D3） |
| agent 态无死字段 | 达成（D4 按类型隐藏） |
| agent 空值默认 JSON 模式 | 达成（D5，按评审结论） |

## 遗留

- `cronJobs.requestTextExample` 文案 key 已无代码引用（保留 locale key 不清理，
  避免八语言文件不一致；如需清理另行安排）。
- 用户任务「工作日科技新闻早报」存储中的 request 残留（早期测试数据）不影响
  执行（text 任务后端不读 request），如需清除可在下次编辑保存时自然覆盖。
- 责任人：ZzNo1。
