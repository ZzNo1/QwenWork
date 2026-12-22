# HANDOVER — Agent 聊天页面重构

> **交接文档 v3** · 2026-10-16（决策已落定）
> 配套分析：`docs/design/chat-refactor/README.md`（v2，含逐行源码证据）
> 代码基线：`5c56644a`（tag `v2.2.2`，origin/main）+ 未提交工作区改动
> 前端：`console/`（`qwenpaw-console`）· 组件库：`@agentscope-ai/chat@1.2.0-beta.1791860734622`

---

## 0. 一页速览

| 项 | 状态 |
|---|---|
| **目标** | 对 Agent 聊天页做功能优化与重构。你关注三块：**聊天框、消息流渲染、成果物**；本轮扩到 **审批 + 工作目录 + 执行模式 + 分享功能** |
| **硬约束** | 只用公开 API，**不改组件库源码、不 fork、不重新打包** |
| **已决策** | Q1–Q6 + 分享功能范围，全部完成（2026-10-16） |
| **🔴 阻塞** | **无**。深色已裁决为「保留现有 + 标记待补」 |
| **遗留待办** | T-1 TraeWork 深色规范（待用户补充）· T-2 token 落点（M0 确认）· T-3 分享分支合入 |
| **代码进度** | **一行未改**，纯调研交付 |
| **工作量** | 约 **31 人日**（区间 26–39），6 阶段 M0–M5 |
| **下一步** | M0 开工（唯一需先定的是 T-2 token 落点） |

---

## 1. 决策记录与落实情况

### Q1 · 采用甲方案 —— ✅ 已核实可行，无需退到乙

这是本轮最重要的核实结论。**斜杠命令与粘贴图片都不依赖自定义 input 组件**，两条链路都在 SDK 的 `InputTextArea` 外层：

**① 斜杠命令展示** —— `Sender/index.tsx:873-883`
```
{hasSuggestions ? (
  <Suggestion items={filteredSuggestions} onSelect={...}>
    {(suggestionProps) => renderInput(suggestionProps)}   // 只注入 props
  </Suggestion>
) : renderInput()}
```
- `renderInput(suggestionProps)` 仅把 `onTrigger` / `onKeyDown` / `open` 传给 `InputTextArea`（`:738-743`）
- **弹层渲染、键盘导航、选中回填全由 SDK 负责**。回填：`triggerValueChange('/' + itemValue + ' ')`（`:876-878`）
- 匹配：`getSlashCommandKeyword`（`:314-329`）——仅 `/` 开头且首个空白前生效；`filterSuggestionsByKeyword`（`:332-353`）子串过滤
- 宿主数据源已就绪：`baseSuggestions`（`index.tsx:3958`）+ `activePluginSuggestions`（`:3837`）→ `:4196` 合并
- ✅ 已有测试覆盖此路径：`longTextPaste.integration.test.tsx`

**② 粘贴图片** —— `Sender/index.tsx:587-607`
- `onInternalPaste` 先读 `clipboardData.files`，空则退到 `items[kind==='file'].getAsFile()`；拿到就 `onPasteFile(file)` + `preventDefault()`
- 拖拽同理（`:610-662`）
- **这条链挂在 Sender 的 `<div>` 容器上，不是挂在 `InputTextArea` 上** → Lexical 是 contenteditable，父容器在 SDK 内，SDK 的 onPaste 依然先触发
- 前提：宿主须传 `onPasteFile`（WebUI 层 `Input/index.tsx:314-315` 已透传）

> ⚠️ **唯一风险（N3）**：Lexical 内部若对 paste 调 `stopPropagation()` 或自行 `preventDefault()` 会抢在 SDK 之前。**PoC 必须专项验证。**

**但接线方式不是「替换」而是「串联」**：`sender.components.input` 单槽已被 `LongTextPasteInput` 占用（`index.tsx:4046`）。直接换成 Lexical 会让长文本粘贴能力回归失效（`OptionsPanel/defaultConfig.ts:23` 已是 `longTextUpload: false`）。Lexical 必须**吸收** `LongTextPaste.tsx:108-204` 的逻辑。

### Q2 · 不自绘气泡外壳

保留 SDK Bubble 外壳，只换**内部内容渲染**：思考链、工具卡、错误卡、成果物列表。目标形态对齐 beautifulUI / assistant-ui。

**这个决策把 R2/R3 风险大幅降低了**：
- R2（`LazyAccordion.tsx:16-17` class 硬编码）不再因自绘外壳而静默失效
- R3（SDK 类名前缀运行时计算）只影响 CSS 覆盖，不影响结构

### Q3 · 组件库随大版本升级

深导入策略从「防断裂」转为「**升级前后必跑测试**」：
- `ChatPage.test.tsx` + `sdkHostIntegration.test.tsx` + `ChatPage.coverage.test.tsx`
- 深导入已扩到 **30 处**（生产码 9 + 测试 21），建议仍抽 `vendorBridge.ts` 收敛，便于升级时定位

### Q4 · 全量替换为 TraeWorkDesign —— ✅ 已裁决

你的决策：**能全量替换就以 TraeWork 为准**，后续整体主题色按 TraeWork 改造。

**深色处理（2026-10-16 补充裁决）**：TraeWork 当前**完全没有深色 token**（`grep -c "dark" colors_and_type.css components.css` = `0/0`，规范原文明令禁止补）。你确认后续 TraeWorkDesign 会补充深色，**本次先标记，不阻塞**。

**本次落地方式**：
- **浅色**：全量替换为 TraeWork token（本阶段主要工作）
- **深色**：**保留现有 `html.dark-mode` 体系不动**，作为待替换的临时方案

**M0 必须做的四条（防将来返工）**：
1. 浅色 token 全走 TraeWork 变量命名，**不要**在组件里硬编码色值
2. 深色分支**集中在一处**（`html.dark-mode` 块），**不要**散落到各模块
3. token 文件头写明：`TODO: 待 TraeWorkDesign 补充深色规范后，本文件深色部分整体替换`
4. M0 验收时检查：将来深色落地应只需替换 token 文件的深色块，**组件层零改动**

> **M0 唯一需先定的事**：TraeWork token 接到 `styles/tokens.css`（234 行，`App.tsx:81` 引入，3 个测试守护）还是 `styles/tokens.less`（141 行，**零 `@import`**）？
> **建议接 `tokens.css`** —— 它是当前唯一在用的 token 源，切过去可避免出现第三套并行 token。

### Q5 · 保持可入队

运行中不禁用发送键。SDK 1.2 还给了 `sender.queue` + `itemActions`（`IChatAnywhere.ts:475,637-704,657`），可与宿主 `MessageQueuePanel` + `backgroundQueueRegistry` 整合。

### Q6 · 含审批 + 工作目录 + 执行模式

**执行模式（Loop）新增为独立项**：`components/LoopInput/LoopModeSelector.tsx` + `stores/loopStore.ts`，现挂 `sender.prefix`。改造点：pill 化 + 「运行中」状态表达（`loopStore` 已有 `markLoopModeRunning`）+ 用 Popover 而非 Tooltip（描述信息量超 Tooltip 承载）。

**建议三块同期做** —— 同处输入区控件带，共用一套 pill 视觉语言，分批会重复改样式。

### 分享功能 —— 只留入口，不做设计

**你的说明（2026-10-16）**：分享功能**已在另一分支实现**，本次只在 Chat 改造中留入口位。

**宿主侧核实**：`console/src/features/` 下无 share 目录（本分支确实没有），入口位置已在本次定位完毕。

**三个挂载点**：

| # | 挂载点 | 现有代码 | 说明 |
|---|---|---|---|
| **S1** | 顶部工具栏按钮 | `ChatActionGroup/index.tsx:28-99` —— Terminal（`:30-67`）+ Files（`:68-98`），32×32、`bordered={false}`、图标 17px | 加 `{onShare && <IconButton/>}`，与现按钮同规格；调用处 `index.tsx:4010-4016` |
| **S2** | 消息流勾选锚点 | `HostBubbles.tsx:370-393` / `:400+` 已通过 `request.prepend/append`、`response.prepend/append` 暴露 | **无需新增**，另一分支直接用现有 `ChatList.requestPrepend/responsePrepend` 槽挂 checkbox |
| **S3** | 插件槽位（**推荐**） | `slotKeys.ts` 的 `ChatList` 13 项槽位；`ChatList.rightHeader` 已注入 `index.tsx:4020` | **零改动挂载**，实现方注册插件即可 |

> **建议另一分支优先走 S3**，完全不用改 Chat 页面代码。S1 仅在需要与 Terminal/Files 严格同级排序时才用。

**本次改造对分享功能的约束（写给 M1/M4 实施者）**：
1. M1 改消息流内容渲染时，**不得破坏** `request.prepend/append`、`response.prepend/append` 的语义（已转发为 SDK 的 `contentPrepend/contentAppend`）
2. M4 改 `ChatActionGroup` 样式时，新增按钮位需与 Terminal/Files 视觉一致（32×32、无边框、17px lucide 图标）
3. IconButton 的 hover/active 色值要走 token，不要再硬编码（现有代码用了 `var(--app-accent)`，见 `ChatActionGroup/index.tsx:48,93`）

---

## 2. 当前代码现状

### 2.1 SDK 1.2 扩展面（比 v1 记录的更好）

**`request.render` / `response.render` 已升级为 SDK 官方 options**：
- 类型：`IChatAnywhere.ts:854,860`（request `:867-898` / response `:923-940`）
- 消费：`Request/Card.tsx:124,145-147`、`Response/Card.tsx:109,132-138`
- **零定制时有热路径短路**（`Request/Card.tsx:136-143`、`Response/Card.tsx:124-130`），不产生 Fragment 开销 —— 改造后保持性能有利
- 宿主已迁移：`index.tsx:4419` 用 `request: requestOptions`，`cards` 里只剩 `AgentScopeRuntimeResponseCard` / `Audios` / pluginCards（`:4420-4425`）

> 🔴 **N1 递归陷阱（必须保持分裂）**：同时配 `options.request.render` **和** `options.cards.AgentScopeRuntimeRequestCard` → 宿主卡内部再读同一 `options.request.render` → **无限递归**。测试有断言守护（`ChatPage.coverage.test.tsx:2106-2110`、`sdkHostIntegration.test.tsx:2185`）。重构时不要「顺手统一」。

### 2.2 SDK 1.2 白拿的能力

| 能力 | 位置 | 用法 |
|---|---|---|
| `theme.bubbleList.pagination: false` | `MessageList/index.tsx:183,191` | **v1 误判为死配置，实际已激活**。关掉可一次性渲染全量历史 |
| `response.animation` + `animationConfig` | `Response/Message.tsx:24-25,40-42` | 打字机。生效条件 `animation && (streaming \|\| wasStreaming) && !interrupted` |
| `api.cancelTimeoutMs` | `IChatAnywhere.ts:77` → `useChatController.tsx:645` | 默认 30000（`waitForCancellation.ts:37`），可显式设值 |
| `sender.queue` + `itemActions` | `IChatAnywhere.ts:475,637-704,657` | 原生队列，可替代部分 `MessageQueuePanel` 自绘 |
| `Ref.execution` | `core/types/IRef.ts:11`、`core/Ref/index.tsx:35-43` | `execute/cancel/resume/getActiveRun/subscribe` |
| **Ref messages 快照坑已修** | `core/Ref/index.tsx:51` deps 从 `[]` 补全 | 可移除旧 workaround |

### 2.3 SDK 1.2 仍然锁死

| 不可行项 | 证据 |
|---|---|
| Layout/Chat/Input/MessageList 四层骨架 | `core/ChatAnywhere/index.tsx:28-38`、`Layout/index.tsx:54-55`、`Chat/index.tsx:58-72` 写死 |
| messages store 替换 | `ComposedProvider.tsx:23-40` provider 链写死 |
| i18n 文案表扩展 | `ChatAnywhereI18nContext.tsx:7-118` 仍是模块级 const（已扩容但仍扩不了） |
| `theme.typography` 死配置 | `IChatAnywhere.ts:190,253` 有定义，`core/` 内**零消费点** |
| `ScrollToBottom` / `LoadMore` 替换 | `MessageList/index.tsx:221-233` 未暴露 props |
| `Thinking` 文案注入 | `Reasoning.tsx:21` 硬编码 `title="Thinking"`，不走 i18n → 靠 `response.render` 接管绕开 |
| `sender.header/footer/actions` | `header` SDK 内部已接线但值由 SDK 组装，宿主不可控；`footer`/`actions` 未透传 |

### 2.4 宿主侧现状

**关键文件行数**：`index.tsx` 4823 · `HostBubbles.tsx` 495 · `sessionApi/index.ts` 1880 · `RichFileReferenceInput.tsx` 737 · `LongTextPaste.tsx` 205

**输入区 Provider 嵌套顺序**（`index.tsx:4583-4605`）：
```
LongTextPasteProvider（enabled={supportsAttachments} scopeKey={queueKey}）
  └─ RichFileReferenceInputProvider（onOpenReference）
       └─ ChatSessionTransition（adapter, sessionId）
            └─ AgentScopeRuntimeWebUI（ref, key, options）
```

**其他要点**：
- `LongTextPasteInput`（`LongTextPaste.tsx:108-204`）：粘贴纯文本 > 10000 字符且无文件项 → 弹 Modal 三选一（`:78-98`）；选「文本」用 `execCommand("insertText")` 保留 undo 栈（`:184-188`），失败回退 `setTextareaValue`（`:190`）；选「文件」构造 `DataTransfer` 合成 paste（`:158-175`）
- `HostMessage`（`HostBubbles.tsx:104+`）用 `useEffectiveFontSize()` → `<Markdown baseFontSize>`（`:92,117,134-140`）
- `isEmptyTextMessage()` 过滤纯空白文本消息（`messageDisplay.ts:33-42`，应用于 `:152,166,184`）
- 24 张工具卡走 `customToolRenderConfig` + `v1Adapter`，`ToolCardShell.tsx` 最后改动 `2b42e7b0`(09-24)
- `plugins/registry/slotKeys.ts` **零增删**（`ChatScalar` 14 项 / `ChatList` 13 项）

**枚举校验通过**：`AgentScopeRuntimeMessageType`（`types.tsx:17-35`）宿主 `responseMessageTypes.ts:3-14` 用到的 10 个成员全部存在且字符串值未变 → **该文件无需改动**。

**12 条深导入路径全部有效，无搬迁**。

> 注：新的 `IAgentScopeRuntimeWebUIRunState`（`IExecution.ts:17-27`，10 态）是**独立于 `AgentScopeRuntimeRunStatus`（7 值）的第二套状态机**，二者不要混用。

### 2.5 设计体系：契约已定，token 层空转

`design.md`（= `DESIGN.md`，Windows 大小写不敏感同一文件）本轮 659 增 395 删重写：
- v1 暖橙 `#ff7f16` → **v2 主色 `#624AFF`**，定为「后续前端开发的唯一视觉基准」（`:7`）
- 技术栈：website Tailwind v4 + shadcn/ui；console Ant Design 5 + antd-style（`:6`）
- token：`--color-primary: #624AFF`、hover `#4F3FD9`（加深 12%）、active `#3D2EB8`、bg `#F3F1FF`、`--color-border: #7064FC`、`--color-error: #FF6F81`（`:40-60`）

**⚠️ 但 token 层未接线**：
- `styles/tokens.less`（141 行）**零 `@import`**，注释自承 "to be created"（`:5-7`）
- 实际在用的是旧 `styles/tokens.css`（234 行，`App.tsx:81` 引入，有 3 个测试守护）
- `PageShell` 只被 `MainLayout/index.tsx:86` 引用，`pages/Chat` 未使用

> **Q4 全量替换时需先处理这个断层**：TraeWork token 接到哪里？`tokens.less` 还是 `tokens.css`？这会影响 M0 的实现方式。

---

## 3. 注意事项

### 3.1 🔴 阻塞级

| # | 注意事项 |
|---|---|
| **N1** | **`cards` / `request` 的分裂不能合并**。同时配 `options.request.render` + `options.cards.AgentScopeRuntimeRequestCard` → **无限递归**。当前是刻意设计，有测试守护 |
| **N2** | **`sender.components.input` 单槽已被 `LongTextPasteInput` 占用**。接 Lexical 必须**串联**，不能替换，否则长文本粘贴回归失效 |
| **N3** | **Lexical 可能抢 paste 事件**（contenteditable 自行 preventDefault/stopPropagation）→ 粘贴图片失效。PoC 必测 |
| **N4** | **`LazyAccordion.tsx:16-17` 依赖 SDK 运行时 class**。虽 Q2 不自绘外壳，但换内容渲染时仍需注意。建议先改 ref 定位 |
| **N5** | **SDK 类名前缀运行时计算**（`getPrefixCls`，`Bubble.tsx:52-53`）→ **禁止硬编码 prefix 字符串**，用 `[class*="..."]` |
| **N6** | **TraeWork 无深色规范** → 已裁决「保留现有深色 + 标记待补」，**M0 需按四条要求落地保证零返工**（见 §1 Q4） |

### 3.2 🟡 设计级

| # | 注意事项 |
|---|---|
| N7 | **TraeWorkDesign 没有聊天规范**。它是项目管理控制台的设计库，全库检索 `chat\|message\|bubble\|conversation` 只命中 `.ds-empty` 四条。**消息区设计要从零建** |
| N8 | **TraeWork ↔ QwenPaw 的 8 项冲突** —— **Q4 已裁决「以 TraeWork 为准」，故按 TraeWork 取值**：品牌色 `#4B3FE3`（**注意 hover 是变亮 `#6A6FFF`，与 QwenPaw 的加深方向相反**）、中性色纯灰、**圆角别名 `lg=8/md=6/sm=4`（若沿用 QwenPaw 的 `md=8/sm=6/xs=4` 命名会整体错位一档，必须按 px 映射）**、焦点环（TraeWork 禁品牌辉光，改为中性高对比 + 可选 2px brand 外圈）、深色（本次保留现有）、状态色 `#E8463A`（替代 `#FF6F81`）、图标库取 `SKILL.zh.md:336` 的 lucide-react |
| N9 | **QwenPaw 有队列能力**，assistant-ui 默认禁用发送键是错的。保持可入队 |
| N10 | **SDK 内部文案硬编码英文**（`Reasoning.tsx:21`），i18n 表不可扩展 → 只能 `response.render` 接管后自绘 |

### 3.3 🟢 工程约定

| # | 注意事项 |
|---|---|
| N11 | 新增定制点必须走 `slotKeys.ts` 5 步流程（该文件头 `:16-22` 已写明） |
| N12 | 对外一律用 **QwenPaw**。"CoPaw" 只是 15 处源码注释的历史代号（典型 `HostBubbles.tsx:2`），无一处进 UI 文案或包名 |
| N13 | `docs/` **整目录未被 git 跟踪**（`git status` 显示 `?? docs/`）。另有未跟踪：`console/design/`、`console/prototype/`、`mise.toml`、`scripts/dev-up.{sh,bat}` |
| N14 | 长会话性能：`HostBubbles.tsx:83-102` 的 `DeferredMarkdown`（`useDeferredValue`）是现有性能手段，改造时**必须保持 memo 边界**。用 `longChatPerformance.ts` 做基准 |
| N15 | **git 操作由用户亲自执行，AI 严禁代为提交**。Conventional Commits |
| **N16** | **不得破坏 `request.prepend/append`、`response.prepend/append` 槽位语义** —— 分享功能（另一分支）依赖它们挂载 checkbox。M1 改消息流渲染时需特别留意 |
| **N17** | **深色色值禁止散落到各模块**，必须集中在 `html.dark-mode` 块内。否则将来 TraeWork 深色落地时无法零成本替换 |

---

## 4. 遗留待办（非阻塞）

| # | 事项 | 触发时机 | 说明 |
|---|---|---|---|
| **T-1** | **TraeWorkDesign 补充深色规范** | 用户告知后 | 届时只需替换 token 文件的深色块，**组件层零改动**。前提是 M0 按 N17 集中了深色色值 |
| **T-2** | **TraeWork token 落点确认** | **M0 开工时** | 接 `styles/tokens.css`（234 行，`App.tsx:81` 引入，3 个测试守护）还是 `tokens.less`（141 行，零 `@import`）。**建议接 `tokens.css`** —— 当前唯一在用的 token 源，避免第三套并行 token |
| **T-3** | **分享功能分支合入** | 另一分支完成后 | 合入时核对 N16（prepend/append 槽位语义是否被 M1 破坏）与 §1 分享功能的约束 |

> **T-2 是 M0 唯一需要你点头的事**，其余都可按现有设计推进。

---

## 5. 落地计划

```
M0 地基（4-5d）
   ├─ 0.1 TraeWork token 全量接入（浅色）→ 接 tokens.css 或 tokens.less（T-2 确认）
   │        ⚠️ 深色集中保留 + 留 TODO 标记，勿散落（N17 / T-1）
   ├─ 0.2 LazyAccordion 改 ref 定位（消除 N4）
   └─ 0.3 PoC：Lexical × LongTextPaste 串联
            → 验证① 斜杠命令弹层  ② 粘贴图片（N3）  ③ undo 栈
M1 消息流（7-10d）      Q2：保留 SDK Bubble 外壳
   ├─ 1a 思考链 ReasoningBlock（三 variant + 耗时 + streaming 优先 + 渐隐）
   ├─ 1b 工具组计数折叠（单复数 + stagger ≤5 + 锁滚动）
   ├─ 1c ToolCardShell 四段式 summary + 状态位固定宽 + 「人话结论」
   └─ 1d 错误卡 ToolError 形态（cancelled/error 分流）
           ⚠️ 不得破坏 prepend/append 槽位语义（N16，分享功能依赖）
M2 输入框（5-7d）       Q1 甲方案
   ├─ 2.1 Lexical 串联接入 + 工具条 pill 化
   ├─ 2.2 Context Ring（接 turnUsageStore，零后端改动）
   └─ 2.3 发送键三态（运行中可入队，Q5）
M3 成果物（3-5d）       Artifact 卡片化 + 两行互斥 + 失败态分流
M4 审批+工作目录+执行模式（5-7d）   Q6 三块同期，共用 pill 语言
       ⚠️ ChatActionGroup 改造时预留分享按钮位 S1
M5 回归（4-6d）         浅色双主题验证（深色仅「不破」）+ 长会话性能 + 移动端 + i18n
```

**总量：约 31 人日**（区间 26–39）

> 说明：原估 36。Q1 甲方案省 3–5d、Q2 不自绘外壳省 2–3d；**分享功能移出本分支（-6~9d）**；深色改为「保留 + 标记」省去适配（-1~2d）。

---

## 6. 新会话提示词

> 直接复制下面这段到新会话。

---

**请继续 QwenPaw 的 Agent 聊天页面重构。先读这两份文档建立上下文，不要凭印象作答：**

1. `docs/design/chat-refactor/HANDOVER.md` — **最新交接文档，先读这个**
2. `docs/design/chat-refactor/README.md` — 详细分析（含逐行源码证据）

**硬约束（不可协商）：**
- 只用 `@agentscope-ai/chat` 的**公开 API**，**不改组件库源码、不 fork、不重新打包**。当前版本 `1.2.0-beta.1791860734622`
- 前端在 `console/`，Python 后端在 `src/qwenpaw/`
- 新增定制点必须走 `console/src/plugins/registry/slotKeys.ts` 体系（该文件头 `:16-22` 写明 5 步流程）
- **git 操作由我亲自执行，严禁代为 commit/push**

**已决策（不要再问）：**
- Q1 输入框走**甲方案**（SDK 外壳 + 换 input）。斜杠命令与粘贴图片**已核实可行**，但必须**串联**不能替换
- Q2 **不自绘气泡外壳**，只换内部内容渲染
- Q3 组件库随大版本升级，升级前后跑测试即可
- Q4 **全量替换为 TraeWorkDesign**。**深色保留现有 `html.dark-mode` 并留 TODO 标记**，待 TraeWorkDesign 补充深色规范后再统一替换
- Q5 运行中**保持可入队**
- Q6 **包含**审批 + 工作目录 + 执行模式
- **分享功能已在另一分支实现** → 本次**只留入口**（S1/S2/S3 三个挂载点见 §1），**不做设计**

**开工前必须知道的红线（详见 §3.1）：**
- **N1**：`options.request.render` 与 `options.cards.AgentScopeRuntimeRequestCard` **绝不能同时配**（无限递归），当前是刻意分裂，有测试守护
- **N2**：`sender.components.input` 已被 `LongTextPasteInput` 占用，接 Lexical 必须串联
- **N3**：Lexical 可能抢 paste 事件，PoC 必须专项验证
- **N4**：`LazyAccordion.tsx:16-17` 依赖 SDK 运行时 class，且**类名前缀运行时计算，禁止硬编码**
- **N16**：M1 改消息流渲染时**不得破坏** `request/response` 的 `prepend/append` 槽位语义 —— 另一分支的分享功能依赖它挂 checkbox
- **N17**：深色色值**禁止散落到各模块**，必须集中在 `html.dark-mode` 块内（否则将来 TraeWork 深色落地时无法零成本替换）

**开工前唯一需确认的事（T-2）**：TraeWork token 接 `styles/tokens.css`（在用，`App.tsx:81` 引入）还是 `styles/tokens.less`（新，零 `@import`）？**建议接 `tokens.css`**，避免第三套并行 token。

**当前进度：** 只有调研与分析文档，**一行代码未改**。工作量约 31 人日（6 阶段 M0–M5）。

**下一步：** 确认 T-2 后即可开始 **M0**。按里程碑推进，每个阶段完成后跑 `cd console && npm run test:run`，测试通过再提醒我手工验证。

---

## 附录 · 关键源码索引

| 主题 | 路径 |
|---|---|
| **宿主** | |
| 聊天页主控 | `console/src/pages/Chat/index.tsx`（4823 行；options ~3400–4430；sender `:4044`；`components.input` `:4046`；Provider 嵌套 `:4583-4605`） |
| 气泡内渲染 ★ | `console/src/pages/Chat/HostBubbles.tsx`（495 行） |
| 消息分组 | `console/src/pages/Chat/messageDisplay.ts`、`turnEndedProvider.tsx`、`responseMessageTypes.ts`、`stoppedTurns.ts` |
| 折叠步骤组 | `console/src/pages/Chat/LazyAccordion.tsx` |
| 长文本粘贴 ★ | `console/src/pages/Chat/LongTextPaste.tsx`（205 行）+ `longTextPaste.integration.test.tsx` |
| Lexical（未接线） | `console/src/pages/Chat/RichFileReferenceInput.tsx`（737 行） |
| 执行模式 | `console/src/components/LoopInput/` + `stores/loopStore.ts` |
| 工具卡 | `console/src/components/Chat/ToolCards/`（24 张卡 + `ToolCardShell.tsx` + `adapters/v1Adapter.tsx`） |
| 成果物 | `console/src/features/files-workspace/ResponseArtifactList.tsx` |
| 工作目录 | `console/src/features/project-directory/SessionProjectDirectory.tsx` |
| 审批 | `console/src/components/ApprovalCard/` |
| 插件槽位 | `console/src/plugins/registry/slotKeys.ts`（14 scalar + 13 list） |
| 动作组 | `console/src/pages/Chat/components/ChatActionGroup/` |
| **设计** | |
| 视觉基准 | `design.md`（= `DESIGN.md`，同一文件） |
| token | `console/src/styles/tokens.css`（234 行，**在用**，`App.tsx:81`）/ `tokens.less`（141 行，**未接线**） |
| 页面壳 | `console/src/components/PageShell/` |
| 路由注册 | `console/src/layouts/registry/builtinRoutes.tsx` |
| 主题 | `console/src/contexts/ThemeContext.tsx` |
| 字号 | `console/src/contexts/FontSizeContext.tsx` |
| 外部规范 | `docs/design/TraeWorkDesign/`（**无聊天规范**，`dark` 命中 0） |
| **SDK**（`console/node_modules/@agentscope-ai/chat/components/`） | |
| 扩展面类型 | `AgentScopeRuntimeWebUI/core/types/IChatAnywhere.ts`（request `:854` / response `:860` / sender `:404-500`） |
| Request seam | `AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Request/Card.tsx:124,136-143,145-147` |
| Response seam | `AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Card.tsx:109,124-130,132-138` |
| **Suggestion** ★ | `Sender/index.tsx:314-353`（匹配）、`:738-743`（props 注入）、`:873-883`（挂载） |
| **粘贴图片** ★ | `Sender/index.tsx:587-607`（paste）、`:610-662`（drag） |
| Input 透传 | `AgentScopeRuntimeWebUI/core/Chat/Input/index.tsx:284-318` |
| 消息列表 | `AgentScopeRuntimeWebUI/core/Chat/MessageList/index.tsx:183,191,221-233` |
| Run 生命周期 | `AgentScopeRuntimeWebUI/core/Execution/`（events / runContext / runLifecycle / finalizeResponse / waitForCancellation） |
| i18n 文案表 | `AgentScopeRuntimeWebUI/core/Context/ChatAnywhereI18nContext.tsx:7-118` |