# Console 前端 UI 风格选型与规范制定 · 评估文档

- 日期：2026-09-25 · 回检修订 v1.1：2026-09-26 · **第二轮回检 v1.2：2026-09-28**
- 阶段：**选型评估（本期不改代码）**
- **拍板状态：✅ P1–P6 与 Q1/Q2 已于 2026-09-28 由用户回复"确认"通过，逐项落账见 §12.2**
- **参考文献：§17（全文引用来源的唯一权威清单，含用户提供的七站原始 URL、产物级抓取地址与抓取失败项）**
- 范围：`console/` 前端整体重构的三个方向——页面布局 / AI 组件 / 样式风格
- 取代：`docs/console-refactor-review.md`（已作废）
- 修订：`docs/superpowers/specs/2026-09-13-console-refactor-design.md` 的 **D4 决策（不替换 SDK）被推翻**，依据见 §3-C3/C4
- 裁定：`console/design/` 与 `console/prototype/` 两套冲突 token 的**唯一基线**，见 §8

> **范围声明**：本文档是**选型评估**，不是实施方案。§10 的分期与人日、§14 的交付物清单，都是**供选型决策比较用的成本估算**。
>
> **拍板与开工是两件事（v1.2 澄清）**：§12.2 记录的是**选型方向已拍板**（采用 Stack 1、不升 React 19、主源 beautifului.dev + 补充 assistant-ui、圆角 8px 等），**不等于批准开工**。开工前仍须：① 另立实施计划；② 结案 spike (a)(b)(c)(d)(f)(g) 六项（其中 **(f) assistant-ui standalone 覆盖率**与 **(g) 期 3 颜色口径**是 v1.2 新增的硬前置）。
>
> **v1.1 修订说明**：应要求对全文做了一次回检，核对每处论断是否基于七站真实抓取内容而非抓取受阻期间的先验推断。结果：七库的授权/框架/版本/价格/组件清单/活跃度数据全部逐条命中原文；2 条错误先验（"beUI 是 Vue 系"、"BoardUI 可能框架无关"）已在 v1.0 落盘前被实测推翻并改正。同时查出 14 处缺陷（2 P0 / 5 P1 / 7 P2）并修正，补入 5 项回检时新挖到的增量事实与 1 个补充候选列（§5.1）。修订明细见 §15。
>
> **v1.2 修订说明（本轮）**：2026-09-28 对八站做了第二轮回检，**改用直接抓取编译产物（CSS bundle）与厂商 markdown 接口**，而非只读渲染后的页面文案。方法升级带来三项 **P0 级推翻**，全部与 v1.1 的核心结论直接冲突：
>
> 1. **assistant-ui Elements 可摘件**——v1.1 判它"has no standalone form / D16 不可摘单件 / D14 渐进迁移差"，并据此在 §6.1、§7.3 否决它作代码来源。厂商自己的文档原文写着 **"Standalone (no runtime): the element is a controlled display: you own `state` and decide what each button does"**，且同一页出现 3 次 "Standalone (no runtime)" 分节。**否决理由不成立。**
> 2. **BoardUI 要求 React 19**——v1.1 §6.4-G2 与 §12-P2 都写着"BoardUI 未声明 React 版本要求"，并把 P2 的推荐选项 (c) 建立在"beautifului.dev + BoardUI 两家均无版本门槛"上。官方 `/docs` 原文的 Tech stack 第一条就是 **React 19**。**P2 选项 (c) 的两条腿断了一条。**
> 3. **spike (e) 结案：beautifului.dev 是 Tailwind v4，走的是 `@theme inline`**——v1.1 留了"若是手写 CSS 则无需引入 Tailwind、期 0.5 整期省去"的最优分支。实测其编译产物含 `@layer theme{:host,:root{--spacing:.25rem;…}}`、67 个 `--tw-*` 变量、完整 preflight，且 `.bg-page{background-color:var(--page)}` 直接引用外部变量而非 `var(--color-page)`——**这是 `@theme inline` 的编译特征，不是手写 CSS。最优分支不存在，期 0.5 必须做。**
>
> 附带收益：**R13（`@theme inline` 桥接是未验证假设，v1.1 列为高风险）由该产物直接证实可行**，风险关闭。同时查出 v1.1 的 beautifului.dev 令牌清单严重低估（CSS 变量 7→**21**、语义 utility ~23→**42**、圆角三级→**四级**、动画 6→**9**），以及一处**色彩事实错误**：其 `--accent` 实测为 `#0285FF` 亮蓝，**不是**项目裁定的 `#4B3FE3` 紫。完整证据见 §16。
>
> **抓取通道披露**：本轮 `api.github.com` 与 `raw.githubusercontent.com` **全部 `Recv failure: Connection was reset`（TLS 层重置，各 1 轮 5/5 失败）**。替代路径为 github.com 仓库 HTML 页（成功，5/5），授权信息取自页面内嵌 JSON 的 `"spdxId"` 字段而非 LICENSE 原文。故本轮**未能读到任何一份 LICENSE 正文**，授权结论基于 GitHub 的 SPDX 识别 + 各站自述。

---

## 0. 结论摘要

**用户清单内的七个候选库全部是 Tailwind 驱动，没有一个与 antd / cssinjs 兼容。**（v1.2 结案：清单外发现的第 8 个候选 `beautifului.dev` **也是 Tailwind v4**，走 `@theme inline` 桥接外部 CSS 变量，编译产物实测确认，见 §5.1 与 §16-E1。v1.1 留的"若是手写 CSS 就无需引入 Tailwind"这条最优分支**不存在**。）这是结构性事实——它把"挑一个库装上"变成了"要不要为本项目开一条 Tailwind 例外通道"，而答案是**必须开**。

在此前提下，证据指向一个**混合方案**，而不是单选某个库：

| 层 | 结论 |
|---|---|
| **组件底座（表单/表格/弹窗等业务页）** | **保留 antd 5 + `@agentscope-ai/design`，不升 antd 6**。理由见 §3-C1（vendor peer 锁）与 §3-C6（插件契约闸门），完整论证见 §7.1；对本次三个重构方向零视觉收益 |
| **AI 组件层（聊天/工具卡/审批/思维链）** | **替换 `@agentscope-ai/chat`**，改为宿主自建渲染层 + **copy-paste 源码**。主源 `beautifului.dev`（视觉与 token）+ `beUI` 免费层（AI 专项件）；**v1.2 起 `assistant-ui` 升为可选代码来源**（其 Elements 官方支持 standalone 无 runtime 用法，v1.1 的"不可摘件"判据被推翻，见 §6.1） |
| **交互模式与命名分类** | **对齐 assistant-ui Elements 的 127 元素清单 + kansho-ui 的分组法**。v1.2 起 assistant-ui 不再只是"规范词典"，也可按件摘取源码（MIT + ★12,333，八者中唯一成熟项） |
| **样式引擎** | **确定引入 Tailwind v4，严格限定作用域**：仅 `console/src/components/ai/`，省略 preflight 导入，不触碰 104 个 Less Modules。这是用户已预批的"必要时破例"，六条约束见 §7.2。**v1.2 关键利好**：`@theme inline` 桥接 `--qp-*` 的可行性已由 beautifului.dev 生产产物证实（`.bg-page{background-color:var(--page)}`），**R13 关闭** |
| **设计令牌** | 分层合并裁定（§8）：品牌主色 `#4B3FE3`、运行态 `--run` 固定 `#624AFF`、系统字体栈、4px 间距刻度。**v1.2 修正**：beautifului.dev 的 `--accent` 实测是 `#0285FF` 亮蓝，与本项目紫罗兰主色相差约 22° 色相，故它是**中性色体系可直接借、品牌色必须替换**，不是整套照搬（见 §8.1） |

**成本（含全部七期，见 §10.2）**：

```
期 0   令牌层                     8–11
期 0.5 Tailwind 限域接入           2–3
期 0.6 源码移植（含字体归一）       6–10
期 1   侧边栏                      8–11
期 2   AI 组件层替换（§10.1）      25–38
期 3   功能页令牌化 3a–3e          21–31
       集成回归 + Tauri 验收        8–12
                                  ─────
          全量合计（含期 3）   78–116 人日
        本期承诺（期 3 另议）   57–85 人日
```

> **v1.2 口径变更（2026-09-28 拍板，见 §12.2-Q2）**：期 3 的 21–31 人日建立在 v1.1 的"硬编码颜色 5,598 处"之上，该数不可复现（R15），故**暂不入本期承诺**，待 spike (g) 定死颜色口径后另议。两个数并存：**78–116 是全量口径**（用于与 Stack 2 比较），**57–85 是本期承诺口径**（用于排期）。

若同时做 antd 6 化（§10.3）再 +23–38 人日，**全量合计 101–154 人日**，**已拍板本期不做**（§12.2-P1），理由见 §3-C1/C6 与 §7.1。

---

## 1. Context（为什么现在做这件事）

需求是对 `console/` 前端整体重构，方向为页面布局、AI 组件、样式风格三条线。用户在行内外收集了 7 个 UI 规范与组件库，要求先做选型与规范评估，敲定方向再计划下一步。

本轮勘查把问题从"挑一个好看的库"改写成两个更硬的问题：

1. **AI 组件能力被 vendor SDK 卡住**。`@agentscope-ai/chat@1.1.73-beta` 的样式与能力不满足后续扩展，且不发 `.d.ts`、被宿主深 import 12 条内部路径——它已经是技术债而非资产。
2. **所有现代 AI 组件库都长在 Tailwind 上**，而本项目是 antd cssinjs + Less Modules。选型的第一道题不是"哪个好看"，而是"要不要开例外通道"。

用户已确认的边界：antd 可升 v6（要成本）· Tailwind 可装 · SDK 希望重构掉 · 可整体替换组件体系 · 采用形态按库分别定 · token 冲突由本文档裁定 · Tailwind 默认不引入但必要时可破例 · 多色板架构支持、本期只交 1 套。

---

## 2. 现状事实基线（实测）

### 2.1 技术栈

| 维度 | 实测值 |
|---|---|
| 框架 | **React 18** + TypeScript ~5.8.3（**全仓 0 个 `.vue` 文件**） |
| 构建 | **Vite 6.4.1**（**无 Next.js**）+ Tauri 2 桌面壳 |
| 组件库 | `antd@5.29.3` + **`@agentscope-ai/design@1.0.29`**（实际主用，~100+ 处 import） |
| AI 聊天 | **`@agentscope-ai/chat@1.1.73-beta.1787638407498`** |
| 样式 | **Less + CSS Modules（102 个 `.module.less`）** + `styles/layout.css`（1,207 行）。**无 Tailwind / UnoCSS / Sass** |
| 主题 | `ConfigProvider prefixCls="qwenpaw"` + `bailianTheme` 展开 + 单点 `colorPrimary: "#FF7F16"`（`App.tsx:368-391`） |
| 动效 | `motion@^12.42.2`（**已装**，与 beUI 同族） |
| Markdown | `react-markdown@10` + `react-syntax-highlighter@16` + `@ant-design/x-markdown@2.9.0` + `mermaid@11` + `katex` |
| 虚拟化 | `react-window`（已装，侧边栏会话列表在用） |
| 其他 | Zustand 5（14 store）· react-router-dom 7 · i18next（7 语言）· `@dnd-kit` · `@ant-design/plots` · Lexical · monaco |

### 2.2 规模与负债（**v1.2 重测于 2026-09-28，含复核命令**）

| 指标 | v1.1 值 | **v1.2 实测** | 复核命令（在 `console/` 下执行） |
|---|---|---|---|
| TS/TSX 文件 / 行数 | 951 / 183,180 | **995 / 195,789** | `find src \( -name "*.ts" -o -name "*.tsx" \) -print0 \| xargs -0 cat \| wc -l` |
| LESS/CSS 行数 | 39,510 | **33,796**（108 个文件）⚠ 反降，**口径未对齐** | `find src \( -name "*.less" -o -name "*.css" \) -print0 \| xargs -0 cat \| wc -l` |
| `.module.less` 数 | 102 | **104** | `find src -name "*.module.less" \| wc -l` |
| 测试文件 | 327 | **356** | `find src -name "*.test.ts*" -o -name "*.spec.ts*" \| wc -l` |
| **硬编码颜色** | **5,598 处 / 230 文件** | **1,514 处 / 166 文件** ⚠ **v1.1 值不可复现** | `grep -rnoE '#[0-9a-fA-F]{3,8}\b\|rgba?\([^)]*\)' src --include=*.ts --include=*.tsx --include=*.less --include=*.css \| wc -l` |
| ↳ 仅 hex | — | 944 处 / 148 文件 | 同上，pattern 只留 `#[0-9a-fA-F]{3,8}\b` |
| ↳ TSX 内联 style 色值 | — | 113 处 | `grep -rnoE '(color\|background\|backgroundColor\|borderColor\|fill\|stroke)\s*:\s*["'"'"']#' src --include=*.tsx` |
| 深色分支散落 | 120 文件 | **44 文件**（仅 TS/TSX 内 `isDark`）⚠ **口径不同** | `grep -rlE 'isDark' src --include=*.ts --include=*.tsx \| wc -l` |
| `pages/Chat/index.tsx` | ~3,800 行 | **4,148 行**（+348，仍在长） | `wc -l src/pages/Chat/index.tsx` |
| `pages/Chat/sessionApi/index.ts` | 1,737 行 | **1,707 行** | `wc -l src/pages/Chat/sessionApi/index.ts` |
| 静态 `message.*()` | ~150 处 | **518 处调用 / 32 个文件从 antd 具名导入 `message`\|`Modal`** ⚠ 口径不同 | `grep -rnoE '\bmessage\.(success\|error\|warning\|info\|loading)\(' src \| wc -l` |
| 静态 `Modal.confirm()` | ~25 处 | **39 处** | `grep -rnoE '\bModal\.(confirm\|info\|success\|error\|warning)\(' src \| wc -l` |
| `layout.css` 中 `.qwenpaw-*`/`.ant-*` 选择器 | 337 个 | **337 个** ✅ 完全一致（本项口径已互验） | `grep -coE '\.(qwenpaw\|ant)-[a-zA-Z-]+' src/styles/layout.css` |
| `.module.less` 含 `:global(.ant-`/`:global(.qwenpaw-` | 37 个文件 | **39 个文件** | `grep -rlE ':global\(\.(ant\|qwenpaw)-' src --include=*.module.less \| wc -l` |
| antd import 站点 | ~190 | **171 个文件** | `grep -rlE "from ['\"]antd['\"]\|from ['\"]antd/" src \| wc -l` |
| `styles/layout.css` 行数 | 1,207 | **1,206** | `wc -l src/styles/layout.css` |

> **⚠ 必须披露的口径问题（v1.2 新增）**：v1.1 的 **"硬编码颜色 5,598 处 / 230 文件"** 用本次四种口径（src 全色值形态 1,514 / src 仅 hex 944 / 整个 console 含 html 1,051 / TSX 内联 113）**均无法复现**，量级差 3.7 倍。同样，"深色分支散落 120 文件"与本次 `isDark` 口径的 44 文件也不可比（v1.1 未给命令，可能把 CSS 里的暗色选择器一并计入）。
>
> **为什么这不是小事**：期 3「功能页令牌化」的 **21–31 人日**估算，其分母正是这两个数（v1.1 §10.2 按域拆分：Settings ≈1,380 / Agent ≈1,000 / Control+Coding ≈675 / 其余 ≈290 / 共享 ≈210，合计 ≈3,560，与 5,598 也对不上）。**分母未定，期 3 的人日就不可信。** 建议：开工前用一条固定命令重新定义"硬编码颜色"的口径（是否含 `.less` 变量定义行、是否含 `transparent`/命名色、是否按处还是按行计），并据此重算期 3。在此之前，§10.2 的合计 78–116 人日应视为**期 3 部分不可靠**。
>
> 其余指标（`layout.css` 337 选择器完全一致、`.module.less` 102→104、测试 327→356、`Chat/index.tsx` 3,800→4,148）为**真实漂移或口径一致**，可直接采信。`git log --since=2026-09-25 -- console` 为空 → 漂移全部来自**未提交的工作区改动**，非上游提交。

---

## 3. 六个决定性约束

### C1 · antd 6 被 `@agentscope-ai/design` 的 peer 锁死【硬阻塞】

`@agentscope-ai/design@1.0.29` 的 `peerDependencies` 写死 `"antd": "^5.18.0"`，且自身依赖 `antd-style@^3.7.1`、`rc-slider@^10.6.2`（均 antd 5 时代）。它是 console **实际主用**的组件库（Button/Modal/Form/Select/Tabs/Card/Drawer/Input/Switch/Slider/Tooltip/Checkbox/Tag/Empty/Alert/Dropdown/Table/InputNumber/IconButton/Audio/Video，~100+ 处 import）。

**升 antd 6 的前提是同时退出这个包，不存在"只升 antd"的路径。**

### C2 · Ant Design X 2.x 要求 antd ^6.1.1 —— 现状是错配硬压

| 包 | 实装 | peerDependencies |
|---|---|---|
| `@ant-design/x` | 2.2.2（嵌套在 `@agentscope-ai/chat/node_modules/`） | **`antd: "^6.1.1"`** |
| `@ant-design/x-markdown` | 2.9.0（顶层） | react >=18（无 antd peer） |
| `antd` | 5.29.3 | — |

X 2.2.2 自带 `@ant-design/cssinjs@^2`、`@ant-design/icons@^6`，与 antd 5.29.3 的 cssinjs v1 / icons v5 属两代样式引擎，目前靠 `package.json` overrides 压制。

X 2.2.2 导出：`Actions`、`Attachments`、`Bubble`(+`.List/.System/.Divider`)、`CodeHighlighter`、`Conversations`、`FileCard`、`Mermaid`、`notification`、`Prompts`、`Sender`(+`.Header/.Switch`)、`Sources`、`Suggestion`、`Think`、`ThoughtChain`、`Welcome`、`XProvider`。**注意 2.2.2 已移除 `useXAgent` / `useXChat`**，且 `Bubble.List` **不带虚拟化**（`@rc-component/virtual-list` 仅在其 devDep，未被使用）——1,000+ 消息会话必须继续用 `react-window` 自行包裹。

### C3 · 替换 vendor SDK 是"从零建"，不是"拆一层"

编译产物 grep：`@agentscope-ai/chat` **自己实现了** Bubble / BubbleList / Conversations / Welcome / Attachments / Sender / Markdown / Accordion(DeepThink)，样式走 `antd-style` 的 `createGlobalStyle`。它对 `@ant-design/x` 的真实依赖**只有 1 处**（`Sender/index.js` 引 `Suggestion`）。

同时：**不发 `.d.ts`**（`lib/index.d.ts` 声明存在但目录内无类型文件）；`HostBubbles.tsx:18-34` **深 import 12 条 vendor 内部路径**（`Request/Card`、`Response/{Builder,Actions,Error,Reasoning,Tool}`、`types`、`Context/ChatAnywhereOptionsContext`、`lib/DefaultCards/{Images,Videos,Files}`）。

### C4 · 后端 SSE 协议与 SDK 无关，可直连【最大利好】

- 前端：`POST /api/console/chat`（`stream: true`）→ `text/event-stream`，每帧 `data: <JSON>\n\n`
- 后端：`src/qwenpaw/app/routers/console.py:365-468` → `StreamingResponse(media_type="text/event-stream")`，事件由 `BaseChannel._serialize_event_for_sse()`（`base.py:949`）序列化
- 事件模型：`object`（message/content/response）、`status`（InProgress/Completed）、`type`（reasoning / message / plugin_call / plugin_call_output / turn_usage / replay_end / rate_limited）
- 重连：同端点 `{reconnect: true}`；停止：`POST /console/chat/stop`

**归属划分（决定替换工作量）**：

| 已由宿主自建、可原样保留 | SDK 独占、必须重建 |
|---|---|
| SSE fetch / 解析 / 重连 / 停止（`customFetch`、`responseParser`、`api.reconnect`、`api.cancel`） | 流式 delta 累积状态机（`Response/Builder`） |
| 会话 CRUD + LRU 缓存 + ownership epoch（`sessionApi`） | 气泡布局与请求/响应卡组合 |
| `convertMessages()` 后端→显示格式归一 | 附件/媒体预览（Images/Videos/Files/Audios） |
| turn usage 抽取、文件上传、审批流、斜杠命令、队列 | Sender 输入器、Welcome 空态 |
| 插件扩展体系（slots / tool renderers / cards） | 消息列表虚拟化 |
| 全部非聊天页面 | 聊天域 CSS-in-JS 样式 |

`SessionApi`（`sessionApi/index.ts:538`）实现的契约仅 7 个成员：`getSessionList / getSession / createSession / removeSession / updateSession / onSessionSelected / onSessionCreated`。**接口面很窄，替换后这套逻辑几乎可原样保留。**

### C5 · 自建 ToolCards 体系是可移植资产

`components/Chat/ToolCards/cards/` 下约 25 张卡（ReadFile/WriteFile/EditFile/AppendFile/GrepSearch/GlobSearch/ViewImage/ViewVideo/DesktopScreenshot/SendFile/Browser/Shell/ListAgents/ChatWithAgent/SubmitToAgent/CheckAgentTask/DelegateExternalAgent/MaterializeSkill/TokenUsage/MemorySearch/RunToolBatch/GenericTool），经 `registerBuiltinCards.ts` 声明式注册，**props 驱动、已与聊天状态解耦**。替换 SDK 时这套应整体保留，只换外壳视觉。

### C6 · 插件契约把整个 antd namespace 以 `any` 暴露出去【antd 6 的真实闸门】

- `plugins/hostExternals.ts:13-14` → `import * as antd from "antd"` / `import * as antdIcons from "@ant-design/icons"`；`:242-250` 挂上 `window.QwenPaw.host = { React, ReactDOM, antd, antdIcons, apiBaseUrl, getApiUrl, getApiToken }`
- 对外类型 `plugins/types/qwenpaw.d.ts:262-264` 写作 **`antd: any; antdIcons: any;`** —— 契约**无边界**。同文件 `:6-7` 注释明确说过"故意不 re-export `IAgentScopeRuntimeWebUIOptions` 以保持 vendor 升级时公共面稳定"，但这条稳定化**只对 AgentScope 类型做了，没对 antd 做**
- 加载机制：`usePluginLoader.ts:40-54` 从 `/frontend_plugin/{id}/files/{entry}` 取 bundle → Blob URL → 动态 `import()`。**无 module federation / import maps / rollup external**，缺失即抛错，仅 `PluginSlotBoundary` 兜底
- `plugin.json` 有 `qwenpaw_version.min/max`（computer-use 为 `2.1.1`–`2.3.0`），**但无 antd 版本字段、无 semver 校验、无弃用机制** → antd 大版本升级对插件是**静默破坏**

**实际消费方：4 个一方插件，全在仓内（可控）**

| 插件 | 路径 | 用到的 antd 面 |
|---|---|---|
| computer-use | `plugins/bundle/computer-use/frontend/src/index.tsx:8-28` | Badge/Button/Card/Empty/Popconfirm/Space/Switch/Table/Tabs/Tooltip/Typography/message + 6 图标 |
| chrome | `plugins/bundle/chrome/frontend/src/index.tsx:13,547,692` | `host.antd.theme.useToken()` |
| qwenpaw-pet | `plugins/bundle/qwenpaw-pet/frontend/src/index.tsx:22`（`:13` 注释已警告 host API 漂移） | `const antd = host.antd` |
| cloudpaw | `plugins/bundle/cloudpaw/ui/src/index.ts:12-40` | Button/Card/Collapse/Form/Input/Modal/Select/Space/Steps/Table/Tabs/Tag/Timeline/Tooltip/Typography/message + 图标 |

`plugins/apps/`（qwenpaw-data / qwenpaw-creator / agent-kanban）走 `pawSdkFactory`，不直接消费 `host.antd`。槽位爆炸半径：`plugins/registry/slotKeys.ts` 定义 14 标量槽 + 13 列表槽，`pages/Chat/index.tsx` 有 8+ 处 `PluginSlotBoundary`、`HostBubbles.tsx` 有 6 处。

**结论：闸门可控但不能忽略。** 消费方仅 4 个、全在仓内、合计约 20 个 antd 符号 + `theme.useToken` + `message`。若决定升 antd，**升级前必须先把 `hostExternals.ts` 收敛为白名单** + `plugin.json` 补 `antd_version` 加载期校验（成本已计入 §10）。

---

## 4. 评估维度体系

用户给出的 5 个维度（开源方向 / 免费额度 / UI 组件风格 / 实现架构技术栈 / 样式参考自实现难易度）已纳入为 D1/D2/D15/D4/D10，另补 11 项——因为本项目是 **Vite + Tauri 桌面端 + React 18 + 327 个测试 + 7 语言 i18n + antd cssinjs**，通用评测维度不足以判生死：

| # | 维度 | 为什么对本项目是硬指标 |
|---|---|---|
| D1 | 开源方向 / 授权类型 | MIT·Apache 可自由改；商用收费 / 私有 registry → 只能"看不能抄" |
| D2 | 免费额度与付费边界 | 关键 AI 组件常被 Pro 墙挡住（实测 BoardUI 的 Composer/Task List/Web Search 全在 Pro） |
| D3 | **框架与版本匹配** | 项目 React 18 + Vite。要求 React 19 或 Next.js 的库需额外付升级成本 |
| D4 | **样式体系兼容性** | antd cssinjs token vs Tailwind。是否支持 `prefixCls`？能否与 Less Modules 共存？ |
| D5 | **主题化 / 令牌化** | 是否吃 CSS 变量？能否由单一 `colorPrimary` 派生色板？（本期 1 套 × 明暗 = 2 组合，架构须可插拔） |
| D6 | **AI 组件覆盖度** | 对照 `docs/agent-ui-design-references.md` §5.2 的 12 项交互模式清单逐项打分 |
| D7 | **长列表虚拟化** | 有 1,000+ 消息会话实测场景。不带虚拟化则须评估 `react-window` 包裹成本 |
| D8 | **流式渲染能力** | 增量 Markdown、思维链、打字机、中断续渲——"AI 组件"方向的胜负手 |
| D9 | 采用形态 | npm 运行时依赖 / copy-paste 源码 / 仅视觉参考。**本项目按库分别定** |
| D10 | 自实现难易度 | 若只做视觉参考，"照抄该风格"的人日（含 hover/press/focus/disabled 五态 + 明暗 + 动效） |
| D11 | 社区活跃度与维护风险 | star / 提交量 / 是否单人项目 / 是否接受 PR |
| D12 | 桌面端与工程约束 | Tauri CSP 下能否加载远程字体/CDN；bundle 体积；能否被现有测试 mock |
| D13 | 无障碍与 i18n | WCAG AA、`:focus-visible`、`prefers-reduced-motion`、7 语言包 |
| D14 | 渐进迁移可行性 | 能否与 antd 共存、按域分批替换 |
| D15 | 视觉风格描述 | 密度、圆角、色板、字体、阴影、明暗、动效特征 |
| D16 | **是否可摘取单件** | 能否只用它的 Approval Card 而不引入它的运行时——决定"借鉴"还是"投降" |

---

## 5. 候选库实测对比矩阵

> 数据来源：2026-09-25 逐站抓取官网 + GitHub 仓库页；回检补充抓取 2026-09-26。
>
> **两类行须区分**（v1.1 自查补入）：
> - **原文实录行**（D1 授权 / D2 免费付费 / D3 框架版本 / D4 样式体系 / D6 组件覆盖 / D7 虚拟化 / D8 流式 / D9 采用形态 / D11 活跃度 / D15 风格 / D16 可否摘单件）：授权、版本、价格、组件名均为页面原文，**非推断**。
> - **派生评估行**（**D5 主题化 / D10 自实现难易度 / D12 桌面端约束 / D13 无障碍与 i18n / D14 渐进迁移**）：这五行**不是单独抓页得到的**，而是由上面已实录的 D4/D9/D11/D16 内容推导，属**本文档的判断**。凡涉及未抓到原文的（如 beUI/kansho 底层是否为 Radix），格内已标 **推断**。
>
> **v1.0 缺漏说明**：§4 声明了 D1–D16 共 16 个维度，但 v1.0 的矩阵只打了 11 个，D5/D10/D12/D13/D14 整行缺失（§5.1 亦缺 D5）。此缺漏由 v1.1 的自查项 3"每列 D1–D16 无空格"发现，**不在原 14 处缺陷清单内**，现补齐。
>
> 本节矩阵为**用户清单内的 7 个候选**。回检时沿 `beautiful-ui-vue` 页面的 "Original by Beautiful UI" 溯源，发现了清单外的第 8 个候选 **`beautifului.dev`（React 原版，MIT）**——它在 §6.2 / §7.1 / §9 中被当作优先级最高的规格来源，因此必须用同一把尺子打分，单列于 **§5.1**。

---

### 5.0 v1.2 逐格修正表【**本表优先级高于下方 §5 矩阵**】

> 下方 §5 矩阵是 2026-09-25/26 的抓取结果，**保留原文不改以维持审计轨迹**。凡本表列出的条目，一律以本表为准。标记含义：**〔推翻〕**= v1.1 的判断被实测证伪；**〔补强〕**= v1.1 标注为推断/未核实者现已取得实证；**〔漂移〕**= 上游数据变化；**〔新增〕**= v1.1 未记录的事实。
>
> 本轮方法升级：不再只读渲染后的页面文案，而是**直接抓编译产物（CSS bundle）与厂商的 markdown/llms.txt 接口**。这是三项 P0 推翻得以暴露的原因。

#### ① assistant-ui Elements

| 维度 | 修正 |
|---|---|
| **D16 可否摘单件** | **〔推翻〕不可 → 可**。官方 `/elements/approval-card` 原文：**"With a runtime the decision flows through the tool call's own approval gate; standalone you hold the state and answer the callbacks yourself."**，并设 **"Standalone (no runtime):"** 分节，正文写 **"the element is a controlled display: you own `state` and decide what each button does"**。同一页出现 3 次该分节 |
| **D14 渐进迁移** | **〔推翻〕差 → 好**。既然每个元素都有官方 standalone 用法，就可按件接入、与 antd 共存，无需先立 `AssistantRuntimeProvider` |
| **D9 采用形态** | **〔新增〕** 示例 import 路径为 `@/components/assistant-ui/elements/approval-card` → 元素是**由 CLI 拷入项目、归你所有的源码**，不是只能运行时引用的黑盒。这进一步支撑 D16 的修正 |
| **D6 组件覆盖** | **〔漂移〕~120 → 127**（`/llms.txt` 权威路由清单，全量列于 §16-E4）。v1.1 未记的新元素含 `activity-graph` `assistant-modal` `canvas-split` `chat-panel` `code-runner` `command-palette` `comparison-card` `computer-use` `conversation-search` `day-separator` `error-state` `generative-ui` `geo-map` `heat-graph` `image-gallery` `launcher-bubble` `link-preview` `loading-state` `map-answer` `math-block` `mcp-server-panel` `media-player` `memory-chips` `mobile-composer` `number-ticker` `option-list` `orb` `question-flow` `quote` `regenerate-menu` `settings-panel` `timeline`。另 `Tool failure` 的 slug 实为 **`tool-error`** |
| **D11 活跃度** | **〔漂移〕** ★12.3k → **★12,333**；fork 1.2k → **1,207**（GitHub 页面内嵌 JSON） |
| **D1 授权** | **〔补强〕** GitHub SPDX = `"spdxId":"MIT"` ✅ v1.1 正确 |
| **runtime 家族** | **〔新增 / 部分未复核〕** 本轮 llms.txt 命中的 runtime 为 `useAgUiRuntime` `useEveAgentRuntime` `useLocalRuntime` `useOpenCodeRuntime`，以及 `AssistantRuntimeProvider` `ExternalStoreRuntime` `LocalRuntime` `ThreadRuntime` `ThreadListRuntime` `MessageRuntime` `ComposerRuntime` 等类。**v1.1 提到的 `useChatRuntime` / `useLangGraphRuntime` / `useDataStreamRuntime` 本轮未出现**——不代表已移除，仅**未复核**。另见新 API `defineToolkit` / `Tools` / `AuiConfig`，文档提及 "AI SDK v7 runtime" |

#### ② BoardUI

| 维度 | 修正 |
|---|---|
| **D3 框架/版本** | **〔推翻〕** v1.1 记"React + Next.js（版本未标）"、§6.4-G2 记"未声明 React 版本要求"。官方 `/docs` 原文 **Tech stack：React 19 · Next.js 16 (App Router) — for the showcase site · Tailwind CSS v4 (CSS-first config via `@theme`) · TypeScript · React Aria Components**。**BoardUI 要求 React 19** |
| **G3 Next.js 假设** | **〔推翻〕不再适用**。Next.js 16 被官方明确限定为 "for the showcase site"，且 `/docs/installation` 提供 **Next.js / Vite / React Router / Astro** 四套并列指南，含 "Vite / other" 分支。**BoardUI 官方支持 Vite**，与本项目构建器同源 |
| **D2 / D6 免费边界** | **〔推翻〕** 官方原文：**"Free — base components (Button, Input, Checkbox, Badge, Avatar, etc.). Permissive license. Open-source."** / **"Pro — composed blocks, page templates, complex patterns (data tables, command menus, charts, dashboards). One-time license fee."**<br>→ **v1.1 记的 "Data Table(TanStack) 免费" 作废，data table 明属 Pro**；v1.1 §7.1 推荐的"BoardUI 免费层（App Shell / DataTable）"**两项都失效**（DataTable 属 Pro；`app-shell` slug 在本轮 76 个组件页链接中已不存在，`agent-log`、`theme-toggle` 同样不存在）<br>→ 免费层实为**基础控件**，不是 v1.1 暗示的"62 项含 AI 组件" |
| **D6 免费/Pro 逐件归属** | **〔未能可靠测定〕** 本轮解析出 **76 个 `/components/*` 页面链接**，但 Pro 徽章在 HTML 里出现于多处导航副本，解析产生 **35 个 slug 同时落入 free 与 pro 两侧**，故**逐件归属不可信**。可靠的是上行的官方分类原则。开工前须用 `npx boardui@latest list` 实拉清单确认 |
| **D6 新增组件** | **〔新增〕** v1.1 清单中不存在的 slug：`multi-agent-chat` `agent-creator` `ai-profile` `medical-profile` `sleep-score-card` `finance-dashboard` `home-dashboard` `marketing-dashboard` `project-board` `chat-starter` `announcement` `auth-card` `orders-chart-card` `revenue-chart-card` `badge` |
| **D4 令牌** | **〔降级为未核实〕** v1.1 的 "**400+ 语义 token**" 本轮在 `/docs`、`/docs/installation`、首页三处**均未复现该数字**（`tokens` 关键字 NOT FOUND）。可确认的只有 "Tailwind CSS v4 (**CSS-first config via `@theme`**)" ——这反而是 `@theme` 桥接可行性的**第二个独立佐证**（第一个是 beautifului.dev 产物，第三个是 kansho-ui README） |
| **D11 活跃度** | **〔漂移 + 新增〕** ★527 → **★534**；fork 56 → **57**。作者身份查明：**"A product by mertcan"**（X: `@sitenley`）→ v1.1 的"是否单人项目"由疑问变为**确认单人** |
| **D13 无障碍** | **〔补强 + 新增 caveat〕** 原文 "React Aria Components — accessibility primitives, **added per-component as needed**"（非全量继承）；且 `/docs/installation` 载明限制 **"React Aria's collection components (Column/Row/Cell) can't …"**、"React Aria renders real `<table>/<thead>/<th>/<tr>/<td>` elements" → **其 DataTable 有已知无障碍/组合限制** |
| **D1 授权** | **〔补强〕** GitHub SPDX = `"spdxId":"MIT"` ✅（本轮一度误报 "No license"，系正则误命中，已由页面内嵌 JSON 纠正） |
| **D15 风格** | **〔新增〕** 官方自述 **"designed in Figma. Components are translated directly from a master Figma file via the Figma MCP server, so design and code stay in lockstep. Skip the design phase."** → 它是**Figma 单一真源自动转码**的产物，这解释了令牌完整度，也意味着**手改源码会与上游 Figma 脱钩** |

#### ③ beUI（免费层）

| 维度 | 修正 |
|---|---|
| **D2 免费归属** | **〔补强〕v1.1 的"这是推断而非官网明示"可以撤销**。官网 FAQ 原文：**"Do I need Pro to use the free components? No … The public library works independently of Pro"**、**"beUI Pro has a separate paid license"**、**"MIT licensed for personal and commercial projects"** |
| **D6 组件数** | **〔漂移〕** 实测分区计数 **AI Agents 17 ✅（`View all (17)`）/ Components 44（v1.1 记 42，**+2**）/ Blocks 23 ✅（`View all (23)`）**；首页另标 **"127 components · Tailwind 4 + React 19"**（口径更宽，含 Charts / OpenUI 分区） |
| **D3 框架** | **〔补强〕** 原文 **"React 19, Tailwind CSS 4, and Motion"** ✅；**"Built on Framer Motion. Distributed via shadcn."** ✅ |
| **D9 采用形态** | **〔新增〕** 包管理器实测 **bun / npm / pnpm / yarn 四种并列**展示，安装式 `bunx --bun shadcn add @beui/color-selector`。→ 本项目可直接走 **npm/pnpm**，v1.1 担心的"要求 Bun"不成立（Bun 只是首选展示） |
| **D11 活跃度** | **〔漂移〕** ★1.7k → **★1,706**；fork 85 → **87**；作者 **@saurra3h** ✅ |
| **D15 主题** | **〔新增〕** 站点主题切换为 **Light / Dark / System 三态**；新增 **Charts** 与 **OpenUI** 独立分区；赞助商 **Tracwell**（"Also by us: Tracwell, Pulse, Markd…"）；新上架 Animated Color Selector / Animated Breadcrumb / Composition Chart |
| **D15 字体** | **〔待核，不改 v1.1〕** v1.1 记 **Geist / Geist Mono**。本轮首页纯文本仅命中 `inter`，但该命中可能来自 CSS 类名而非字体声明，**证据不足以推翻** → 维持 v1.1 结论并标待核 |

#### ④ beUI Pro

| 维度 | 修正 |
|---|---|
| **D2 价格** | **〔零漂移〕** **$179 lifetime / $129 yearly** ✅ 逐项命中 |
| **D2 blocks 数** | **〔新增矛盾〕** 首页两处宣称 **"220+ premium blocks"**；但 `pro.beui.dev/components` 的分区计数逐项累加为 **Blocks 159 + Components 17 + Agents 22 + Pages 34 + Templates 10 = 242 件**，其中 **Blocks 本身只有 159**。→ v1.1 记录的"200+ / 220+ 两页不一致"仍然成立，且**新增第三个数**：分区累加的 159 与宣称的 220+ 差 61。合理解释是宣称值含 Pages/Templates，或导航未列全，**无法判定** |
| **D6 Agents 分区** | **〔零漂移〕** Agent Chat Input 4 / Voice Conversation 1 / Questionnaire 2 / Usage Budget 1 / Research Sources 1 / Model Picker 2 / AI Artifacts 2 / AI Thinking Loaders 6 / Agent Builder 1 / Knowledge Base 2 = **22** ✅ 与 v1.1 完全一致 |

#### ⑤ Beautiful UI Vue（`tycoding.github.io/beautiful-ui-vue`）

| 维度 | 修正 |
|---|---|
| **D1 授权** | **〔推翻〕"未声明" → MIT（已核实）**。源仓库 **`tycoding/beautiful-ui-vue`** 存在，GitHub SPDX = `"spdxId":"MIT","name":"MIT License"`，★**12**、fork 0。v1.1 只抓了 GitHub Pages 站点（该站确实不暴露授权与仓库），未找到仓库。<br>**连带影响**：§7.3 的否决理由 "Vue 3 专用 + **授权未声明**" 中，**授权这条作废**，只剩"Vue 3 专用"；R6 里把它列为"只看图不取码"的授权依据也随之失效 |
| **D4 样式体系** | **〔推翻〕"Tailwind 风格 utility + 自有 token" → 完全不是 Tailwind**。实测其 CSS bundle `assets/index-CUCUjkO1.css`（**123,008 字节**）：**`--tw-*` 变量 0 个、无 `@layer` 声明、无任何 `.bg-page` / `.text-ink` / `.rounded-control` 语义类**。真实形态是 **Vue SFC `<style scoped>` 经 Lightning CSS 编译**（证据：keyframes 带哈希后缀 `fade-in-b2c3b00b`、`pop-in-21255d97`、`shimmer-text-e8542d32`；产物含 `--lightningcss-dark` / `--lightningcss-light`），**25 个自定义属性**，圆角**全是字面量**（0/2/3/4/5/6/7/10/11/12/13/14/16/18/22/26px，无 radius token） |
| **与 React 原站的同一性** | **〔补强〕由"推断"升为"技术证据"**。Vue 站中性色板与 React 原站**逐位相同**：`--page #FAFAFB/#17181A`、`--canvas #F1F2F3/#1C1D1F`、`--surface #FFF/#232427`、`--ink #1F2124/#F2F3F4`、`--ink-2 #62656B/#A5A8AD`、`--ink-3 #9A9DA3/#6C6F75`、`--line #ECEDEF/#2E3033` 全部一致（React 站以 oklch 书写，换算后完全吻合，换算脚本见 §16-E2）。主题机制亦同构：`localStorage['bui-vue-theme']` + `classList.toggle('dark', theme !== 'light')` → **默认暗色** ✅<br>**但彩色系被重调过**：Vue `--accent #2F6FEC/#4D8CF7` vs React `#0285FF/#3D9AFF`；Vue `--orange #E56D24` vs React `#EF720D`；Vue `--red #D8353C` vs React `#E3474C`；Vue `--green #189A4D` vs React `#199A4D`（仅舍入差） |
| **D5 令牌派生能力** | **〔新增，且直接补 v1.1 指出的缺口〕** Vue 端口**独有 `--purple: #7C3AED / #A78BFA`**（React 原站无此 token），并使用 **`color-mix(in srgb, var(--accent) 12%, transparent)`** 做 tint 派生（见 `.nav-item--agent.nav-item--active`）。**v1.1 §8.1 判定 beautifului.dev "只给静态值、无派生链"——Vue 端口给出了可抄的 MIT 实现**，这条技术可直接用于 §8 要求的"单锚点派生 hover/active/soft" |
| **D15 字体** | **〔修正〕** Vue 站用 **Inter + JetBrains Mono**（`--font-sans:"Inter", ui-sans-serif, system-ui, sans-serif` / `--font-mono:"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`）——与 BoardUI 同组合，而非 React 原站的 `--font-mono-face` |
| **可利用价值** | **〔新增〕** 它是**同一设计语言的手写 CSS 实现**，MIT 且色值可直接取。对本项目的意义：**若 §7.2 的 Tailwind 限域方案在 spike (a) 中失败，Vue 站的 CSS 是"用普通 CSS 表达同一套 token"的现成参照**（虽然 SFC scoped 结构不能直接搬，token 值与 `color-mix` 技法可以） |

#### ⑥ Agents Kit

| 维度 | 修正 |
|---|---|
| **D6 规模** | **〔零漂移〕** **113 families** ✅、版本标签 **v0.3 / v0.1** ✅ |
| **D1 来源清单** | **〔漂移〕** 当前 Collection 导航为 **Beautiful UI / beUI / AI Elements / Prompt Kit / BoardUI / Voice Agents / Blocks.so / Effects**（8 个）。v1.1 记的 8 个是 Beautiful UI / Vercel AI Elements / LiveKit / ElevenLabs / BoardUI / Prompt Kit / Blocks.so / Libraries.dev → **`beUI` 与 `Effects` 新增，`Libraries.dev` 消失，LiveKit/ElevenLabs 改以 `Voice Agents` 集合呈现** |
| **D1 逐件授权标注** | **〔部分推翻〕** v1.1 称其"逐条标注来源"——成立；但**并非逐条标注授权**。实测原文格式为 `组件名 — 来源 · 授权`，其中**只有 Beautiful UI 稳定标 MIT**：`Loading State — Beautiful UI · MIT`、`Thinking Orbs — thinking-orbs (MIT), adapted`、`Context usage — Vercel AI Elements (Apache-2.0), adapted`、`Tool Chips — Beautiful UI · MIT`、`Task Rows — Beautiful UI · MIT / beUI`；而 **`beUI` 与 `Prompt Kit` 的条目多不带授权标记**（如 `Approval Card — Beautiful UI · MIT / beUI · Questions / beUI · Review`）→ **R6 的"逐件核授权"必要性上升** |
| **生态位** | **〔补强〕** 多数组件标注为 **`Beautiful UI · MIT`** → 独立佐证 **beautifului.dev 是这一生态的上游源头**，v1.1 把它列为视觉主源的判断在生态位上得到支持 |

#### ⑦ kansho-ui

| 维度 | 修正 |
|---|---|
| **全维度** | **〔零漂移〕** ★**3** / fork **0** / **4 Commits** / **MIT** / **React 19** / **Next.js 16** / **Bun** / **"Do not use npm"** / **Figma template is paid** / **solo-maintained** / **"no promise of a fast turnaround"** / **230 source files** —— **11 项逐条命中，v1.1 记录完全准确** |
| **D9 采用形态** | **〔新增〕** 原文 **"Zero npm dependencies, and a genuine signature"**、**"The shadcn CLI installs the declared npm dependencies and writes the component s[ource]"** → 组件自身零依赖，依赖由 shadcn CLI 声明式安装 |

#### ⑧ beautifului.dev

**整节重写，见 §5.1。**（v1.1 的 §5.1 在令牌清单、样式引擎、品牌色三处均有实质错误。）


| 维度 | ①assistant-ui **Elements** | ②BoardUI | ③beUI（免费） | ④beUI **Pro** | ⑤Beautiful UI **Vue** | ⑥Agents Kit | ⑦kansho-ui |
|---|---|---|---|---|---|---|---|
| **定位** | Components, runtimes, and primitives for building AI chat interfaces in React, React Native, and the terminal | React design system for **agentic interfaces**；"Build agentic products and data-rich dashboards" | Animated components for React and Next.js；"Copy the source, own the code" | Premium, motion-rich React components + blocks + pages + templates | Crafted **Vue 3** primitives for AI-native interfaces | React components for voice agents, chat, and generative UI；**113 component families**（聚合索引） | Open-source React components for agentic products；"The component kit for what comes after the chat" |
| **D1 授权** | **MIT**（+ 可选付费 Assistant Cloud） | **MIT**（"Use it, change it, ship it, share it"） | **MIT**（"for personal and commercial projects"） | **单独付费授权**（非 MIT） | 未声明（页面为 GitHub Pages 静态站，标注 "Original by Beautiful UI / Vue 3 recreation"） | **无集合级授权**；逐条标注来源：Beautiful UI·MIT、Vercel AI Elements·Apache-2.0(adapted)、LiveKit·Apache-2.0、ElevenLabs·MIT、BoardUI·MIT、Prompt Kit·MIT、Blocks.so·MIT、Libraries.dev·MIT | **MIT**（Copyright (c) 2026 Joey van Sommeren） |
| **D2 免费/付费** | 全免费；Cloud 为可选托管 | **62 项免费**；Pro = 8 模板 + 23 组件，"One-off payment, no subscription"（**价格未公开**） | 免费含"Components, blocks, charts, and **AI interfaces**" + 公开 registry | **$179 lifetime · $129 yearly**（限时）；含 **200+ blocks**（`pro.beui.dev/components` 原文）/ **220+ premium blocks**（`beui.dev` 首页 Pro 清单原文）——**两页数字不一致，均以原文并存记录**；另含模板、插画、Agent Skill + MCP、**私有 registry** | 免费，"Copy-paste primitives. No package required." | 免费（copy source） | 免费；另有**付费 Figma 模板** |
| **D3 框架/版本** | React（+ React Native + Ink 终端）；示例用 `"use client"` | React + **Next.js**（"into any Next.js project"，chat API 在 `app/api/chat/route.ts`） | **React 19 + Tailwind CSS 4 + Motion**（"built for React 19"）；未声明 React 18 可用 | React + Next.js（版本未标） | **Vue 3 专用** | React/TSX（版本未标），Next.js 构建产物 | **React 19 + Next.js 16 (App Router) + Tailwind v4 + shadcn/ui (Radix)**；**Bun only，"Do not use npm"** |
| **D4 样式体系** | shadcn/ui 主题（CLI 拷入项目）；**Base UI（默认）或 Radix UI flavor**；元素内联 CSS 变量 `--thread-max-width`/`--composer-bg`/`--composer-radius`/`--composer-padding` | **React Aria Components + Tailwind CSS v4**；**400+ 语义 token**（text/background/border/foreground/chart） | **Tailwind v4** + 18 个 shadcn 约定变量（`--background`/`--foreground`/`--card`/`--primary`/`--muted`/`--accent`/`--destructive`/`--border`/`--input`/`--ring` …） | Tailwind + 语义 token（`--color-fg` 等），`text-(--color-fg)` 写法 | Tailwind 风格 utility + 自有 token | Tailwind 风格 utility + 语义 token 类名 | Tailwind v4 + `--kit-*` 变量经 `@theme inline` 暴露；含明暗双主题 |
| **D5 主题化/令牌化**（派生自 D4） | **吃 CSS 变量**：shadcn/ui 主题（CLI 拷入）+ 元素级内联变量 `--thread-max-width`/`--composer-bg`/`--composer-radius`/`--composer-padding` → 可按元素调；**但只有 `--primary` 单点，无 hover/active/soft 派生链** | **八者中令牌最完整**：400+ 语义 token（text/background/border/foreground/chart）+ **运行时 accent 切换**（`boardui:accent` localStorage + `dark` class）→ 色板可插拔能力最强，直接对上 §8"架构支持多色板" | 18 个 shadcn 约定变量（`--background`/`--primary`/`--muted`/`--accent`/`--destructive`/`--ring`…）→ 吃 CSS 变量，但同为单点值、**无派生链** | `--color-fg` 等语义 token + `text-(--color-fg)` 的 v4 原生写法 → 令牌化程度高，但**闭源**，无法核实完整清单 | Tailwind 风格 utility + 自有 token，**未公开变量清单** | 语义 token 类名，**未公开变量清单**；聚合多来源 → 令牌口径可能不一致 | `--kit-*` 经 `@theme inline` 暴露 + 明暗双主题 → **与 §7.2 约束 3 的桥接方案同构**（这也是 R13 唯一的间接佐证来源） |
| **D6 AI 组件覆盖** | **最强（~120 元素）**：Agent card/Handoff/Agent plan/Agent status/Approval card/Artifact card/Background runs/Canvas/Checkpoints/Code diff/Confidence/Connection state/Context breakdown/**Cost meter**/Data table/Diagram/Directive text/Document reference/Draft restore/Edit a sent message/**Elicitation form**/Empty state/Feedback dialog/File tree/**Flow graph**/Follow-up suggestions/**Guardrail notice**/Image generation/**Inline citation**/**Job progress**/Launcher/**MCP config dialog**/**Memory**/Mermaid/Message actions/**Message branches**/Message pair/**Message queue**/Message timing/Model selector/Onboarding/**Permission grant**/Prompt library/**Quota banner**/Read aloud/**Reasoning**/**Reasoning effort**/Recommendation card/Regenerate with/**Research report**/**Retrieval chunks**/Reviewable diff/**Schedule**/Score breakdown/Scroll anchor/Shared conversation/Shiki/Sources/Speaker identity/Spec sheet/**Stopped run**/Streaming text/**Subagent list**/Task card/**Terminal block**/Thinking indicator/**Thread list sidebar**/Thread search/Todo list/**Tool call**/**Tool failure**/**Tool fallback**/**Tool group**/**Tool timeline**/**Trace waterfall**/Typing indicator/Voice conversation/Web preview/Web search | 免费：**Agent Chat / Agent Log / Agent Thinking / Composer Loader / App Shell / Sidebar / Theme Toggle / Data Table(TanStack) / Notification Center / Settings Modal / Stat Cards**。Pro：Composer / Composer Panel / Composer Attachments / Task List / Web Search / Agent Progress / Agent Limits / Questionnaire / Calendar + 19 个图表卡 | **AI Agents 分类 17 件（免费）**：Message Bubble / Message / **Message Scroller** / Prompt Input / Todo List / Code Block / **Approval Card** / **File Diff** / **Tool Result** / **Streaming Response** / Image Generation / **Tool Approval** / **Citations** / **Agent Activity** / **Agent Loading States** / **AI Sidebar** / Chat App。另有 42 Components + 23 Blocks + Charts | Agents 分类：Agent Chat Input(4) / Voice Conversation / Questionnaire(2) / **Usage Budget** / **Research Sources** / **Model Picker(2)** / **AI Artifacts(2)** / **AI Thinking Loaders(6)** / Agent Builder / Knowledge Base(2)；模板 Pair AI Workspace / AI Workspace / AI Agent Landing | **19 件**：Loading State / Thinking / Streaming Text / Approval Card / Tool Chips / Task Rows / Chat / Prompt Bar / Recommendation Card / Context Cards / Diff Table / Records Table / Filter Table / Sidebar Nav / Search / Insight Cards / Code Block / Fine-tune Card / Selection Actions（+1 Chat Page 示例） | **113 families**，含语音线最全（Voice session/visualizers/controls/transcript/playback/selection/status/foundations）、Chain Of Thought / Thinking Bar / Approval Card / Tool Approval / Confirmation / Question / Checkpoint / Inline Citation / Sources / Plan / Steps / Task / Terminal / Sandbox / Stack Trace / Test Results / Commit / Package Info / Environment Variables / Schema Display / Persona / Model Selector / Canvas / Node / Edge / Web Preview | **214 组件 / 230 源文件**，分组法最贴 Agent 语义：Tool calls（call cards / status pills / cost & token chips）· Reasoning and traces（trace blocks / thinking process / streaming indicators / step status rows）· Plans and tasks（plan & todo blocks / task lifecycle / mission board）· **Permissions and trust**（permission requests / human approval / scope maps / scope escalation / **audit log**）· **Memory and context**（memory viewer / provenance / fact cards）· Monitoring and orchestration（agent cards / fleet rows / activity feed / process inspector）· Sandbox and code（file tree / diff view / terminal / test results / browser preview）· Distinctive loaders |
| **D7 虚拟化** | Thread 自带 auto-scroll；未声明虚拟化 | 未声明 | 有 **Message Scroller** 组件 | 未声明 | 未声明 | 有 Conversation scrolling | 未声明 |
| **D8 流式** | Streaming text（"tokens arrive softly"、"the newest words land in blue"）+ Typing indicator | Agent Thinking / Agent Log | **Streaming Response** + Agent Loading States | AI Thinking Loaders(6) + Agent Chat Input "streaming stop state" | **Streaming Text**（内联来源 + 动作 + follow-ups） | Streaming Text / Response Stream / Shimmer / Text Shimmer | streaming indicators |
| **D9 采用形态** | **npm 运行时依赖 + 框架**：`npm install @assistant-ui/react @assistant-ui/ai-sdk ai`；`npx assistant-ui@latest create\|init` | **copy-paste registry**："Source, not a dependency"；`npx boardui@latest list\|add data-table\|add --all`；MCP：`claude mcp add boardui -- npx -y boardui@latest mcp` | **copy-paste registry**：`bunx --bun shadcn add @beui/button` 或 `npx shadcn@latest add https://beui.dev/r/{slug}.json`；`@beui` 命名空间；有 `llms.txt` + Agent Skill | 私有 registry + 可下载源码；`npx skills add starc007/ui-components --skill beui-pro` | **纯 copy-paste**，无包；另有 Agent 直取通道：`agent/SKILL.md`、`agent/component-registry.json`、`agent/components/{slug}.vue.txt` | **纯 copy-paste**，无 npm 包名 | **shadcn registry**：`npx shadcn@4.16.2 init --base radix --preset nova` → `npx shadcn@4.16.2 add https://components.getkansho.com/r/kansho.json` |
| **D10 自实现难易度**（派生自 D4/D9/D15，属本文档判断） | **最难照抄**：页面**未公开任何视觉规格**（无字号/圆角/色值/间距），只给文案手感线索（"dense where the work was"、"sized for chat"）→ 无从照抄，只能借它的**命名与状态划分**（见 §6.1） | **中**：type scale（Display/Title/Headline/Body/Mono caption）、`rounded-2xl`、字体、spring motion 均有明确规格可抄；但 Activity Rings（自称 "Apple style"）与 spring 动效需自建 | **中高难**：shader 背景、3D tilt、morphing、拖拽手势、**View Transition API** 主题切换——动效面最重，五态易抄、动效难抄 | **最难**：WebGL aurora + mesh/shader + grain/dither 纹理 + 玻璃卡 + `framer layoutId` shared layout。且**闭源**，只能看演示不能读实现 | **最易**：紧凑规格明确（tight rows / small chips / ink·line·surface 三级令牌 / tabular 数字），动效限于 shimmer、错峰入场、可展开 trace、滚动计数——**全部可用 CSS 实现，无需 WebGL/shader** | **中**：聚合索引站，风格分散在 8 个来源（Beautiful UI / Vercel AI Elements / LiveKit / ElevenLabs / BoardUI / Prompt Kit / Blocks.so / Libraries.dev）→ **无统一规格可抄**，须先自行归一 | **信息不足**：页面未描述风格，须读仓库源码才能判断（★3 / 4 commits，源码可读但无演示规格） |
| **D11 活跃度** | **★12.3k · fork 1.2k · 5,793 commits · 2,254 releases · 221 issues · 建于 2023-11-22** → 最成熟 | ★527 · fork 56 · **44 commits** · 0 releases · **建于 2026-09-01** · 仓库为镜像、**不接受 PR** | **★1.7k · fork 85 · 534 commits · 0 open issues · 5 PR · 建于 2024-01-31** · 作者 Saurabh Chauhan (@saurra3h) | 同 beUI 仓库，Pro 为闭源私有 registry | 无 star/版本信息（GitHub Pages 静态站，tycoding 维护） | **无仓库链接、无 star、无维护者信息**；仅 OG 图暴露 org `agents-ui`；版本标签 v0.3 / v0.1 | **★3 · fork 0 · 4 commits · 建于 2026-08-12 · solo-maintained · "no promise of a fast turnaround"** |
| **D12 桌面端与工程约束**（派生自 D3/D9/D15） | **唯一进 bundle 的候选**（npm 运行时依赖 `@assistant-ui/react` + `@assistant-ui/ai-sdk` + `ai`）→ 体积与 Tauri 打包须评估；无远程字体/CDN 要求（shadcn 拷入）→ **CSP 友好**；React Native / Ink 分支对本项目无用 | copy-paste → **不进运行时 bundle**；**`Inter` + `JetBrains Mono` 须本地自托管**（Tauri CSP 下不可走 Google Fonts CDN，见 §8）；Next.js 的 `app/api/chat/route.ts` 假设须剔除（G3） | copy-paste；**`Geist` / `Geist Mono` 须自托管**；**shader 背景 / 3D tilt 在 Tauri webview 的 GPU 可用性须实测**；`bunx --bun shadcn` 要求 Bun → 本项目须走 `npx shadcn` 分支；**View Transition API 在 webview 的支持度须核** | **私有 registry → 离线/CI 环境无法拉取**（本项目 CI 若无外网即阻塞）；WebGL aurora 同上须实测 webview 支持；源码可下载故可离线内化 | **Vue 3 → 与本项目 React 18 完全不兼容，零可用性**（全仓 0 个 `.vue` 文件）；GitHub Pages 静态站、无构建产物可取；**仅作视觉参考** | 纯 copy-paste，无 npm 包名 → 不进 bundle；**聚合 8 个来源，授权须逐件核**（见 D1，其中 Vercel AI Elements / LiveKit 为 Apache-2.0 "adapted"）；语音线可能引入 LiveKit/ElevenLabs 运行时依赖（本项目无此需求） | **`Bun only，"Do not use npm"` → 与本项目工具链直接冲突**；Next.js 16 App Router 假设最重；`npx shadcn@4.16.2` 需固定版本号；仓库 ★3 → 无法指望上游修复 Tauri 相关问题 |
| **D13 无障碍与 i18n**（有实据者标注，其余为推断） | **a11y 基础最强之一（有实据）**：明确提供 **Base UI（默认）或 Radix UI flavor** → 继承 Radix 的 WAI-ARIA 实现（键盘导航、焦点管理、aria 属性、焦点陷阱）。页面**未声明 WCAG 等级**；**未提及 i18n** | **a11y 最强（有实据）**：底座为 **React Aria Components**（Adobe 的无障碍专用库）→ 键盘、屏幕阅读器、RTL、焦点管理最完整。**未声明 WCAG 等级**；**未提及 i18n** | 走 shadcn 约定 → 底层**多为 Radix**（**推断**，未逐件核实源码）。未声明 WCAG；未提及 i18n | 同 beUI（**推断**）。未声明 WCAG；未提及 i18n | 未声明 a11y；未提及 i18n | 未声明 a11y；**聚合来源各自水平不一**；未提及 i18n | 底座标注 **shadcn/ui (Radix)** → 同 ③（**推断**）。未声明 WCAG；未提及 i18n |
| **D14 渐进迁移可行性**（派生自 D16） | **差**：Elements "all wired to a runtime"、"has no standalone form"，须有 `AssistantRuntimeProvider` 祖先 → **不能按域分批**，要么全量接入要么不用（见 §6.1） | **好**：源码拷入即拥有，props 驱动，可与 antd 5 共存、按域分批 | **好**：同上；但 React 19 假设须先解（R3） | **好**：同上；但闭源 + 私有 registry 使"分批"依赖持续外网 | **不可迁移**：Vue 3 与 React 18 无共存路径，只能人工重写 | **好**：纯 copy-paste；但须逐件处理授权差异 | **好**：shadcn registry 可逐件 add；但 Bun/Next 假设拖累 |
| **D15 风格** | 页面未给视觉规格；文案给出手感线索："dense where the work was"、"sized for chat"、"tinted additions and removals" | Dashboard/admin 气质；`rounded-2xl`；**Inter + JetBrains Mono**；type scale 有 Display/Title/Headline/Body regular/Mono caption；spring motion；Activity Rings 自称 "Apple style"；暗色靠 `dark` class + `boardui:theme`/`boardui:accent` localStorage | 紧凑卡片网格（`h-40`/`rounded-3xl`/`grid-cols-*`）；**Geist / Geist Mono**；暗面 `#151515`/`#1c1c1c`；**10 套 accent**：violet/blue/green/amber/blood-orange/rose/red/teal/indigo/lime；spring 布局动画、blur 过渡、morphing、拖拽手势、3D tilt、shader 背景；主题切换用 **View Transition API** | 混合密度；软圆角与零圆角并存；Geist 字体；软渐变 + mesh/shader + grain/dither 纹理 + 玻璃卡；WebGL aurora；"motion-rich"、spring-driven、shared layout（`framer layoutId`） | 紧凑（tight rows / small chips / small icon buttons）；中性 ink/line/surface token；等宽 tabular 数字用于计时与指标；**默认暗色**；微交互重（shimmer 标签、错峰入场、可展开 trace、滚动计数） | 干净产品仪表盘风：圆角卡、描边面、弱化次要文字、tab 面板、指标行、终端/代码区、表格、agent 状态指示 | 页面未描述风格；仅说明 `--kit-*` 变量 + 暗色模式 + 付费 Figma 模板 |
| **D16 可否摘单件** | **不可**：Elements "all wired to a runtime"、"has no standalone form"，需 `AssistantRuntimeProvider` 祖先 | **可**（源码拷入即拥有） | **可** | **可**（源码交付） | **可**（但 Vue） | **可** | **可** |

---

### 5.1 补充候选 ⑧ · beautifului.dev（React 原版，**非用户清单内**）【v1.2 整节重写】

> **v1.2 重写原因**：v1.1 的本节建立在"抓渲染后页面文案"之上，只拿到页面里露出的少量变量名。本轮改为**直接下载其 CSS 编译产物**（`/_next/static/css/916c3f25c8795666.css`，**91,260 字节**；HTML 648,946 字节），结果 v1.1 的三处关键判断被推翻：① 样式引擎从"自定义语义 utility，是否 Tailwind 待判"确定为 **Tailwind v4 + `@theme inline`**；② 令牌规模从"7 个 CSS 变量 / ~23 个语义 utility / 6 个动画"修正为 **21 / 42 / 9**；③ 品牌色 `bg-accent` 从"对应 `#4B3FE3`"修正为 **`#0285FF` 亮蓝**。
>
> **发现路径**（v1.1 原文保留）：`beautiful-ui-vue` 页面标注 "Original by Beautiful UI / Vue 3 recreation" 并外链原站。用户自己的 `console/design/2026-08-30-console-sidebar-redesign.md` §7 早已把它列为实测参考（"beautifului.dev Sidebar Nav（实测）：224px 宽、Inter 14px（字距 -0.01em）、行高 32px / 8px 圆角"）。
>
> **同一性：由推断升为技术证据。** v1.1 记"判定为同一设计谱系属推断"（其 "Original" 外链 `beautiful-ui-five.vercel.app` 抓取失败）。本轮通过**中性色板逐位比对**证实：Vue 复刻站手写的 hex 与 React 原站 oklch 的换算结果**七项全等**（`--page`/`--canvas`/`--surface`/`--ink`/`--ink-2`/`--ink-3`/`--line`），主题机制同为 localStorage + `.dark` class 且**默认暗色**（key 名 `bui-vue-theme` vs `bui-theme`）。详见 §5.0-⑤。

#### 5.1.1 样式引擎判定（spike (e) 结案）

**结论：Tailwind CSS v4，且使用 `@theme inline` 桥接一组外部 CSS 变量。**

四条独立证据（全部取自其 CSS 产物原文）：

| # | 证据 | 原文 |
|---|---|---|
| 1 | v4 专属的 theme 层 | `@layer theme{:host,:root{--font-sans:var(--font-inter),ui-sans-serif,system-ui,sans-serif;--spacing:.25rem;--text-xs:.75rem;--text-xs--line-height:calc(1 / .75);…}}` —— `--spacing`、`--text-*--line-height` 这种成对命名是 **v4 独有**约定 |
| 2 | 67 个 `--tw-*` 内部变量 | 如 `.shadow-hairline{--tw-shadow:var(--shadow-hairline)}` 配合 `box-shadow:var(--tw-inset-shadow),var(--tw-inset-ring-shadow),var(--tw-ring-offset-shadow),var(--tw-ring-shadow),var(--tw-shadow)` —— **手写 CSS 不会产生这套变量** |
| 3 | **`@theme inline` 的决定性特征** | `.bg-page{background-color:var(--page)}`、`.text-ink-2{color:var(--ink-2)}` —— utility **直接引用外部变量**，而非 `var(--color-page)`。普通 `@theme` 会生成 `var(--color-page)`；只有 `inline` 选项会把引用就地展开。theme 层里对应写着 `--color-page:var(--page)`、`--color-ink-2:var(--ink-2)` |
| 4 | 完整 preflight 在产物中 | `@layer base{*,::backdrop,:after,:before{box-sizing:border-box;border:0 solid;margin:0;padding:0}::file-selector-button{…}:host,html{-webkit-text-size-adjust:100%;tab-size:4;line-height:1.5;font-family:var(--default-font-family,…)}}` —— **它没有省略 preflight**，这正是本项目 §7.2 约束 1 必须反着做的地方，也是该约束必要性的实物佐证 |

> **对本项目的直接后果（两条，都是好消息）**：
> 1. **R13 关闭。** v1.1 把"`@theme inline` 里引用既有 CSS 变量是否生效"列为**高风险未验证假设**，唯一依据是 kansho-ui README 的一句间接描述。现在有了**生产站点的编译产物作为直接物证**：`@theme inline { --color-page: var(--page) }` 确实编译成 `.bg-page{background-color:var(--page)}`。§7.2 约束 3 的写法**可行**，spike (a) 从"验证是否可能"降级为"验证在 antd 5.29 + `prefixCls="qwenpaw"` 环境下无冲突"。
> 2. **期 0.5 不可省。** v1.1 留的"若为手写 CSS → 用 Less 实现语义类、整期省去"分支**不存在**。Tailwind v4 是既定成本（2–3 人日）。

#### 5.1.2 令牌体系实测全量（替换 v1.1 的"7 个变量 / ~23 个 utility"）

**语义基色变量 21 个**（theme 层以 `--color-X: var(--X)` 形式桥接；下表 hex 由 oklch 换算，换算脚本与交叉验证见 §16-E2）：

| token | 亮 | 暗 | 语义 | 建议 `--qp-*` |
|---|---|---|---|---|
| `--page` | `#FAFAFB` | `#17181A` | 页面底 | `--qp-surface-base` |
| `--canvas` | `#F1F2F3` | `#1C1D1F` | 画布/次底 | `--qp-surface-canvas` |
| `--surface` | `#FFFFFF` | `#232427` | 卡面 | `--qp-surface-panel` |
| `--inset` | `#F7F8F9` | `#1F2022` | 内嵌底（代码块/引用） | `--qp-surface-inset` |
| `--field` | `#F2F2F3` | `#2B2C2F` | 输入域底 | `--qp-surface-field` |
| `--hover` | `#F4F5F6` | `#2A2B2E` | 一级悬停 | `--qp-state-hover` |
| `--hover-2` | `#E7E9EB` | `#313236` | 二级悬停 | `--qp-state-hover-strong` |
| `--ink` | `#1F2124` | `#F2F3F4` | 主文字 | `--qp-ink-1` |
| `--ink-2` | `#62656B` | `#A5A8AD` | 次文字 | `--qp-ink-2` |
| `--ink-3` | `#9A9DA3` | `#6C6F75` | 辅助/标签 | `--qp-ink-3` |
| `--line` | `#ECEDEF` | `#2E3033` | 边框/分割线 | `--qp-border-base` |
| `--line-strong` | `#E0E2E5` | `#3A3C40` | 强边框 | `--qp-border-strong` |
| **`--accent`** | **`#0285FF`** | **`#3D9AFF`** | **品牌主色 —— 亮蓝，非紫** | ⚠ **必须替换为 `#4B3FE3` / `#6A6FFF`** |
| `--accent-ink` | `#0070DD` | `#7EC0FF` | accent 上的文字/深读 | `--qp-accent-ink` |
| `--accent-tint` | `#E9F3FF` | `#3D9AFF` | accent 浅底 | `--qp-accent-soft` |
| `--green` / `--green-tint` | `#199A4D` / `#E8F5ED` | `#3CBB72` / `#3CBB72` | 成功 | `--qp-state-success` / `-soft` |
| `--orange` / `--orange-tint` | `#EF720D` / `#FDF1E5` | `#F68F3C` / `#F68F3C` | 警告（语义色，**非**品牌橙 `#FF7F16`） | `--qp-state-warning` / `-soft` |
| `--red` / `--red-tint` | `#E3474C` / `#FCECEC` | `#EE5C61` / `#EE5C61` | 失败 | `--qp-state-error` / `-soft` |

**阴影 6 个（明暗各一套定义，可直接照抄的规格）**：

| token | 亮色定义 | 暗色定义 |
|---|---|---|
| `--shadow-hairline` | `0 0 0 1px var(--line)` | 同（跟随 `--line`） |
| `--shadow-btn` | `0 0 0 1px var(--line-strong), var(--shadow-xs)` | `0 0 0 1px oklch(100% 0 0/.1), 0 1px 2px oklch(0% 0 0/.3)` |
| `--shadow-card` | `0 0 0 1px var(--line), var(--shadow-sm)` | `0 0 0 1px oklch(100% 0 0/.11), 0 1px 2px oklch(0% 0 0/.2), 0 2px 6px oklch(0% 0 0/…)` |
| `--shadow-raised` | `0 0 0 1px var(--line), var(--shadow-md)` | `0 0 0 1px oklch(100% 0 0/.13), 0 2px 10px oklch(0% 0 0/.22)` |
| `--shadow-overlay` | `0 0 0 1px var(--line), var(--shadow-lg)` | `0 0 0 1px oklch(100% 0 0/.15), 0 8px 28px oklch(0% 0 0/.34)` |
| `--shadow-inset-field` | `inset 0 1px 2px oklch(0% 0 0/.12)` | `inset 0 1px 2px oklch(0% 0 0/.4)` |

> **设计规律（可直接写进本项目规范）**：亮色阴影 = **1px `var(--line)` 描边环 + 投影**；暗色阴影 = **1px 半透明白描边（透明度 10%→15% 随层级递增）+ 更重投影**。这是一套自洽的"用描边替代阴影表达层级"的暗色策略，比单纯调暗投影有效。层级 hairline < btn < card < raised < overlay 共**五级**，比 §8 的 `--qp-shadow-1..4` 多一级，建议保留 hairline 为 0 级。

**圆角 4 个（v1.1 记"三级"，实为四级，且值与 v1.1 的映射假设不符）**：

| token | 实测值 | v1.1 的映射假设 | **纠正** |
|---|---|---|---|
| `--radius-chip` | **6px** | 对应 pill | ❌ 是 **6px**，不是 pill |
| `--radius-control` | **8px** | 对应裁定的 6px | ❌ 是 **8px**；本项目裁定的 6px 控件圆角**与它不一致** |
| `--radius-card` | **10px** | 对应裁定的 10px | ✅ 一致 |
| `--radius-window` | **14px** | 未记录 | **v1.1 漏记的第四级**（弹窗/大容器） |

> **这是一处必须拍板的冲突（并入 §12-P5）**：§8 裁定"控件 6px / 卡片 10px"取自 `console/prototype/design-spec.md`，而 beautifului.dev 是"chip 6 / control 8 / card 10 / window 14"。若以它为视觉主源，控件圆角应改为 **8px**，否则移植组件会逐个被覆盖回 6px，白付工时。**建议改裁定为 8px**，理由：① chip 6px 已承担"最小圆角"角色，control 与 chip 同值会失去层级；② `console/design/` 侧边栏规格用的是 8px 圆角，改 8px 反而让两套 token 收敛。

**动画 9 个（v1.1 记 6 个）**：`pixel-on` `shimmer-text` `fade-in` `fade-up` `pop-in` `spin`（以上 6 个 v1.1 已记）+ **`caret-blink`（输入光标）· `eq-bounce`（音频均衡）· `records-pulse`（记录脉冲）**

**语义 utility 实测 42 个（v1.1 记 ~23）**：

- `bg-`（20）：`page` `canvas` `surface` `inset` `field` `hover` `hover-2` `ink` `ink-2` `ink-3` `line` `line-strong` `accent` `accent-tint` `green` `green-tint` `orange` `orange-tint` `red` `red-tint`
- `text-`（10）：`ink` `ink-2` `ink-3` `accent` `accent-ink` `green` `orange` `red` `canvas` `surface`
- `border-`（3）：`line` `line-strong` `accent`
- `rounded-`（4）：`chip` `control` `card` `window`
- `shadow-`（5）：`hairline` `btn` `card` `raised` `overlay`

> v1.1 漏掉的 19 个中，**`bg-ink*` / `text-canvas` / `text-surface`（反白文字）与 `border-line-strong` / `shadow-raised`** 是实际会用到的，不是冗余。

**Tailwind 主题层的其余刻度（v4 按需生成，故这就是该站实际用到的全集）**：

- 字号**仅 3 级**：`--text-xs .75rem`(12px) / `--text-sm .875rem`(14px) / `--text-2xl 1.5rem`(24px)，各带 `--line-height` 配对 → **印证其"紧凑"风格，也说明它没有本项目需要的七级字号**（§8 裁定的七级仍须取自 `console/prototype/design-spec.md`）
- 间距基准 **`--spacing: .25rem`（4px）→ 与 §8 裁定的 4px 刻度完全一致**，这是最强的一处契合
- 容器 `--container-md 28rem` / `-3xl 48rem` / `-6xl 72rem`；字重 normal/medium/semibold/bold；行高 tight/snug/normal/relaxed；另含 Tailwind 默认圆角 `sm .25rem` / `md .375rem` / `xl .75rem`
- 缓动 `--ease-out cubic-bezier(0,0,.2,1)` / `--ease-in-out cubic-bezier(.4,0,.2,1)`，另加三条自定义强缓动 `--ease-out-strong cubic-bezier(.23,1,.32,1)` / `--ease-in-out-strong cubic-bezier(.77,0,.175,1)` / `--ease-link cubic-bezier(.16,1,.3,1)`
- 默认过渡 `--default-transition-duration:.15s` → 与 §8 裁定的 `0.12s/0.18s ease` 同量级

**色彩空间：OKLCH。** 全部色值以 `oklch(L% C H)` 书写。对本项目的含义：

- Windows WebView2（本机 10.0.26200）基于 Chromium，**oklch 自 Chromium 111 起支持**，Tauri 下可用
- 但 §8 裁定与 antd `ConfigProvider.token` 都用 hex。**建议令牌层对外暴露 hex，内部如需派生再用 oklch**，避免 antd 5 的 cssinjs 色彩算法（`@ant-design/colors` 的 generate）不吃 oklch 而失败 —— **这是一条新增的未核实风险，记为 R14**

**中性色带蓝调，与本项目主色同族（v1.2 新增的关键正面结论）**：

| 色 | OKLCH | hue |
|---|---|---|
| beautifului.dev `--ink`（亮） | `oklch(24.7% .006 258.4)` | **258** |
| beautifului.dev 中性色区间 | — | **258–271** |
| beautifului.dev `--accent` | `oklch(62.6% .205 254.9)` | **254.9** |
| 本项目品牌 `#4B3FE3` | `oklch(49.6% .236 276.7)` | **276.7** |
| 本项目运行态 `#624AFF` | `oklch(55.3% .253 280.2)` | **280.2** |
| Vue 复刻站 `--accent #2F6FEC` | `oklch(57.3% .200 261.9)` | **261.9** |

→ **把 accent 从 254.9° 换成 276.7° 是 21.8° 的同向偏移（蓝 → 蓝紫），而它的中性色本就落在 258–271 的蓝调区间，因此替换后仍然协调。** 这是"借它的中性体系、换掉它的品牌色"这条路线**在色彩学上成立**的量化依据，也是 v1.1 未能给出的。

#### 5.1.3 D1–D16 打分（v1.2 修订）

| 维度 | 实测结论 |
|---|---|
| **定位** | "Beautiful UI — Crafted primitives for AI-native interfaces"（v1.1 原文保留） |
| **D1 授权** | **MIT**（footer "MIT License" 链接 + `/license` 路由）。**仍无 GitHub 仓库链接** → 无法用 GitHub SPDX 交叉验证，授权依据只有站点自述（**这是它与另五个 MIT 库的关键差别：那五个有 GitHub SPDX 背书**） |
| **D2 免费/付费** | 无价格、无付费层、无购买入口；仅一个 design-studio 预约（Cal booking）。判定免费 |
| **D3 框架/版本** | **React**（页面含 `"use client"` 与 Next.js flight data `self.__next_f`，站点本身是 Next.js 应用）。**未声明 React / Next.js / Tailwind 版本要求** —— v1.2 补充：其产物已确认为 **Tailwind v4**，故虽未声明，实际依赖 v4 语法。仍是八者中**唯一不设 React 版本门槛**的候选（BoardUI 与 beUI 均要求 React 19；v1.1 对 BoardUI"未声明版本"的判断已推翻） |
| **D4 样式体系** | **Tailwind CSS v4 + `@theme inline`**（结案，见 §5.1.1）。21 语义基色 + 6 阴影 + 4 圆角 + 9 动画 + 42 语义 utility，全部经 theme 层桥接。**含完整 preflight**（本项目须省略） |
| **D5 主题化/令牌化** | **吃 CSS 变量，且 `@theme inline` 桥接已被生产验证** → 与 §7.2 约束 3 的写法**同构，可直接照搬**。明暗双主题（`.dark` class，产物中 **52 处 `.dark:` 变体**；`[data-theme` 仅 2 处 → **主用 class 而非属性**，本项目用 `<html data-theme>`，须按 §7.2 约束 4 以 `@custom-variant` 改写）。**仍缺两项**：① 只给静态值，无单主色派生 hover/active/soft 整条链；② 无运行时 accent 切换（只有明暗，单色板）。**但 ① 的解法已由 Vue 端口给出**：`color-mix(in srgb, var(--accent) 12%, transparent)`（MIT，见 §5.0-⑤） |
| **D6 AI 组件覆盖** | **21 件**（v1.1 清单保留：Loading State / Thinking / Streaming Text / Approval Card / Tool Chips / Task Rows / Chat / Prompt Bar / Recommendation Card / Context Cards / Insight Cards / Fine-tune Card / Selection Actions / Agent Screen / Diff Table / Records Table / Filter Table / Sidebar Nav / Search / Code Block / Flowchart）。**仍缺 plan panel / budget meter / checkpoint / multi-agent handoff / 语音线** |
| **D7 虚拟化** | **未声明** → 仍须自建 `react-window` |
| **D8 流式** | `Streaming Text`：props `variant` `content` `sources` `followUps` `labels` `loop` `fill` `onDone` `onFollowUp`；配 `shimmer-text` 动画。**v1.2 补充**：产物中的 `caret-blink` keyframe 说明它还有**光标闪烁**实现，可直接用于打字机态 |
| **D9 采用形态** | **纯 copy-paste，无 npm 包、无安装命令、无 registry、无仓库** → **只能逐页从站点复制**。v1.2 补充：其 CSS 产物是**单一 bundle**（91KB），意味着**令牌层可一次性提取**，不必逐组件扒样式 —— 这**显著降低期 0.6 的上限估算** |
| **D10 自实现难易度** | **八者中最低，且 v1.2 进一步下调**。理由：① 唯一给出 props 签名的候选（6 件，见 §9.1）；② 令牌体系已完整落盘（本节 §5.1.2 的 21+6+4+9+42 全量清单）；③ `@theme inline` 桥接写法已被证实，移植时 class 名可**原样保留**；④ `--spacing:.25rem` = 4px 与本项目裁定一致，间距无需换算。**剩余成本集中在字体归一（已有低成本退路，见 D12）与圆角裁定冲突（见上）** |
| **D11 活跃度** | **八者中最弱，零漂移**：无仓库、无 star、无版本号、无维护者、无 issue 通道，仅 footer "© 2026 Beautiful UI"。→ R11 维持中高 |
| **D12 桌面端约束** | Next.js 应用 → 移植须剔除 `"use client"`（G3）。**字体（v1.2 精确化）**：产物为 `--font-sans:var(--font-inter),ui-sans-serif,system-ui,sans-serif`、`--font-mono:var(--font-mono-face),ui-monospace,"SF Mono",monospace` → **Inter 只是首选，fallback 已是系统栈**。**这给了 R5 一条低成本退路：不引 Inter，只把 `--font-inter` 定义为空（或直接指向系统栈），其余 fallback 原样生效**，无需逐组件覆盖 `font-family`。等宽侧 `"SF Mono"` 已在 fallback 中，与 §8 裁定的系统栈等宽回退基本重合 |
| **D13 无障碍/i18n** | 未声明 WCAG 等级；ink 三级 + line 两级 + surface 五级的分层利于对比度管理；**产物中未见 `prefers-reduced-motion` 查询**（v1.2 实测），9 个动画需本项目自行加降级 |
| **D14 渐进迁移** | **优**：无运行时、无 Provider、props 驱动、Tailwind 可限域 → 可逐件移植，与 antd 共存 |
| **D15 风格** | 紧凑；**四级圆角 6/8/10/14px**（v1.1 记"三级 + pill"有误）；中性 ink/line/surface 令牌带**蓝调**（hue 258–271）；**accent 为亮蓝 `#0285FF`**（v1.1 隐含为紫，有误）；等宽 tabular 数字；**默认暗色**；微交互重（shimmer / 错峰入场 / 可展开 trace / 滚动计数 / caret-blink / records-pulse）。演示数据集为冰淇淋/gelato 主题（footer "Ice Cream Harness"，另有 `/harness` 路由） |
| **D16 可否摘单件** | **可，且最彻底**：独立原语、无 runtime、无 Provider，props 签名已文档化 |

**一句话判定（v1.2 修订）**：**可摘件性、令牌完整度、与本项目 4px 刻度的契合度均为八者最佳；维护信号仍为八者最差；品牌色与控件圆角两项与本项目既定裁定冲突，必须替换而非照搬。** 它适合作"**中性体系 + 令牌架构 + 组件规格**"的主源，**不适合作品牌色来源**。

---

## 6. 关键判断

### 6.1 assistant-ui：v1.1 判它"不可摘件"，**v1.2 推翻**——它是唯一成熟且可按件取用的候选

它是八者中唯一真正成熟的（**★12,333**、fork 1,207、2,254 releases、2023-11-22 起持续演进），也是唯一提供**完整运行时**的：`AssistantRuntimeProvider` + `LocalRuntime` / `ExternalStoreRuntime` / `ThreadRuntime` / `ThreadListRuntime` / `MessageRuntime` / `ComposerRuntime` 等类，本轮另命中 `useAgUiRuntime` / `useEveAgentRuntime` / `useLocalRuntime` / `useOpenCodeRuntime` 与新 API `defineToolkit` / `Tools` / `AuiConfig`，文档提及 "AI SDK v7 runtime"。

> **未复核项**：v1.1 提到的 `useChatRuntime` / `useLangGraphRuntime` / `useDataStreamRuntime`（`@assistant-ui/react-data-stream`）**本轮在 llms.txt 中未出现**。不代表已移除，仅未取得证据。若将来考虑接它的运行时，这三个 hook 的存在性须先核实。

**v1.1 的否决理由不成立。** v1.1 §6.1 第 1 条写的是"Elements **'has no standalone form'**——它们绑定 assistant-ui runtime，无法只取 Approval Card 而不要它的状态层"，并据此在 §7.3 否决它、在 §5 打了 D16=不可 / D14=差。本轮抓取官方 `/elements/approval-card` 的 markdown 原文，得到的是相反的话：

> "An approval card explains a consequential action before it happens… **With a runtime** the decision flows through the tool call's own approval gate; **standalone you hold the state and answer the callbacks yourself**."
>
> "**Standalone (no runtime):** Standalone, **the element is a controlled display: you own `state` and decide what each button does**."

该页把每个用法都拆成 **"With a runtime:"** 与 **"Standalone (no runtime):"** 两节，同一页出现 3 次。且示例 import 路径是 `@/components/assistant-ui/elements/approval-card` —— 元素由 CLI **拷入你的项目、归你所有**，不是只能运行时引用的黑盒。

**这恰好解掉了 v1.1 担心的那个矛盾。** v1.1 的论证是"采用它 = 把 §3-C4 确认为宿主已自建的传输层/会话层再交给第二个 vendor，与摆脱 vendor 锁定的动机矛盾"。而 standalone 模式的语义正是**只用它的受控展示组件、不接它的 runtime** —— 宿主的 SSE 传输层、`sessionApi` 的 7 成员契约、审批流全部原样保留，只把 `state` 与回调喂给元素。**动机与手段不再冲突。**

**v1.2 对它的定位：三层用法，从"只当词典"升级为"词典 + 按件取源码"。**

| 层 | 用法 | 依据 |
|---|---|---|
| ① **命名与状态划分词典**（v1.1 已定，保留） | **127 个元素**的命名与状态细分直接写进本项目规范：`tool-call` / `tool-error` / `tool-fallback` / `tool-group` / `tool-timeline` **五级细分**、`reasoning` 与 `reasoning-effort` **分离**、`cost-meter` / `quota-banner` / `context-breakdown` **三件套**、`guardrail-notice`、`elicitation-form`、`stopped-run`、`trace-waterfall`。**正好补齐 `docs/agent-ui-design-references.md` §5.2 那 12 项 checklist 的命名空缺** | `/llms.txt` 全量清单（§16-E4） |
| ② **按件摘取 standalone 源码**（v1.2 新增） | 专补 beautifului.dev（21 件）与 beUI 免费层（17 件）**都没有**的元素：`checkpoint-history`、`trace-waterfall`、`subagent-list`、`agent-handoff`、`cost-meter`、`quota-banner`、`context-breakdown`、`guardrail-notice`、`elicitation-form`、`stopped-run`、`mcp-config` / `mcp-server-panel`、`computer-use`、`generative-ui`、`question-flow`、`activity-graph`、`heat-graph`、`command-palette`。**这正是 §9 映射表里标"缺"的六项的主要补给来源** | 官方 standalone 分节 + MIT + CLI 拷入式分发 |
| ③ **不引入其 runtime 层** | 不装 `@assistant-ui/react` 作运行时依赖、不立 `AssistantRuntimeProvider`。理由：宿主传输层/会话层已自建且质量可控（§3-C4），再引一层 runtime 等于换一个 vendor 锁 | §3-C4 |

**它仍然要走的通道**：`.aui.tsx` 组件用 Tailwind class + shadcn 主题 + Base UI（默认）或 Radix flavor，与 antd cssinjs 无交集 → 摘取的源码同样落在 `console/src/components/ai/`，同样受 §7.2 六条约束管辖，**不构成新的样式引擎问题**。

> **⚠ 必须验证、不可假定的一点（新增 spike (f)）**：本轮**只核实了 `approval-card` 一个元素**有 standalone 分节。127 个元素中有多少比例提供 standalone 用法**未知**。若大部分元素只有 "With a runtime" 路径，则用法 ② 的可行面会大幅收窄，assistant-ui 退回"仅词典"。**开工前须抽查 §9 映射表里实际要用的那 16 个元素**（`checkpoint-history` / `trace-waterfall` / `subagent-list` / `agent-handoff` / `cost-meter` / `quota-banner` / `context-breakdown` / `guardrail-notice` / `elicitation-form` / `stopped-run` / `mcp-config` / `computer-use` / `generative-ui` / `question-flow` / `reasoning` / `tool-group`）是否都有 standalone 分节。抽查方式：`curl -H "Accept: text/markdown" https://www.assistant-ui.com/elements/<slug>` 后 grep `Standalone (no runtime)`。**这条不结案，用法 ② 不得写入实施计划。**

### 6.2 可摘件的五个源码库中，各自的强项与代价

按"QwenPaw 现有实现 ↔ 候选组件"直接对撞（详见 §9 映射表与 §9.1 props 对照）：

- **beUI 的 AI Agents 17 件**几乎逐一对上现有痛点：`Approval Card` ↔ `components/ApprovalCard`（178 处硬编码）、`Tool Result` ↔ `ToolCards/*`、`Streaming Response` ↔ `ResponseReasoning`、`Message Scroller` ↔ 缺失的虚拟化、`Citations` ↔ **项目当前完全没有的能力**、`File Diff` ↔ `EditFileCard`、`AI Sidebar` ↔ `SidebarSessionList`。技术栈 `Motion` 与项目已装的 `motion@^12.42.2` 同族。
  **免费归属：v1.1 标注的"这是推断而非官网明示"可以撤销。** 本轮在官网 FAQ 拿到明示原文：**"Do I need Pro to use the free components? No … The public library works independently of Pro"**、**"beUI Pro has a separate paid license"**、**"MIT licensed for personal and commercial projects"**。分区计数实测 **AI Agents 17（`View all (17)`）/ Components 44（v1.1 记 42，+2）/ Blocks 23（`View all (23)`）**，首页总标 **"127 components · Tailwind 4 + React 19"**（口径更宽，含 Charts / OpenUI）。→ **17 件 AI Agents 属免费 MIT 层已由官网明示确认**，采购前仍建议用 `npx shadcn@latest add` 实拉一次做最终校验。
- **beUI 的代价**：明确 "built for **React 19**, Tailwind CSS 4, and Motion"，未声明 React 18 可用。项目是 React 18 → 需先验证 React 18→19 升级，或把源码降级移植（组件主要是 Motion + Tailwind，React 19 专属 API 如 `use()`/Actions 大概不是承重结构，但必须逐个核）。
- **BoardUI（v1.2 大幅修正，v1.1 三处失实）**：
  - **〔推翻〕免费层不含 AI 组件。** 官方 `/docs` 原文划界：**"Free — base components (Button, Input, Checkbox, Badge, Avatar, etc.)"** / **"Pro — composed blocks, page templates, complex patterns (**data tables**, command menus, charts, dashboards). One-time license fee."** → v1.1 记的 "Data Table(TanStack) 免费" 作废；v1.1 §7.1 推荐的"BoardUI 免费层（App Shell / DataTable）"**两项均失效**——DataTable 属 Pro，而 `app-shell` / `agent-log` / `theme-toggle` 三个 slug 在本轮解析出的 **76 个 `/components/*` 链接中已不存在**（免费侧现存的是 `agent-thinking` / `sidebar` / `notification-center` / `settings-modal` / `auth-card` / `stat-cards` / `composer-loader` 等）。
  - **〔推翻〕"400+ 语义 token" 未能复现。** 本轮在 `/docs`、`/docs/installation`、首页三处 grep `tokens` 均 **NOT FOUND**。可确认的只有 **"Tailwind CSS v4 (CSS-first config via `@theme`)"** ——这反而是 §7.2 约束 3 桥接可行性的**第二个独立佐证**（第一个是 beautifului.dev 的编译产物，第三个是 kansho-ui README），**R13 因此有三重证据**。
  - **〔推翻〕G3 Next.js 假设对它不成立。** 官方把 Next.js 16 明确限定为 **"for the showcase site"**，且 `/docs/installation` 提供 **Next.js / Vite / React Router / Astro** 四套并列指南（含 "Vite / other" 分支代码）。**BoardUI 官方支持 Vite**，与本项目构建器同源——这是八者中除 beautifului.dev 外唯一明确支持 Vite 的。
  - **〔推翻〕它要求 React 19。** `/docs` 的 Tech stack 第一条即 **React 19**（另含 TypeScript、React Aria Components）。v1.1 §6.4-G2 与 §12-P2 都写着"BoardUI 未声明 React 版本要求"，并据此把它列为"本期不动 React"的退路之一 → **该退路作废，P2 选项 (c) 只剩 beautifului.dev 一条腿**。
  - **〔保留 + 补强〕无障碍基线仍优于其他家**，但需加限定：原文是 "React Aria Components — accessibility primitives, **added per-component as needed**"（**非全量继承**），且 `/docs/installation` 载明 **"React Aria's collection components (Column/Row/Cell) can't …"** → 其表格类组件有已知组合限制。
  - **〔新增〕维护风险画像更清晰**：★527→**★534**、fork 56→**57**、44 commits、2026-09-01 建、不接受 PR；作者查明为 **"A product by mertcan"**（X `@sitenley`）→ **确认单人项目**。另官方自述 **"designed in Figma … translated directly from a master Figma file via the Figma MCP server, so design and code stay in lockstep"** → 它是 **Figma 单一真源自动转码**的产物，这解释了令牌完整度，也意味着**手改源码会与上游 Figma 脱钩**，后续同步成本高。
  - **v1.2 定位调整**：从"免费层补 App Shell / DataTable"**降为"仅取基础控件与 `agent-thinking` 的视觉参考"**。它在推荐方案里的权重显著下降。
- **beautifului.dev（React 原版，MIT）** 是**评分最高的可摘件源**（完整打分见 §5.1）：21 件、密度紧凑、**默认暗色**、props 已文档化。它的语义 token 体系与 §8 裁定的 `--qp-*` 分类**高度同构**：
  - **v1.2 纠正：v1.1 这里列的"CSS 变量（7）/ 语义 utility（~23）/ 动画名（6）"全部严重低估。** 本轮直接下载其 CSS 编译产物（91,260 字节）后实测为 **21 个语义基色变量 / 42 个语义 utility / 6 个阴影 token / 4 级圆角 / 9 个动画**，全量清单与明暗双值见 **§5.1.2**，不再在此重复。
  - **v1.1 漏掉的关键项**：`--inset` `--field` `--hover` `--hover-2` `--line-strong` `--accent-ink` `--accent-tint` `--green-tint` `--orange-tint` `--red-tint` `--radius-window` `--shadow-raised` `--shadow-inset-field`，以及 `bg-ink*` / `text-canvas` / `text-surface` 这类反白文字 utility。
  - **v1.1 的一处事实错误**：它把 `bg-accent` 映射为"品牌主色（`#4B3FE3`）"。实测 `--accent` = **`#0285FF` 亮蓝**（暗 `#3D9AFF`），`oklch(62.6% .205 254.9)`；本项目 `#4B3FE3` = `oklch(49.6% .236 276.7)`。**色相差 21.8°，必须替换而非照搬。** 好消息是它的中性色 hue 落在 258–271 的蓝调区间，替换后仍协调（量化依据见 §5.1.2 末表）。
  - **v1.2 新增的正面事实**：其 `--spacing: .25rem` = **4px，与 §8 裁定的 4px 刻度完全一致**；字体 `--font-sans:var(--font-inter),ui-sans-serif,system-ui,sans-serif` 的 **fallback 本就是系统栈** → R5 有低成本退路（把 `--font-inter` 指向系统栈即可，无需逐组件覆盖）。

  其 `Tool Chips`（含 diff 预览与 +/− 行数）、`Task Rows`（running/failed/completed + 进度）、`Recommendation Card`（三档置信度）、`Context Cards`（检索块 + 来源）都是现成可对照的规格；用户自己的 `console/design/2026-08-30-console-sidebar-redesign.md` §7 早已把它列为实测参考（"Sidebar Nav（实测）：224px 宽、Inter 14px（字距 -0.01em）、行高 32px / 8px 圆角"）。
  **必须同时披露的代价（v1.0 漏记）**：它**没有 GitHub 仓库、没有 npm 包、没有 registry、没有 star/版本号/维护者信息**，授权只体现在 footer 的 "MIT License" 链接与 `/license` 路由；组件是 "copy-paste ready"，**只能逐页从站点复制**。这意味着无法追提交历史、无法提 issue、上游改版无感知——已记入 R11。
- **⑤ beautiful-ui-vue：仍出局，但出局理由从两条减为一条（v1.2 修正）**：
  - **〔推翻〕"授权未声明" 不成立。** 源仓库 **`tycoding/beautiful-ui-vue`** 存在，GitHub SPDX = **`"spdxId":"MIT"`**，★**12**、fork 0。v1.1 只抓了 GitHub Pages 站点（该站确实不暴露授权），未找到仓库。**故否决理由只剩"Vue 3 专用"**（本项目 0 个 `.vue` 文件），这条依然成立——它不能作为组件源码来源。
  - **〔推翻〕"Tailwind 风格 utility" 完全错误。** 实测其 CSS bundle（`assets/index-CUCUjkO1.css`，**123,008 字节**）：**`--tw-*` 变量 0 个、无 `@layer`、无任何 `.bg-page`/`.text-ink` 语义类**。真实形态是 **Vue SFC `<style scoped>` 经 Lightning CSS 编译**（keyframes 带哈希后缀 `fade-in-b2c3b00b`、`pop-in-21255d97`），**25 个自定义属性**，圆角全是字面量（0–26px，无 radius token）。
  - **〔补强〕同一性由推断升为技术证据。** 其中性色板与 React 原站**逐位相同**（`--page`/`--canvas`/`--surface`/`--ink`/`--ink-2`/`--ink-3`/`--line` 七项全等，React 站以 oklch 书写、换算后吻合）；主题机制同为 localStorage + `.dark` class、**默认暗色**（key `bui-vue-theme` vs `bui-theme`）。**但彩色系被重调过**：Vue `--accent #2F6FEC` vs React `#0285FF`。
  - **〔新增，且补上了 v1.1 指出的缺口〕** Vue 端口**独有 `--purple: #7C3AED / #A78BFA`**，并使用 **`color-mix(in srgb, var(--accent) 12%, transparent)`** 做 tint 派生。v1.1 §8.1 判定 beautifului.dev "只给静态值、无派生链"——**这条 MIT 实现正好填补**，可直接用于 §8 要求的"单锚点派生 hover/active/soft"。
  - **〔新增〕它还是 spike (a) 失败时的退路参照**：若 §7.2 的 Tailwind 限域方案验证不通过，Vue 站证明了"用普通 CSS 表达同一套 token"可行，其 token 值与 `color-mix` 技法可取（SFC scoped 结构不可直接搬）。
  - 它的 **Agent 直取通道**（`agent/SKILL.md` + `component-registry.json` + `components/{slug}.vue.txt`）仍值得抄——**给 QwenPaw 自己的组件库也做一个 SKILL.md + registry.json，让编码 Agent 能直取源码**，这与 assistant-ui 的 `llms.txt`、beUI 的 Agent Skill、BoardUI 的 MCP server 是同一个趋势（见 §12-P4）。

### 6.3 Agents Kit 与 kansho-ui 只能当索引/分类法

- **Agents Kit**：无仓库链接、无 star、无维护者、无集合级授权，版本标签 v0.3/v0.1（**本轮零漂移**，113 families 亦一致）。它的价值是**一张生态地图**。
  - **〔漂移〕来源清单已变**：当前 Collection 导航为 **Beautiful UI / beUI / AI Elements / Prompt Kit / BoardUI / Voice Agents / Blocks.so / Effects**（8 个）。v1.1 记的是 Beautiful UI / Vercel AI Elements / LiveKit / ElevenLabs / BoardUI / Prompt Kit / Blocks.so / Libraries.dev → **`beUI` 与 `Effects` 新增，`Libraries.dev` 消失，LiveKit/ElevenLabs 改以 `Voice Agents` 集合呈现**。
  - **〔部分推翻〕"逐条标注授权"不成立**：它逐条标注的是**来源**，授权标记不齐。实测原文格式 `组件名 — 来源 · 授权`，**只有 Beautiful UI 稳定标 MIT**（`Loading State — Beautiful UI · MIT`、`Tool Chips — Beautiful UI · MIT`、`Task Rows — Beautiful UI · MIT / beUI`），另有 `Thinking Orbs — thinking-orbs (MIT), adapted`、`Context usage — Vercel AI Elements (Apache-2.0), adapted`；而 **`beUI` 与 `Prompt Kit` 的条目多不带授权标记**（如 `Approval Card — Beautiful UI · MIT / beUI · Questions / beUI · Review`）→ **R6 的"逐件核授权"必要性上升**。
  - **〔补强〕生态位结论**：多数组件标注为 **`Beautiful UI · MIT`** → **独立佐证 beautifului.dev 是这一生态的上游源头**。v1.1 把它列为视觉主源的判断，在生态位上得到第三方支持。
  - **语音线**（Voice session / visualizers / controls / transcript / playback / selection / status / foundations）仍是所有候选中最全的。项目有 `WhisperSpeechButton` 与后端 `voice/channel.py`，若要做实时语音 UI，这条线值得单独追（见 §12-P6）。
- **kansho-ui**：MIT 且**分组法最贴 Agent 语义**（Permissions and trust 下有 scope maps / scope escalation / **audit log**；Memory and context 下有 provenance / fact cards），这正是 `docs/agent-ui-design-references.md` 强调的"信任层"。但 **★3 / 4 commits / 2026-08-12 建 / solo-maintained / "no promise of a fast turnaround" / Bun only("Do not use npm") / React 19 + Next.js 16 硬要求** → **不可作为依赖或源码来源**，只能作为**分类法与组件命名参考**（MIT 允许）。

### 6.4 五条硬门槛（选型的真正约束）【v1.2 修订：G1 结案 · G2 收紧 · G3 缩范围 · G4 修正 · 新增 G5】

> v1.1 本节标题写"三条"而表内实为四行（G1–G4），是遗留的标题/内容不一致，本轮一并修正。

| 门槛 | 事实（v1.2 实测） | 影响 |
|---|---|---|
| **G1 Tailwind**<br>**〔已结案〕** | **八个候选全部 Tailwind 驱动，无一例外。** 清单内 7/7（BoardUI/beUI/kansho 明确要求 v4；assistant-ui 走 shadcn 主题；Agents Kit 用 Tailwind 风格 utility）。**v1.2 结案**：第 8 个候选 `beautifului.dev` **也是 Tailwind v4**——其 CSS 产物含 `@layer theme{:host,:root{--spacing:.25rem;…}}`、67 个 `--tw-*` 变量、完整 preflight，且 `.bg-page{background-color:var(--page)}` 是 `@theme inline` 的编译特征（四条证据见 §5.1.1）。**零个与 antd/cssinjs 兼容** | 用户"Tailwind 默认不引入、必要时破例"的例外**必须触发，且无退路**——v1.1 留的"若 beautifului.dev 为手写 CSS 则整期省去 Tailwind"这条**最优分支不存在**，期 0.5（2–3 人日）是既定成本。<br>**但附带一个大利好**：该产物同时**证实了 `@theme inline` 桥接外部 CSS 变量可行**，§7.2 约束 3 与 R13 由"高风险未验证假设"变为"有生产物证"。**G1 的净效应从"纯风险"变为"风险已定价、收益已验证"** |
| **G2 React 19**<br>**〔大幅收紧〕** | **要求 React 19 的：beUI**（"React 19, Tailwind CSS 4, and Motion"）、**kansho-ui**（React 19 + Next.js 16）、**BoardUI**（`/docs` Tech stack 第一条即 React 19 —— **v1.1 记为"未声明"，已推翻**）。<br>**不设版本门槛的只剩两个：`beautifului.dev`**（页面完全未提 React/Next/Tailwind 版本，但产物确认依赖 Tailwind v4 语法）**与 `assistant-ui`**（未在本轮抓取内容中见到版本要求；**未复核**）。项目是 **React 18** | **v1.1 的 P2 选项 (c)"主源改用 beautifului.dev + BoardUI，两家均无版本门槛"已断一条腿**——BoardUI 出局。现实选项收窄为：<br>**(c′) 推荐**：主源用 beautifului.dev（无门槛）+ assistant-ui 按件摘取（门槛未复核，需 spike 验），**本期不动 React**；beUI 的 17 件 AI 专项件**降级为"仅视觉规格参考"或延后**，不作源码来源<br>**(b)** 降级移植 beUI 源码到 React 18（逐个核 `use()`/Actions/`useOptimistic`/ref-as-prop）<br>**(a)** 本期升 React 19（须先确认 antd 5.29 与 `@agentscope-ai/design@1.0.29` 对 React 19 的兼容性，**未知**）<br>详见 §12-P2 |
| **G3 Next.js 假设**<br>**〔范围缩小〕** | **仍在 G3 内的**：kansho-ui（Next.js 16 App Router）、assistant-ui（示例含 `"use client"`）、**beautifului.dev**（站点本身即 Next.js 应用，页面含 `"use client"` 与 flight data `self.__next_f`）。<br>**〔移出 G3〕BoardUI**：官方把 Next.js 16 明确限定为 **"for the showcase site"**，且 `/docs/installation` 提供 **Next.js / Vite / React Router / Astro** 四套并列指南（含 "Vite / other" 分支代码）→ **它官方支持 Vite**。v1.1 记的 "into any Next.js project" + `app/api/chat/route.ts` 不再是它的约束。<br>项目是 **Vite + Tauri，无 Next.js** | copy-paste 模式下源码可用，但 **`"use client"` 指令、route handler、server component 全部需剔除**；Tauri 下无服务端，所有 API 走 `api/request.ts` 的 fetch。§9 每行引用处均须标注此动作。<br>**v1.2 减负**：BoardUI 若被取用，无需做 Next.js 假设剔除 |
| **G4 授权与付费墙**<br>**〔修正〕** | beUI Pro **$179 lifetime / $129 yearly**（本轮零漂移，闭源私有 registry）；BoardUI Pro 价格未公开、且官方明确 **data tables / command menus / charts / dashboards 全属 Pro**（**v1.1 记的"Data Table 免费"已推翻**）；**beautiful-ui-vue 授权已由 GitHub 仓库 SPDX 核实为 MIT**（v1.1 记"未声明"，已推翻），**但它仍是 Vue 3 专用**。<br>**授权背书强度分档（v1.2 新增）**：assistant-ui / BoardUI / beUI / kansho-ui / beautiful-ui-vue **五个有 GitHub SPDX=MIT 背书**；**beautifului.dev 只有站点自述 MIT，无仓库可交叉验证**；Agents Kit **无集合级授权且逐件授权标记不齐** | **付费项一律不进代码**，只作视觉参考（用户已明示 beUI Pro 用法）。<br>**beautiful-ui-vue 的"不可抄代码"理由从"授权未声明"改为"Vue 3 专用"**——但其 **token 值与 `color-mix` 派生技法（MIT）可取**。<br>**beautifului.dev 作为推荐主源却是授权背书最弱的一个**（无仓库、无 SPDX 交叉验证）→ **R6 与 R11 的核心风险点，必须在期 0.6 落 `LICENSES.md` 来源快照台账**，把站点 `/license` 页原文与抓取日期存证 |
| **G5 色彩空间**<br>**〔v1.2 新增〕** | beautifului.dev **全部色值以 `oklch(L% C H)` 书写**（21 个语义变量 × 明暗两套）。本项目的 §8 裁定与 antd `ConfigProvider.token` 都用 **hex**。Vue 复刻站则用 hex 书写同一套色值 | 两条路：<br>**① 令牌层落地为 hex**（把 §5.1.2 换算表直接写进 `--qp-*`）——最稳，且换算已由本轮完成并交叉验证<br>**② 保留 oklch 以便派生**——Windows WebView2（本机 10.0.26200）基于 Chromium，oklch 自 **Chromium 111** 起支持，故渲染无虞；**但 antd 5 的 cssinjs 色彩算法（`@ant-design/colors` 的 generate）是否吃 oklch 未核实** → 记为 **R14**<br>**建议走 ①**：对外 hex、需要派生时局部用 `color-mix()`（Vue 站已示范，MIT） |

---

## 7. 推荐方案

### 7.1 目标栈（Stack 1 · 推荐）【v1.2 修订】

```
保留  antd 5.29.3 + @agentscope-ai/design（业务页：表单/表格/弹窗/抽屉）
保留  @agentscope-ai/icons（换 lucide-react 属 §10.3 antd 6 期，本期不做）
退出  @agentscope-ai/chat        ← 本次重构核心
新增  Tailwind v4（严格限域：仅 console/src/components/ai/，省略 preflight 导入）
      ← v1.2：spike (e) 已结案，八个候选全是 Tailwind，此项由"取决于 spike"变为确定
新增  console/src/components/ai/ ← copy-paste 源码，三个来源：
        主源  beautifului.dev（视觉 + 令牌架构 + 21 件组件；MIT，但无仓库背书 → LICENSES.md 存证）
        补充  assistant-ui Elements（按件摘 standalone 源码，专补主源缺的 16 个元素；MIT + ★12,333）
              ← v1.2 新增：v1.1 判它"不可摘件"已被官方文档推翻，但受 spike (f) 约束
        参考  beUI 免费层 17 件 AI 专项件（React 19 门槛 → 本期只取视觉规格，不取源码）
              BoardUI 免费层（仅基础控件视觉参考；v1.2 降级：DataTable 属 Pro、App Shell slug 已不存在）
保留  宿主自建：SSE 传输层 / sessionApi / ToolCards / ApprovalCard / 插件 slots
新增  流式状态机（对齐后端 SSE 事件模型，替掉 vendor 的 Response/Builder）
新增  react-window 包裹的消息虚拟化（X 与所有候选库都不提供）
规范  命名与状态机对齐 assistant-ui Elements 的 127 元素清单；分组法对齐 kansho-ui
令牌  语义分类对齐 beautifului.dev（21 变量 + 6 阴影 + 4 圆角 + 9 动画 + 42 utility）
      品牌色替换为 #4B3FE3（其原生 accent 是 #0285FF 亮蓝，不可照搬）
      派生技法取 beautiful-ui-vue 的 color-mix()（MIT）
```

**v1.2 对来源结构的关键调整**：v1.1 是"三源并用"（beautifului.dev + beUI + BoardUI），本轮实测后变为**"一主一补两参考"**——

| 来源 | v1.1 定位 | **v1.2 定位** | 变更原因 |
|---|---|---|---|
| beautifului.dev | 视觉与 token 主源 | **视觉 + 令牌架构 + 组件主源**（地位加强） | 令牌体系实测比 v1.1 记录的完整得多（21/42/6/4/9 vs 7/~23/-/3/6）；`--spacing` 4px 与裁定一致；字体 fallback 本就是系统栈 |
| assistant-ui | 仅命名词典 | **命名词典 + 按件摘源码**（地位提升） | "has no standalone form" 被官方文档推翻；MIT + ★12,333 是八者中授权与维护背书最强的 |
| beUI 免费层 | AI 专项件源码来源 | **仅视觉规格参考**（地位下降） | React 19 硬门槛 + Geist 字体 + P2 推荐不动 React → 取源码需付降级移植成本，性价比低于用 assistant-ui 补 |
| BoardUI 免费层 | App Shell / DataTable 源码 | **仅基础控件视觉参考**（地位大幅下降） | DataTable 属 Pro；`app-shell`/`agent-log`/`theme-toggle` slug 已不存在；要求 React 19；"400+ token" 未能复现；单人项目 + 不接受 PR + Figma 自动转码（手改即脱钩） |

> **净效应**：来源从 3 个收敛到 **2 个可取源码**（beautifului.dev + assistant-ui），**R5「候选库风格互相冲突」的一致性管理成本随之下降**，R6 授权白名单也从 5 项缩到 3 项。这是本轮最有价值的结构性简化。

**为什么不升 antd 6（本期）**：
1. C1 —— 必须先退出 `@agentscope-ai/design`（~100+ import 站点），而它与本次三个重构方向**无视觉关联**
2. C6 —— 插件契约无边界（`antd: any`），升级前须先做白名单收敛
3. ~150 处静态 `message.*` + ~25 处 `Modal.confirm` 须迁 App context
4. 337 个 `.qwenpaw-*`/`.ant-*` 覆写选择器 + 37 个 `:global` 文件须全量重验
5. **收益为零**：antd 6 不带来任何新的 AI 组件能力，X 2.x 的能力在 Stack 1 里由 copy-paste 源码 + 自建状态机覆盖

> antd 6 化的完整成本见 §10.3（23–38 人日），建议**独立立项**，触发条件：`@agentscope-ai/design` 发布 antd 6 兼容版，或项目决定退出该包。

### 7.2 Tailwind v4 限域共存的具体约束

> **前提（v1.2 已结案）**：本节原写"仅在 §13 spike (e) 判定'必须引入 Tailwind'时才适用"。**spike (e) 已于 2026-09-28 结案，判定为 Tailwind v4**（证据见 §5.1.1），故**本节确定适用**，v1.1 设想的"若为手写 CSS 则整节不执行"分支不存在。
>
> **仍存在的退路**：若 **spike (a)**（在 antd 5.29 + `prefixCls="qwenpaw"` 真实环境下验证限域配置无冲突）失败，退路是用 Less 实现这 42 个语义类。届时 **`beautiful-ui-vue` 的 CSS 产物是现成参照**——它用普通 CSS（无 Tailwind）表达了同一套 token（v1.2 实测，见 §5.0-⑤）。
>
> **v1.0 勘误（保留）**：本节原写法（`corePlugins: { preflight: false }`、`content` 数组、`darkMode: ['selector', …]`）是 **Tailwind v3 语法**，与"Tailwind v4"的前提自相矛盾。官方文档明写 **"The `corePlugins`, `safelist`, and `separator` options from the JavaScript-based config are not supported in v4.0"**——照 v1.0 落地第一天就会失效，且 R2 的围栏手段全部落空。以下为对官方 v4 文档核实后的正确写法。

G1 逼出的例外必须严格围栏，否则三轨（token / cssinjs / Less Modules）失控。六条约束速览：

| # | 约束 | v4 手段 | 强制性 |
|---|---|---|---|
| 1 | 省略 preflight | 只 import `theme.css` + `utilities.css`，**不 import** `preflight.css` | **必须** |
| 2 | 作用域限域 | import 修饰符 `source(none)` 关自动探测 + `@source` 显式加目录 | **必须** |
| 3 | 令牌单向流 | `@theme inline` 只引用 `--qp-*`，不定义新色值 | **必须**（待 spike 验证） |
| 4 | 暗色同源 | `@custom-variant dark` 绑 `[data-theme=dark]` | **必须** |
| 5 | 存量不动 | 102 个 `.module.less` 一行不改；不保留 `tailwind.config.js` | **必须** |
| 6 | 门禁 + 类名前缀 | ESLint/stylelint 禁越界 + CI grep 硬编码色；可选 `prefix(tw)` | 门禁必须 / 前缀可选 |

#### 约束 1 · 省略 preflight（**v4 不支持 `corePlugins`**）

官方明写 "The `corePlugins`, `safelist`, and `separator` options from the JavaScript-based config are **not supported in v4.0**"。v1.0 写的 `corePlugins: { preflight: false }` 在 v4 下静默失效。正确做法是**只 import 需要的层**：

```css
@layer theme, base, components, utilities;
@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/utilities.css" layer(utilities);
/* 故意不 import "tailwindcss/preflight.css" */
```

官方原文："To disable Preflight, simply omit its import while keeping everything else."，并点名适用场景是 **"integrating Tailwind into an existing project"**——正是本项目处境。

这一步是**必须**的：preflight 会把所有元素 `margin/padding` 归零、`border: 0 solid`、`h1–h6` 去样式、`ol/ul` 去 `list-style`、`img/svg/video` 转 block，与 antd 的全局样式和 `styles/layout.css` 的 337 条覆写选择器直接冲突。

#### 约束 2 · 作用域限域（**v4 没有 `content` 数组**）

v4 改为自动探测源文件，限域要用 import 修饰符关掉探测、再显式声明：

```css
@import "tailwindcss/utilities.css" layer(utilities) source(none);
@source "../../components/ai";
```

`source(none)` 与 `@source "<相对路径>"` 均为官方实录语法（`@source` 释义："explicitly specify source files that aren't picked up by Tailwind's automatic content detection"）。

> **注意**：官方 functions-and-directives 页**未记录** `@source` 的 glob 与取反形式。若需比"整个目录"更细的粒度，须另查文档或在 spike (a) 中试。

#### 约束 3 · 令牌单向流（**v1.2：桥接可行性已由生产产物证实**）

`@theme` 只**消费** `src/styles/tokens/` 的 `--qp-*`，**不得**定义新色值：

```css
@theme inline {
  --color-primary: var(--qp-accent-primary);
  --color-surface: var(--qp-surface-base);
  --color-ink: var(--qp-ink-1);
  --radius-card: var(--qp-radius-card);
}
```

> **v1.1 的"诚实标注"已被本轮实测解除。** v1.1 写的是：官方 functions-and-directives 页只演示在 `@theme` 内定义静态值，未记录引用既有 CSS 变量的写法，故 `@theme inline` 的依据只有 kansho-ui README 的一句间接描述，"必须在 spike (a) 中验证桥接真的生效，不可假定"。
>
> **v1.2 取得了直接物证**：`beautifului.dev` 的生产 CSS 产物中，theme 层写着 `--color-page:var(--page)`、`--color-ink-2:var(--ink-2)`，而编译出的 utility 是 **`.bg-page{background-color:var(--page)}`**、**`.text-ink-2{color:var(--ink-2)}`** —— utility 直接引用外部变量、就地展开，**这正是 `@theme inline` 的行为特征**（普通 `@theme` 会生成 `var(--color-page)`）。→ **桥接写法确认可行，R13 关闭。**
>
> **仍需 spike (a) 验证的**（范围已缩小）：① 在 antd 5.29 + `ConfigProvider prefixCls="qwenpaw"` 的真实环境下，限域 Tailwind 与 antd cssinjs 注入顺序无冲突；② `@source` 指向 `components/ai/` 后 Vite HMR 正常；③ `prefix(tw)` 若启用，与 `.module.less` 的类名确实不撞。**这三条都是"环境适配"验证，不再是"语法是否成立"验证。**

#### 约束 4 · 暗色同源（**v4 不用 `darkMode` 配置键**）

v1.0 写的 `darkMode: ['selector', '[data-theme="dark"]']` 是 v3.4 语法。v4 改用 `@custom-variant` 覆盖 `dark` 变体，官方原文示例：

```css
@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));
```

官方释义："To use a data attribute instead of a class to activate dark mode, just override the `dark` variant with an attribute selector instead"。

与本项目 `<html data-theme>` + antd `darkAlgorithm` 同源。（官方示例中 `dark` 未加引号；本项目写 `[data-theme="dark"]` 语义等价。）

#### 约束 5 · 存量不动

- 102 个 `.module.less` 一行不改
- **不保留 `tailwind.config.js`**：官方虽仍支持 `@config "../../tailwind.config.js"` 加载遗留配置与 `@plugin` 加载插件，但 `corePlugins` / `safelist` / `separator` 在 v4.0 明确不受支持。全走 CSS-first，避免"配置写在 JS 里但不生效"这类静默失效

#### 约束 6 · 门禁与可选类名前缀

- **门禁（必须）**：ESLint/stylelint 规则禁止在 `console/src/components/ai/` 之外使用 Tailwind class；CI grep 硬编码色
- **可选加强**：v4 支持 import 修饰符 `prefix(tw)`

```css
@import "tailwindcss/utilities.css" layer(utilities) prefix(tw);
```

  → 所有类变成 `tw:flex` / `tw:bg-*`，**在语法上与 antd、Less Modules 不可能撞名**，是 R2 最硬的围栏。**代价**：三个源码主源的 copy-paste 组件类名需批量加前缀（可脚本化）。因约束 2 的 `@source` 限域已能防蔓延，故列为**可选**而非必须。

### 7.3 被否决的选项【v1.2 修订】

| 选项 | 否决理由 |
|---|---|
| **整体采用 assistant-ui（含其 runtime 层）** | **v1.2 修正否决理由**：v1.1 写的是"Elements 不可摘件"，**该理由已被官方文档推翻**（见 §6.1）。真正仍然成立的否决理由只剩一条——**不接它的 runtime**：宿主的 SSE 传输层、`sessionApi` 7 成员契约、审批流均已自建且质量可控（§3-C4），再立 `AssistantRuntimeProvider` 等于用一个 vendor 锁换另一个。<br>→ **故 v1.2 的裁定是"部分采纳"而非"整体否决"**：取它的 **Elements（standalone 模式）+ 127 元素命名体系**，不取它的 runtime。见 §7.1 |
| 整体替换为 antd 6 + Ant Design X 2.x（Stack 2） | 技术上自洽（X 2.x MIT、antd 原生、吃 ConfigProvider token、支持 `prefixCls`），但被 C1/C6 双重闸门卡住，+23–38 人日且本期零视觉收益。**保留为下一轮选项** |
| **以 BoardUI 为源码来源**（v1.2 新增否决项） | 四条叠加：① **要求 React 19**（G2）；② **官方免费层只含基础控件**，`data tables / command menus / charts / dashboards` 明属 Pro，v1.1 想取的 DataTable 拿不到；③ **`app-shell`/`agent-log`/`theme-toggle` 三个 slug 已不存在**于当前 76 个组件页；④ **单人项目（mertcan）+ 44 commits + 不接受 PR + 由 Figma MCP 自动转码**，手改源码即与上游脱钩。<br>→ 降为**基础控件视觉参考**，不进代码 |
| **以 beUI 免费层为源码来源**（v1.2 降级） | **React 19 硬门槛**（"React 19, Tailwind CSS 4, and Motion"）+ Geist 字体族与 §8 裁定冲突。在 P2 推荐"本期不动 React"的前提下，取它源码需付逐个核 React 19 专属 API 的降级移植成本，**性价比低于用 assistant-ui 补同类元素**。<br>→ 降为**视觉规格参考**；其 17 件 AI Agents 的免费 MIT 归属已由官网 FAQ 明示确认，**若将来升 React 19，可重新升为源码来源** |
| 引入 kansho-ui 源码 | React 19 + Next.js 16 + Bun-only("Do not use npm") + ★3 / 4 commits / solo → 工程风险不可接受。**本轮零漂移，11 项逐条复核命中** |
| 引入 beUI Pro / BoardUI Pro | 付费闭源（beUI Pro $179 lifetime / $129 yearly；BoardUI Pro 价格未公开）；用户已明示 Pro 只作样式借鉴 |
| 抄 beautiful-ui-vue 代码 | **v1.2 修正**：v1.1 的两条理由中，"**授权未声明**"已被推翻（GitHub 仓库 SPDX = **MIT**，★12），只剩 "**Vue 3 专用**"（本项目 0 个 `.vue` 文件）——这条依然成立，故仍否决作**组件源码**来源。<br>→ 但**其 token 值（25 个自定义属性）与 `color-mix()` 派生技法可取**（MIT），已纳入 §7.1 与 §8.1 |
| 全量迁 Tailwind | 用户已裁定不做；成本 +20–30 人日且与 antd cssinjs 长期双轨。**v1.2 补充**：spike (e) 结案后确认**限域 Tailwind 已无可避免**，但"限域"与"全量"的成本差仍是 2–3 人日 vs 22–33 人日，限域方案的相对优势更明确了 |

---

## 8. 设计 Token 基线裁定【已拍板 · 分层合并】

仓库现存两套互相冲突的令牌：

| 项 | A · `console/design/`（侧边栏规格 + 766 行原型） | B · `console/prototype/`（design-spec v4 + 全站原型） | 现状代码 |
|---|---|---|---|
| 品牌/主色 | `#624AFF`（暗 `#8080FF`），明确"不用橙色" | `#4B3FE3`（暗 `#6A6FFF`） | `#FF7F16` 橙，写死 `App.tsx:368-381`；另 51 文件含橙系硬编码 |
| 页面底色 | `#f9f8f4` 暖白（Kimi 式，侧边栏与页面一体化） | `#FFFFFF` 纯白 | `#f9f8f4` / `#141414` |
| 字体 | **Inter**（西文 web font）+ 中文回退 | 系统字体栈 | 系统字体栈 |
| 正文字号 | 三级：Body 14 / Meta 13 / Caption 12 | 七级，默认 **13px**（VS Code 口径） | 11–14 混用裸 px |
| 侧边栏宽 | 240px，可拖 240–320；折叠 **56px** | 208px；折叠 **48px** | 240；折叠桌面 **72px**（`Sidebar.tsx:499`） |
| 圆角 | 条目/按钮 **12px**、分段 8px、图标按钮 8px | 按钮/输入 **6px**、卡片 10px、气泡 12px | antd 默认 6px |
| 顶栏 | 未定义 | 40px | 56px |
| 间距基准 | 8px 网格（4/8/12/16/24） | 4px 刻度（2–40） | 无体系 |
| 动效 | 100/150/200/300ms + 弹性 `cubic-bezier(.34,1.56,.64,1)` | `0.12s/0.18s ease` | 零散 |
| 气质 | 暖白极简、圆润、Kimi 风 | 紧凑高密度、VS Code / Linear 风 | — |

**裁定结论（用户已确认）**：两者不是对错，而是分别对应侧边栏域与全站域，采用**分层合并**：

- **全站骨架取 B**：4px 间距刻度、七级字号、**8px 控件圆角**（v1.2 拍板，原为 6px）、10px 卡片圆角、40–48px 顶栏、**系统字体栈**（避免 Tauri CSP 下加载 Inter web font，且 7 语言含 ru/vi/id 时 Inter 子集化成本高）
  > **v1.2 圆角裁定变更（2026-09-28 拍板，见 §12.2-P3②）**：控件圆角由 `console/prototype/design-spec.md` 的 **6px 改为 8px**，并确立**四级刻度** `chip 6 / control 8 / card 10 / window 14`，与主源 beautifului.dev 的 `--radius-chip/-control/-card/-window` 实测值一一对应。理由：① 6px 的角色由 `chip` 承担，若 `control` 也用 6px 则两级失去区分；② `console/design/` 的侧边栏规格本就用 8px 圆角，改 8px 反而让仓库内两套 token 收敛；③ 不改则移植组件会逐个被覆盖回 6px，白付工时。**这是本轮唯一改动既有裁定的项。**
  > **⚠ 此裁定的代价（v1.0 漏记，回检补入）**：三个源码主源**没有一个用系统字体栈**——beautifului.dev 实测为 **Inter 14px / 字距 -0.01em**（见 `console/design/2026-08-30-console-sidebar-redesign.md` §7）、BoardUI 用 **Inter + JetBrains Mono**、beUI 用 **Geist / Geist Mono**。因此期 0.6 每件移植组件都须覆盖 `font-family` 与 `letter-spacing`，且等宽字体（代码块、tabular 数字）需单独定系统栈等宽回退（`"SF Mono", "Cascadia Code", "Fira Code", Consolas, monospace`，取自 `console/prototype/design-spec.md` §1.2 原文）。该工时已计入期 0.6（6–10 人日）并记入 R5。
  > **替代选项**：若你更看重与参考站视觉一致，可改为引入 Inter 子集——但须先解 Tauri CSP 的字体加载策略与 ru/vi/id 三语的子集化，成本另计。**默认仍按系统字体栈执行。**
- **侧边栏域取 A 的交互与动效规格**：会话优先布局、240px 可拖 240–320、折叠 56px、运行态紫脉冲、拖拽渐变竖线、`prefers-reduced-motion` 降级、弹性曲线（A 已经过 766 行原型验证与一轮评审）
- **色彩定锚**：**品牌主色 `#4B3FE3`**（B 有完整明暗双值与 hover/active/soft 派生链，直接可用）；**运行态 `--run` 固定 `#624AFF`，不随色板变化**（"运行中"是跨色板语义状态，不应被主题染色）；**橙 `#FF7F16` 降为 legacy**，按 `color-triage.csv` 分批清退
- **令牌出口唯一**：新建 `console/src/styles/tokens/`，语义命名 `--qp-surface-* / --qp-text-* / --qp-border-* / --qp-accent-* / --qp-state-*`；下游桥接 antd `ConfigProvider.token`、（限域）Tailwind `@theme`、monaco `defineTheme()`、mermaid `themeVariables`、`@ant-design/plots` theme、three.js `isDarkSurface()`
- **色板**：本期只交付 1 套（`#4B3FE3` × 明暗 = **2 种组合**），但架构按可插拔设计，后续每加一套 +0.5 人日（令牌）+1 人日（巡检）

> 与候选库的对照：beUI 的 10 套 accent（violet/blue/green/amber/blood-orange/rose/red/teal/indigo/lime）与 BoardUI 的 `boardui:accent` + `--color-accent-*` 都证明"单锚点派生多色板"是通行做法，可直接借其派生规则；但**色值一律以本项目 `--qp-*` 为准**，不引入外部色板。

### 8.1 令牌命名蓝本：直接对齐 beautifului.dev 的语义分类（回检新增）

> **v1.2 对本节的三条修正（本节下方表格仍为 v1.1 原文，读时须叠加这三条）**：
>
> 1. **圆角是四级不是三级，且 `control` 是 8px 不是 6px。** 实测 `--radius-chip:6px` / `--radius-control:8px` / `--radius-card:10px` / `--radius-window:14px`。v1.1 的映射表把 `rounded-control` 对应到"裁定的 6px"是错的——**6px 对应的是 `chip`**。故 §8 裁定的"控件 6px"须改为 **8px**，否则移植组件会逐个被覆盖回 6px。**这是一处需拍板的裁定冲突，见 §12-P5。**
> 2. **`bg-accent` 不是本项目品牌色。** 实测 `--accent` = `#0285FF`（暗 `#3D9AFF`），`oklch(62.6% .205 254.9)`；本项目 `#4B3FE3` = `oklch(49.6% .236 276.7)`。**色相差 21.8°**。v1.1 把 `bg-accent` 直接映射为 `--qp-accent-primary（#4B3FE3）` 在结论上碰巧可用（因为都要指向品牌色），但**它不是"对齐"而是"替换"**——移植时须显式改写，不能假定两边一致。
> 3. **派生链的缺口已有 MIT 解法。** v1.1 指出 beautifului.dev "只给静态值、无从单一主色派生 hover/active/soft 整条色板"。本轮发现 **`beautiful-ui-vue` 用 `color-mix(in srgb, var(--accent) 12%, transparent)` 做 tint 派生**（MIT），且其独有 `--purple: #7C3AED / #A78BFA` token。**§8 要求的"单锚点派生"可直接采用 `color-mix()` 实现**，无需自造派生算法。

回检定抓发现，`beautifului.dev` 已有一套**生产验证过的语义 token 体系**，与上文裁定的 `--qp-*` 分类**高度同构**。这意味着期 0 **不必自造令牌分类**，直接对齐即可，并带来一个实质降本机制：

> **降本机制**：若 `--qp-*` 的语义划分与 beautifului.dev 的类名一一对应，则移植其组件时 **class 名可原样保留**（`bg-page`、`text-ink-2`、`rounded-card`、`shadow-hairline` 全部不改），**只需在一处把这些类的实现指向 `--qp-*`**。走 Tailwind 路线时这一处就是 §7.2 约束 3 的 `@theme inline`；走 Less 路线时（spike (e) 判定为手写 CSS）就是在 `styles/tokens/` 里直接实现这 ~23 个语义类。**两条路的组件源码完全相同**，差别只在令牌层那一个文件。

| beautifului.dev（实测） | 建议 `--qp-*` | 语义 |
|---|---|---|
| `--canvas` / `bg-page` | `--qp-surface-base` | 页面底 |
| `bg-surface` | `--qp-surface-panel` | 次级面（侧栏/面板） |
| `bg-field` | `--qp-surface-field` | 输入域底 |
| `bg-inset` | `--qp-surface-inset` | 内嵌底（代码块/引用） |
| `bg-hover` / `bg-hover-2` | `--qp-state-hover` / `--qp-state-hover-strong` | **两级悬停** |
| `--ink` / `text-ink` | `--qp-ink-1` | 主文字 |
| `--ink-2` / `text-ink-2` | `--qp-ink-2` | 次文字 |
| `--ink-3` / `text-ink-3` | `--qp-ink-3` | 辅助文字/标签 |
| `--line` / `border-line` | `--qp-border-base` | 边框/分割线 |
| `bg-accent` | `--qp-accent-primary` | 品牌主色（`#4B3FE3`） |
| `text-green` / `bg-green-tint` | `--qp-state-success` / `-soft` | 成功 |
| `text-red` / `bg-red-tint` | `--qp-state-error` / `-soft` | 失败 |
| `bg-orange` | `--qp-state-warning` | 警告 —— **注意与 legacy 品牌橙 `#FF7F16` 区分**，此处是语义警告色，不是品牌色 |
| `rounded-control` / `rounded-card` / `rounded-chip` | `--qp-radius-control` / `-card` / `-chip` | **三级圆角**（对应裁定的 6px / 10px / pill） |
| `shadow-hairline` / `-btn` / `-card` / `-overlay` | `--qp-shadow-1` … `--qp-shadow-4` | **四级阴影** |
| `--tooltip-bg` / `--tooltip-muted` | `--qp-surface-tooltip` / `--qp-ink-on-tooltip` | 浮层 |
| `pixel-on` `shimmer-text` `fade-in` `fade-up` `pop-in` `spin` | `--qp-anim-*` + keyframes | **6 个动画**（`shimmer-text` 对应流式文字微光，`pop-in` 对应运行完成弹跳，与 §8 侧边栏动效裁定同源） |
| localStorage `bui-theme` + `dark` class | 本项目 `qwenpaw-theme` + `<html data-theme>` | 主题机制同构，**仅 key 名与属性名不同** |

**一个命名取舍（需你定，非阻塞）**：上表把文字色命名为 `--qp-ink-1/2/3` 而非 §8 正文原先写的 `--qp-text-1/2/3`，目的是**零映射对齐** beautifului.dev 的 `text-ink-*` 类名。二者语义完全等价：

- 采用 `ink` → 移植时类名与变量名双向一致，映射层为零
- 保持 `text` → 语义更直白，但多一层别名映射（成本可忽略，只是 `@theme inline` 里多几行）

**建议采用 `ink`**，因为它同时被 beautifului.dev 与印刷排版惯例支持，且 `console/prototype/design-spec.md` 的 `--color-text-*` 反正也要重命名。若你倾向 `text`，期 0 令牌层工作量不变。

> 另需注意：beautifului.dev 的 token 只覆盖**颜色/圆角/阴影/动画**，**不含间距与字号刻度**。这两项仍按 §8 裁定取自 `console/prototype/design-spec.md`（4px 刻度 + 七级字号），不受此蓝本影响。

---

## 9. AI 组件映射表（候选库 → QwenPaw 现有实现）

这张表是本次重构的施工图：左列是已有资产（保留逻辑），右列是视觉/交互规格来源。

| QwenPaw 现有 | 状态 | 规格来源（优先级从高到低） |
|---|---|---|
| `components/ApprovalCard`（178 处硬编码，聊天与 Inbox 共用） | 逻辑保留，换皮 | beUI `Approval Card` + `Tool Approval`（免费/MIT）· beautifului.dev `Approval Card`（HITL 提问）· assistant-ui `Approval card`/`Permission grant`/`Elicitation form`（命名）· kansho `Permission requests`/`scope escalation`（分类） |
| `components/Chat/ToolCards/*`（~25 张卡，props 驱动已解耦） | **整体保留**，只换外壳 | beautifului.dev `Tool Chips`（含 diff 预览 + `+74 −41` 行数 + "4 tool calls, 2 messages" 汇总）· beUI `Tool Result` · assistant-ui `Tool call`/`Tool failure`/`Tool fallback`/`Tool group`/`Tool timeline`（**五级状态细分值得直接采纳**）· BoardUI `Agent Log`（免费） |
| `ResponseReasoning`（vendor 深 import） | **重建** | beautifului.dev `Thinking`（"Thought for 4 seconds" + Steps/Reasoning/Search/Coding 四类可展开 trace）· beUI `Agent Activity` · BoardUI `Agent Thinking`（免费）· antd X `Think`（`expanded`/`loading`/`blink`）· assistant-ui `Reasoning` + `Reasoning effort`（**两者分离**） |
| `components/BackgroundTaskPanel.tsx`（38 处硬编码，**全仓最严重**） | 逻辑保留，换皮 | beautifului.dev `Task Rows`（running/failed/completed + `12/12`、`68%`、`3 files` 进度语义）· assistant-ui `Job progress`/`Background runs`/`Task card`/`Stopped run` · BoardUI `Task List`(**Pro**) · kansho `task lifecycle` |
| `MemorySearchCard` | 逻辑保留，换皮 | beautifului.dev `Context Cards`（检索块 + 字符数 + 来源文件类型 PDF/CSV）· assistant-ui `Retrieval chunks`/`Context breakdown`/`Memory` · kansho `memory viewer`/`provenance`/`fact cards` |
| **缺：citations / 来源** | **新建** | beautifului.dev `Streaming Text`（内联 "10 sources" + 域名 pill + follow-ups）· beUI `Citations`（免费）· antd X `Sources` · assistant-ui `Inline citation`/`Sources`/`Document reference` |
| **缺：plan panel** | **新建**（checklist #1） | assistant-ui `Agent plan`/`Todo list` · beUI `Todo List`（免费）· kansho `plan & todo blocks`/`mission board` · Agents Kit `Plan`/`Steps` |
| **缺：budget meter** | **新建**（checklist #7） | assistant-ui `Cost meter`/`Quota banner`/`Score breakdown` · beUI Pro `Usage Budget`（**仅参考**）· BoardUI `Agent Limits`(**Pro**) · kansho `cost and token chips` · 现有 `turnUsageStore` + `TokenUsageCard` 可作数据源 |
| `ContextUsageIndicator`（8 处硬编码） | 换皮 | assistant-ui `Context display`/`Context breakdown` · Agents Kit `Context usage` |
| `RenderableCodeBlock`(369) / `MermaidCodeBlock`(137) / `MarkdownCopy`(202) | **保留** | beautifului.dev `Code Block` · beUI `Code Block` · assistant-ui `Terminal block`/`Shiki highlighter`/`Code diff`/`Reviewable diff` · antd X `CodeHighlighter`/`Mermaid` |
| `EditFileCard`/`WriteFileCard` | 逻辑保留，换皮 | beUI `File Diff`（免费）· beautifului.dev `Diff Table` · assistant-ui `Code diff`/`Reviewable diff` · Agents Kit `File Diff`/`Diff Table` · Cursor 3.0 的 per-hunk accept/reject（见 references §4） |
| `ChatSenderTabsPanel`(21) + `WhisperSpeechButton` + `RichFileReferenceInput`(Lexical) | 逻辑保留，换皮 | beautifului.dev `Prompt Bar`（**@ sources + / commands + model picker + dictation 四合一**，与现有能力一一对应）· beUI `Prompt Input` · assistant-ui `Composer`/`Mentions`/`Slash commands`/`Dictation`/`Models`/`Mobile composer` · BoardUI `Composer`(**Pro**) |
| `SidebarSessionList`(719) + `components/SessionItem`(364) | 逻辑保留（虚拟滚动必须留），换皮 | `console/design/` 规格 + 766 行原型（**主源**）· beautifului.dev `Sidebar Nav`（已实测：224px/Inter 14px/行高 32px/8px 圆角）· beUI `AI Sidebar` · BoardUI `Sidebar`+`App Shell`（免费）· assistant-ui `Thread list sidebar`/`Thread list`/`Thread search` |
| `ModelSelector` / `HarnessModelSelector`(14) | 逻辑保留，换皮 | assistant-ui `Model selector`/`Models`/`Model logos` · beUI Pro `Model Picker`（**仅参考**）· Agents Kit `Model Selector` · 现有 `providerLetterIcon.tsx` 的 40 处品牌色**必须固定**（token-exempt） |
| `MessageQueuePanel`(25) | 换皮 | assistant-ui `Message queue` · Agents Kit `Queue` |
| **缺：checkpoint / 回放** | **新建**（checklist #9） | assistant-ui `Checkpoints`/`Stopped run`/`Trace waterfall` · kansho `audit log` · Agents Kit `Checkpoint` · 现有 `pages/Agent/Checkpoints` + `CheckpointGraph.tsx` 可作数据源 |
| **缺：multi-agent handoff** | **新建**（checklist #10） | assistant-ui `Handoff`/`Subagent list`/`Agent card`/`Agent status`/`Speaker identity` · kansho `agent cards`/`fleet rows`/`process inspector` · 后端已有 `ListAgentsCard`/`ChatWithAgentCard`/`SubmitToAgentCard`/`CheckAgentTaskCard`/`DelegateExternalAgentCard` |
| **缺：语音实时 UI** | 待评估 | Agents Kit 语音线最全（Voice session/visualizers/controls/transcript/playback/selection/status/foundations）· beUI Pro `Voice Conversation`（audio-reactive waveform + transcript + session controls，**仅参考**）· assistant-ui `Voice conversation`/`Read aloud`/`Dictation` · 后端 `app/channels/voice/channel.py` 已在改 |
| **缺：Web 预览 / 浏览器控制** | 新建 | assistant-ui `Web preview`/`Web search`/`Computer use` · BoardUI `Web Search`(**Pro**) · Agents Kit `Web Preview`/`Sandbox`/`Browser preview` · 现有 `BrowserCard` 可作数据源 |
| Welcome 空态 | 重建（vendor 移除后） | assistant-ui `Welcome`/`Onboarding`/`Empty state`/`Launcher`/`Prompt library` · antd X `Welcome`+`Prompts` · beautifului.dev `Recommendation Card`（带 confidence meter：High confidence / Needs review / No signal） |
| 消息列表虚拟化 | **必须自建** | 无候选库提供（antd X `Bubble.List` 不带；beUI 只有 `Message Scroller`）。用已装的 `react-window`（侧边栏已在用 `VariableSizeList`） |

---

### 9.1 props 级对撞表（回检新增 · 仅 beautifului.dev 有 props 文档）

> **证据边界（必须先说）**：定向重抓只拿到 **21 件中的 6 件**的 props 签名（其余 15 件页面明示 "Props mentioned: Absent in the provided excerpt"）。其余七库**均未在抓取内容中给出 props**。因此本节是**局部施工图**，不是全量；实施时其余组件仍需逐个打开源码确认。
>
> 这 6 件恰好覆盖了本次重构风险最高的三块（审批卡、工具卡、后台任务面板），所以局部也够用。

#### props 签名（原文实录）

| 组件 | props | 变体 / 演示语义 |
|---|---|---|
| **Loading State** | `label` `variant` `videoSrc` | 变体 `Drive` / `Dots` / `Orbit` / `Surfer`；状态词 `Churning`；计时器 `0.0s` 起 |
| **Thinking** | `variant` `onSettled` `rows` `active` `done` `icon` | 变体 `Steps` / `Reasoning` / `Search` / `Coding` |
| **Streaming Text** | `variant` `content` `sources` `followUps` `labels` `loop` `fill` `onDone` `onFollowUp` | 内联 `10 sources` + 域名 pill + `Follow-ups` |
| **Approval Card** | `questions` `labels` `onSubmitted` `onAnswerChange` `resettable` `variant` | 单选/多选、step counter `1 / 3`、`Skip`/`Continue`、sent 态 `Answers sent`、自定义占位 `Something else…` |
| **Tool Chips** | `variant` `steps` `diffs` `diffLines` `labels` `className` `onOpenChange` `onToggleRow` | header `4 tool calls, 2 messages`；diff chip `flavors.css +13` / `ChurnSchedule.tsx +74 −41` / `menu.ts +8 −2` / `+2 more` |
| **Task Rows** | `variant` `rows` `labels` `className` `onToggleRow` | 变体 `Capsules` / `List`；进度语义 `12/12`、`68%`、`3 files`、`7 SKUs` |

#### 与 QwenPaw 现有实现的对撞

| beautifului.dev | QwenPaw 现有 | props 对撞要点 |
|---|---|---|
| **Approval Card** | `components/ApprovalCard`（178 处硬编码，聊天与 Inbox 共用）+ `approvalPayload.ts` | `questions[]` + `onSubmitted` + `onAnswerChange` 三件套与现有审批 payload 结构可直接映射；`resettable` 对应会话重放场景；**step counter（`1 / 3`）是现有实现缺的进度语义**，建议补 |
| **Tool Chips** | `components/Chat/ToolCards/*`（~25 张卡）+ `shared/ToolCardShell.tsx` + `shared/DefaultBlock.tsx` | `steps[]` + `diffs[]` + `diffLines` + `onToggleRow` 正好对上 ToolCards **props 驱动、已与聊天状态解耦**的现有设计（§3-C5）；`diffLines` 提供 hover 预览行数，可直接喂 `EditFileCard`/`WriteFileCard` 的数据；`onOpenChange` 对应现有 `LazyAccordion.tsx` |
| **Task Rows** | `components/BackgroundTaskPanel.tsx`（38 处硬编码，**全仓最严重**）+ `backgroundQueueRegistry.ts` | `rows[]` + `onToggleRow` + Capsules/List 双形态；其五态词表（见下）正好替掉现有大量 `isDark ? "#bbb" : "#555"` 三元对（`:216,231,323,383,467-470,480,488,512-516,545,568,571`） |
| **Thinking** | `ResponseReasoning`（vendor 深 import，**须重建**） | `rows`/`active`/`done`/`onSettled` 四态即思维链的进行/完成语义；`variant` 四分类（Steps/Reasoning/Search/Coding）**比现有单一 reasoning 更细**，与 assistant-ui 把 `Reasoning` 与 `Reasoning effort` 分离的做法一致 |
| **Streaming Text** | 消息正文渲染（`RenderableCodeBlock`(369) + `MarkdownCopy`(202) **保留**） | `content`/`loop`/`fill`/`onDone` 对应流式增量；**`sources` 是项目当前完全没有的 citations 能力**；`followUps` 对应现有 `loopSlashSuggestions.ts` |
| **Loading State** | 首屏骨架 / 等待态 | `label` + `variant` + 计时器可直接用；**`videoSrc`（Surfer 变体）不适合企业场景，建议弃用** |

#### 状态词表 → 对齐 references §5.1 的"六态独立视觉编码"要求

`docs/agent-ui-design-references.md` §5.1 要求："排队 / 运行中 / 等待授权 / 成功 / 失败 / 已中断，六种状态必须有独立且可区分的视觉编码（不能只靠 spinner）"。实测词表如下：

| 语义域 | beautifului.dev 实测词表 | 覆盖情况 |
|---|---|---|
| 任务状态 | Task Rows：**completed / running / pending / failed / completed-after-retry** | 5 态，**缺"已中断"** |
| 思维链 header | Thinking：`Thinking` → `Thought for 4 seconds`；`Searching the web` → `Searched the web`；`Running tools` → `Ran 3 tools` | **进行式/过去式成对，共 6 条，且自带时长**（直接满足 checklist #4） |
| 审批门 | Approval Card：`1 / 3` step counter、`Skip`、`Continue`、`Answers sent`、`Something else…`、`Send` | 覆盖 checklist #5 permission gate |
| 置信度 | Recommendation Card：**`High confidence` / `Needs review` / `No signal`** 三档 | 覆盖 references §3 第一梯队的 "Confidence Signal" |
| 检索/记忆 | Context Cards：`All chunks` + `32`、每块 `290 characters` / `1,250 characters`、来源类型 `PDF` / `CSV` + 文件名 | 覆盖 checklist #11 memory 显式化 + citations |

**结论（可直接写进规范）**：
1. **采纳 Task Rows 的 5 态视觉编码**，并**补第 6 态"已中断"**——命名建议直接用 assistant-ui Elements 的 `Stopped run`
2. **采纳 Thinking 的"进行式/过去式成对文案 + 自带时长"**，这比自造文案更省 i18n 工（7 语言包各 6 条 → 有现成语义范式可套）
3. **"等待授权"不算任务状态**，由 Approval Card 独立承担（它是交互门不是状态），与 references 把 permission gate 单列一致
4. **置信度三档**（High confidence / Needs review / No signal）是现有实现完全没有的维度，建议随 Recommendation Card 一并引入

---

## 10. 成本与分期

### 10.1 Stack 1（推荐）· AI 组件层替换

| 项 | 人日 |
|---|---|
| 流式 delta 累积状态机（对齐 §3-C4 的后端 SSE 事件模型） | 4–6 |
| 气泡层：请求卡 / 响应卡 / Builder / Actions / Error / Reasoning / Tool（替掉 12 条 vendor 深 import） | 6–9 |
| Sender 输入器 + 多标签 + 语音 + 附件 + 斜杠建议 | 4–6 |
| Welcome 空态 + Prompts | 1–2 |
| `react-window` 包裹消息列表虚拟化 | 2–3 |
| 媒体预览（Images/Videos/Files/Audios）自建或换 antd X `FileCard` | 2–3 |
| 审批卡 / 上下文用量 / 模型选择器换皮 | 2–3 |
| 8 个场景测试 + 六类核心场景人工回归 | 4–6 |
| **小计** | **25–38** |

### 10.2 Stack 1 · 其余各期

| 期 | 内容 | 人日 |
|---|---|---|
| 0 | **令牌层**：`src/styles/tokens/` + `ThemeContext` 扩展 + `pages/Settings/Appearance/` + 第三方桥接（monaco/mermaid/plots/three.js）+ `color-triage.csv` + Playwright 基线 | 8–11 |
| 0.5 | **Tailwind 限域接入**（**v1.2：spike (e) 已结案，判定主源为 Tailwind v4 → 本期确定执行**，v1.1 设想的"改为用 Less 实现语义类"分支已排除）：按 §7.2 六条约束配置（省略 preflight 导入 + `source(none)` + `@source` 限域 + `@theme inline` 桥接 + `@custom-variant dark`）+ CI 门禁 | 2–3 |
| 0.6 | **源码移植**（**v1.2 来源结构改为"一主一补两参考"**）：**主源 beautifului.dev**（视觉 + 令牌架构 + 21 件组件）· **补充 assistant-ui**（standalone 摘件，补主源缺的 16 个元素，受 spike (f) 约束）· **参考 beUI / BoardUI**（只取视觉规格，不取源码）。含三项必做动作：① 剔除 Next.js 假设（`"use client"`、route handler、server component，见 G3）② 核 React 18 兼容性（见 R3）③ **字体族归一**——beautifului.dev 用 **Inter**（实测 14px / -0.01em，fallback 已是系统栈 → 把 `--font-inter` 指向系统栈即可，无需逐组件覆盖）、assistant-ui 走 shadcn 主题、BoardUI 用 **Inter + JetBrains Mono**、beUI 用 **Geist / Geist Mono**（见 R5、§8） | 6–10 |
| 1 | 侧边栏（原 spec 阶段 1，含移除 `sidebarModeStore`、铃铛承接位、宽度拖拽、i18n 7 语言） | 8–11 |
| 2 | **AI 组件层替换**（逐项分解见 §10.1） | 25–38 |
| 3 | 功能页令牌化 3a–3e（Settings ≈1,380 / Agent ≈1,000 / Control+Coding ≈675 / 其余 ≈290 / 共享 ≈210 处硬编码） | 21–31 |
| — | 集成回归 + Tauri 打包验收 + 2 组合主题巡检 | 8–12 |
| | **Stack 1 合计（全量口径，含期 3）** | **78–116** |
| | **v1.2 本期承诺口径**（期 0 + 0.5 + 0.6 + 1 + 2 + 集成回归；**期 3 另议**） | **57–85** |

> **v1.2 口径变更（2026-09-28 拍板，见 §12.2-Q2）**：期 3 的 21–31 人日建立在 v1.1 的"硬编码颜色 5,598 处 / 230 文件"之上，而本轮用四种口径均无法复现该数（最大口径 1,514 处 / 166 文件），故**暂不入本期承诺**，待 spike (g) 定死颜色口径后另议。两行并存的用途不同：**78–116** 用于与 Stack 2 的 101–154 做方案比较，**57–85** 用于本期排期。

> **v1.1 勘误**：本节末尾原有"若 §10.1 与期 1 有重叠可省 2–3 人日，故 §0 给出 62–92 乐观口径与 77–114 保守口径"一句，**该解释不成立**——§0 原式 62–92 是漏加了期 0（8–11）、期 0.5（2–3）、期 0.6（5–8）三期共 15–22 人日所致，与"重叠省 2–3"无关。现已删除该句，§0 与本表口径统一。
>
> 期 0.6 由 v1.0 的 5–8 上调为 **6–10**，原因是回检新识别出**字体归一**这项此前未计入的工作（P1-6）。合计相应由 77–114 变为 **78–116**。
>
> **口径说明（v1.2 更新）**：以上为**保守估算**。期 0.6 的上限 10 人日假设 beautifului.dev 只能逐页手工复制（它无仓库、无 registry，见 §5.1-D9）。
>
> **v1.1 曾写的"若 spike (e) 判定其语义 utility 为手写 CSS，则期 0.5 可整期省去（−2~3 人日）、期 0.6 增加用 Less 实现语义类的动作（+1~2 人日）"——该假设分支已随 spike (e) 结案而失效**：判定结果是 **Tailwind v4 + `@theme inline`**，故期 0.5 的 2–3 人日是**确定成本**，不存在省去的可能。
>
> **v1.2 新增的口径警告（R15）**：期 3 的 **21–31 人日**建立在 v1.1 的"硬编码颜色 5,598 处 / 230 文件"之上，而本轮用四种口径均无法复现该数（最大口径 1,514 处 / 166 文件）。**在期 3 的颜色口径定死之前（spike (g)），合计 78–116 人日中期 3 的那一段视为不可信**；期 0 / 0.5 / 0.6 / 1 / 2 与集成回归的估算不受影响（它们的规模依据是文件数与行数，已复核）。

### 10.3 antd 5 → 6 迁移（**本期不做，独立立项**）

| 项 | 规模 | 人日 |
|---|---|---|
| 退出 `@agentscope-ai/design` → antd 原生 | ~100+ import 站点、~20 组件类型 | 6–10 |
| 退出 `@agentscope-ai/icons` → `lucide-react`（已装） | ~20 站点 | 1 |
| 静态 `message.*` → `App.useApp().message` | ~150 处 | 3–5 |
| 静态 `Modal.confirm/info/...` → App context | ~25 处 | 1–2 |
| `antd/es/*` 深 import（7 处）+ `hostExternals.ts` namespace | 8 处 | 0.5 |
| `bordered={false}` 等 prop 审计 | 19 处 | 0.5 |
| CSS 覆写债重验 | 337 选择器 + 37 个 `:global` 文件 | 5–8 |
| **插件契约收敛**（C6）：白名单化 + `plugin.json` 补 `antd_version` + 加载期校验 | 1 文件 + manifest 规范 | 1–2 |
| **4 个一方插件适配** | ~20 antd 符号 | 2–4 |
| 视觉回归 + 主题巡检 | 2 组合 | 3–5 |
| **小计** | | **23–38** |

**前置阻塞（四条，全部未核实）**：

- **① antd 6 自身的发布状态未核实**。本文档从头到尾没有抓到过 antd 6 的发布页或 changelog——"antd 6 已存在"这一点**仅由 `@ant-design/x@2.2.2` 的 `peerDependencies: { "antd": "^6.1.1" }` 间接推断**（见 §3-C2）。本地 `console/node_modules/antd/package.json` 实装 5.29.3，磁盘上无 v6 实体可查。若 antd 6 仍处 pre-release，则 §10.3 全期（23–38 人日）的排期前提不成立。**这是升级前第一个要验证的事实，不是最后一个。**
- **② 三方包是否有 antd 6 兼容版**（需 registry 访问）：`@ant-design/plots@2.6.8`、`antd-style@3.7.1`、`@agentscope-ai/design@1.0.29`。任一缺版即成新硬阻塞——其中 `@agentscope-ai/design` 按 §3-C1 已知锁死 `antd ^5.18.0`，属**预期必然阻塞**，须先退出该包。
- **③ 构建配置**：`console/vite.config.ts:174-181` 的 manual chunk 按 `node_modules/antd/` 路径切分，antd 6 若改包结构（ESM 目录布局、cssinjs v2 入口）需同步核对。
- **④ 测试基座**：`console/src/test/design-mock.ts` 与 `console/src/test/icons-mock.ts` 按 antd 5 + `@agentscope-ai/design` 的导出面手写，327 个测试文件依赖它们；退出 design 包后 mock 需重写。同目录另有 `chat-mock.ts`（按 vendor SDK 导出面手写，§10.1 替换 SDK 时同步失效）、`react-window-mock.tsx`、`tauri-mock.ts`。

---

## 11. 风险登记

| # | 风险 | 等级 | 控制方式 |
|---|---|---|---|
| R1 | 拆分 3,800 行 god component + 替换 SDK 破坏流式输出/会话归属 | **高** | 每抽一单元即跑 8 个场景测试；传输层抽出后立即真实流式手测；`sessionApi` 的 7 成员契约保持不变 |
| R2 | **Tailwind 例外通道失控**，蔓延到 `components/ai/` 之外形成三轨 | **高** | §7.2 六条约束（v4 语法）：省略 `preflight.css` 导入 + `source(none)` 关自动探测 + `@source` 限定目录 + `@theme inline` 只引 `--qp-*` + `@custom-variant dark` + 不保留 `tailwind.config.js`；再加 ESLint/stylelint 禁越界与 CI grep 门禁。**若仍不放心，启用 `prefix(tw)` 让类名在语法上不可能撞名**（代价：移植源码须批量加前缀） |
| R3 | beUI 源码为 React 19 编写，在 React 18 下运行时出错 | 中 | 移植前逐个核 React 19 专属 API（`use()`、Actions、`useOptimistic`、ref-as-prop）。**退路（v1.2 修正）**：`beautifului.dev` **未声明 React 版本要求**，可作无门槛来源；**`BoardUI` 已确认要求 React 19**（v1.1 误记为"未声明"），**不再是免版本门槛的退路**；`assistant-ui` 版本要求**未复核**。若 beUI 的 19 依赖承重，改以 beautifului.dev + assistant-ui 为源，无需升 React；仅当两者都不够用时才评估升 React 19（独立成本，且须先确认 antd 5.29 与 `@agentscope-ai/design` 对 React 19 的兼容性） |
| R4 | copy-paste 源码带来 **Next.js 假设**（`"use client"`、route handler、server component） | 中 | 移植清单化剔除；所有数据走 `api/request.ts`；Tauri 下无服务端。**v1.2 补充**：BoardUI 官方支持 Vite（`/docs/installation` 有四套并列指南），若取用它则无 Next.js 假设负担；beautifului.dev 与 kansho-ui 仍需剔除 |
| R5 | 候选库风格互相冲突，且**字体族无一匹配 §8 裁定**：beautifului.dev = **Inter 14px / -0.01em**、BoardUI = **Inter + JetBrains Mono**、beUI = **Geist / Geist Mono**，而 §8 裁定用**系统字体栈**；圆角也冲突（beUI `rounded-3xl` / BoardUI `rounded-2xl` / beautifului.dev `chip 6 · control 8 · card 10 · window 14` / §8 裁定 6px 控件 + 10px 卡片） | **中高** | **一律以 §8 令牌为准**，移植时把外部 token 全部改指 `--qp-*`，不允许保留任何外部色值/圆角。**v1.2 的低成本退路**：beautifului.dev 的 `--font-sans` fallback 本就是 `ui-sans-serif,system-ui,sans-serif` → **把 `--font-inter` 指向系统栈即可，无需逐组件覆盖**；等宽侧同理（fallback 已含 `"SF Mono"`）。建议 CI grep 门禁保留（"字体族不得出现 Inter/Geist/JetBrains"） |
| R6 | 授权污染：误抄 beUI Pro / BoardUI Pro / beautiful-ui-vue 代码 | **高** | 白名单制：仅 **beUI 免费层(MIT)** + **beautifului.dev(MIT，仅站点自述、无仓库背书)** + **BoardUI 免费层基础控件(MIT)** + **assistant-ui(MIT)** + **kansho-ui(MIT，仅分类法)** 可进代码；Pro 与 Vue 站**只看图不取码**。**v1.2 修正**：① `beautiful-ui-vue` 的授权已核实为 **MIT**（GitHub 仓库 SPDX），v1.1 记的"授权未声明"作废，但它仍是 Vue 3 专用故不作组件源码来源；② **Agents Kit 的逐件授权标记不齐**（只有 Beautiful UI 稳定标 MIT，beUI/Prompt Kit 条目多无授权标记）→ 从它取用任何组件前须回溯到原始库确认授权；③ 每个移植文件头部注明出处与授权 |
| R7 | `bailianTheme` 不透明对象反压色板覆盖 | 中 | 期 0 首日 spike：验证 `{...selectedTheme}` 展开后 `theme.token` 覆盖是否生效；退路为逐 key 覆盖或放弃 spread |
| R8 | 候选库普遍**不带消息列表虚拟化**，1,000+ 消息会话卡顿 | 中 | 明确自建：`react-window` `VariableSizeList` 包裹（侧边栏已有同构实现可参照） |
| R9 | 无视觉回归时靠人工巡检 | 中（已缓解） | 原 spec R3 决策已批准 Playwright 基线；本期 2 组合，成本低 |
| R10 | 插件契约被破坏（若后续仍要升 antd） | 中 | §3-C6 白名单收敛前置；`plugin.json` 补 `antd_version` 校验 |
| R11 | 候选库维护风险：**beautifului.dev（被推荐为视觉与 token 主源）无 GitHub 仓库、无 npm 包、无 registry、无 star/版本号/维护者信息、无 issue 通道**，授权仅体现为 footer 的 "MIT License" 链接与 `/license` 路由，组件只能**逐页从站点复制**；BoardUI 44 commits / 2026-09-01 建 / 不接受 PR；kansho ★3 / 4 commits / solo | **中高** | ① **移植即内化**：copy-paste 模式本就是 "own the code"，落库后不再依赖上游，故维护风险转化为**一次性快照风险**；② 移植时必须保存**来源快照**（URL + 抓取日期 + 授权声明原文）入 `console/src/components/ai/LICENSES.md`，以备授权追溯（配合 R6）；③ 因无仓库 → **无法感知上游的安全/无障碍修复，相关问题由本项目自行负责**，须在期 0.6 验收中加一轮 a11y 与 XSS 自查；④ kansho-ui 与 BoardUI **不作为源码主源**，前者仅取分类法、后者仅取免费层个别组件 |
| R12 | 7 语言包遗漏 | 低 | 每期 i18n key 清单化；扩展 `i18n.test.ts` 为 key 完整性校验 |
| R13 | ~~**§7.2 约束 3 的 `@theme inline` 桥接是未验证假设**~~ **【v1.2 已关闭】** | ~~高~~ → **已消除** | v1.1 的原文：官方 functions-and-directives 页只演示在 `@theme` 内定义**静态值**，未记录引用既有 CSS 变量的写法；采用 `@theme inline` 的唯一依据是 kansho-ui README 的一句间接描述。<br>**v1.2 结案**：`beautifului.dev` 的生产 CSS 产物给出直接物证——theme 层写 `--color-page:var(--page)`，编译出的 utility 是 `.bg-page{background-color:var(--page)}`（**就地展开、不经 `var(--color-page)`**），这正是 `@theme inline` 的行为特征。另有两个独立佐证：BoardUI 官方 `/docs` 写明 "Tailwind CSS v4 (**CSS-first config via `@theme`**)"、kansho-ui README 的 `--kit-*` "exposed through `@theme inline`"。→ **桥接可行，R13 关闭。** spike (a) 的剩余验证范围缩小为"环境适配"（antd `prefixCls` 共存 / Vite HMR / `prefix(tw)` 不撞名），见 §7.2 约束 3 |
| **R14** | **色彩空间风险（v1.2 新增）**：beautifului.dev 全部色值以 **`oklch()`** 书写（21 个语义变量 × 明暗两套）。本项目 §8 裁定与 antd `ConfigProvider.token` 均用 **hex**。若直接把 oklch 传给 antd 5 的 cssinjs，**`@ant-design/colors` 的 `generate()` 是否能解析 oklch 未核实** —— 不解析则派生色板静默失败或抛错 | **中** | ① **令牌层对外一律暴露 hex**（§5.1.2 的换算表已完成，且已与 Vue 复刻站的手写 hex 交叉验证一致）；② oklch 仅在需要派生时局部使用；③ 派生优先用 CSS 原生 **`color-mix()`**（Vue 站已示范，MIT），不依赖 antd 的色彩算法；④ spike (a) 中加一条：把 `--qp-accent-primary` 传进 `ConfigProvider` 后验证 `colorPrimaryHover` 等派生 token 是否生成正确 |
| **R15** | **期 3 成本分母不可复现（v1.2 新增）**：v1.1 §2.2 记"硬编码颜色 **5,598 处 / 230 文件**"，本轮用四种口径（src 全色值形态 1,514 / src 仅 hex 944 / 整个 console 含 html 1,051 / TSX 内联 113）**均无法复现**，量级差 3.7 倍。期 3「功能页令牌化」的 **21–31 人日**正是以该数为分母 | **中** | ① 开工前用一条固定命令重新定义口径（是否含 `.less` 变量定义行、是否含 `transparent`/命名色、按处还是按行）；② 重算期 3 人日；③ 在此之前，§10.2 合计 **78–116 人日中期 3 的那一段视为不可靠**，其余各期不受影响（它们的规模依据是文件数与行数，已复核）。**注意 v1.1 §10.2 的期 3 分域拆分（Settings ≈1,380 / Agent ≈1,000 / …）合计 ≈3,560，与 5,598 本身也对不上**，说明 v1.1 内部已有口径不一致 |
| **R16** | **assistant-ui standalone 覆盖率未验（v1.2 新增）**：本轮只核实了 `approval-card` 一个元素有 "Standalone (no runtime)" 分节。§7.1 的"一主一补"结构把 **16 个元素**寄望于它，若其中多数只有 "With a runtime" 路径，则补充源失效，`checkpoint-history` / `trace-waterfall` / `subagent-list` / `cost-meter` 等须回退为自建 | **中** | ① 列为 **spike (f)**，开工前抽查 §6.1 列的 16 个 slug（`curl -H "Accept: text/markdown" …/elements/<slug>` 后 grep `Standalone (no runtime)`）；② 抽查不通过的元素改为自建，成本按 §10.1 的"气泡层"行内消化；③ **在 spike (f) 结案前，不得把 assistant-ui 的 standalone 用法写入实施计划** |

---

## 12. 待拍板 → **已拍板（2026-09-28，见 §12.2）**

| # | 事项 | 说明 |
|---|---|---|
| **P1** | **是否采纳 Stack 1**（保留 antd 5 + 退出 `@agentscope-ai/chat` + copy-paste 源码 + **样式引擎按 spike (e) 结果定**：Tailwind v4 限域 或 Less 语义类）？ | 本文档的核心结论。若否，需重开 Stack 2（antd 6 + Ant Design X）评估，成本 +23–38 人日，且须先过 §10.3 的四条前置阻塞（第①条：antd 6 发布状态本身就未核实） |
| **P2** | **React 18 → 19 是否本期做**？ | beUI 源码为 React 19 编写（R3）。选项：**(c) 推荐——主源改用 beautifului.dev + BoardUI，两家均未声明 React 版本要求（回检核实），本期不动 React**；(b) 降级移植 beUI 源码到 18（逐个核 `use()`/Actions/`useOptimistic`/ref-as-prop）；(a) 本期升 React 19（需独立评估，antd 5.29 与 `@agentscope-ai/design` 对 React 19 的兼容性未知）。**注意：选 (c) 即等于在 P3 里把 beUI 降为补充源——P2 与 P3 是同一个决定，请一起拍** |
| **P3** | **源码主源的取舍**：beautifului.dev 21 件（**默认暗色紧凑、唯一给出 props 文档、语义 token 与 `--qp-*` 同构**）vs beUI 免费 17 件（AI 专项覆盖最全但 React 19 + Geist 字体）vs BoardUI 免费 62 项（400+ token + React Aria 无障碍好，但 AI 组件多在 Pro） | **回检后权重上调 beautifului.dev**：§8.1 已实测其 ~23 个语义 utility 与 7 个 CSS 变量和本文档的 `--qp-*` 分类**同构**，移植时 class 名可原样保留、只改变量值——这把"以它为视觉主调"从**审美偏好**变成**工程降本**，且与 `console/design/` 已实测参考一致。建议**以 beautifului.dev 为主源**（视觉 + token + 多数组件），beUI 仅补它缺的 AI 专项件（Approval Card / File Diff / Streaming Response），BoardUI 仅补 App Shell / DataTable。**三源并用的一致性管理成本（R5）取决于 spike (e)**：若判定 beautifului.dev 为手写 CSS，则不需要 Tailwind，三源统一走 Less 语义类，R5 与 R2 同时降级；若判定为 Tailwind 生成，则须接受"外部 token 一律改指 `--qp-*` + 逐组件覆盖字体"的管理成本 |
| **P4** | **是否给 QwenPaw 自己的 AI 组件库做 Agent 直取通道**（`SKILL.md` + `component-registry.json` + `llms.txt`）？ | 五个候选库都在做这件事（assistant-ui `llms.txt`、beUI Agent Skill、BoardUI MCP server、beautiful-ui-vue agent 通道、kansho shadcn registry）。这对"编码 Agent 自行装配 UI"是直接收益，约 1–2 人日 |
| **P5** | 色板数量最终确认 | 已定"架构支持多色板、本期 1 套"。需确认本期这 1 套就是 `#4B3FE3`，以及橙 `#FF7F16` 的清退是否允许在本期产生可见的品牌色变化 |
| **P6** | 语音实时 UI 是否纳入本期 | 后端 `app/channels/voice/channel.py` 正在改，但前端只有 `WhisperSpeechButton`（录音转写）。若要做实时语音会话，Agents Kit 的语音线（8 个 families）是唯一成体系参考，需另立项 |

### 12.1 v1.2 逐项建议与拍板请求

> 上表为 v1.1 原文，保留不改。本节是 v1.2 的**推荐答案**——每项给出建议、依据、以及**需要你明确回答的问题**。

| # | **v1.2 建议** | 依据 | **需你拍板的问题** |
|---|---|---|---|
| **P1** | **采纳 Stack 1**（保留 antd 5 业务页 + 退出 `@agentscope-ai/chat` + copy-paste 源码 + **Tailwind v4 限域**） | spike (e) 已结案，样式引擎不再有悬念；八候选全 Tailwind，`@theme inline` 桥接已由生产产物证实（R13 关闭）；antd 6 路线仍被 C1/C6 双闸门卡住且本期零视觉收益 | **是否确认 Stack 1？** 若否，须重开 Stack 2 评估并接受 +23–38 人日与 §10.3 四条前置阻塞（其中"antd 6 发布状态"至今未核实） |
| **P2** | **本期不动 React**（选项 c′）：主源 beautifului.dev（无版本门槛）+ assistant-ui 按件摘取；beUI 的 17 件**降为视觉规格参考**，不作源码来源 | BoardUI 已确认要求 React 19 → v1.1 选项 (c) 的双源退路断了一条；beautifului.dev 是八者中唯一无 React 版本门槛的可摘件源；升 React 19 须先确认 antd 5.29 与 `@agentscope-ai/design@1.0.29` 的兼容性（**未知**） | **是否接受"本期不升 React 19、beUI 只看不抄"？** 若你更想要 beUI 的动效质感，则须接受 (b) 降级移植或 (a) 升 React 的额外成本 |
| **P3** | **一主一补两参考**：**主源 beautifului.dev**（视觉 + 令牌架构 + 21 件）· **补充 assistant-ui**（standalone 摘件，补 16 个主源没有的元素）· **参考 beUI / BoardUI**（只取视觉规格，不取源码） | beautifului.dev 的令牌体系实测最完整（21 变量 + 6 阴影 + 4 圆角 + 9 动画 + 42 utility）、`--spacing` 4px 与裁定一致、字体 fallback 本就是系统栈；assistant-ui 是 MIT + ★12,333 + 127 元素，且 standalone 用法有官方文档；beUI/BoardUI 均要求 React 19 | **① 是否确认以 beautifului.dev 为主源？**<br>**② 控件圆角裁定改 6px → 8px 是否同意？**（不改则移植组件逐个被覆盖，白付工时）<br>**③ 是否接受 assistant-ui 作为补充源码来源**（受 spike (f) 约束）？ |
| **P4** | **做**，且**提前到期 0.6 内一起做**（1–2 人日） | 五个候选库全部在做（assistant-ui `llms.txt`、beUI Agent Skill、BoardUI MCP server、beautiful-ui-vue agent 通道、kansho shadcn registry）；本项目组件库一旦建好，让编码 Agent 能直取源码可避免后续重复"问一遍组件长什么样" | **是否批准在期 0.6 内产出 `console/src/components/ai/SKILL.md` + `component-registry.json` + `llms.txt`？** |
| **P5** | **色板确认 `#4B3FE3`；橙 `#FF7F16` 本期降 legacy 分批清退；控件圆角改 8px；运行态 `--run` 固定 `#624AFF` 不变** | 橙的可见变化不可避免（它当前写死在 `App.tsx` 与 51 个文件）；8px 的依据见 §8.1 修正 1（`chip 6 / control 8 / card 10 / window 14` 四级自洽，且与 `console/design/` 侧边栏规格的 8px 一致） | **① 确认本期 1 套色板 = `#4B3FE3` × 明暗？**<br>**② 确认橙色清退允许产生可见品牌色变化？**<br>**③ 确认控件圆角 6px → 8px？** |
| **P6** | **本期不做**，另立项 | 前端只有 `WhisperSpeechButton`，缺整条实时语音 UI；Agents Kit 的语音线（8 families）可作参考但需独立设计；本期已有 78–116 人日的盘子，再加语音线会稀释 | **是否同意语音实时 UI 移出本期、单独立项？** |

> **另有两项 v1.2 新增、需你确认的口径问题**：
>
> - **Q1（色彩空间）**：令牌层对外**只暴露 hex**、派生用 CSS `color-mix()`，是否同意？（不同意则须走 oklch，进而承担 R14 的 antd cssinjs 兼容风险）
> - **Q2（期 3 成本）**：v1.1 的"硬编码颜色 5,598 处"不可复现（R15）。**是否接受"期 3 人日待口径确认后重估"**，即本期先只承诺期 0 / 0.5 / 0.6 / 1 / 2 的人日，期 3 另议？

#### 12.2 拍板记录

**2026-09-28 · 用户回复原文："确认。"**

> **记录方式说明**：该回复是对 §12.1 建议表（P1–P6）与 Q1/Q2 的**概括性确认**，未逐项展开。据此把 §12.1 的建议**全部落账为已拍板**。唯一需要额外留意的是 **P3② / P5③（控件圆角 6px → 8px）**——它是本轮**唯一改动 §8 既有"已拍板"裁定**的一项，已在下表单独标出，若要推翻只需改回 6px，不影响其余决策。

| 项 | 落账结论 |
|---|---|
| **P1** | **✅ 采纳 Stack 1**：保留 antd 5 业务页 + 退出 `@agentscope-ai/chat` + copy-paste 源码 + **Tailwind v4 限域**（仅 `console/src/components/ai/`）。Stack 2（antd 6 + Ant Design X）继续独立立项 |
| **P2** | **✅ 本期不升 React 19**。beUI 的 17 件 AI Agents 与 BoardUI 组件**只作视觉规格参考，不取源码** |
| **P3 ①** | **✅ 主源 = beautifului.dev**（视觉 + 令牌架构 + 21 件组件） |
| **P3 ②** | **✅ 控件圆角 6px → 8px**（四级：`chip 6 / control 8 / card 10 / window 14`）。⚠ **这是本轮唯一改动 §8 既有裁定的项**，§8 正文与 §8.1 映射表须同步更新 |
| **P3 ③** | **✅ 补充源 = assistant-ui**，按件摘 standalone 源码。**附条件**：受 **spike (f)** 约束——只验了 `approval-card` 一个（1/127），其余 16 个 slug 抽查通过前不得写入实施计划（R16） |
| **P4** | **✅ 期 0.6 内产出** `console/src/components/ai/SKILL.md` + `component-registry.json` + `llms.txt`（1–2 人日） |
| **P5** | **✅ 本期 1 套色板 = `#4B3FE3` × 明暗**；**✅ 橙 `#FF7F16` 降 legacy 分批清退，允许产生可见品牌色变化**；**✅ 运行态 `--run` 固定 `#624AFF` 不随色板变化**（此项 v1.1 已定，重申） |
| **P6** | **✅ 语音实时 UI 移出本期，另立项** |
| **Q1** | **✅ 令牌层对外只暴露 hex**；派生用 CSS 原生 `color-mix()`（技法取自 MIT 的 `beautiful-ui-vue`），不依赖 antd 的色彩算法 → **R14 由此受控** |
| **Q2** | **✅ 期 3 人日待口径确认后重估**。本期先只承诺期 0 / 0.5 / 0.6 / 1 / 2 + 集成回归的人日（**57–85**），期 3 的 21–31 人日**暂不入承诺**，待 spike (g) 定死颜色口径后另议 |

**据此生效的结构性结论**：§7.1 的目标栈与"**一主一补两参考**"来源结构已批准；§8.1 的 v1.2 修正 1（圆角 8px）由"建议"升为"裁定"；§10.2 的合计口径改为**本期承诺 57–85 人日 + 期 3 另议**。


---

## 13. 验证方式

本文档为评估文档，验证 = **事实可追溯**：

1. **§2 / §3 每条数字与路径**可复核：`grep -rn "@agentscope-ai/chat" console/src`、`cat console/node_modules/@ant-design/x/package.json`、`cat console/node_modules/@agentscope-ai/design/package.json`、`grep -c "message\." -r console/src`
2. **§5 / §5.0 / §5.1 每格授权/版本/价格**均来自官网与 GitHub 仓库页原文，抓取日期为 **2026-09-25 / 2026-09-26（v1.0–v1.1）与 2026-09-28（v1.2）**。**完整 URL 清单已统一收归 §17 参考文献**（含产物级 URL、markdown 接口、抓取失败项），本节不再重复列举，以免两处不一致。
   - v1.1 原列的链接中，**一处已被 v1.2 推翻**：`https://tycoding.github.io/beautiful-ui-vue/` 当时标注"授权未声明"，现已由其源仓库 <https://github.com/tycoding/beautiful-ui-vue> 的 GitHub SPDX 核实为 **MIT**（见 §5.0-⑤）。
   - v1.1 原列的 `https://www.assistant-ui.com/elements/thread` 本轮未重抓；元素级信息改由 **`llms.txt` + `Accept: text/markdown`** 取得（见 §17.3）。
   - **Tailwind v4 语法依据**（§7.2 全部引自官方，非记忆）见 **§17.4**：`/docs/preflight`（省略 preflight 导入 + `source(none)` / `prefix(tw)` / `theme(static)` 修饰符）、`/docs/functions-and-directives`（`@source` / `@theme` / `@custom-variant` / **`corePlugins` 等在 v4.0 不受支持**）、`/docs/dark-mode`（`@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *))`）。
3. **§8 token 裁定**须做一次"两套原型 HTML 逐令牌比对"（`console/design/sidebar-prototype/index.html` vs `console/prototype/design-system.html`），确认无第三套遗漏值；§8.1 的映射表须与 `--qp-*` 定义逐项对齐
4. **§10 成本**的每个规模数字必须来自 §2 实测表，不得凭空估。**§0 与 §10.2 的合计必须一致**（v1.0 曾不一致，v1.1 已统一为 78–116）
5. **开工前必做 spike**（决定期 0/0.5 的实际人日、以及 P2 的答案）：
   - **(a) Tailwind v4 限域 + 令牌桥接的环境适配**（决定期 0.5 能否落地）：隔离分支按 §7.2 六条约束配置——省略 `preflight.css` 导入、`source(none)` + `@source` 限定 `components/ai/`、`@custom-variant dark`。**v1.2 缩小验证范围**：`@theme inline` 引用 `var(--qp-*)` 的**语法可行性已由 beautifului.dev 的生产产物证实（R13 关闭）**，故 (a) 现在只需验证三件环境事项——① 与 antd 5.29 + `prefixCls="qwenpaw"` 的 cssinjs **注入顺序无冲突**；② `@source` 指向 `components/ai/` 后 **Vite HMR 正常**；③ 若启用 `prefix(tw)`，与 `.module.less` 的类名**确实不撞**
   - **(b) React 18 兼容性**：移植 1 个 beUI 免费组件（建议 `Approval Card`）到 React 18，验证 R3；同时移植 1 个 beautifului.dev 组件作对照（它未声明版本要求，预期直接可用）
   - **(c) `bailianTheme` 覆盖**：验证 `{...selectedTheme}` 展开后 `theme.token.colorPrimary` 覆盖是否生效（R7）
   - **(d) 虚拟化**：用 `react-window` 包裹 1,000 条消息的最小 demo，验证 R8
   - **(e) beautifului.dev 样式体系判定 —— 【v1.2 已结案】**：~~抓该站样式表，判定 ~23 个语义类是 Tailwind v4 `@theme` 生成还是手写 CSS~~。**2026-09-28 结案，判定为 Tailwind v4 + `@theme inline`**。证据：CSS 产物（91,260 字节）含 `@layer theme{:host,:root{--spacing:.25rem;…}}`、67 个 `--tw-*` 变量、完整 preflight，且 `.bg-page{background-color:var(--page)}` 直接引用外部变量（`@theme inline` 的编译特征）。→ **"若为手写 CSS 则期 0.5 整期省去"的最优分支不存在，Tailwind v4 是既定成本**；同时 R13 关闭、G1 定价完成
   - **(f) assistant-ui standalone 覆盖率抽查**（**v1.2 新增，对应 R16**）：对 §6.1 列出的 **16 个 slug** 逐个执行 `curl -H "Accept: text/markdown" https://www.assistant-ui.com/elements/<slug>` 后 grep `Standalone (no runtime)`，统计覆盖率。**若覆盖率低，§7.1 的"一主一补"结构须重估**——补充源失效意味着 `checkpoint-history` / `trace-waterfall` / `subagent-list` / `cost-meter` 等改为自建，成本回到 §10.1 的"气泡层"行内消化
   - **(g) 期 3 颜色口径重定义**（**v1.2 新增，对应 R15**）：v1.1 的"硬编码颜色 5,598 处 / 230 文件"用四种口径均无法复现（本轮最大口径 1,514 处 / 166 文件）。**开工前须先定死口径**（是否含 `.less` 变量定义行、是否含 `transparent` 与命名色、按处还是按行），再重算期 3 的 21–31 人日。在此之前 §10.2 的期 3 估算不可信
6. **§9 映射表 + §9.1 props 对撞表**在实施时逐行转为工单，每行须标注"**逻辑来源文件 + 规格来源库 + 授权出处 + 抓取日期**"四项，缺一不得开工（控 R6、R11）
7. **§9.1 的证据边界**：只拿到 21 件中的 6 件 props，其余 15 件与另外七库的 props 均未知。实施每行前须先打开源码确认 props，不得据本节推断
8. **矩阵维度完整性**（v1.1 新增）：§4 声明的 **D1–D16 必须在 §5 与 §5.1 两个表中逐行齐备、无空格**；每个"派生评估行"（D5/D10/D12/D13/D14）须在行标题上标注其派生来源，格内涉及未抓到原文的论断须标 **推断** 或 **未声明**。**加这一条的原因**：v1.0 的 §5 只打了 11 个维度、缺 D5/D10/D12/D13/D14 整行，而当时的 §13 没有这项检查，缺漏因此未被察觉——直到 v1.1 自查才补上（见 §15 第 15 处缺陷）。后续任何新增候选库，都须按 16 个维度全打分后才能进入 §6/§7 的推荐论证

---

## 14. 交付物清单

| 阶段 | 交付物 |
|---|---|
| 评估（本文档） | `docs/console-ui-selection-assessment.md` |
| 期 0 | `console/src/styles/tokens/` · 扩展 `ThemeContext` · `pages/Settings/Appearance/` · 第三方主题桥接 · `color-triage.csv` · Playwright 基线 · `/os` 冒烟记录 · **§8.1 令牌映射表落地为 `--qp-*` 定义文件**（v1.1 记 18 行；**v1.2 应以 §5.1.2 的实测全量清单为准：21 个语义基色变量 + 6 阴影 + 4 圆角 + 9 动画 + 42 个语义 utility**，含 `ink`/`text` 命名取舍结论与圆角 8px 新裁定） |
| 期 0.5 | **Tailwind v4 限域配置**（§7.2 六条约束）+ CI 门禁 script。**v1.2：spike (e) 已结案判定主源为 Tailwind v4 + `@theme inline`，故 v1.1 设想的"判定为手写 CSS → 用 Less 实现 ~23 个语义类"分支已排除，无需保留** |
| 期 0.6 | `console/src/components/ai/` 组件库（含每个文件的授权出处头注）· **`console/src/components/ai/LICENSES.md` 来源快照台账**（每个移植文件记 URL + 抓取日期 + 授权声明原文，R11 缓解项）· **a11y 与 XSS 自查记录**（R11 ③）· **§9.1 props 对撞表转成的逐行工单**（每行标"逻辑来源文件 + 规格来源库 + 授权出处 + 抓取日期"四项）· 字体/字距归一记录（R5）· 可选 `SKILL.md`/`component-registry.json`（取决于 P4） |
| 期 1 | 重构后的 `Sidebar.tsx`/`SidebarSessionList.tsx`/`Header.tsx` · 宽度拖拽 hook · 铃铛承接位 · 删除 `sidebarModeStore` · i18n 7 语言 |
| 期 2 | 流式状态机 · 气泡层 · Sender · Welcome · 虚拟化 · 瘦身后的 `pages/Chat/index.tsx`(<600 行) · 删除 `ChatSessionDrawer` · **删除 `@agentscope-ai/chat` 依赖** · **同步删除 `console/src/test/chat-mock.ts`** |
| 期 3 | 3a–3e 各域令牌化 + grep 门禁 + Playwright 基线更新 |
| 集成 | Tauri 打包验收记录 · 2 组合主题巡检记录 · 六类聊天核心场景回归记录 |

---

## 15. 修订记录

| 日期 | 内容 |
|---|---|
| 2026-09-25 | 初稿。基于实测（5,598 处硬编码 / 230 文件 / 327 测试 / 337 CSS 覆写选择器 / ~150 处静态 message）+ 七个候选库官网与 GitHub 仓库页逐站抓取 + 六项决定性约束（C1–C6）编制。推翻原 spec 的 D4（不替换 SDK）；裁定 `console/design/` 与 `console/prototype/` 的 token 冲突；建议本期不升 antd 6。 |
| 2026-09-26 | **回检修订 v1.1**。应"核实全文是否基于七站真实抓取内容、而非抓取受阻期间的空想"的要求，把每条关于外部库的论断逐条回比官网原文。**结论：七库的授权/框架/版本/价格/组件清单/活跃度数据全部命中原文，无凭空编造；抓取受阻期间写下的 2 条错误先验（"beUI 是 Vue 系"、"BoardUI 可能框架无关"）因当时标注了未核实，已在落盘前被实测推翻，未进入结论。** 共修正 14 处缺陷：<br>**2 个 P0（硬错误）**——① §0 成本漏加期 0/0.5/0.6 共 15–22 人日，且 §10.2 用一句事后编造的"乐观口径"调和，现改为 78–116（含 antd 6 为 101–154）并如实列七期构成；② §7.2 按 **Tailwind v3** 语法（`corePlugins.preflight:false` / `content` 数组 / `darkMode:['selector']`）写规范，而三家推荐源都要求 v4，现全部改为 v4 CSS-first 写法（引官方三页核实，非记忆），并同步修正 R2 与 spike (a) 中残留的 v3 表述。<br>**5 个 P1（实质缺漏）**——③ 新增 §5.1：beautifului.dev 在 §6/§7/§9 被当作优先级最高的规格来源（§9 引 9 次）却未经同一把尺子打分，现补齐 D1–D16；④ G1 加限定（清单内 7/7 确为 Tailwind，beautifului.dev 用自定义语义 utility、是否依赖 Tailwind 待判）；⑤ G3 补入 beautifului.dev（含 `"use client"` 与 `self.__next_f`）；⑥ §8 明示"不引 Inter"的代价（三个推荐主源无一使用裁定的系统字体栈），R5 升为中高、期 0.6 加字体归一动作；⑦ R11 升为中高并披露 beautifului.dev 无仓库/无 npm/无 star/只能逐页复制。<br>**7 个 P2（表述与引用瑕疵）**——`§7-G4` → `§3-C1`/`§3-C6`；beUI 免费层证据链改为实测依据；beUI Pro blocks 数两值并存；"忠实复刻"改为"自称 recreation、同一性未核实"；`beautiful-ui-five.vercel.app` 标注抓取失败；换 lucide-react 注明属 antd 6 期；antd 6 发布状态标注为间接推断。<br>**补入 5 项增量事实**——新增 §8.1（beautifului.dev 完整语义 token 体系与 `--qp-*` 同构，把视觉主源从审美偏好变为工程降本）、§9.1（6 件组件的 props 级对撞表 + 状态词表，含证据边界声明）、R13（`@theme inline` 桥接是未验证假设）、spike (e)（判定 beautifului.dev 语义类是否 Tailwind 生成——**优先级最高，若为手写 CSS 则无需引入 Tailwind，期 0.5 省去、G1/R2/R13 同时消解**）、§10.3 第①条前置阻塞。<br>另在文档头部补**范围声明**（本文档是选型评估，不含实施计划）。 |
| 2026-09-26 | **v1.1 自查阶段追加发现的第 15 处缺陷（不在上述 14 处清单内）**：§4 声明了 D1–D16 共 **16** 个评估维度，但 v1.0 的 §5 矩阵只打了 **11** 个——**D5 主题化 / D10 自实现难易度 / D12 桌面端约束 / D13 无障碍与 i18n / D14 渐进迁移**五行整行缺失，§5.1 亦缺 D5。此缺漏由 v1.1 修订的自查发现——**注意 v1.0 的 §13 并没有这项检查**（原第 3 项讲的是 token 比对），所以缺漏当时无从被察觉；本次已把"D1–D16 逐行齐备"补为 **§13 第 8 项**作为长效检查。<br>**补齐方式（重要）**：这五行**无法靠再抓一次页面补全**——D5/D10/D12/D13/D14 本就是评估判断而非页面原文。因此补入时在 §5 引言明确划分**两类行**：「原文实录行」（D1/D2/D3/D4/D6/D7/D8/D9/D11/D15/D16，页面原文，非推断）与「派生评估行」（D5/D10/D12/D13/D14，**由已实录的 D4/D9/D11/D16 推导，属本文档判断**），并在每个派生行的行标题上直接标注派生来源。凡派生行内涉及未抓到原文的具体论断（如 beUI/kansho 底层是否为 Radix、WCAG 等级），逐格标 **推断** 或 **未声明**，避免把判断伪装成实测。<br>补齐后 §5 与 §5.1 均为 D1–D16 全覆盖（各 16 行 + 定位行）。 |
| 2026-09-28 | **第二轮回检 v1.2**。方法升级：不再只读渲染后的页面文案，改为**直接抓编译产物（CSS bundle）与厂商的 markdown/llms.txt 接口**。八站全部重抓；GitHub 五仓库的授权改由页面内嵌 JSON 的 `spdxId` 核实（`api.github.com` 与 `raw.githubusercontent.com` 本轮均被 TLS 重置）。<br>**3 个 P0（推翻 v1.1 的核心判断）**——① **assistant-ui Elements 可摘件**：官方 `/elements/approval-card` 明写 "Standalone (no runtime): the element is a controlled display: you own `state` and decide what each button does"，v1.1 的 "has no standalone form" 与 D16=不可 / D14=差 全部作废，§6.1 与 §7.3 相应重写，它从"仅命名词典"升为"可按件摘取源码的补充源"；② **BoardUI 要求 React 19**：官方 `/docs` 的 Tech stack 第一条即 React 19，v1.1 §6.4-G2 与 §12-P2 记的"未声明 React 版本要求"被推翻，P2 选项 (c) 的双源退路断一条；③ **spike (e) 结案**：beautifului.dev 确为 **Tailwind v4 + `@theme inline`**（决定性证据 `.bg-page{background-color:var(--page)}`），v1.1 设想的"若为手写 CSS 则期 0.5 整期省去"最优分支**不存在**。<br>**同时关闭 R13**（`@theme inline` 桥接由生产产物直接证实，不再是未验证假设），**修正 §5.1 三处事实**：令牌清单 7→**21** 变量 / ~23→**42** utility / 6→**9** 动画，圆角三级→**四级**（`chip 6 · control 8 · card 10 · window 14`，故 v1.1 把 `rounded-control` 对应"裁定的 6px"是错的），`--accent` 实测 **`#0285FF` 亮蓝**而非项目品牌紫。<br>**其他修正**——④ `beautiful-ui-vue` 授权由"未声明"改为 **MIT（GitHub 仓库 SPDX，★12）**，且其实测**不是 Tailwind** 而是 Vue SFC scoped + Lightning CSS（`--tw-*` 计数为 0），中性色板与 React 原站**七项逐位相同** → 同一性由推断升为技术证据；⑤ BoardUI 的 "400+ 语义 token" 三处页面均未复现 → 降为未核实，其 `data tables` 明属 **Pro**（v1.1 记的"Data Table 免费"作废），`app-shell`/`agent-log`/`theme-toggle` 三个 slug 已不存在；⑥ beUI Components 42→**44**，免费归属由**推断升为官网 FAQ 明示**；⑦ beUI Pro 的 blocks 分区累加为 **159**，与首页宣称的 "220+ premium blocks" 不符；⑧ Agents Kit 来源清单漂移（新增 `beUI`/`Effects`，`Libraries.dev` 消失），且其逐件标注的是**来源**不是**授权**。<br>**本地基线重测**——TS/TSX 951→**995** 文件、183,180→**195,789** 行；测试 327→**356**；`.module.less` 102→**104**；`Chat/index.tsx` ~3,800→**4,148** 行；`:global` 文件 37→**39**。**并披露 v1.1 的"硬编码颜色 5,598 处 / 230 文件"用四种口径均不可复现**（本轮最大口径 1,514 处 / 166 文件），故新增 **R15** 与 spike (g)，期 3 的 21–31 人日在口径定死前视为不可信。<br>**新增**——**R14**（oklch 与 antd cssinjs 的色彩空间兼容未核实）、**R15**（期 3 成本分母不可复现）、**R16**（assistant-ui standalone 覆盖率只验了 1/127）、**spike (f)/(g)**、**G5**（色彩空间门槛）、**§12.1**（P1–P6 逐项建议 + Q1/Q2 两个口径问题）、**§16**（本轮证据日志 E1–E6）。<br>**§7.1 来源结构由"三源并用"收敛为"一主一补两参考"**：主源 beautifului.dev、补充 assistant-ui（standalone 摘件）、参考 beUI + BoardUI（只取视觉规格不取源码）；R6 授权白名单相应从 5 项缩到 3 项 |
| 2026-09-28 | **v1.2 拍板落账 + 参考文献归集**。<br>**① 拍板（§12.2 新增）**：用户对 §12.1 的 P1–P6 建议与 Q1/Q2 回复**"确认。"**，据此全部落账——采纳 Stack 1、本期不升 React 19、主源 beautifului.dev、补充源 assistant-ui（附 spike (f) 条件）、期 0.6 内做 Agent 直取通道、本期 1 套色板 `#4B3FE3` × 明暗、橙 `#FF7F16` 降 legacy 允许可见变化、`--run` 固定 `#624AFF`、语音 UI 移出本期、令牌层对外只暴露 hex + 派生用 `color-mix()`、期 3 人日待口径确认后重估。<br>**② §8 裁定变更（本轮唯一）**：**控件圆角 6px → 8px**，确立四级刻度 `chip 6 / control 8 / card 10 / window 14`。已同步写入 §8 正文；§8.1 的 v1.2 修正 1 由"建议"升为"裁定"。<br>**③ §10.2 口径变更**：因 Q2 通过，本期承诺人日改为 **57–85**（期 0 + 0.5 + 0.6 + 1 + 2 + 集成回归），**期 3 的 21–31 人日暂不入承诺**，待 spike (g) 定死颜色口径后另议。原合计 78–116 保留为"含期 3 的全量口径"。<br>**④ §17 参考文献新增**：把用户提供的七个站点 URL（按用户给出的原始形式，含 `#loading-state` 锚点）、第八候选 beautifului.dev 及其 `/license` `/harness` 路由、v1.2 本轮实际抓取的**产物级 URL**（两份 CSS bundle、`llms.txt`、`/elements/approval-card` markdown、BoardUI `/docs` 与 `/docs/installation`、五个 GitHub 仓库）、Tailwind v4 三页官方文档、八份仓内文档、以及**六项抓取失败/未采用者**（含 `api.github.com` 与 `raw.githubusercontent.com` 被 TLS 重置）全部归集入 §17.1–§17.6。**§13 第 2 项的重复链接列表已删除，改为指向 §17**，避免两处不一致。<br>**⑤ §17.6 的诚实标注**：两条 404（assistant-ui `/docs/getting-started`、beui.dev `/docs/installation`）是 **v1.1 那轮的记录、本轮未重测**，已明确标注；只有 BoardUI `/docs/theming` 的 404 是本轮实测。<br>**⑥ 一处仍待确认的遗留**：beautifului.dev 的 CSS 文件名带部署标识（`916c3f25c8795666.css?dpl=…`），**重新部署后会变**，§17.3 已注明复核时须先从 HTML 的 `<link rel="stylesheet">` 取当前文件名 |

---

## 16. v1.2 证据日志（2026-09-28 抓取）

> 本节记录 v1.2 每条新证据的**来源 URL / 命令 / 原文片段**，以便复核。凡标 **未核实** 者，表示本轮未取得证据，不得当作事实引用。

### E1 · beautifului.dev 的样式引擎与令牌（spike (e) 结案依据）

- 抓取：`curl -L https://beautifului.dev/`（HTML **648,946** 字节）→ 内含唯一样式表链接 `/_next/static/css/916c3f25c8795666.css`
- 抓取：`curl -L "https://beautifului.dev/_next/static/css/916c3f25c8795666.css"`（**91,260** 字节）
- **判定为 Tailwind v4 + `@theme inline` 的四条原文证据**：
  1. `@layer theme{:host,:root{--font-sans:var(--font-inter),ui-sans-serif,system-ui,sans-serif;--spacing:.25rem;--text-xs:.75rem;--text-xs--line-height:calc(1 / .75);--text-sm:.875rem;--text-2xl:1.5rem;…}}` —— `--spacing` 与 `--text-*--line-height` 的成对命名是 **v4 独有**约定
  2. `--tw-*` 内部变量 **67 个**（去重）
  3. `.bg-page{background-color:var(--page)}` · `.text-ink-2{color:var(--ink-2)}` —— utility **直接引用外部变量**，即 `@theme inline` 的就地展开特征（普通 `@theme` 会生成 `var(--color-page)`）
  4. `@layer base{*,::backdrop,:after,:before{box-sizing:border-box;border:0 solid;margin:0;padding:0}::file-selector-button{…}:host,html{-webkit-text-size-adjust:100%;tab-size:4;line-height:1.5;font-family:var(--default-font-family,…)}}` —— **preflight 存在且未省略**
- 圆角（theme 层原文）：`--radius-chip:6px` · `--radius-control:8px` · `--radius-card:10px` · `--radius-window:14px`
- 阴影（亮色原文）：`--shadow-hairline:0 0 0 1px var(--line)` · `--shadow-btn:0 0 0 1px var(--line-strong),var(--shadow-xs)` · `--shadow-card:0 0 0 1px var(--line),var(--shadow-sm)` · `--shadow-raised:0 0 0 1px var(--line),var(--shadow-md)` · `--shadow-overlay:0 0 0 1px var(--line),var(--shadow-lg)` · `--shadow-inset-field:inset 0 1px 2px oklch(0% 0 0/.12)`
- 阴影（暗色原文）：`--shadow-btn:0 0 0 1px oklch(100% 0 0/.1),0 1px 2px oklch(0% 0 0/.3)` · `--shadow-raised:0 0 0 1px oklch(100% 0 0/.13),0 2px 10px oklch(0% 0 0/.22)` · `--shadow-overlay:0 0 0 1px oklch(100% 0 0/.15),0 8px 28px oklch(0% 0 0/.34)` · `--shadow-inset-field:inset 0 1px 2px oklch(0% 0 0/.4)`
- 动画 keyframes **9 个**：`caret-blink` `eq-bounce` `fade-in` `fade-up` `pixel-on` `pop-in` `records-pulse` `shimmer-text` `spin`
- 暗色机制：产物中 `.dark:` 变体 **52 处**，`[data-theme` 仅 **2 处** → 主用 `.dark` class
- 语义 utility **42 个**：20 `bg-` + 10 `text-` + 3 `border-` + 4 `rounded-` + 5 `shadow-`（逐个类名见 §5.1.2）
- 其余刻度：字号**仅 3 级**（`--text-xs .75rem` / `--text-sm .875rem` / `--text-2xl 1.5rem`）· `--container-md 28rem` / `-3xl 48rem` / `-6xl 72rem` · 缓动 `--ease-out cubic-bezier(0,0,.2,1)` / `--ease-out-strong cubic-bezier(.23,1,.32,1)` / `--ease-link cubic-bezier(.16,1,.3,1)` · `--default-transition-duration:.15s`

### E2 · oklch → hex 换算与跨站交叉验证

- 换算：标准 OKLCH → OKLab → linear sRGB → sRGB gamma，自写脚本（非查表）
- 换算结果（亮 / 暗）：`--page #FAFAFB/#17181A` · `--canvas #F1F2F3/#1C1D1F` · `--surface #FFFFFF/#232427` · `--inset #F7F8F9/#1F2022` · `--field #F2F2F3/#2B2C2F` · `--hover #F4F5F6/#2A2B2E` · `--hover-2 #E7E9EB/#313236` · `--ink #1F2124/#F2F3F4` · `--ink-2 #62656B/#A5A8AD` · `--ink-3 #9A9DA3/#6C6F75` · `--line #ECEDEF/#2E3033` · `--line-strong #E0E2E5/#3A3C40` · `--accent #0285FF/#3D9AFF` · `--accent-ink #0070DD/#7EC0FF` · `--accent-tint #E9F3FF/#3D9AFF` · `--green #199A4D/#3CBB72` · `--orange #EF720D/#F68F3C` · `--red #E3474C/#EE5C61`
- **交叉验证**：`beautiful-ui-vue` 的手写 CSS 中 `--page:#fafafb`、`--canvas:#f1f2f3`、`--surface:#fff`、`--ink:#1f2124`、`--ink-2:#62656b`、`--ink-3:#9a9da3`、`--line:#ecedef` —— **七项与上表换算结果逐位相同**，故换算可信、两站同源可信
- 本项目品牌色换算：`#4B3FE3` → `oklch(49.6% 0.236 276.7)` · `#6A6FFF` → `oklch(61.6% .210 276.8)` · `#624AFF` → `oklch(55.3% .253 280.2)` · `#8080FF` → `oklch(66.1% .184 280.1)` · `#FF7F16` → `oklch(73.1% .184 51.3)`
- Vue 站 CSS：`curl -L https://tycoding.github.io/beautiful-ui-vue/assets/index-CUCUjkO1.css`（**123,008** 字节）→ `--tw-*` 计数 **0**、无 `@layer`、自定义属性 **25** 个、含 `--purple:#7c3aed/#a78bfa`、tint 派生用 `color-mix(in srgb, var(--accent) 12%, transparent)`、字体 `"Inter"` + `"JetBrains Mono"`、圆角为字面量（0/2/3/4/5/6/7/10/11/12/13/14/16/18/22/26px）

### E3 · GitHub 仓库授权与活跃度（替代通道）

- **`api.github.com` 与 `raw.githubusercontent.com`：5/5 全部 `curl: (35) Recv failure: Connection was reset`**（TLS 层重置，各 1 轮）→ **本轮未能读到任何 LICENSE 正文**
- 替代通道：`curl -L https://github.com/<owner>/<repo>` 后解析页面内嵌 JSON
- 结果：**五个仓库全部 `"spdxId":"MIT","name":"MIT License"`** —— `assistant-ui/assistant-ui`、`BoardUI/boardui`、`starc007/ui-components`、`joeyvansommeren/kansho-ui`、`tycoding/beautiful-ui-vue`
- star / fork：assistant-ui **12,333 / 1,207** · BoardUI **534 / 57** · beUI **1,706 / 87** · kansho **3 / 0** · beautiful-ui-vue **12 / 0**
- 提交数：kansho **4 Commits**（页面直接可读）；其余仓库本轮未取 commit 数

### E4 · assistant-ui 的 127 个元素（`/llms.txt` 权威清单）

`activity-graph` `agent-card` `agent-handoff` `agent-plan` `agent-status` `approval-card` `artifact-card` `assistant-modal` `assistant-sidebar` `attachment` `background-inbox` `canvas-split` `chart` `chat-panel` `checkpoint-history` `code-diff` `code-runner` `command-palette` `comparison-card` `composer` `composer-attachments` `composer-context` `composer-mentions` `composer-model-picker` `composer-slash-commands` `composer-trigger-popover` `composer-voice` `computer-use` `confidence-marker` `connection-state` `context-breakdown` `context-display` `conversation-search` `cost-meter` `data-table` `day-separator` `diagram` `directive-text` `document-reference` `draft-restore` `edit-message` `elicitation-form` `empty-state` `error-state` `feedback-dialog` `file` `file-tree` `flow-graph` `follow-up-suggestions` `generative-ui` `geo-map` `guardrail-notice` `heat-graph` `image` `image-gallery` `image-generation` `inline-citation` `job-progress` `launcher-bubble` `link-preview` `loading-state` `logos` `map-answer` `markdown-text` `math-block` `mcp-config` `mcp-server-panel` `media-player` `memory-chips` `mermaid-diagram` `message-actions` `message-branches` `message-pair` `message-queue` `message-timing` `mobile-composer` `model-selector` `number-ticker` `onboarding` `option-list` `orb` `permission-grant` `prompt-library` `question-flow` `quota-banner` `quote` `read-aloud` `reasoning` `reasoning-effort` `recommendation-card` `regenerate-menu` `research-report` `retrieval-chunks` `reviewable-diff` `schedule-card` `score-breakdown` `scroll-anchor` `settings-panel` `shared-conversation` `shiki-highlighter` `sources` `speaker-identity` `spec-sheet` `stopped-run` `streaming-text` `subagent-list` `syntax-highlighter` `task-card` `terminal-block` `thinking-indicator` `thread` `thread-list` `thread-list-sidebar` `thread-search` `timeline` `todo-list` `tool-call` `tool-error` `tool-fallback` `tool-group` `tool-timeline` `tooltip-icon-button` `trace-waterfall` `typing-indicator` `voice-conversation` `web-preview` `web-search`

- standalone 用法的原文（`/elements/approval-card`，以 `Accept: text/markdown` 取得）：
  > "An approval card explains a consequential action before it happens… **With a runtime** the decision flows through the tool call's own approval gate; **standalone you hold the state and answer the callbacks yourself**."
  > "**Standalone (no runtime):** Standalone, the element is a controlled display: **you own `state` and decide what each button does**."
  > 示例 import：`import { ApprovalCard } from "@/components/assistant-ui/elements/approval-card";`

### E5 · 其余各站的原文依据

- **BoardUI** `https://www.boardui.com/docs`：
  > "Tech stack: **React 19** · Next.js 16 (App Router) — **for the showcase site** · **Tailwind CSS v4 (CSS-first config via `@theme`)** · TypeScript · **React Aria Components** — accessibility primitives, **added per-component as needed**"
  > "**Free** — base components (Button, Input, Checkbox, Badge, Avatar, etc.). Permissive license. Open-source. **Pro** — composed blocks, page templates, complex patterns (**data tables**, command menus, charts, dashboards). One-time license fee."
  > "**Source, not dependency** — BoardUI is not a runtime library. When you add a component, its source gets copied into your project — no npm install, no vendor lock-in. You own the code."
  > "designed in **Figma**. Components are translated directly from a master Figma file via the **Figma MCP server**, so design and code stay in lockstep."
  > "A product by **mertcan**."
  `https://www.boardui.com/docs/installation` 提供 **Next.js / Vite / React Router / Astro** 四套并列指南；另载 "React Aria's collection components (Column/Row/Cell) can't …"
- **beUI** `https://beui.dev/`：
  > "**127 components** · Tailwind 4 + React 19" · "Built on **Framer Motion**. Distributed via **shadcn**." · "**MIT licensed** for personal and commercial projects" · "**beUI Pro has a separate paid license**" · "**Do I need Pro to use the free components? No** … The public library works independently of Pro" · "**220+ premium blocks** to build your next product faster"
  `https://beui.dev/components/motion` 导航：**AI Agents 17 / Components 44 / Blocks 23**（并有 `View all (17)` / `View all (44)` / `View all (23)` 计数）
  `https://pro.beui.dev/components`：**$179 lifetime / $129 yearly**；Agents 分区逐项 = Agent Chat Input 4 · Voice Conversation 1 · Questionnaire 2 · Usage Budget 1 · Research Sources 1 · Model Picker 2 · AI Artifacts 2 · AI Thinking Loaders 6 · Agent Builder 1 · Knowledge Base 2（合计 **22**）；Blocks 分区逐项累加 **159**
- **Agents Kit** `https://agents-ui.github.io/agents-kit/components`：
  > "**113** component families" · Collection 导航 = Beautiful UI / beUI / AI Elements / Prompt Kit / BoardUI / Voice Agents / Blocks.so / Effects
  > 逐件标注示例：`Loading State — Beautiful UI · MIT` · `Thinking Orbs — thinking-orbs (MIT), adapted` · `Context usage — Vercel AI Elements (Apache-2.0), adapted` · `Approval Card — Beautiful UI · MIT / beUI · Questions / beUI · Review` · `Task Rows — Beautiful UI · MIT / beUI`
- **kansho-ui** `https://github.com/joeyvansommeren/kansho-ui`：
  > ★**3** / fork **0** / **4 Commits** / **MIT** / **React 19** / **Next.js 16** / **Bun** / "**Do not use npm**" / "**Zero npm dependencies**, and a genuine signature" / "**Figma template is paid**" / "**solo-maintained**" / "**no promise of a fast turnaround**" / **230 source files**

### E6 · 本轮明确标注为「未核实 / 未复核」的项

| 项 | 状态 |
|---|---|
| beautifului.dev 的 React / Next.js / Tailwind **版本要求** | 页面完全未声明 → **未核实**（只能确认其产物依赖 Tailwind v4 语法） |
| assistant-ui 的 **React 版本要求** | 本轮抓取内容中未见 → **未复核** |
| assistant-ui 的 `useChatRuntime` / `useLangGraphRuntime` / `useDataStreamRuntime` | 本轮 llms.txt 中**未出现** → **未复核**（不等于已移除） |
| assistant-ui **127 元素中有多少支持 standalone** | 只验了 `approval-card` → **1/127**，其余 **未核实**（见 spike (f)、R16） |
| BoardUI 的 "**400+ 语义 token**" | `/docs`、`/docs/installation`、首页三处均未复现 → **未核实**，v1.1 该论断降级 |
| beUI 的 **Geist / Geist Mono** 字体 | 本轮首页文本仅命中 `inter`，证据不足以推翻 → **待核** |
| beUI Pro 的 "**220+ premium blocks**" | 与分区累加的 159 blocks 不符 → **两数并存，无法判定** |
| `beautiful-ui-five.vercel.app`（Vue 站标注的 "Original" 外链） | v1.1 记抓取失败，本轮**未再尝试** → **仍未核实** |
| antd 6 的发布状态 | v1.1 已标为间接推断，本轮**未复核** → 仍属 §10.3 前置阻塞① |
| BoardUI 免费 / Pro 的**逐件归属** | 本轮解析出 76 个组件页链接，但 Pro 徽章解析有 35 个 slug 重叠 → **逐件归属不可信**，只有官方分类原则可信 |

---

## 17. 参考文献

> 本节是全文引用来源的**唯一权威清单**，§13 第 2 项的链接列表以本节为准。分六类：用户提供的原始清单、溯源发现的第八候选、v1.2 实际抓取的产物级 URL、Tailwind 官方文档、仓内文档、以及抓取失败/未采用者。
>
> **抓取日期约定**：v1.0/v1.1 = 2026-09-25 与 2026-09-26；**v1.2 = 2026-09-28**。凡本文档引用某站事实，其时效以该站最后一次抓取日期为限。

### 17.1 用户提供的七个站点（原始清单）

| # | 名称 | URL（用户给出的形式） | 在本文档中的角色 | 定位见 |
|---|---|---|---|---|
| ① | **assistant-ui Elements** | <https://www.assistant-ui.com/elements> | **命名与状态划分词典（127 元素）+ 补充源码来源**（standalone 摘件，受 spike (f) 约束） | §5.0-① / §5 / §6.1 |
| ② | **BoardUI** | <https://www.boardui.com/components> | **仅基础控件视觉参考**（v1.2 降级：要求 React 19、免费层不含 AI 组件） | §5.0-② / §6.2 / §7.3 |
| ③ | **beUI** | <https://beui.dev/components/motion> | **仅视觉规格参考**（v1.2 降级：React 19 门槛 + Geist 字体）；其 17 件 AI Agents 的免费 MIT 归属已由官网 FAQ 明示 | §5.0-③ / §6.2 / §7.3 |
| ④ | **beUI Pro** | <https://pro.beui.dev/components> | **只看图不取码**（付费闭源，$179 lifetime / $129 yearly） | §5.0-④ / §6.4-G4 |
| ⑤ | **Beautiful UI for AI-native**（Vue 3 复刻） | <https://tycoding.github.io/beautiful-ui-vue/#loading-state> | **不作组件源码来源**（Vue 3 专用）；但其 **token 值与 `color-mix()` 派生技法可取**（MIT），且是 spike (a) 失败时"用普通 CSS 表达同一套 token"的参照 | §5.0-⑤ / §6.2 / §8.1 |
| ⑥ | **Agents Kit** | <https://agents-ui.github.io/agents-kit/components> | **生态地图 + 语音线参考**（113 families）；不作源码来源（无集合级授权、逐件授权标记不齐） | §5.0-⑥ / §6.3 |
| ⑦ | **kansho-ui** | <https://github.com/joeyvansommeren/kansho-ui> | **仅分类法与组件命名参考**（MIT 允许）；不作依赖或源码来源（★3 / 4 commits / Bun-only / React 19 + Next.js 16） | §5.0-⑦ / §6.3 |

### 17.2 第八候选（清单外，沿 ⑤ 的 "Original by Beautiful UI" 溯源发现）

| # | 名称 | URL | 角色 |
|---|---|---|---|
| ⑧ | **Beautiful UI**（React 原版） | <https://beautifului.dev/> | **视觉 + 令牌架构 + 组件主源**（21 件）。MIT（仅站点自述，无仓库背书） |
| ⑧-a | └ 授权页 | <https://beautifului.dev/license> | 授权依据（footer "MIT License" 链接指向此路由） |
| ⑧-b | └ 演示数据集说明 | <https://beautifului.dev/harness> | footer 称 "Ice Cream Harness" |

### 17.3 v1.2 本轮实际抓取的 URL（产物级，2026-09-28）

**beautifului.dev —— spike (e) 结案依据**

| 用途 | URL |
|---|---|
| 站点 HTML（648,946 字节） | <https://beautifului.dev/> |
| **CSS 编译产物（91,260 字节）** —— 样式引擎与全量令牌的唯一来源 | <https://beautifului.dev/_next/static/css/916c3f25c8795666.css> |

> 注：该 CSS 文件名带部署标识查询串 `?dpl=dpl_AvHXd3Necoh6gy74m3TUF1g5QZp3`，**重新部署后文件名会变**，复核时须先从 HTML 的 `<link rel="stylesheet">` 取当前文件名。

**beautiful-ui-vue —— 交叉验证与 `color-mix` 技法来源**

| 用途 | URL |
|---|---|
| 站点 HTML（1,028 字节，Vite SPA 壳，正文在 JS bundle 内） | <https://tycoding.github.io/beautiful-ui-vue/> |
| **CSS 编译产物（123,008 字节）** —— 证明其非 Tailwind、并提供手写 hex 色板与 `color-mix()` 派生 | <https://tycoding.github.io/beautiful-ui-vue/assets/index-CUCUjkO1.css> |
| JS bundle（未解析） | <https://tycoding.github.io/beautiful-ui-vue/assets/index-jp-VGDUt.js> |

**assistant-ui —— 127 元素清单与 standalone 用法**

| 用途 | URL |
|---|---|
| **`llms.txt`（88,739 字节）** —— 127 元素路由的权威清单 | <https://www.assistant-ui.com/llms.txt> |
| Elements 索引（markdown 版，经 `Accept: text/markdown` 取得） | <https://www.assistant-ui.com/elements> |
| **Approval card（markdown 版）** —— standalone 用法原文出处 | <https://www.assistant-ui.com/elements/approval-card> |
| GitHub 仓库（★12,333 / fork 1,207 / SPDX=MIT） | <https://github.com/assistant-ui/assistant-ui> |

> markdown 取法：`curl -H "Accept: text/markdown" <url>`；官方在该页注明 "Use `.md` for canonical markdown pages; `.mdx` is kept as a backwards-compatible alias"。

**BoardUI —— React 19 / Vite 支持 / 免费-Pro 划界**

| 用途 | URL |
|---|---|
| 组件总览（3,385,573 字节，含 76 个组件页链接） | <https://www.boardui.com/components> |
| **`/docs`（Tech stack 与 Free vs. Pro 划界原文）** | <https://www.boardui.com/docs> |
| **`/docs/installation`（Next.js / Vite / React Router / Astro 四套指南）** | <https://www.boardui.com/docs/installation> |
| 首页（1,883,743 字节） | <https://www.boardui.com/> |
| GitHub 仓库（★534 / fork 57 / SPDX=MIT） | <https://github.com/BoardUI/boardui> |

**beUI —— 组件计数 / 免费归属 FAQ / Pro 价格**

| 用途 | URL |
|---|---|
| 首页（303,274 字节，"127 components · Tailwind 4 + React 19"、"220+ premium blocks"、免费归属 FAQ） | <https://beui.dev/> |
| **`/components/motion`（AI Agents 17 / Components 44 / Blocks 23 计数）** | <https://beui.dev/components/motion> |
| 组件索引 | <https://beui.dev/components> |
| **Pro（$179 lifetime / $129 yearly、Agents 22 件、Blocks 分区累加 159）** | <https://pro.beui.dev/components> |
| GitHub 仓库（★1,706 / fork 87 / SPDX=MIT） | <https://github.com/starc007/ui-components> |

**Agents Kit / kansho-ui / beautiful-ui-vue 仓库**

| 用途 | URL |
|---|---|
| Agents Kit 组件页（409,600 字节，113 families + 逐件来源标注） | <https://agents-ui.github.io/agents-kit/components> |
| kansho-ui 仓库（★3 / fork 0 / 4 Commits / SPDX=MIT / React 19 / Next.js 16 / Bun） | <https://github.com/joeyvansommeren/kansho-ui> |
| kansho-ui 官网 | <https://usekansho.com> |
| kansho-ui shadcn registry | <https://components.getkansho.com> |
| **beautiful-ui-vue 仓库（★12 / fork 0 / SPDX=MIT）** —— v1.2 新发现，推翻"授权未声明" | <https://github.com/tycoding/beautiful-ui-vue> |

### 17.4 Tailwind CSS v4 官方文档（§7.2 全部语法依据，非记忆）

| 用途 | URL |
|---|---|
| 省略 preflight 导入 + `source(none)` / `prefix(tw)` / `theme(static)` import 修饰符 | <https://tailwindcss.com/docs/preflight> |
| `@source` / `@theme` / `@custom-variant`；**`corePlugins` / `safelist` / `separator` 在 v4.0 不受支持** | <https://tailwindcss.com/docs/functions-and-directives> |
| `@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *))` | <https://tailwindcss.com/docs/dark-mode> |

### 17.5 仓内文档（本文档的上下文与裁定输入）

| 文件 | 关系 |
|---|---|
| `docs/console-ui-selection-assessment.md` | **本文档** |
| `docs/console-refactor-review.md` | **已作废**，被本文档取代 |
| `docs/superpowers/specs/2026-09-13-console-refactor-design.md` | 其 **D4 决策（不替换 SDK）被本文档推翻**，依据见 §3-C3/C4 |
| `docs/agent-ui-design-references.md` | §5.2 的 12 项交互模式 checklist 与 §5.1 的"六态独立视觉编码"要求，是 D6 打分的对照基准 |
| `console/design/2026-08-30-console-sidebar-redesign.md` | 侧边栏域 token 与动效规格的来源（§8 裁定的 A 侧）；其 §7 早已把 beautifului.dev 列为实测参考 |
| `console/design/sidebar-prototype/index.html` | A 侧的 766 行可交互原型 |
| `console/prototype/design-spec.md` | 全站域 token 的来源（§8 裁定的 B 侧）：4px 刻度、七级字号、系统字体栈、等宽回退栈 |
| `console/prototype/design-system.html` | B 侧原型 |

### 17.6 抓取失败 / 未采用的 URL（如实记录，不得当作事实来源）

| URL | 状态 |
|---|---|
| <https://beautiful-ui-five.vercel.app/> | **抓取失败（fetch failed）**，v1.1 与 v1.2 均未取得。它是 Vue 站标注的 "Original" 外链；**v1.2 已改用中性色板逐位比对证实同源**（§5.0-⑤、§16-E2），故该 URL 不再必要，但**同一站点身份仍未直接核实** |
| <https://www.assistant-ui.com/docs/getting-started> | 返回 **404**（**v1.1 那轮的记录，本轮未重测**），未采用 |
| <https://beui.dev/docs/installation> | 返回 **404**（**v1.1 那轮的记录，本轮未重测**），未采用 |
| <https://www.boardui.com/docs/theming> | 返回 **404**（95,443 字节的 404 页，**本轮 2026-09-28 实测**），未采用；theming 相关信息改从 `/docs` 与 `/docs/installation` 取得 |
| `https://api.github.com/repos/*` | **5/5 全部 `curl: (35) Recv failure: Connection was reset`**（TLS 层重置）→ 改用 github.com 仓库 HTML 页的内嵌 JSON（§16-E3） |
| `https://raw.githubusercontent.com/*` | **同上，全部被重置** → **本轮未能读到任何 LICENSE 正文**，授权结论基于 GitHub 的 SPDX 识别 + 各站自述（§6.4-G4） |
