# Design — 定时任务「任务类型 ↔ 消息内容/请求内容」联动修复与优化

- 日期：2026-11-26　作者：ZzNo1（AI 辅助，基于源码与浏览器实测）
- 状态：**待评审**（用户裁决通过后实施）
- 事实基线：分支 `zl_222_origin`；复现环境 http://localhost:5888/cron-jobs（Playwright/Edge）

---

## 1. 现状梳理（源码事实）

### 1.1 字段与联动矩阵

| 字段 | text 任务 | agent 任务 | 后端消费（executor.py） |
|---|---|---|---|
| 任务类型 `task_type` | — | — | 分支开关（:125/:139/:178） |
| 消息内容 `text` | 必填，`job.text` 直发（:139,152） | **仍可编辑、非必填、随载荷提交，但被完全忽略** | 仅 text 分支读取 |
| 请求内容 `request.input` | 仍可编辑、非必填；提交时被 `delete` | 必填 + JSON 校验；`assert job.request is not None`（:178） | 仅 agent 分支读取 |

### 1.2 请求内容双模式（RequestInput.tsx）

- **文本模式**：编辑纯文本；每次输入 `emit(wrapText(text))`——表单里存的始终是
  `[{role:"user",content:[{type:"text",text}]}]` 的 JSON 字符串。
- **JSON 模式**：直接编辑完整消息数组字符串。
- 模式初值：`jsonMode = readText(value) === null`——值可无损解包为单条 user 纯文本
  → 文本模式；否则 JSON 模式。**空值 "" 解包结果是 ""（非 null）→ 默认文本模式。**
- 切换按钮：`toggleMode()` 双向转换并 `emit` 新值。

### 1.3 提交链路（index.tsx handleSubmit）

- agent：`processedValues.request.input = JSON.parse(字符串)`（:480）；
  `model_slot_override === null` 时原地 `delete`（:464-471）。
- text：`delete processedValues.request`（:457）。
- 编辑态自动保存：`onValuesChange → scheduleSave(1s) → getFieldsValue(true) →
  validateFields → onSubmit`，弹窗不关闭。

---

## 2. 缺陷清单（全部经浏览器实测或代码路径确认）

| # | 严重度 | 缺陷 | 证据 / 机制 |
|---|---|---|---|
| D1 | **严重·数据污染** | 编辑 agent 任务，自动保存往返后请求内容显示 `[object Object]` 并报「JSON格式无效」 | `handleSubmit` 用 `{...values}` 浅拷贝，`processedValues.request` 与表单 store 共享同一引用；`JSON.parse` 回写 + `delete model_slot_override` **原地改写 store 内对象** → RequestInput 收到数组对象 → `readText` 解析失败 → 显示 String(array)。实测时间线：切 JSON 模式后即时显示正确 JSON，**1.6s 后（自动保存往返）变 [object Object]**。存库数据无损（PUT 载荷正确），重开编辑即恢复——用户看到的"报错"实为弹窗内状态污染 |
| D2 | **严重·数据降级丢失** | JSON 模式切文本模式时复杂 JSON 被静默替换 | `toggleMode` json 分支：`emit(nextText.trim() ? wrapText(nextText) : "")`——无论 JSON 能否解包都 emit"单条文本包装"；无法解包时 `nextText` 回退到陈旧 text 状态 → 复杂多消息配置被替换成旧文本/空 → 1s 后自动保存**落库**，高级配置丢失 |
| D3 | **一般·脏数据注入** | 空文本切 JSON 模式把示例文案存进任务 | `toggleMode` text 分支：`jsonDraft \|\| wrapText(text \|\| t("cronJobs.requestTextExample"))`——text 与 jsonDraft 皆空时把示例「您的消息内容」当真实数据 emit。用户任务中实测存在该脏数据 |
| D4 | **一般·死字段误导** | agent 态 消息内容 可编辑可提交但被后端忽略；text 态 请求内容 同理（提交时被删，相对无害） | executor.py:139 只在 text 分支用 `job.text`；:178 只在 agent 分支用 `job.request`。用户截图正踩此坑：消息内容填 1111 无效果 |
| D5 | **一般·默认模式不符预期** | 新建 agent 任务时请求内容默认文本模式 | 空值 `readText("")` 返回 ""（非 null）→ 文本模式。用户期望 agent 默认 JSON 模式。注：原设计意图是"文本模式适合简单 prompt"（tooltip 文案），且编辑可解包值时进文本模式是自然形态 |
| D6 | 轻微·校验体验 | JSON 模式逐字符触发校验，编辑中间态持续标红 | Form.Item rules validator 每次输入即跑 |
| D7 | 轻微·类型切换残留 | text↔agent 切换不清对侧字段，载荷带残留（agent 任务里挂着 text=1111） | 提交侧仅对 text 删 request，agent 不删 text。后端忽略故无害，但属脏数据 |

---

## 3. 方案

### 方案 A：缺陷修复（bugfix 级，不动 UI 结构）

| 修什么 | 怎么修 | 消灭 |
|---|---|---|
| A1 | `handleSubmit`：改写前先 `processedValues.request = { ...values.request }`（request_context 拷贝已有） | D1 |
| A2 | `toggleMode` json→text：**不 emit 降级值**——仅当 JSON 可无损解包时 emit 解包结果；不可解包时只切换编辑视图，表单值保持原 JSON | D2 |
| A3 | `toggleMode` text→json：空文本时 emit 空串 + textarea 给 JSON 骨架占位（不 emit 示例文案） | D3 |

- 改动面：`index.tsx`（+3 行）+ `RequestInput.tsx`（toggleMode ~15 行）+ 单测。
- 交付后 D1–D3 全消；D4/D5 维持现状。

### 方案 B：联动重构（A 全量 + 显隐与默认模式）

在 A 之上：

| 修什么 | 怎么修 | 消灭 |
|---|---|---|
| B1 按 task_type 显隐 | 内容 tab 已有 `shouldUpdate(task_type)` 渲染块：agent → 隐藏 消息内容 Form.Item；text → 隐藏 请求内容 Form.Item（antd Form.Item 卸载即注销其校验规则，required 联动天然成立）。表单数据保留，切回不丢 | D4 |
| B2 默认模式 | 空值/新建 agent → JSON 模式 + 骨架 `[{"role":"user","content":[{"type":"text","text":""}]}]`；已有可解包值 → 维持文本模式（自然编辑形态） | D5 |

- 改动面：A 的文件 + `JobDrawer.tsx`（条件渲染 ~20 行）。
- 不改后端、不改载荷结构（agent 载荷继续带 text 残留——无害且保切换数据，见 Q3）。

### 推荐

**分两步**：先实施方案 A（三个全是真 bug，无争议）；B1/B2 涉及交互取舍，按本轮评审结论再实施。
两步各自走完整门禁 + 浏览器回归。

---

## 4. 验收标准（可观察）

1. 编辑 agent 任务填请求内容（任一模式）→ 静置 2s（自动保存往返）→ 弹窗内不出现
   [object Object]、无校验红。
2. 在 JSON 模式粘贴多消息复杂 JSON → 切文本模式 → 切回 JSON → 内容一字不丢
   （A2 后表单值全程未变）。
3. 空文本切 JSON 模式 → 保存的任务 request.input 不含「您的消息内容」。
4. （B）agent 态看不到 消息内容；text 态看不到 请求内容；来回切换数据不丢。
5. （B）新建 agent 任务默认 JSON 模式（或按 Q1 结论）。
6. 单测：RequestInput 新增 3+ 用例（模式切换不降级/不注入/对象值容错）；
   JobDrawer 现有 28 用例不回归；四门禁全绿。

---

## 5. 开放问题（需评审拍板）

- **Q1 agent 时请求内容默认模式**：一律 JSON（用户原始期望）vs 空值 JSON + 可解包
  值仍文本（推荐：文本模式是纯 prompt 的最佳编辑形态，痛点在报错与死字段而非模式本身）。
- **Q2 agent 态消息内容**：整行隐藏（推荐）vs 保留但禁用 + 提示"仅 text 任务生效"。
- **Q3 agent 载荷中的 text 残留**：保留（推荐，切回 text 不丢内容）vs 提交时清理。

## 6. 附：数据现状说明

用户任务「工作日科技新闻早报」当前为 text 类型，但其存储的 `request.input` 含早期
agent 测试残留（wrapText("您的消息内容")）。该残留不影响执行（text 任务不读 request），
如需清除可在实施时顺手将该字段置空一次。
