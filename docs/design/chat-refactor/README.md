# Agent 聊天页面重构可行性分析（Chat Refactor Feasibility）

> **版本**：v2（2026-10-16）· 决策已落定，详见 §0.0 与 `HANDOVER.md`
> **配套文档**：`docs/design/chat-refactor/HANDOVER.md`（现状快照 + 注意事项 + 新会话提示词）
> 范围：`console/src/pages/Chat/**` + `console/src/components/Chat/**` + `@agentscope-ai/chat@1.2.0-beta.1791860734622` 扩展面
> 约束：**不修改组件库源码、不 fork、不重新打包**，只通过公开 API（options / cards / slots / hooks）改造
> 参考风格：`https://www.beautifului.dev`、`https://www.assistant-ui.com/elements/web-search`
> 设计规范：**`docs/design/TraeWorkDesign`（Q4 裁决：全量替换，以 TraeWork 为准）**

本文只做**能改造的功能最大范围 + 实现思路 + 工作量**分析，不含实施。所有结论均标注源码证据（`文件:行号`）。

---

## 0.0 决策记录（2026-10-16 用户裁决）

| # | 决策 | 影响 |
|---|---|---|
| **Q1** | **采用甲（SDK 外壳 + 换 input）**，前提是斜杠命令展示与粘贴图片可用 → 已核实：**两者均可实现**，见 §0.1 | 无需自建 Composer，节省 3–5 人日 |
| **Q2** | **不自绘气泡外壳**。目标是「嵌入 beautifulUI / assistantUI 的**气泡内容渲染、think 链渲染**等组件」 | 保留 SDK Bubble 外壳，只换内部内容 → R2/R3 风险大幅降低 |
| **Q3** | 组件库**随大版本升级**（不做逐版本跟进） | 深导入策略从「收敛防断裂」调整为「**升级前后跑测试**」 |
| **Q4** | **全量替换为 TraeWorkDesign**，后续整体主题色按 TraeWork 改造 | ✅ 浅色全量替换。**深色待 TraeWorkDesign 补充**，见 §0.2 |
| **Q5** | **保持可入队**（运行中不禁用发送键） | 与 assistant-ui 默认行为不同，这是 QwenPaw 的差异化能力 |
| **Q6** | **包含**审批模式、工作目录、**执行模式**（Loop 模式）三块重构 | 新增「执行模式」为独立改造项 |
| **需求补充** | 分享功能**已在另一分支实现**，本次**只需在 Chat 改造中留入口** | **不做设计**，见 §4.5 |

### 0.1 Q1 裁决依据：斜杠命令与粘贴图片**均可在方案甲下实现**

这是本轮最重要的核实结论，**两条链路都在 SDK 的 `InputTextArea` 外层**，与自定义 input 组件解耦：

**① 斜杠命令展示 —— ✅ 完全可用，且不依赖自定义 input**

- `Suggestion` 由 Sender **外层**包裹 input 渲染：`Sender/index.tsx:873-883`
  ```
  {hasSuggestions ? (
    <Suggestion items={filteredSuggestions} onSelect={...}>
      {(suggestionProps) => renderInput(suggestionProps)}   // ← 只把 props 注入 input
    </Suggestion>
  ) : renderInput()}
  ```
  `renderInput(suggestionProps)` 只是把 `onTrigger` / `onKeyDown` / `open` 三个 props 传给 `InputTextArea`（`:738-743`）。**弹层本体、键盘导航、选中回填全部由 SDK 负责**。
- 匹配规则：`getSlashCommandKeyword`（`:314-329`）仅在输入以 `/` 开头且**首个空白前**时生效；`filterSuggestionsByKeyword`（`:332-353`）按 value/label 子串过滤。
- 选中回填：`onSelect` → `triggerValueChange('/' + itemValue + ' ')`（`:876-878`）。
- **给自定义 input 的义务**：只需把 `suggestionProps`（尤其 `onTrigger` 用于开关弹层）透传给底层 textarea。`InputTextArea` 是**渲染函数参数**而非固定组件，自定义 input 只要遵循 `SenderInputProps` 契约即可。
- 宿主已有数据源：`baseSuggestions`（`index.tsx:3958`）+ `activePluginSuggestions`（`:3837`）→ `:4196` 合并传入。
- ⚠️ **已验证测试存在**：`longTextPaste.integration.test.tsx` 已覆盖 `sender.components.input` + Provider 组合，说明这条路径是官方支持且被测过的。

**② 粘贴图片 —— ✅ 完全可用，SDK 自己处理，与 input 无关**

- `Sender/index.tsx:587-607` `onInternalPaste`：先读 `e.clipboardData.files`，为空则退到 `items[kind==='file'].getAsFile()`；拿到文件就 `onPasteFile(file)` 并 `preventDefault()`。
- 拖拽同理：`onInternalDragEnter/Over/Leave` + `onDrop`（`:610-662`）。
- **守卫条件**：`if (!onPasteFile) { onPaste?.(e); return; }`（`:588`）——只要宿主已传 `onPasteFile`（WebUI 层 `Input/index.tsx:314-315` 已透传），SDK 就会接管。
- 关键：**这条链挂在 Sender 的 `<div>` 容器上，不是挂在 `InputTextArea` 上**。Lexical 是 contenteditable，但其父容器在 SDK 内，SDK 的 `onPaste` 依然会先触发。
- ⚠️ **唯一风险**：若 Lexical 内部对 paste 事件调用了 `stopPropagation()` 或自行 `preventDefault()`，会抢在 SDK 之前。需在 PoC 中专门验证这一条。

**结论**：甲方案可行，无需退到乙。PoC 必须验证的只有 Lexical 是否会抢 paste 事件。

### 0.2 ✅ Q4 深色：**已裁决，待外部补充**

**用户裁决**（2026-10-16）：深色后续 TraeWorkDesign 会补充，**本次先标记，不阻塞**。

| 事实 | 证据 |
|---|---|
| TraeWork 两个 CSS 文件中 `dark` 命中数 = **0** | `grep -c "dark" colors_and_type.css components.css` → `0` / `0` |
| QwenPaw 有完整深色模式（light/dark/system 三态） | `ThemeContext.tsx:65,101-107` 切 `html.dark-mode`；`styles/tokens.css:13-16` 规定「浅色在 `:root`，深色在 `html.dark-mode`」 |
| TraeWork 规范明令禁止补深色 token | `SKILL.zh.md` 深色条目 |

**本次做法**：
- **浅色**：全量替换为 TraeWork token（本阶段主要工作）
- **深色**：**保留现有 `html.dark-mode` 体系不动**，作为待替换的临时方案
- **在 M0 的 token 文件头部留明确标记**，注明深色待 TraeWorkDesign 补充后统一替换

**M0 必须做的**（防止将来返工）：
1. 浅色 token 全部走 TraeWork 变量命名，**不要**在组件里硬编码色值
2. 深色分支集中在一处（`html.dark-mode` 块），**不要**散落到各模块
3. token 文件头写明：`TODO: 待 TraeWorkDesign 补充深色规范后，本文件深色部分整体替换`
4. 若将来 TraeWork 深色落地，理论上只需替换 token 文件的深色块，组件层零改动 —— 这一点要在 M0 验收时检查

> ⚠️ **仍需在 M0 确认一件事**：TraeWork token 接到 `styles/tokens.less`（141 行，新文件，**当前零 `@import`**）还是 `styles/tokens.css`（234 行，`App.tsx:81` 引入，有 3 个测试守护）？
> 建议接 `tokens.css` —— 它是当前唯一在用的 token 源，切过去可避免出现第三套并行 token。具体见 HANDOVER §4。

### 0.3 Q6 新增项：执行模式（Loop 模式）

原 v1 未单列。现状：`components/LoopInput/LoopModeSelector.tsx` + `stores/loopStore.ts`，入口在 `sender.prefix`（`index.tsx` actionAffix/prefix 区）。需与工作目录、审批档位一起做「输入区控件 pill 化」改造。

### 0.4 需求补充：分享功能（勾选轮次）

**现状：前后端均为空白。**
- 前端：`grep -rn "share" console/src/pages/Chat/` 仅命中无关注释（共享/shareService 排除后），`console/src/features/` 下**无 share 目录**
- 后端：`find src -iname "*share*" -o -iname "*export*"` 仅命中 skills 内的 OOXML schema，**无分享模块**

详见 §5.5。

---

## 0. 结论速览（v1 基线，以下为原始分析，保留供追溯）

### 0.1 可改造能力分级

| 级别 | 含义 | 覆盖内容 |
|---|---|---|
| **A · 完全接管** | 通过 `options.cards` / `response.render` 整段替换，宿主已具备接管骨架 | 消息流气泡内的一切：思考链、工具卡、错误卡、成果物列表、操作栏 |
| **B · 局部替换** | 按 key / 按组件 prop 替换 | 工具卡（按工具名）、卡片类型（按 `cardConfig` code）、欢迎页、头像昵称、输入区 prefix/beforeUI/actionAffix |
| **C · 仅能包裹** | 无法替换本体，只能在其外层前后插入或用 CSS 覆盖 | 消息列表容器、Header、Sender 外壳、ScrollToBottom、LoadMore |
| **D · 不可行** | 只能改库源码 | Layout/Chat/Input/MessageList 四层结构、内置 i18n 文案表、Thinking 文案、分页配置 |

### 0.2 一句话判断

> **你倾向的三块（聊天框、消息流渲染、成果物）恰好全部落在 A/B 级——本次重构在技术上完全可行，且宿主侧 `HostBubbles.tsx` 已经把最难的那一环（气泡内整段替换）打通了。**
> 真正被组件库锁死的只有「四层布局骨架」和「文案表」，二者恰好不是你要改的东西。

### 0.3 工作量总估（单人，含设计稿落地 + 自测 + 回归）

| 阶段 | 内容 | 人日 |
|---|---|---|
| M0 地基 | surface token 层 + 兼容性验证 | 2–3 |
| M1 消息流渲染 | 气泡结构 / 思考链 / 工具卡 | 8–12 |
| M2 聊天输入框 | Sender 壳层 + Lexical 输入 + 工具条 | 6–9 |
| M3 成果物 | Artifact 卡片化 | 3–5 |
| M4 审批/弹窗/工作目录 | 三项轻量改造 | 3–4 |
| M5 回归与打磨 | 深浅色 / 长会话 / 移动端 / i18n | 4–6 |
| **合计** | | **26–39 人日**（约 6–8 周单人） |

详细拆分见 §6。

---

## 1. 现状源码地图

### 1.1 目录职责

```
console/src/pages/Chat/                 ← 聊天页主控（宿主）
├── index.tsx                (4148 行)  组装 options、渲染 <AgentScopeRuntimeWebUI>、审批浮层
├── HostBubbles.tsx           (467 行)  ★ 气泡内内容整段渲染（自定义渲染层）
├── HostBubbles.module.less             该层的样式
├── LazyAccordion.tsx         (80 行)  折叠步骤组的懒挂载 + 滚动补偿
├── messageDisplay.ts         (183 行)  消息分组 / 折叠策略（all / text-only / result-only）
├── RichFileReferenceInput.tsx(737 行)  Lexical 富文本输入框（⚠ 目前仅 Provider 被使用，见 §5.2）
├── sessionApi/index.ts      (1707 行)  会话持久层（已完全接管 SDK 的 session.api）
├── turnUsage.ts / turnUsageStore.ts   token 用量（Context Ring 的数据源已就绪）
├── messageScroll.ts                    滚动定位
├── longChatPerformance.ts              长会话锚点
└── components/                          ChatHeaderTitle / ModelSelector / ChatActionGroup /
                                         ContextUsageIndicator / MessageQueuePanel / BackgroundTaskPanel 等

console/src/components/Chat/            ← 工具卡与媒体（宿主自有）
├── ToolCards/
│   ├── cards/*.tsx           (~24 个)  各工具专用卡
│   ├── shared/ToolCardShell.tsx        ★ 通用卡壳（<details> 折叠）
│   ├── shared/DefaultBlock.tsx         入参/出参块
│   ├── shared/rawToolDisplay.ts        原始入参出参格式化
│   ├── registerBuiltinCards.ts         注册进 pluginSystem
│   └── adapters/v1Adapter.tsx          ChatV2 卡 → SDK 格式桥接
└── MediaDownload/                      音频下载卡

console/src/plugins/registry/slotKeys.ts ← 宿主自有插件槽位（ChatScalar / ChatList）
console/src/features/files-workspace/    ← 工作区 + ResponseArtifactList（成果物）
console/src/features/project-directory/  ← 工作目录选择
console/src/components/ApprovalCard/     ← 审批卡（浮层渲染）
```

### 1.2 当前接入组件库的方式（关键）

`pages/Chat/index.tsx:3063-3842` 用一个巨型 `useMemo` 构造 `IAgentScopeRuntimeWebUIOptions`，已使用的扩展点：

| 位置 | 用到的扩展点 | 源码 |
|---|---|---|
| `options.theme.rightHeader` | 右侧 Header 塞入标题、模型选择、动作组 | `index.tsx:3437-3457` |
| `options.theme.leftHeader` | `{logo,title}` 或整块 element | `index.tsx:3408-3422` |
| `options.theme.bubbleList.userMessageAnchors` | 长会话用户消息锚点 | `index.tsx:3403-3406` |
| `options.theme.colorPrimary/darkMode` | 换肤 | `index.tsx:3425-3431` |
| `options.welcome` | 欢迎页（含 `render` 全替换） | `index.tsx:3460-3471` |
| `options.sender.beforeUI/prefix/actionAffix` | 队列面板、语音、Loop 模式、Context 指示、工作目录、审批档位 | `index.tsx:3474-3565` |
| `options.sender.attachments` | 上传（自定义 trigger + customRequest） | `index.tsx:3567-3604` |
| `options.sender.suggestions` | 斜杠命令补全 | `index.tsx:3610` |
| `options.session.api / hideBuiltInSessionList` | 会话层完全接管 | `index.tsx:3612-3614` |
| `options.api.fetch/reconnect` | 自定义 fetch / 断线重连 | `index.tsx:3700-3770` |
| `options.customToolRenderConfig` | **按工具名替换工具卡** | `index.tsx:3772` |
| `options.cards` | **气泡卡替换**：Request/Response/Audios | `index.tsx:3773-3780` |
| `options.actions / requestActions` | 复制、时间戳、插件动作 | `index.tsx:3781-3838` |
| `options.session.hideBuiltInSessionList: true` | 隐藏内置会话列表（自绘侧栏） | `index.tsx:3613` |

### 1.3 宿主自建的插件槽位体系（重构必须尊重）

`plugins/registry/slotKeys.ts` 定义了两类槽位，聊天页所有可定制点都从这里过：

- **Scalar（后写覆盖）**：`welcome.*`、`header.left*`、`theme.colorPrimary`、`sender.placeholder/disclaimer`、`request.render`、`response.render`
- **List（可叠加）**：`header.rightHeader`、`sender.prefix`、`sender.suggestions`、`actions`、`requestActions`、`cards`、`customToolRender`、`approval.renderers`、`request.prepend/append`、`request.payloadTransforms`、`response.prepend/append`

> ⚠️ **重构约束**：任何新的定制点都必须同时进 `slotKeys.ts`（注释里已写明 5 步流程），否则会绕过插件体系，导致 `ChatScalar`/`ChatList` 体系与 UI 脱节。`HostBubbles.tsx:320-467` 是这套模式的样板，照它写即可。

---

## 2. 组件库扩展面清单（能改什么）

以下为 `@agentscoped/chat` 对外暴露的、**不改库源码即可使用**的扩展点。证据均来自 `console/node_modules/@agentscope-ai/chat/components/**`（TS 源码，非 lib 产物）。

### 2.1 A 级 · 完全接管

| 扩展点 | 源码 | 能力 |
|---|---|---|
| `options.cards.AgentScopeRuntimeResponseCard` | `components/Provider/types.ts:11`（cardConfig）+ `core/AgentScopeRuntime/Response/Builder.js` 调用链 | 整段替换 AI 响应气泡内部渲染。宿主**已接入**（`HostBubbles.tsx:462`） |
| `options.cards.AgentScopeRuntimeRequestCard` | 同上 | 整段替换用户气泡。宿主**已接入**（`HostBubbles.tsx:384`） |
| `request.render` / `response.render`（插件槽） | `HostBubbles.tsx:368-379, 442-457` | 整段替换，带 `fallback()` 回退。宿主**已接入** |
| `request.prepend/append`、`response.prepend/append` | `HostBubbles.tsx:326-358, 397-431` | 气泡内容前后插槽。宿主**已接入** |
| `contentPrepend` / `contentAppend` | `Request/Card.tsx:104-108`、`Response/Card.tsx:84-89` | 内容区插槽，宿主通过上述 prepend/append 转发（`HostBubbles.tsx:331,404`） |
| `cardConfig` 覆盖默认卡 | `Provider/CustomCardsProvider.tsx:6-17` | 同名覆盖 `Text/Images/Videos/Audios/Files/Footer/Interrupted/DeepThink` |
| `Bubble` / `Markdown` 直接复用 | `components/index.ts:24-27,96-99` | 包官方导出，宿主可自建任意 UI（`HostBubbles.tsx:35` 已 import） |

### 2.2 B 级 · 局部替换

| 扩展点 | 源码 | 说明 |
|---|---|---|
| `customToolRenderConfig` | `core/AgentScopeRuntime/Response/Tool.tsx:11,60-62` | 按工具名替换。宿主**已接入**（`index.tsx:3772`），24 张卡走 `v1Adapter` |
| `options.actions.list / right / replace` | `Response/Actions.tsx:29-79` | 操作栏。宿主已用 |
| `options.requestActions.list` | `Request/Actions.tsx` | 用户消息操作 |
| `options.welcome.*`（含 `render`） | `core/Chat/Welcome/index.tsx:11-28` | 空态全替换。宿主已用 |
| `welcome.avatar` / `welcome.nick` | `Response/Card.tsx:34-47` | AI 头像昵称。宿主已用 |
| `sender.beforeUI/afterUI/prefix/footer/actionAffix` | `Sender/index.tsx:233,243,268`、`core/Chat/Input/index.tsx:140,175` | 输入区四个插槽 |
| `sender.characterCountRender` | `Sender/index.tsx:263,682-691` | 字数渲染 |
| `sender.suggestions` | `Sender/index.tsx:100,309-349` | 斜杠命令（走 `@ant-design/x` Suggestion） |
| `sender.attachments` | `core/Chat/Input/useAttachments.tsx:71-78,229-247` | 全 antd UploadProps + `trigger` |
| `sender.beforeSubmit` | `core/Chat/Input/index.tsx:100-117` | 提交拦截/改写。宿主已用（`index.tsx:3129`） |
| `sender.longTextUpload` | `Sender/index.tsx` + `IChatAnywhere.ts:528-549` | 超长文本转附件 |
| `sender.mentions` | `core/Chat/Input/useMentions.tsx` | @ 提及 |
| `sender.components.input` | `Sender/index.tsx:62-64,509-513` + `IChatAnywhere.ts:411` | ★ **替换输入框 TextArea 本体**。见 §5.2 |
| `api.fetch / cancel / reconnect` | `core/Chat/hooks/useChatRequest.tsx:220-266` | 网络层全接管。宿主已用 |
| `api.replaceMediaURL / onFileCardClick` | `Response/Message.tsx:11-16` | 媒体 URL / 文件点击 |
| `session.api` | `core/Context/defaultSessionApi.ts` | 会话持久层。宿主已用 |
| `theme.*`（colorPrimary/colorBgBase/darkMode/leftHeader/rightHeader/bubbleList） | `IChatAnywhere.ts:89-195` | 换肤走 `@agentscope-ai/design` token，优于覆盖 CSS |

### 2.3 C 级 · 只能包裹 / CSS 覆盖

| 对象 | 限制 | 证据 |
|---|---|---|
| 消息列表容器 | `BubbleList` 支持传 `children` 完全自定义，但 SDK `MessageList` 不透传 | `Bubble/BubbleList.tsx:26-56` |
| Header | 只能往 `theme.rightHeader` 塞节点，不能换组件 | `core/Layout/index.tsx:45` |
| Sender 外壳 | 只能 `beforeUI/afterUI/prefix` | `core/Chat/Input/index.tsx:139-176` |
| ScrollToBottom 悬浮按钮 | 无 props 出口，class 由 `getPrefixCls` 运行时算 | `Bubble/BubbleList.tsx:278-281` |
| LoadMore spinner | 私有组件，`onLoadMoreStart/End` 未在 props 暴露 | `Bubble/BubbleList.tsx:76-85,111-160` |

### 2.4 D 级 · 不可行（必须改库源码，本次放弃）

- **Layout / Chat / Input / MessageList 四层结构**：`core/ChatAnywhere/index.tsx:24-28`、`core/Layout/index.tsx:47`、`core/Chat/index.tsx:16-17` 硬编码，options 无字段可替换。
- **内置 i18n 文案表**：`core/Context/ChatAnywhereI18nContext.tsx:7-84` 是模块级常量，Provider 只接受 `defaultLocale`，无覆盖入口。
- **`Thinking` 的英文标题**：`core/AgentScopeRuntime/Response/Reasoning.tsx:11-16` 硬编码 `title="Thinking"`。→ **绕过办法：走 A 级 `response.render` 接管后自绘**（宿主已具备该骨架，见 §4.1）。
- **`theme.typography` / `theme.bubbleList.pagination` 是死配置**：全仓 grep 只有类型定义，无消费点。
- **消息 store（messages）替换**：`ComposedProvider.tsx:11-19` provider 列表写死，无覆盖入口。

### 2.5 已知坑（重构时必须规避）

| 坑 | 证据 | 规避 |
|---|---|---|
| 组件库**硬依赖** `@agentscope-ai/design` + `antd`（peerDep） | `package.json:100-105`；`Bubble/Footer.tsx:3`、`OperateCard.tsx:6`、`StatusCard.tsx:6` 等 | 不能换 UI 库；已安装，保持 |
| 样式是 `antd-style` 的 `createGlobalStyle` + token，class 前缀运行时计算 | `Bubble/style/index.ts`、`Sender/ModeSelect/index.tsx:24-99` | 覆盖 CSS 用 `[class*="-bubble-content"]` 低特异性选择器，**禁止硬编码 prefix 字符串** |
| 全局事件总线走 `document`，多实例会串 | `core/Context/useChatAnywhereEventEmitter.tsx:11,26-28` | 单实例页面可用；不要在同页挂两个 WebUI |
| `Ref` 的 `useImperativeHandle` deps 为空数组，`messages` 是首帧快照 | `core/Ref/index.tsx:25` | 宿主已通过 `chatRef` + 自建 store 绕开 |
| 提交前有 100ms 固定 sleep + requestId 守卫，连发可能被丢弃 | `useChatController.tsx:117,120,153,155` | 宿主已有 `messageQueueStore` + `MessageQueuePanel` |
| `useChatRequest.tsx:244,266` 两处 `catch(error){}` 吞异常 | 同左 | 宿主需自行做错误兜底 |
| `Bubble` 的 `styles/classNames` 只支持 4 键，`header/footer` 键**实现里未使用** | `Bubble/interface.ts:4`、`Bubble.tsx:89-90` | 别指望改气泡头部样式 |
| `Bubble` 内容强制走 `<Markdown>`，传 ReactNode 会被字符串化 | `Bubble.tsx:68-74` | 渲染任意节点必须走 `cards` 机制 |
| `Sender` 的 `autoSize` 写死 `{maxRows:5,minRows:2}` | `Sender/index.tsx:399` | 走 `components.input` 自定义 |
| `Sender` 的 `header/footer/actions` **未从 WebUI options 透传** | `core/Chat/Input/index.tsx:142-173` 未传 | 只能用 `beforeUI/prefix/actionAffix` 近似替代 |

---

## 3. 设计规范基线（TraeWork × beautifului × assistant-ui）

### 3.1 规范适用性裁决

`docs/design/TraeWorkDesign` 是 **TraeWork 项目管理控制台**的浅色设计库，全库 `chat|message|bubble|conversation` 仅命中 `.ds-empty` 四条规则——**没有消息气泡/流式输出/多行输入器的任何规范**。

因此采取三层策略：

| 层 | 来源 | 用法 |
|---|---|---|
| **壳层 + 侧栏 + 原子组件** | TraeWork（`SKILL.zh.md`） | 直接套用纪律（见 §3.2） |
| **token（浅色）** | **TraeWork 全量替换**（Q4 裁决） | 替换冲突项见 §3.3 |
| **token（深色）** | 保留 QwenPaw `html.dark-mode` | ⏳ 待 TraeWork 补充深色规范后统一替换（见 §0.2） |
| **消息区设计** | beautifului + assistant-ui | 新建，TraeWork 无聊天规范 |

### 3.2 可直接套用的 TraeWork 纪律（来源行号已核实）

- 圆角三级：卡片/弹窗 `radius-12`、控件 `radius-8`、紧凑 `radius-4/6`、圆形 `radius-full`（`SKILL.zh.md:58-69`）
- 表面模型「灰画布 + 白内容」，内容永远是灰底白卡，禁止灰卡嵌套（`SKILL.zh.md:107-112`）
- 叠加层必须用 alpha，禁止预混实色（`SKILL.zh.md:84-88`）→ **可修正 QwenPaw `@primary-color-bg:#F3F1FF` 的实色写法**
- 容器间距：相关块 ≥16、组间 24、区段 32；禁止 4/6/8 作容器间距（`SKILL.zh.md:110-111`）
- 动效三档：hover/focus 120ms、状态切换 200ms、展开 ≤300ms；位移 ≤4px、scale ≤1.05；尊重 `prefers-reduced-motion`（`SKILL.zh.md:373-376`）
- 展开/收起必须 `grid-template-rows: 0fr→1fr` 纯 CSS 过渡，**禁止 `display`/`height` 硬切**（`SKILL.zh.md:206-207`）→ 直接适用思考链折叠
- 边框恒 1px，只靠 alpha 阶梯区分强弱；禁止 1.5–2px 外框（`SKILL.zh.md:400`）
- z-index 分层：内容 1–2 / 吸顶 10 / 下拉 20 / Tooltip 30 / 导航浮层 40 / Modal 50
- 列表项状态：hover `bg-overlay-l1`；选中 `bg-overlay-l2` + 字重 500；**禁用品牌紫做选中态**；展开态不靠底色表达（`SKILL.zh.md:166-173`）
- 列表垂直线对齐强制：`getBoundingClientRect().x` 只允许一个取值（`SKILL.zh.md:151-153`）
- 空状态 `.ds-empty` + `.ds-empty__icon`（40×40/radius-8）——全库唯一可直接用于「还没有任何对话」的规范（`components.css:80-112`）
- 图标 12/14/16/20/24；纯图标按钮必须 `aria-label`，装饰图标 `aria-hidden`

### 3.3 TraeWork × QwenPaw 冲突裁决 —— ✅ Q4 已裁决「以 TraeWork 为准」

> **2026-10-16 更新**：Q4 裁决后，本表的裁决列全部反转为「取 TraeWork」。原 v1 建议「不做全量替换」已作废。

| 冲突 | TraeWork | QwenPaw `tokens.css` | **裁决（Q4 后）** |
|---|---|---|---|
| 品牌色 | `#4B3FE3`，hover **变亮** `#6A6FFF` | `#624AFF`，hover **加深** `#4F3FD9` | **取 TraeWork**。⚠️ hover 方向由「加深」变「变亮」，与既有感知相反，需全局替换并回归验证 |
| 中性色 | 纯灰 `R=G=B` | 统一带紫调 | **取 TraeWork 纯灰** |
| 边框语义 | `--border-neutral-l1` 灰阶 | `@border-color:#7064FC` 紫 | **取 TraeWork 灰阶**；QwenPaw 的紫边框语义需重新定义 |
| 圆角别名 | `lg=8 / md=6 / sm=4` | `md=8 / sm=6 / xs=4` | **按 px 映射，禁按变量名映射** —— 两套别名恰好错位一档，按名映射会全站圆角错位 |
| 焦点环 | `#000` 高对比边框，明令禁止品牌辉光 | 现为品牌紫辉光 | **取 TraeWork**：中性高对比边框 + 可选 2px brand 外圈 |
| 深色模式 | **完全没有深色 token**（明令禁止补） | 有完整深色 | **保留 QwenPaw 深色**，留 TODO 标记待 TraeWork 补充后统一替换（见 §0.2）。**深色色值必须集中，禁止散落** |
| 状态色 | error `#E8463A`（橙红） | `#FF6F81`（玫红） | **取 TraeWork `#E8463A`**；注意失败态观感会从玫红变橙红 |
| 图标库 | `README.md:70` 说本地 SVG；`SKILL.zh.md:336`（2026-10-14 新裁决）说 lucide-react | 已是 React + lucide 工程 | **取 lucide-react**（日期新 + 落地成本低） |

> **结论**：浅色**全量替换**为 TraeWork token；深色保留现有并标记待补。替换时需注意 hover 方向、圆角错位、错误色三项的全局回归。

### 3.4 beautifului / assistant-ui 的可落地模式

| # | 模式 | 来源 | 落地到 QwenPaw |
|---|---|---|---|
| 1 | **共享 surface token 层** | assistant-ui `surfaces.tsx`（paper/field/mono/collapsePanel）；beautifului OKLCH token | 新建 `styles/surfaces.less`，7 个语义 token 统一 `ToolCardShell`/`DefaultBlock`/`ResponseArtifactList`/`RichFileReferenceInput` 四处各自的 `border-radius:8px` |
| 2 | **阴影 = 发丝环 + 极浅分层** | beautifului `--shadow-hairline: 0 0 0 1px var(--line)` | 修掉 `toolCards.module.less` 里 `box-shadow: 0 1px 3px var(--app-border)`（把边框色当投影色） |
| 3 | **ToolCall 单行披露 + shimmer + ✓预留位** | assistant-ui `/elements/tool-call` | `ToolCardShell.tsx` summary 行定死四段式 `chevron｜标签｜参数chip｜状态位`；状态位固定宽度避免 running→done 跳动 |
| 4 | **Request / Result 双块** | assistant-ui ToolCall 展开结构 | `DefaultBlock` 已具备，改为 mono + surface-field 底 + 分隔线 |
| 5 | **工具组计数折叠** | assistant-ui `/elements/tool-group` | 复用 `useCollapsedChatGroups.ts`；文案 `1 tool call` / `N tool calls` 单复数；子项 stagger 上限 5 级 |
| 6 | **展开时锁定滚动** | assistant-ui "briefly locks the page's scroll position" | `messageScroll.ts` 加 `scrollHeight` 差值补偿；并监听 `details[open]` 决定是否跟随底部 |
| 7 | **"人话结论"行** | beautifului Chat 区 `阶段名·数据源·for 4s` + 一句结论 | `ToolCardShell` 新增 `summaryText?: string`；各卡提供（如 `GrepSearchCard` → "在 3 个文件中找到 12 处匹配"）。**投产比最高** |
| 8 | **visibleResults 钳位 + 逐条落位** | assistant-ui `/elements/web-search` | `shown = results.slice(0, max(0, min(visible, len)))`，绝不抛错；`i*300ms` 逐条；`cycle` 混入 key 重放入场 |
| 9 | **Artifact 两行互斥** | assistant-ui `/elements/artifact-card` | 生成中 `shimmer Writing · 26 words` ↔ 完成 `Document · v3 · just now`；**字数从已到达内容实时统计，无需新增进度字段** |
| 10 | **Reasoning `streaming` 自动展开 + 用户优先** | assistant-ui `/elements/reasoning` | 升级 `LazyAccordion` 状态机（见 §4.2）；标签带耗时 `Reasoning (12s)` |
| 11 | **Context Ring** | assistant-ui Composer fig.01 `Context 37%` 环形 | 接 `turnUsageStore`（数据已就绪），**零后端改动** |
| 12 | **Composer compact 模式** | assistant-ui `ComposerPrimitive.Root` 的 `compact` 属性 | `data-compact` 属性方案，CSS 自行收合，无需 JS 判断 |
| 13 | **Send 三态** | assistant-ui `ComposerSend`（idle/ink/stop） | ⚠️ **QwenPaw 有队列能力**（`MessageQueuePanel`/`backgroundQueueRegistry`），运行中**不应禁用 Send**，须保持可入队——与 assistant-ui 默认不同 |
| 14 | **划选即操作** | beautifului Selection Actions | `Explain/Improve/Shorten/Tone/Grammar` |

---

## 4. 分模块改造方案（你关注的四块）

### 4.1 消息流渲染（最大块，8–12 人日）

**现状能力**：`HostBubbles.tsx` 已实现 A 级接管——`DefaultHostResponseCard`（209-318 行）自己遍历 `messageBlocks`，逐块决定「渲染单条」还是「塞进 `LazyAccordion` 折叠组」。

**改造点**：

| 子项 | 现状 | 目标 | 涉及文件 |
|---|---|---|---|
| 4.1.1 气泡外壳 | 用 SDK `Bubble`，class 被库写死、header/footer 键无效 | 自建 `MessageBubble` 组件：user 右对齐 / assistant 左对齐带头像，最大宽 720px，圆角 radius-12 | 新建 `components/Chat/MessageBubble.tsx` |
| 4.1.2 思考链 | `ResponseReasoning` 硬编码 + `LazyAccordion` 简单开关 | 自绘 `ReasoningBlock`：三 variant（outline/ghost/muted，取 muted）、边缘 mask 渐隐、耗时后缀、streaming 自动展开+用户优先 | 新建，改 `HostBubbles.tsx:197-198` |
| 4.1.3 工具卡 | `ToolCardShell` 的 `<details>` 折叠 | 四段式 summary + Request/Result 双块 + 状态位固定宽 + 高度动画（`interpolate-size` 或 grid 技巧） | `ToolCards/shared/ToolCardShell.tsx` |
| 4.1.4 工具组 | `useCollapsedChatGroups` + `LazyAccordion` | 计数行 + 单复数 + stagger ≤5 级 + 展开锁滚动 | `HostBubbles.tsx:291-308`、`messageScroll.ts` |
| 4.1.5 「人话结论」 | 无 | 新增 `summaryText` prop，各卡供给 | `ToolCardShell.tsx`、`cards/*.tsx` |
| 4.1.6 流式光标 | SDK `Markdown` 的 `cursor` | 保留（`HostBubbles.tsx:129` 已接），补视觉规范（宽 2px、闪烁周期） | 新增 token |
| 4.1.7 错误卡 | `ResponseError` 库组件 | 改 assistant-ui `ToolError` 形态：图标+name+target+`attempt/max`、mono 消息、Skip/Retry。⚠️ **须区分 cancelled 与真 error** | 新建 |

> ⚠️ **兼容性红线**：`LazyAccordion.tsx:16-17` 依赖 SDK 运行时 class（`[class*="-accordion-group-header-open"]`、`chat-anywhere-message-list-bubble-scroll`）。**一旦自绘气泡，这些选择器会失效**，滚动补偿逻辑必须同步改为 `ref` 定位。这是本阶段最大的隐性回归风险。

### 4.2 聊天输入框（6–9 人日）

**现状**：
- SDK `Sender` 承担外壳；宿主已用 `beforeUI`（队列面板）、`prefix`（语音/Loop/插件）、`actionAffix`（Context 指示/工作目录/审批档位）、`attachments.trigger`（回形针）、`suggestions`（斜杠命令）
- `RichFileReferenceInput.tsx`（737 行 Lexical 富文本）**已写好但仅 `Provider` 被使用**（`index.tsx:135,3947`），`default export` 未接入 Sender

**改造方案（三选一，需你决策，见 §7 Q1）**：

| 方案 | 做法 | 优点 | 代价 |
|---|---|---|---|
| **甲 · 保留 SDK Sender 外壳，重做内部** | 通过 `options.sender.components.input` 注入自定义 TextArea 组件，替换 Sender 内的输入本体 | 改动最小，附件/mention/longTextUpload/beforeSubmit 全部沿用 | Sender 外壳样式仍是库类，需 CSS 覆盖；无法改 autoSize |
| **乙 · 完整自建 Composer** | `sender.beforeUI` 渲染自建 Composer + 隐藏 SDK 输入区（`disabled` + 覆盖样式），或 `theme` 层隐藏 | 视觉自由度最大，可完整落地 compact 三态 / Context Ring | 需重写附件上传、mention、草稿、斜杠命令、队列交互；风险高 |
| **丙 · 混合** | 外壳用 SDK（保住交互），视觉层用 surface token 重绘；Context Ring 与「人话结论」等新交互走 `actionAffix` | 平衡 | 无法实现 compact 单行塌陷 |

**推荐：甲**。理由：`RichFileReferenceInput` 已经写好且有测试，接入 `components.input` 即可获得 Lexical 富文本 + 文件引用 chip；这是当前最大的未兑现资产。

**具体改造项（方案甲）**：

| 子项 | 内容 |
|---|---|
| 4.2.1 输入本体 | `RichFileReferenceInput` 接入 `options.sender.components.input`；对接 `SenderInputProps`（`value/onChange/onKeyDown/placeholder/ref`） |
| 4.2.2 工具条重排 | 按 beautifului Prompt Bar：把 `@` 引用 / `/` 命令 / 模型 / 语音**收进同一个 pill**；模型选择从 `rightHeader` 下移（需评估是否影响 `ChatHeaderTitle` 布局） |
| 4.2.3 Context Ring | 接 `turnUsageStore`，SVG circle + `stroke-dasharray`；hover 浮层显示 `System/ Tools/ Messages/ Total/ 200k` |
| 4.2.4 发送键三态 | idle(muted+描边) / 可发(实心+↑) / streaming(■)。⚠️ QwenPaw 运行中应保持可入队而非禁用 |
| 4.2.5 工作目录选择 | `SessionProjectDirectory` 当前在 `actionAffix`（`index.tsx:3534-3542`）；按规范改为 pill 内 chip + Popover（须 `position:fixed` 挂到容器外，`SKILL.zh.md:216-217`） |
| 4.2.6 草稿与 mention | `chatInputDraft.ts` 已接 localStorage；mention 走 SDK `mentions`（`IChatAnywhere.ts:340-400`） |

### 4.3 成果物（3–5 人日）

**现状**：`features/files-workspace/ResponseArtifactList.tsx`，由 `HostBubbles.tsx:312-314` 在 `maybeDone` 时挂载。已解析 `ArtifactChange = created|modified`、`toolName`、`FILE_IO_TOOLS`、`FAILED_STATES`。已有 `MIN_FILE_WIDTH=320`、`GRID_GAP=8` 网格常量与 Chevron 折叠。

**改造点**：

| 子项 | 内容 |
|---|---|
| 4.3.1 卡片形态 | 改 assistant-ui Artifact：文件图标（生成中 pulse）+ 标题单行截断 + 两行互斥 caption |
| 4.3.2 生成中字数 | `Writing · 26 words`，字数从 writefile/editfile/appendfile 已到达内容**实时统计**（无需新增进度通道） |
| 4.3.3 完成态 | `Document · v3 · just now`；hover 显示 → |
| 4.3.4 失败态 | 接入 `ToolError` 形态。⚠️ `FAILED_STATES` 当前把 `cancelled/denied/rejected` 与 `error/failed` 混在一起，**重试按钮只应给后者** |
| 4.3.5 网格 | 保留网格但统一到 surface token；`GRID_GAP:8` → `--spacer-8` 命名化 |

### 4.4 审批弹窗 / 工作目录（3–4 人日）

**审批现状**：`index.tsx:4004-4089` 把审批渲染为 **fixed 定位的浮层**（`bottom:80/right:24/zIndex:1000/maxWidth:480`），主体是 `components/ApprovalCard`，支持插件通过 `approval.renderers` 槽替换（`ChatList.approvalRenderers`）。另库内 `Response/Approval.tsx:91-99` 有一套 HITL 卡片。

**改造点**：

| 子项 | 内容 |
|---|---|
| 4.4.1 浮层容器 | 硬编码内联 style → surface token + TraeWork z-index 分层（Modal 50）；支持多个审批堆叠与排队动效 |
| 4.4.2 三选项 | 对齐 assistant-ui `ApprovalCard`：`allowOnceLabel/alwaysAllowLabel/denyLabel`（"Allow once"/"Always allow"/"Deny"）；保留 `ApprovalLevelToggle` 的分级概念 |
| 4.4.3 `command` 可选 | 非终端类操作不要硬塞命令文本，改 `title+subtitle+description+details[]` |
| 4.4.4 reason 回传 | `respondToApproval` 支持 `{optionId:"deny", reason}`，收集后随 state 走 |
| 4.4.5 状态收据 | `running/done/denied` 三态页脚变 live status receipt（`aria-live`），不再停留在按钮 |

**工作目录**：`features/project-directory/SessionProjectDirectory.tsx`，当前作为 `actionAffix` 一颗 chip。改造点：统一到 §4.2.2 的 pill 语言 + Popover 定位纪律 + 工作目录变更时的 `projectDirectoryChangeEvent` 反馈动效。

**执行模式（Loop 模式）**（Q6 新增）：`components/LoopInput/LoopModeSelector.tsx` + `stores/loopStore.ts`，现挂在 `sender.prefix`。改造点：与工作目录/审批档位一起做 pill 化；补「运行中」状态表达（`loopStore` 已有 `markLoopModeRunning`）；模式描述用 Popover 而非 Tooltip（信息量超 Tooltip 承载）。

> Q6 的三块（审批 / 工作目录 / 执行模式）建议**同期改造**——它们同处输入区控件带，共用一套 pill 视觉语言，分三批做会重复改样式。

---

### 4.5 分享功能 —— 只需「留入口」（不计入工作量）

**用户说明（2026-10-16）**：分享功能**已在另一分支实现**。本项目标**只负责在 Chat 改造中预留入口位**，**不做功能设计、不做实现**。

**宿主侧现状核实**：
- `console/src/features/` 下无 share 目录 → 本分支确实没有分享代码，符合「在另一分支」
- 入口位置已在本次核实中定位（下表）

**改造时需要预留的三个挂载点**：

| # | 挂载点 | 现有代码 | 预留方式 |
|---|---|---|---|
| **S1** | 顶部工具栏按钮 | `ChatActionGroup/index.tsx:28-99` —— 现有 Terminal（`:30-67`）与 Files（`:68-98`）两个 `IconButton`，32×32、`bordered={false}`、图标 17px/strokeWidth 1.8~2 | 在 `<Flex>` 尾部加 `{onShare && <IconButton .../>}`，与现有按钮同规格；`index.tsx:4010-4016` 的调用处传入 |
| **S2** | 消息流勾选锚点 | `HostBubbles.tsx` 的 `HostRequestCardContent`（`:370-393`）与 `HostResponseCardContent`（`:400+`）已通过 `request.prepend/append`、`response.prepend/append` 槽位暴露挂载能力 | **无需新增**。另一分支可直接用现有 `ChatList.requestPrepend/responsePrepend` 槽挂 checkbox |
| **S3** | 插件槽位（推荐路径） | `plugins/registry/slotKeys.ts` 的 `ChatList` 13 项槽位已覆盖 header/卡片/工具渲染 | 分享按钮可走 `ChatList.rightHeader`（已注入 `index.tsx:4020`），**零改动挂载** |

> **建议另一分支优先走 S3**（`ChatList.rightHeader` 插件槽）—— 完全不用改 Chat 页面代码，只要实现方注册插件即可。S1 仅在需要按钮与 Terminal/Files 严格同级排序时才用。

**本次改造对分享功能的实际约束**（写给 M1/M4 实施者）：
1. M1 改消息流内容渲染时，**不要破坏** `request.prepend/append`、`response.prepend/append` 的语义（它们已转发为 SDK 的 `contentPrepend/contentAppend`）
2. M4 改 `ChatActionGroup` 样式时，新增按钮位需与 Terminal/Files 视觉一致（32×32、无边框、17px lucide 图标）
3. 若后续 TraeWork token 落地，IconButton 的 hover/active 色值要走 token，不要再硬编码（现有代码用了 `var(--app-accent)`，见 `ChatActionGroup/index.tsx:48,93`）

---

## 5. 技术风险与前置裁决

### 5.1 风险矩阵

| # | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R1 | **深导入断裂**：`HostBubbles.tsx:20-36` 从 `@agentscope-ai/chat/lib/...` 深层导入（Request/Card、Response/Builder、Actions、Error、Reasoning、Tool、types、ChatAnywhereOptionsContext）。**SDK 1.2 已扩到 30 处** | 大版本升级即断 | Q3 已裁决「随大版本升级」→ 策略从「防断裂」转为**升级前后必跑** `ChatPage.test.tsx` + `sdkHostIntegration.test.tsx`。仍建议抽 `vendorBridge.ts` 收敛，便于定位 |
| R2 | **class 名硬编码**：`LazyAccordion.tsx:16-17` 的两个选择器 | **Q2 裁决不自绘气泡外壳 → 风险大幅降低**。但仍需在换内容渲染时保持 SDK Bubble 结构 | 改造前先改 `LazyAccordion` 为 `ref` 定位（前置任务，仍建议做） |
| R3 | **SDK 类名前缀运行时计算**（`getPrefixCls`，`Bubble.tsx:52-53`） | CSS 覆盖失效且难排查 | 禁止硬编码 prefix 字符串；用 `[class*="..."]` 低特异性选择器 |
| R4 | **`components.input` 单槽已被占用**（`index.tsx:4046` 注入 `LongTextPasteInput`） | 接 Lexical 若直接替换 → 长文本粘贴能力回归失效（`defaultConfig.ts:23` 的 `longTextUpload: false`） | **必须串联**：Lexical 作外壳 + 内嵌长文本粘贴逻辑。PoC 首要验证项 |
| R4b | **Lexical 可能抢 paste 事件**（contenteditable 自行 `preventDefault`/`stopPropagation`） | 粘贴图片失效（Q1 的关键能力） | PoC 必须专项验证；若冲突，则让 Lexical 不处理 file 类 paste |
| R5 | **长会话性能**：`HostBubbles.tsx:83-102` 的 `DeferredMarkdown` 是现有性能手段 | 自绘渲染若破坏 memo 边界会退化 | 保持 `React.memo` + `useMemo` 分组结构不变；用 `longChatPerformance.ts` 做基准 |
| R6 | **i18n 文案表不可扩展**（`ChatAnywhereI18nContext.tsx:7-84`） | 库内文案（"Thinking" 等）无法翻译 | 走 `response.render` 接管后自绘，文案自己走 `useTranslation` |
| R7 | **插件槽位体系绕过**：新增定制点未进 `slotKeys.ts` | 插件能力残缺、audit 失真 | 严格按 `slotKeys.ts:16-22` 的 5 步流程 |
| **R8** | **TraeWork 无深色规范**（`grep -c dark colors_and_type.css components.css` = 0/0） | 已裁决：**浅色全量替换，深色保留现有并标记待补**。风险从「阻塞」降级为「返工点」 | 见 §0.2 的 M0 四条落地要求（深色集中一处、禁止散落、留 TODO 标记） |
| **R9** | 分享功能在**另一分支**实现 | 本分支若破坏槽位语义，另一分支将无法挂载 | 已在 §4.5 写明对 M1/M4 的三条约束；推荐另一分支走 `ChatList.rightHeader` 插件槽（零改动） |

### 5.2 关键前置发现：Lexical 输入框是未兑现资产（**决策后已更新**）

`RichFileReferenceInput.tsx`（737 行 + `.module.less` + 测试）已实现完整 Lexical 富文本（`FileReferenceNode`、`CodeSnippetNode`、`setTextareaValue`、草稿序列化），但**仍只被 Provider 使用**：

- `index.tsx:184` import `RichFileReferenceInputProvider`，`:4587-4604` 包裹 WebUI
- `export default RichFileReferenceInput` 在生产代码中仍无引用（仅 `RichFileReferenceInput.test.tsx` 引用）
- ⚠️ **本轮变化**：`sender.components.input` 已被 `LongTextPasteInput` 占用（`index.tsx:4046`）；Provider 嵌套顺序为 `LongTextPasteProvider` → `RichFileReferenceInputProvider` → `ChatSessionTransition` → `AgentScopeRuntimeWebUI`（`:4583-4605`）
- ⚠️ **本轮删除**：`sender.longTextUpload` 自定义配置已移除，改由 `OptionsPanel/defaultConfig.ts:23` 的 `longTextUpload: false` + 自建 Modal 承接（测试断言 `ChatPage.coverage.test.tsx:2005`）

**结论**：Q1 裁决采用甲方案，接入点是官方公开 API（`Sender/index.tsx:62-64,515` + `IChatAnywhere.ts:409`）。但**不是替换而是串联**——Lexical 需吸收 `LongTextPasteInput` 的长文本粘贴逻辑（`LongTextPaste.tsx:108-204`），否则该能力回归失效。

### 5.3 建议的落地顺序

```
M0 地基（3-4d）           ★ TraeWork token 全量接入 + R1/R2 前置修复 + PoC
   ├─ 0.1 TraeWork token 接入（浅色全量替换）；深色保留现有并留 TODO 标记（§0.2）
   ├─ 0.2 LazyAccordion 改 ref 定位（消除 R2 class 依赖）
   └─ 0.3 PoC：Lexical × LongTextPaste 串联，验证斜杠命令 + 粘贴图片（Q1 关键）
M1 消息流（7-10d）        Q2：保留 SDK Bubble 外壳，只换内部内容
   ├─ 1a 思考链 ReasoningBlock（三 variant + 耗时 + streaming 优先 + 渐隐）
   ├─ 1b 工具组计数折叠 + 锁滚动
   ├─ 1c ToolCardShell 四段式 summary + 「人话结论」
   └─ 1d 错误卡 ToolError 形态
       ⚠️ 不得破坏 request/response prepend/append 槽位语义（分享功能依赖，§4.5）
M2 输入框（5-7d）         Q1 甲方案：Lexical 串联 + Context Ring + 三态发送键
M3 成果物（3-5d）
M4 审批 + 工作目录 + 执行模式（5-7d）   Q6 三块同期，共用 pill 语言
       ⚠️ 改 ChatActionGroup 样式时预留分享按钮位（S1，§4.5）
M5 回归（4-6d）
```

**总量：约 26–39 人日**

> 说明：原估 36。Q1 甲方案省 3–5d、Q2 不自绘外壳省 2–3d；**分享功能移出本分支（-6~9d）**；深色改为「保留 + 标记」省去适配工作（-1~2d）。

> 详细逐项拆解见 `HANDOVER.md` §5。

---

## 6. 工作量明细

| 任务 | 交付物 | 人日 | 依赖 |
|---|---|---|---|
| **T0.1** TraeWork token 全量接入（浅色）+ 深色保留与 TODO 标记 | token 文件 + 改动 | **2.5** | — |
| T0.2 `vendorBridge.ts` 收敛深导入 + 注释 | 单文件桥接 | 0.5 | — |
| T0.3 `LazyAccordion` 改 ref 定位（消除 class 依赖） | 改造 + 测试 | 1 | — |
| T0.4 PoC：Lexical × LongTextPaste 串联（验斜杠命令 + 粘贴图片） | 可运行 demo | 1 | — |
| T1.1 思考链 `ReasoningBlock`（三 variant + 耗时 + streaming 优先 + 渐隐） | 组件 + less + 测试 | 3 | T0.1 |
| T1.2 工具组计数折叠（单复数 + stagger + 锁滚动） | 改造 `messageDisplay.ts`/`messageScroll.ts` | 1.5 | T0.3 |
| T1.3 `ToolCardShell` 四段式 summary + 状态位固定宽 + 高度动画 | 改造 + 测试 | 2 | T0.1 |
| T1.4 「人话结论」`summaryText` + 各卡供给（~10 张卡） | 改造 + 卡片 | 2 | T1.3 |
| T1.5 错误卡 ToolError 形态 + cancelled/error 分流 | 组件 + less | 1 | T1.1 |
| T2.1 Lexical × LongTextPaste 串联接入 | 接线 + 测试 | 2.5 | T0.4 |
| T2.2 工具条重排（pill 化） | 改造 | 2 | T2.1 |
| T2.3 Context Ring | 组件 + 接 store | 1.5 | T0.1 |
| T2.4 发送键三态 + compact（运行中可入队） | 改造 | 1 | T2.1 |
| T3.1 Artifact 卡片化（两行互斥 + 生成中字数） | 改造 | 2 | T0.1 |
| T3.2 成果物失败态分流 | 改造 | 1 | T3.1 |
| T4.1 审批浮层容器 token 化 + 堆叠 | 改造 | 1 | T0.1 |
| T4.2 审批三选项 + reason + 状态收据 | 改造 | 2 | T4.1 |
| T4.3 工作目录 + 执行模式 pill 化（与审批同期） | 改造 | 2 | T2.2 |
| T4.4 `ChatActionGroup` 样式改造 + **预留分享按钮位 S1** | 改造 | 0.5 | T4.3 |
| T5.1 浅色 TraeWork 双主题验证；深色仅做「不破」验证 | 报告 | 1 | 全部 |
| T5.2 长会话性能回归（含 R5 基准） | 报告 | 1 | M1 |
| T5.3 移动端 / 窄屏 + i18n 全量 | 修复 | 1.5 | 全部 |
| T5.4 自测 + 回归缺陷修复 | — | 2 | 全部 |
| **合计** | | **约 31 人日**（区间 26–39） | |

> 变更说明：
> - **T0.1 由 1.5 上调至 2.5** —— 从「新增 surface token 层」变为「TraeWork token 全量接入」
> - **删除 T1.5 `MessageBubble` 自绘**（Q2 裁决不自绘外壳）
> - **新增 T4.3 / T4.4** —— Q6 的工作目录与执行模式独立成项；T4.4 含分享入口预留（§4.5）
> - **删除 M5 分享功能全部任务** —— 该功能在另一分支实现

---

## 7. 决策状态

### 7.1 已决策（2026-10-16，全部完成）

Q1–Q6 全部裁决完成，记录见 §0.0。要点复述：

- **Q1 甲方案可行**：斜杠命令（`Sender/index.tsx:873-883`，`Suggestion` 在 InputTextArea **外层**）与粘贴图片（`:587-607`，挂在 Sender 容器非 input）**都不依赖自定义 input**，已逐行核实。唯一风险是 Lexical 抢 paste 事件（R4b），PoC 专项验证。接线方式是**串联**不是替换。
- **Q2 不自绘气泡外壳** → 保留 SDK Bubble，只换内部内容渲染（思考链 / 工具卡 / 错误卡 / 成果物）。
- **Q3 随大版本升级** → 深导入从「防断裂」转为「升级前后必跑测试」。
- **Q4 全量替换 TraeWorkDesign** → 浅色全量替换；**深色保留现有 `html.dark-mode` 并留 TODO 标记，待 TraeWorkDesign 补充深色规范后统一替换**（用户 2026-10-16 裁决，不阻塞）。详见 §0.2。
- **Q5 保持可入队**。
- **Q6 含审批 + 工作目录 + 执行模式**，三块同期改造。
- **分享功能在另一分支实现** → 本次只留入口，**不做设计**，详见 §4.5。

### 7.2 遗留待办（非阻塞）

| # | 事项 | 触发时机 | 说明 |
|---|---|---|---|
| **T-1** | TraeWorkDesign 补充深色规范 | 用户告知后 | 届时只需替换 token 文件的深色块，组件层零改动。**M0 必须按 §0.2 四条要求落地，保证零返工** |
| **T-2** | TraeWork token 落点确认 | M0 开工时 | 接 `tokens.css`（在用）还是 `tokens.less`（未接线）。建议接 `tokens.css`，避免第三套并行 token |
| **T-3** | 分享功能分支合入 | 另一分支完成后 | 合入时核对 §4.5 的三条约束（尤其 prepend/append 槽位语义未被 M1 破坏） |

---

## 附录 A · 关键源码索引

| 主题 | 路径 |
|---|---|
| 聊天页主控 | `console/src/pages/Chat/index.tsx`（options 在 3063–3842） |
| 气泡内渲染（★核心） | `console/src/pages/Chat/HostBubbles.tsx` |
| 折叠步骤组 | `console/src/pages/Chat/LazyAccordion.tsx`、`messageDisplay.ts` |
| 工具卡体系 | `console/src/components/Chat/ToolCards/` |
| Lexical 输入框（未接线） | `console/src/pages/Chat/RichFileReferenceInput.tsx` |
| 成果物 | `console/src/features/files-workspace/ResponseArtifactList.tsx` |
| 工作目录 | `console/src/features/project-directory/SessionProjectDirectory.tsx` |
| 审批 | `console/src/components/ApprovalCard/`、`ChatApprovalRendererItem` |
| 插件槽位 | `console/src/plugins/registry/slotKeys.ts` |
| token | `console/src/styles/tokens.less` |
| 组件库入口 | `node_modules/@agentscope-ai/chat/components/index.ts`、`lib/index.d.ts` |
| 组件库 options 类型 | `.../components/AgentScopeRuntimeWebUI/core/types/IChatAnywhere.ts` |
| 组件库 Input 透传 | `.../core/Chat/Input/index.tsx:139-176` |
| 组件库 Sender | `.../components/Sender/index.tsx` |
| 组件库 Bubble | `.../components/Bubble/{Bubble.tsx,interface.ts,Cards.tsx,BubbleList.tsx}` |
| 设计规范 | `docs/design/TraeWorkDesign/{SKILL.zh.md,colors_and_type.css,components.css}` |

## 附录 B · 参考站抓取说明

| 站点 | 状态 |
|---|---|
| `beautifului.dev` 首页 | ✅ 抓取成功；`/docs` → **404**（该站无此路径）。设计令牌来自 `/_next/static/css/916c3f25c8795666.css`（91KB，OKLCH 双主题、4 级圆角、5 级阴影、4 条缓动） |
| `assistant-ui.com/elements/web-search` | ✅ 抓取成功（含完整 API 表） |
| `assistant-ui.com/docs/components/*` | ❌ **404**，真实路径为 `/docs/primitives/*`（已改抓成功） |
| `assistant-ui.com/elements/thread-after` | ❌ 不存在，功能已并入 `ThreadPrimitive.ViewportFooter` |
| assistant-ui `surfaces.tsx` GitHub 源码 | ❌ 环境不可达 `raw.githubusercontent.com`；token 语义已确认，具体 CSS 数值未知 |
| `MessagePartPrimitive.ToolCall/Reasoning/Source/File` | ⚠️ 文档未正式定义，当前仅明确 `Text/Image/InProgress`——未假设其存在 |