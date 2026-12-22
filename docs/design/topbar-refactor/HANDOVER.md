# 顶部区域重构 · 功能记录与改动点（HANDOVER）

> 版本：v0.2（v1 已实施，待用户手测）| 日期：2026-10-29 | 作者：ZzNo1 + AI 协作
> 状态：P0/P1 实施完成（P2 按 PLAN §2 决策 8 取消），门禁与测试验证完毕，功能手测移交用户（PLAN §8）
> **后续 AI/人工在本组件上追加功能或优化前，必须先读本文档 §5 约束与 §4 存档表。**

---

## 1. 组件功能描述（as-built，2026-10-29 实施回填）

**位置**：`console/src/cpd/components/TopBar/`

| 文件                        | 职责（实况，2026-10-30 决策 14 后）                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `index.tsx`                 | 全局顶栏：左区（收起侧边栏 + 会话搜索，支持 `actionsDisabled` 禁用态）→ 右区（Windows 窗口三键）；搜索唤起 `SessionSearch`           |
| `index.module.less`         | `--tb-*` 令牌块 + 顶栏与按钮样式（含禁用态）                                                                                         |
| `SessionSearch.tsx`         | 贴顶搜索浮层：搜索框 + 「所有任务」行 + 三列会话行 + ↑↓/Enter/Esc + 点击跳转；全屏遮罩 + body 滚动锁定                               |
| `SessionSearch.module.less` | 浮层与遮罩样式（`--ss-*` 尺寸令牌 + `--app-*` 颜色桥接；遮罩 `rgba(0,0,0,0.45)` 字面登记；贴顶定位 `top: calc(var(--tb-h) + 6px)`）  |
| `index.test.tsx`            | 行为单测 6 例：两按钮 a11y / 收起联动 / 设置页禁用 / 搜索唤起 / 三键 a11y / 三键 console.log                                         |
| `SessionSearch.test.tsx`    | 行为单测 12 例：过滤（占位/归档/标题/目录）/ 刷新 / 元信息目录 / 滚动锁定 / 空态 / 键盘 / 点击与 Esc                                 |
| `assets/brand-logo.jpg`     | **品牌 Logo 素材暂存**（Logo/版本号已按用户裁决迁往 ChatSidebar 顶部，本组件零引用；ChatSidebar 任务可直接 import 或迁移至公共位置） |

**行为契约（as-built，2026-10-30 决策 13 后）**：

- **常驻**：所有 MainLayout 路由（聊天 / 设置 / 其余）顶部一致展示；高度 32px、`padding: 0 0 0 10px`、`.tbLeft` 上内边距 2px；
- **左区两按钮**：
  - **收起侧边栏**（`PanelLeft`）**已实现联动**：点击时 `setSidebarCollapsedPreference(next)` + 派发 `qwenpaw:sidebar-collapsed-changed`，ChatSidebar 监听该事件同步折叠状态（详见 §2.1）；按钮 label 随状态在「收起侧边栏 / 展开侧边栏」间切换；
  - **会话搜索**（`Search`）：点击弹出 `SessionSearch` 贴顶浮层；
  - **禁用态**：设置页（`settingsCenterActive`）由 MainLayout 传入 `actionsDisabled`，两按钮 `disabled`、点击无反应（此时侧栏为设置菜单，入口无对应目标）；
- **搜索浮层**（`SessionSearch`）：数据源 `useSessionListStore`（当前智能体维度）+ 打开时 `sessionApi.getSessionList()` 刷新；本地过滤「任务标题 / 工作目录（含 label）」，剔除本地占位与已归档、按最近更新降序；**贴顶定位**（`top: calc(var(--tb-h) + 6px)`、水平居中，决策 14 还原；曾于决策 13 试过页面居中）+ 全屏遮罩 `rgba(0,0,0,0.45)`（阻断页面其他操作）+ body 滚动锁定；↑↓ 切换、Enter 打开、Esc / 点击遮罩关闭；行元信息为**文件夹图标 + 工作目录**（不展示智能体名），元信息行无下边框；点击行经 `getEffectiveSessionId` + `buildChatPath` 跳转会话；
- **窗口三键**（PLAN §2 决策 9）：**无条件渲染**；点击仅 `console.log` 占位；后续经 Electron 壳通信接入；Tauri 相关全部不涉及；
- **主题**：纯 `--app-*` 令牌桥接；品牌紫仅 `--tb-brand` / `--ss-brand` 字面（焦点环）；close hover 红 `--tb-danger: #e63737`；遮罩 `rgba(0,0,0,0.45)` 字面（CPD 无 modal 遮罩 token，取 antd Modal 默认量级）；
- **i18n**：`cpd.topbar` = `window / search / searchPlaceholder / searchAll / searchEmpty / searchCount / searchKeySelect / searchKeyOpen`；`credits / skillsMarket` 已删除；收起/展开复用 `sidebar.collapse` / `sidebar.expand`；窗口键复用 `os.minimize / os.zoom / common.restore / common.close`；
- **高度**：`--tb-h` = **32px**；左区按钮 32×32（`--tb-btn-w`）、三键 40×32（`--tb-ctrl-w` × `--tb-h`），均撑满；
- **布局接线**：`.mainLayout` 改 `flex-direction: column`，TopBar 横跨全宽在最顶（32px），原内容行包 `.mainBody`；`.mainContentLayout` 几何相对 `.mainBody` 不变，聊天页表面卡零回归。**高度净变化**：32px TopBar 相对原 40px 顶栏少 8px（聊天页与设置页均净减 8px）。

**DOM / a11y 契约**：左区两按钮与窗口三键均为 `<button>` + `aria-label` + `title`（R-C9），三键容器 `role="group"`；搜索浮层 `role="dialog"` + `aria-modal="true"` + `aria-label`，输入框带 `aria-label`；禁用态使用原生 `disabled`（读屏可感知）；焦点环品牌紫 2px outline；顶栏根节点仅作布局容器（不占用 landmark）。

## 2. 改动代码清单（as-built，2026-10-29 实施回填）

### 2.1 新增 / 删除 / 既有 cpd 文件改动

- **新增**（决策 12）：`SessionSearch.tsx`、`SessionSearch.module.less`、`SessionSearch.test.tsx`；
- **删除**：`constants.ts`（`CREDITS_PLACEHOLDER` 随积分占位一并移除）；
- **既有 cpd 文件最小改动**（决策 13，用户批准）：`cpd/components/ChatSidebar/index.tsx` 新增折叠事件监听（约 14 行，含注释），不改其 UI / 布局 / 其他逻辑；
- 其余见 §1 表格。

**折叠联动事件契约（跨组件，后续改动必读）**：

| 项     | 约定                                                                                            |
| ------ | ----------------------------------------------------------------------------------------------- |
| 事件名 | `qwenpaw:sidebar-collapsed-changed`（window CustomEvent，无 detail）                            |
| 发起方 | `TopBar`：`setSidebarCollapsedPreference(next)` 后派发；同时自身监听以同步 label                |
| 消费方 | `ChatSidebar`：监听后 `setCollapsed(getSidebarCollapsedPreference())`（**不写偏好**，避免双写） |
| 偏好   | `localStorage` key `qwenpaw_sidebar_collapsed`（存量 `utils/sidebarCollapsedPreference`）       |
| 约束   | 新增折叠入口必须走同一「写偏好 + 派发事件」链路；不得绕过 ChatSidebar 的监听                    |

### 2.2 存量修改（实况：4 文件，均四要素留痕；桌面壳 2 文件按决策 8 全取消）

| 文件                                       | 改动点（实况）                                                                                                                                                                                                                               |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `console/src/layouts/MainLayout/index.tsx` | 插 TopBar；内容行包 `.mainBody`；**移除 `<Header>` 挂载与 import（Header.tsx 源码保留不删）**；决策 13 追加：`<TopBar actionsDisabled={settingsCenterActive} />`（设置页禁用左区入口）                                                       |
| `console/src/layouts/index.module.less`    | `.mainLayout` row→column；新增 `.mainBody`；`.header*` 规则保留                                                                                                                                                                              |
| `console/src/layouts/index.module.test.ts` | 2 用例断言按新布局契约改写（计划外新增：PLAN §5「文件保留即绿」判断有误，断言实际读 MainLayout 源码；含前会话遗留的模板写法断言红一并修复）                                                                                                  |
| `console/src/locales/zh.json` / `en.json`  | `cpd.topbar.*`（决策 12 后：`window + search/searchPlaceholder/searchAll/searchEmpty/searchCount/searchKeySelect/searchKeyOpen`；`credits/skillsMarket` 已删除）+ 补齐 `os.minimize / os.zoom` + `common.restore` 定义（PLAN §4.6 勘误处置） |

### 2.3 零改动（实况核对）

`Header.tsx` / `AppBrand.tsx`（源码保留）、`WindowFrame.tsx`、`cpd/components/ChatSidebar/*`（禁改）、`SettingsCenter/*`、`src-tauri/tauri.conf.json`、`src-tauri/capabilities/*`（决策 8：Tauri 配置全不动）。

### 2.4 提交约定（实施后）

`feat(cpd): add global topbar component (需求#…)` + `feat(console): mount topbar and retire legacy header (需求#…)`；桌面壳配置（tauri.conf/capabilities）视团队习惯并入 feat(console) 或单独 `chore(tauri): ...`，commit message 均带任务号。

## 3. 如何切回旧布局（未提交期）

1. `git checkout -- src/layouts/MainLayout/index.tsx src/layouts/index.module.less src/layouts/index.module.test.ts src/locales/zh.json src/locales/en.json` 恢复 Header 挂载、row 布局与旧断言/文案；
2. cpd `TopBar/` 目录无引用即无害，可保留或删除；
3. 跑 `npx tsc -b --noEmit` + MainLayout 相关测试确认恢复。
   提交后切回：`git revert <feat(console) commit>`。

## 4. 迭代追加记录存档（每次改动必填一行）

| 日期       | 作者     | 类型 | 内容概述                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 涉及文件                                                                                                                                                     | commit |
| ---------- | -------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| 2026-10-29 | ZzNo1+AI | 方案 | 设计方案定稿（PLAN v1.0），未实施                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 仅文档（本目录 3 文件）                                                                                                                                      | —      |
| 2026-10-29 | ZzNo1+AI | 新建 | 实施开工：用户追加裁决（①Tauri 壳配套全取消（decorations/capabilities/drag-region 均不改），②窗口三键无条件渲染、点击仅 console.log（后续 Electron 壳通信接入），③i18n 发现 os.minimize/os.zoom/common.restore 实际不存在于 locales（PLAN §4.6 勘误），按用户拍板补齐定义，④积分占位 27,163,393、Skills 链接纯占位、Logo 等待用户重新上传图2）                                                                                                                                                                                                          | PLAN §2 追加决策 8-10；即将实施 TopBar 组件 + MainLayout 接线                                                                                                | 待提交 |
| 2026-10-29 | ZzNo1+AI | 功能 | P0+P1 实施完成：TopBar 五文件（含 Logo 素材自历史附件目录找回入仓，无需用户重传）；MainLayout 挂载/mainBody 包裹/旧 Header 下线；locales 双文件补齐；index.module.test.ts 2 用例断言按新布局契约改写（顺带修复前会话遗留的模板写法断言红）；门禁：tsc 绿、改动文件 lint+prettier 绿、TopBar 6 测试绿、index.module.test 15 绿；全量 test:run 稳定红仅 accessibility 4 红（useMenuItems mock 存量），页面级 3 失败单独复跑全绿（并行超时 flaky）                                                                                                         | `cpd/components/TopBar/*`、`layouts/MainLayout/index.tsx`、`layouts/index.module.less`、`layouts/index.module.test.ts`、`locales/zh.json`、`locales/en.json` | 待提交 |
| 2026-10-29 | ZzNo1+AI | 优化 | 手测反馈迭代#1：Logo 由 22px 撑满顶栏高度；积分 pill 由固定 24px 撑满；窗口三键撑满（修复 `.tbRight` 未显式 stretch 导致三键实际仅 14px 高的缺陷）；浏览器实测 topBar/Logo/pill/三键高度均 36px；门禁：prettier + eslint + tsc + TopBar 6 测试全绿，文档同步 §1 行为契约「高度撑满」条                                                                                                                                                                                                                                                                  | `cpd/components/TopBar/index.module.less`（仅样式，零组件逻辑/存量改动）                                                                                     | 待提交 |
| 2026-10-30 | ZzNo1+AI | 优化 | 手测反馈迭代#2：①「前往Skills市场」与「积分」pill 隐藏展示（`display: none`，DOM/i18n/constants 保留，后续接入时删该规则即可）；②顶栏高度 `--tb-h` 36px → 40px（Logo 偏 mini 反馈）；浏览器实测 topBar/Logo/三键均 40px、两占位元素 display:none、内容区 top 精确 40px 无重叠；门禁：prettier + eslint + tsc + 21 测试全绿                                                                                                                                                                                                                              | `cpd/components/TopBar/index.module.less`（仅样式，零组件逻辑/存量改动）                                                                                     | 待提交 |
| 2026-10-30 | ZzNo1+AI | 功能 | 重构迭代#3（PLAN 决策 12，用户需求）：①删除 Logo / 版本号（迁往 ChatSidebar 顶部，本任务不改 ChatSidebar）；②删除「前往Skills市场」与积分 pill（含 `constants.ts` 与 i18n key）；③左区改为「收起侧边栏 + 会话搜索」两功能按钮（收起联动由 ChatSidebar 任务实现，点击暂 console.log）；④新增 `SessionSearch` 搜索浮层（全量会话、标题+工作目录本地检索、↑↓/Enter/Esc、点击跳转）；⑤顶栏高度 40px → 32px；浏览器实测 32px/两按钮/三键/浮层搜索过滤与跳转均正常；门禁：prettier + eslint + tsc + 14 测试全绿                                               | `cpd/components/TopBar/*`（新增 SessionSearch 三文件、删除 constants.ts）、`locales/zh.json`、`locales/en.json`                                              | 待提交 |
| 2026-10-30 | ZzNo1+AI | 功能 | 迭代#4（决策 13，用户需求）：①收起按钮实现联动——写偏好 + 派发 `qwenpaw:sidebar-collapsed-changed`，ChatSidebar 新增最小监听（用户批准），label 随状态切换；②设置页时两入口按 `actionsDisabled` 禁用；③搜索浮层改为页面居中 + 全屏遮罩 `rgba(0,0,0,0.45)`（阻断页面操作 + body 滚动锁定）；④行元信息改文件夹图标 + 工作目录（去智能体名），「所有任务」行下边框删除；⑤`.topBar` padding-left 10px、`.tbLeft` 上内边距 2px；浏览器实测 250→48px 收起联动、遮罩与居中、设置页两按钮 disabled、chat 页 enabled；门禁：prettier + eslint + tsc + 45 测试全绿 | `cpd/components/TopBar/*`、`cpd/components/ChatSidebar/index.tsx`（最小监听）、`layouts/MainLayout/index.tsx`（传 actionsDisabled）                          | 待提交 |
| 2026-10-30 | ZzNo1+AI | 样式 | 迭代#5（决策 14）：搜索浮层位置还原为决策 12 的贴顶定位（顶栏下方 6px、水平居中），**保留**决策 13 的全屏遮罩与 body 滚动锁定；浏览器实测 top=38px、水平中心与视口中心一致、遮罩 rgba(0,0,0,0.45)、Esc 关闭正常；门禁：prettier + eslint 绿（仅 CSS 改动，测试与 tsc 不受影响）                                                                                                                                                                                                                                                                         | `cpd/components/TopBar/SessionSearch.module.less`（仅样式）                                                                                                  | 待提交 |
|            |          |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |                                                                                                                                                              |        |

填写约定：类型 ∈ 新建/功能/优化/修复/样式/测试；实施开始日先登记「新建」行；commit 列 hash 或「待提交」。

## 5. 约束与禁止项（后续 AI 必读）

1. **规约**：遵循 `console/docs/vibe-coding-guide.md`——新文件只进 `cpd/`；存量改动限白名单 + 中文四要素留痕；禁 `any` / `@ts-ignore` / 内联 style（动态值除外）/ 硬编码文案；CSS Modules + camelCase。
2. **样式**：唯一规范 `console/src/cpd/design/CPD Design/`；尺寸取 `--tb-*` / `--ss-*` 字面令牌（PLAN §4.5），颜色只桥接 `--app-*`；品牌紫仅 `--tb-brand` / `--ss-brand` 一处字面；禁组件内主题分支、禁新增全局样式。
3. **禁改**：`cpd/components/ChatSidebar/*`（用户并行 WIP）——**唯一例外**是决策 13 已批准的折叠事件监听（`qwenpaw:sidebar-collapsed-changed`，见 §2.1 契约），除此之外不得改动其 UI / 布局 / 其他逻辑；`Header.tsx` / `AppBrand.tsx` 源码（下线≠删除）。
4. **顶栏入口纪律**：左区固定为「收起侧边栏 + 会话搜索」两个入口，**不得**擅自加回 Logo / 版本号 / Skills 链接 / 积分等元素（Logo 与版本号归属 ChatSidebar 顶部）；设置页 / 无对应目标场景必须通过 `actionsDisabled` 原生禁用，**不得**只做样式弱化；收起联动必须走 §2.1 的「写偏好 + 派发事件」链路（ChatSidebar 监听），不得绕过该契约另建第二条同步通道。
5. **搜索浮层纪律**：数据只来自 `useSessionListStore`（当前智能体维度），匹配范围限「任务标题 / 工作目录」的前端本地过滤，**不得**擅自接后端全文检索或新增接口；点击结果统一走 `sessionApi.getEffectiveSessionId` + `buildChatPath`（与 ChatSidebar 同一路由规则）。
6. **i18n**：新增 key 必须 `cpd.` 前缀且只改 `zh.json` / `en.json`；优先复用现有 key（窗口键、`sidebar.collapse` 已复用）。
7. **门禁**：`cd console && npm run lint && npm run format:check && npm run test:run`（涉及壳配置再 `npm run build`）。分支级存量红（autocrlf prettier 全仓红、ChatSidebar WIP lint/mock 缺口、pawapp-sdk 钩子超时）与本组件无关，**不得**为消红放宽配置或 skip。
8. **验证分工**：功能/运行时手测归用户（清单 PLAN §8）；代理只跑门禁命令。
9. **桌面壳**：`tauri.conf.json` / `capabilities` 改动属存量报备范围（R-V3），且与桌面模式 WIP 同文件——改前 `git diff` 核对，不得冲掉 WIP 行（当前三键仍未接入壳通信）。

## 6. 相关文档索引

| 文档                                 | 内容                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------- |
| `./PLAN.md`                          | 设计方案（需求决策 / 布局 / 令牌 / 接线清单 / 阶段计划 / 风险 / 手测清单 / 待确认项） |
| `./README.md`                        | 文档索引                                                                              |
| `console/docs/vibe-coding-guide.md`  | 开发规约 v1.1                                                                         |
| `console/src/cpd/design/CPD Design/` | 样式唯一规范                                                                          |
| `docs/design/settings-sidebar/`      | 设置侧边栏重构（v1.1 移除设置页 Header 的历史背景）                                   |
| `docs/design/sidebar-refactor/`      | 聊天侧边栏重构（ChatSidebar 禁改 WIP 背景）                                           |

## 7. 会话交接与新会话续作

### 7.1 当前进度快照（更新：2026-10-30 迭代#5 位置还原）

- **状态：v1 实施 + 迭代#1–#5 已落地，待用户复核**。**迭代#1（10-29）**：元素撑满顶栏；**迭代#2**：`--tb-h` → 40px + 占位元素隐藏；**迭代#3**：删除 Logo/版本号/Skills/积分、左区两按钮、新增 `SessionSearch`、高度 32px；**迭代#4（决策 13）**：收起按钮联动（偏好 + 事件 + ChatSidebar 最小监听，label 切换）、设置页 `actionsDisabled` 禁用两入口、搜索浮层加全屏遮罩 0.45 + body 滚动锁定、行元信息改文件夹图标 + 工作目录、删元信息行下边框、`.topBar` padding-left 10px / `.tbLeft` 上内边距 2px；**迭代#5（决策 14）**：搜索浮层位置还原为**贴顶**（`top: calc(var(--tb-h) + 6px)`、水平居中），遮罩保留；浏览器实测：top=38px、水平中心与视口中心一致、遮罩 rgba(0,0,0,0.45)、Esc 关闭正常；收起联动 250→48px、设置页两按钮 disabled、chat 页 enabled（迭代#4 实测）；
- 用户裁决（已固化 PLAN §2 决策 8-14）：Tauri 全取消 / 三键 UI 常驻 + console.log / i18n 补齐 os.\* / 顶栏 32px + 左区两按钮 / 占位元素删除 / 搜索匹配「标题 + 工作目录」按当前智能体维度 / 结果跳转 / 完整键盘导航 / 收起联动（批准 ChatSidebar 最小改动）/ 全屏遮罩浮层 / 元信息去智能体名 / 设置页禁用入口 / **浮层贴顶定位（决策 14 还原居中方案）**；
- Logo 素材：`assets/brand-logo.jpg` 暂存本目录（零引用）；Logo 与版本号迁往 ChatSidebar 顶部的实现归 ChatSidebar 任务（暗色适配随之转移）；
- 验证实况：`tsc -b` 全绿；改动文件 ESLint + prettier 全绿；**TopBar 6 + SessionSearch 12 + ChatSidebar 既有用例 = 45/45 全绿**；全量 `test:run` 稳定失败仅剩 `MainLayout.accessibility` 4 红（useMenuItems mock 存量，未扩大，登记不修）；lint 全量错误与 prettier 全仓红为已知分支级存量基线（改动文件本身全绿）。

### 7.2 待办清单（下一步）

1. **用户复核迭代#5 并手测**（PLAN §8）：顶栏 padding 与左区内边距观感、收起/展开联动（含设置页禁用、label 切换）、搜索浮层**贴顶位置**与遮罩/滚动锁定、文件夹图标元信息、明暗双主题、≤768px 表现；
2. **ChatSidebar 任务（另行排期）**：Logo + 版本号迁入侧栏顶部；
3. 手测反馈迭代（按 §4 存档行登记）；确认后按 §2.4 拆 commit（用户手动提交）；
4. 后续排期：Electron 壳窗口操作通信（三键）。

### 7.3 新会话启动步骤

1. 读本目录 `README.md` → `PLAN.md`（全文）→ 本文档 §5 与 §7.1 快照；
2. `git status` + `git diff --stat` 核对工作区与 §2/§7.1 是否一致；
3. 若为手测反馈迭代：动第一行代码前先在 §4 登记存档行（类型按填写约定取值）；
4. 收尾：更新 §2 实况、§4 commit 列、§7 快照；功能验证移交用户手测。
