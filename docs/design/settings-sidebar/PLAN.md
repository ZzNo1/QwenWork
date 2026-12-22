# 设置视图侧边栏重构 · 开发设计方案（PLAN）

> 版本：v1.0（as-built）| 日期：2026-10-27 | 作者：ZzNo1 + AI 协作
> 状态：**已实施完成**（P0–P3 全部退出标准达成，待用户手测与提交）
> 基线 commit：`3c11e7ee`（重构前旧侧边栏最后状态）
> 配套文档：`./HANDOVER.md`（功能记录 / 改动清单 / 切回操作 / 迭代存档）
> 开发规约：`console/docs/vibe-coding-guide.md`（v1.1）

---

## 1. 背景与目标

设置视图（`/settings/*`）侧边栏原为 `console/src/pages/SettingsCenter/index.tsx` 内联
`<aside>`（antd 搜索框 + framer-motion 选中 pill + 旧视觉体系），与已落地的 cpd
聊天侧边栏（CPD Design / TraeWork 令牌）风格割裂。本方案在 cpd 隔离区新建设置侧边栏
组件并按设计原型替换存量内联侧边栏：**菜单数据与切换逻辑不变，仅迁移渲染层与视觉层**。

## 2. 范围决策（2026-10-27 评审拍板）

| # | 决策 | 结论 |
|---|---|---|
| 1 | 桌面搜索框 | **去掉、不迁移**；mobileNavigation 的 Select 搜索/深链保留在存量文件不动 |
| 2 | 智能体选择器 | 以**插槽 prop** 保留在「智能体配置」分组内（`SettingsAgentSelector` 存量组件） |
| 3 | 宽度交互 | 默认 240、**拖拽 200–300**（复用 `cpd/hooks/useSidebarWidthPreference`，与聊天侧栏共享 `cpd.sidebar.width` 偏好）；**不做折叠** |
| 4 | 底部区域 | 不移植原型 `.page-foot`（重置/保存栏）；侧栏不带底栏用户行 |
| 5 | 插件扩展 | `extension-` 前缀项 + extensions 分组必须保留（合并逻辑留在 SettingsCenter） |
| 6 | ChatSidebar | **只读借鉴，禁止修改**任何 `cpd/components/ChatSidebar/` 代码 |

## 3. 设计依据

| 来源 | 用途 |
|---|---|
| `docs/design/refactor2/SIDEBAR-SPEC.md` §1/§3/§4/§7/§8 | 行高 32 / 圆角 8 / pad-x 10 / 图文 gap 8 / 组内行距 2 / 分区标题 padding `12 4 4 10` + 11px/500/secondary + ls .2px / 主图标 16 / hover=overlay-l1 / active=overlay-l2+字重500 / 滚动条 6px 仅悬浮可见 / 选中零品牌紫 |
| `docs/design/refactor2/assets/shell.js` `renderSettingsSidebar()` | 结构：返回行（margin-top 8）→ 唯一滚动区 → 每组 head + 行列表；`is-active` + `aria-current="page"` |
| `docs/design/refactor2/assets/shell.css` 103–300 行 | 行基元 / 滚动区负 margin / 分区标题样式 |
| `docs/design/refactor2/pages/settings.html` | 原型页（**不移植** `.page-foot`） |
| `console/src/cpd/design/CPD Design/`（SKILL.zh.md） | 令牌纪律：禁硬编码色值、禁组件内主题分支、焦点环不可移除 |
| `cpd/components/ChatSidebar/index.module.less` 1–60 行 | 桥接先例：根类作用域 `--sb-*` 尺寸字面 + 颜色桥接 `--app-*` |

**令牌桥接表（新组件 `--sts-*`）**：bg→`--app-shell-bg`；hover→`--app-fill`；
active→`--app-fill-strong`；文字→`--app-text/-secondary/-tertiary`；描边→`--app-border-subtle`。
暗色由 `tokens.css` `html.dark-mode` 自动接管，模块内零主题分支。

## 4. 总体设计

- **落位**：`console/src/cpd/pages/SettingsCenter/SettingsSidebar/`（规约 §2.3：仅服务单页 → pages；复用出现再上提 components）。
- **数据流**：SettingsCenter 保留全部菜单计算（`SETTINGS_GROUPS` / `availableGroups` 插件合并 / `visibleGroups` / `activeKey` / `openPage`），经 props 下发；组件纯渲染 + 本地宽度状态。
- **Props 契约**（`index.tsx` 导出）：
  `groups: { key; label: ReactNode; pages: { key; label: ReactNode; icon?: ReactNode; isActive }[] }[]`、
  `onBack()`、`onSelect(pageKey)`、`agentSelectorSlot?: ReactNode`（仅渲染在 `agent-configuration` 组标题后）。
- **DOM 语义契约（存量测试依赖，迭代时不得破坏）**：`<nav aria-label=t("nav.settings")>`；分组标题 `<h2>`；页面项 `<button>` + 文本 label + 唯一 `aria-current="page"`；返回按钮 accessible name = `t("settingsCenter.backToApp")`；拖拽手柄 `role="separator"`。
- **i18n**：零新增 key（复用 `settingsCenter.backToApp`、`settingsCenter.groups.*`、`nav.settings`、`cpd.sidebar.resizeLabel`）。
- **图标**：存量侧统一渲染为 16px（Lucide `<Icon size={16} strokeWidth={1.75}/>` 或 `renderIcon(menuIcon, 16)`）后以 ReactNode 传入；组件内 16px 定宽 span 包裹（无图标行保留空占位，垂直线不位移）。
- **响应式**：`@media (max-width: 768px)` 侧栏 `display:none`，导航由存量 mobileNavigation 承担（断点与存量一致）。

## 5. 分阶段计划与实施记录（as-built）

| 阶段 | 目标 | 交付 | 退出标准 | 实际结果 |
|---|---|---|---|---|
| P0 骨架 | 组件静态渲染 | `index.tsx` / `index.module.less` / `index.test.tsx` 三文件；分组 h2、行列表、返回行、插槽、扩展项渲染 | 新测试绿 + lint + format | ✅ 8/8 用例绿（含 jsdom pointer-capture 桩，先例 ChatSidebar 测试） |
| P1 交互 | onSelect/onBack、拖拽 200–300、a11y、less 全规格 | 拖拽 pointer capture + 松手持久化；焦点环伞状规则；滚动条/hover/active/分区标题/≤768 隐藏 | 新组件全用例绿 | ✅ 用例③④⑤⑧补齐；eslint/prettier/tsc 干净 |
| P2 接线 | 替换存量内联侧边栏 + 清理 | `SettingsCenter/index.tsx`（aside→组件、imports 清理、`renderIcon` 18→16、四要素留痕）；`index.module.less`（死类 -228 行、`.body` 列 `280px→auto`）；存量测试处置；新增 `index.module.test.ts` 样式契约测试（承接自存量迁移的守卫） | 三门禁绿、存量 diff 与报备一致 | ✅ SettingsCenter+cpd 14 文件 80/80 绿；搜索相关断言按决策删除/改写并留痕 |
| P3 门禁交接 | 全量验证 + 手测清单 | `tsc -b` 通过、`npm run build` 通过（initial bundle 8.45 MiB raw / 2.19 MiB Brotli）；手测清单见 §9 | build 绿 + 交接文档 | ✅ 本文档 + `HANDOVER.md` |

**P2 测试处置明细**：删除桌面搜索断言（`getByPlaceholderText("Search settings")`、搜索子项深链、`No matching settings`）；原 `finds nested settings…` 用例随功能移除删除（移动端 Select 深链保持存量行为）；存量样式守卫（暗色 nav 令牌 / 选中态对比安全令牌 / 移动端 48vh）迁移为 cpd `index.module.test.ts` 四个契约用例。

## 6. 存量接线改动清单（白名单 + R-V3 已报备）

| 文件 | 改动 | 规模 |
|---|---|---|
| `console/src/pages/SettingsCenter/index.tsx` | 文件头变更记录块；imports 清理（`Input`/`Search`/`motion/react`/`useReducedMotion`）；新增 cpd import；`renderIcon` 18→16；520–627 内联 aside 整段替换为 `<SettingsSidebar …/>` | -151 行级 diff |
| `console/src/pages/SettingsCenter/index.module.less` | 死类清理（`.sidebar/.backButton/.searchInput/.navigation/.navGroup/.navItem*/.navSelection/.searchResult/.noResults` 及媒体块引用）；`.body` 列改 `auto minmax(0,1fr)`；**保留** `.settingsAgentSelector*` 与 `.mobileNavigation` | -228 行 |
| `console/src/pages/SettingsCenter/index.test.tsx` | 搜索断言删除 ×3 处、用例删除 ×1，均带四要素留痕 | -49 行级 |
| `console/src/pages/SettingsCenter/index.module.test.ts` | 48vh 断言移除、2 个旧侧栏样式用例迁移删除，留痕 | -41 行级 |

其余存量文件零改动（locales、builtinRoutes、MainLayout、settingsSearch.ts、useSettingsSearchTarget.ts 均不动——后两者仍被 mobileNavigation 使用，非死代码）。

## 7. 验证结果与分支级存量红说明

- 本次触碰文件：eslint 0 错（`--max-warnings=0`）、prettier 内容格式干净、`tsc -b --noEmit` 通过、`npm run build` 通过。
- 分支级存量红（**与本次无关，未处理**）：
  1. `prettier --check .` 因 `core.autocrlf=true`（工作区 CRLF）对全仓存量文件报红，未改文件同样红；
  2. `npm run lint` 205 错分布于存量 WIP 文件；
  3. 全量 vitest 仅 2 个无关文件红：`MainLayout.accessibility.test.tsx`（用户 WIP 的 ChatSidebar 新增消费 `useMenuItems` 而该测试 mock 未补）、`pawapp-sdk/sessionRouting.test.ts`（beforeAll 钩子超时）。
- 功能/运行时验证按分工由用户手测（§9）。

## 8. 风险与对策（结案）

| 风险 | 对策 | 结果 |
|---|---|---|
| 存量测试因搜索移除变红 | 按红单删除/改写，不 .skip | ✅ |
| less 快照/样式守卫失效 | 守卫迁移为 cpd 契约测试 | ✅ |
| 误删选择器样式 | `.settingsAgentSelector*` 明确保留 | ✅ |
| 移动端布局回归 | 新 less 复刻 ≤768 隐藏；mobileNavigation 规则不动 | ✅（待手测） |
| 共享宽度偏好冲突 | MainLayout 设置态不渲染 ChatSidebar，无并发写 | ✅ |
| jsdom 无 pointer capture | 测试文件内桩（先例 ChatSidebar） | ✅ |

## 9. 用户手测清单（`npm run dev`）

1. 对照 `docs/design/refactor2/pages/settings.html` 视觉走查（行高/圆角/间距/分区标题/悬浮与选中态）；
2. 18 个菜单项切换 + URL 刷新保持（`/settings/<key>`）；
3. 插件扩展分组（装有一方插件时）与插件图标 16px 对齐；
4. 拖拽宽度 200–300、松手持久化、与聊天侧栏共享偏好；
5. 暗色主题（令牌桥接，无分支）；
6. ≤768px：侧栏隐藏、mobileNavigation Select 导航与深链；
7. 智能体选择器插槽（智能体配置组内 + agent 页移动端）；
8. 「返回应用」回跳来源页（`settingsReturnTo`）。

## 10. 手测反馈修复（v1.1，2026-10-27）

用户手测提出 4 项优化，均已修复并契约化（同步记录于 HANDOVER §4 存档表）：

| # | 反馈 | 修复 | 文件 |
|---|---|---|---|
| 1 | 设置页顶部 Header 标签区不需要 | 设置视图不渲染 Header：`{!settingsCenterActive && <Header showBrand={false} />}`，其余路由行为不变 | `console/src/layouts/MainLayout/index.tsx`（留痕） |
| 2 | 每个菜单项有黑色边框（系 UA 默认按钮边框/按钮面底色，非设计规格亦非聊天侧栏样式） | `.stsRow` 补 `border: 0; background: transparent; cursor: pointer;`（对齐 ChatSidebar `.sbNavItem` 重置）；契约测试新增 UA 重置守卫用例 | `SettingsSidebar/index.module.less`、`index.module.test.ts` |
| 3 | 拖拽线样式/颜色参考聊天侧栏 | `.stsResizer::after` 改为 ChatSidebar 同款品牌紫渐变（新增唯一字面令牌 `--sts-brand-text: #4b3fe3`；常态隐形 / 悬浮与按压 0.8 / 拖拽中 3px 常显）；色值守卫改为"全文件仅允许该一个字面" | 同上 |
| 4 | 右侧页面背景与聊天页不一致 | 聊天页画布 = MainLayout 表面卡 `--app-surface`（`.mainContentLayout` 背景）；设置页 `.root` 背景改 `transparent` 并删除自绘径向渐变覆盖块，透出同一表面卡 | `console/src/pages/SettingsCenter/index.module.less`（留痕 ×2） |

验证：SettingsCenter + cpd 套件 12 文件全绿；触碰文件 eslint 0 错、`tsc -b` 通过、prettier 内容干净；分支级存量红不变（见 §7）。
复测要点：设置页无 Header；菜单行无边框、悬浮/选中态不变；拖拽线悬浮显紫渐变、拖拽中加宽；设置画布与聊天页同底色（明暗两主题）。

## 11. 手测反馈修复（v1.2，2026-10-28）

用户复测 v1.1 四项修复全部确认通过；同轮提出新 2 项修复 + 1 项排查 + 1 项疑问，处理如下：

### 11.1 修复明细

| # | 反馈 | 修复 | 文件 |
|---|---|---|---|
| 1 | 侧边栏顶部、右侧页面出现边框线（红框圈注） | 边框线实为 MainLayout `.mainContentLayout` 表面卡的 `border: 1px solid var(--app-border-subtle)`（设置页整页在卡内）。设置视图下给该卡挂条件类 `settingsContentShell`：`margin: 0 / height: 100% / border: 0 / border-radius: 0 / background: transparent`；同时设置页 `.content` 内容卡承担视觉卡：`margin: 8px 8px 8px 0 + border-radius: 22px + background: var(--app-surface)`（22px 与聊天页表面卡同圆角、无边框线），≤768px 贴边 `margin: 0 / radius: 0`。聊天页等其余路由零影响（条件类仅设置态挂载，specificity 0-3-0 只覆盖自身） | `MainLayout/index.tsx`、`layouts/index.module.less`（**新触碰**）、`SettingsCenter/index.module.less` |
| 2 | 设置侧栏与右侧页面滚动条隐藏（保留滚动功能） | `.stsScroll` 由「6px 悬浮可见」改为完全隐藏（`scrollbar-width: none` + `::-webkit-scrollbar { display: none }`，写法同 layouts `.sider` 先例），删除 SPEC 6px 规则与死令牌 `--sts-scroll-w`、`--sts-border`；`.content` 同款隐藏。**决策偏离**：SPEC §3.4「滚动条 6px 仅悬浮可见」被本反馈取代 | `SettingsSidebar/index.module.less`、`SettingsCenter/index.module.less` |

### 11.2 「扩展设置」分组缺失排查结论（未改代码）

**定性：代码链路无缺陷，缺运行时插件菜单数据，待用户验证。**证据：

1. `SettingsCenter/index.tsx` 的 extensions 合并逻辑（`flattenMenu(rawSettingsMenu)` → `representedRoutes` 过滤 → `extension-` 前缀页 → `extensions` 分组）与基线 `3c11e7ee` **git diff 零差异**（重构仅迁移渲染层）；
2. 链路被测试覆盖且全绿（61/61，含「插件菜单 → extensions 分组渲染 → legacyPath 跳转原注册路径」「href 型插件设置」等用例）；
3. 宠物插件链路完好：`plugins/bundle/qwenpaw-pet/frontend/src/index.tsx` 经 `window.QwenPaw.registerRoutes` 注册路由与菜单 → `hostExternals.ts` 转译为 `routeRegistry` 路由 + `primary.settings` 下 `plugins-group` 菜单项 → `menuRegistry.snapshot` 树化为 `__children` → `flattenMenu` 展开；`dist/index.js` 产物存在。

**运行时验证步骤（用户）**：`npm run dev` 打开设置页，F12 Console 过滤 `plugin`：
- 若无 `[plugin:qwenpaw-pet] registerRoutes → 1 route(s)` 日志 → 插件前端脚本未加载（检查后端 qwenpaw 服务、插件启用状态），与本次重构无关；
- 若有日志但分组仍不显示 → 回报 AI 深挖。

### 11.3 图标来源解答（未改代码）

设置侧边栏图标**非统一 lucide-react**，实际三个来源按优先级生效：

1. **菜单 registry 覆盖图标（优先）**：`SettingsCenter` 对有 `routeId` 的核心页执行 `findMenuItem(registeredMenu, routeId)?.icon → renderIcon(menuIcon, 16)`，`builtinMenu.ts` 注册的核心菜单 icon 为 **Spark 图标库**（`SparkDateLine`、`SparkMcpMcpLine` 等，非 lucide）；插件亦可注册任意 ReactNode；
2. **lucide-react 兜底**：registry 无覆盖时使用 `SETTINGS_GROUPS` 内置 `Icon`（`<Icon size={16} strokeWidth={1.75}/>`）；返回按钮 `ArrowLeft` 固定 lucide；
3. **插件扩展项自带**：extensions 分组项 icon 由插件注册提供（宠物插件为 🐾 emoji span，`renderIcon` 以 fontSize 16 包裹）。

### 11.4 答疑：设置侧边栏菜单与原组件逐项一致性（未改代码）

用户询问「会话」「检查点」两项是否被重构删除。结论：**未删除，且两项从未属于设置侧边栏**。基线 `3c11e7ee` 的 `SETTINGS_GROUPS` 逐项提取比对（21 页面 key + 动态 extensions 分组）与当前版本零差异、基线搜索 `session`/`checkpoint` 零命中；两项注册于 `builtinMenu.ts` 的 `primary.agentScoped`（`core.control-group`/`core.agent-group` 下，路由 `/sessions`、`/checkpoints`），归属**主侧边栏**（旧 Sidebar / ChatSidebar WIP 禁改区），与设置侧边栏无关。

### 11.5 验证

触碰文件 eslint 0 错、`tsc -b --noEmit` 通过、prettier 内容格式干净（`--check` 报红仅 autocrlf CRLF 存量现象，未放宽配置）；SettingsCenter + cpd 套件 10 文件 61/61 全绿。

复测要点：①设置页顶部/右侧无边框线，右侧内容卡 22px 圆角、8px 外边距、`--app-surface` 底色，明暗两主题与聊天页对照；②侧栏与内容区滚动条完全隐藏、滚轮/触控滚动正常；③聊天页等其余路由表面卡几何不变（边框/圆角/外边距）。

## 12. 手测反馈优化（v1.3，2026-10-29）

用户提出智能体选择器（`agentSelectorSlot` 插槽内的存量 `SettingsAgentSelector` 组件）选项排版优化 1 项：

| # | 反馈 | 修复 | 文件 |
|---|---|---|---|
| 1 | 选项排版：去开头绿色小点、只保留图标+智能体名称、去尾部 qwenpaw 小字；移出绿点后图标须与菜单项图标同一垂直线 | labelRender/optionRender 均精简为 `Bot(16, 1.75) + 名称`：移除 `AgentStatusIndicator` 状态点与 `agent.backend` 小字，删除随之无用的 `agentById`/import；垂直线验证：侧栏容器 padding 8 + selector padding 10 + 图标半宽 8 = 26px，与菜单行图标中心（8+10+8=26px）完全一致；图标 15px→16px/stroke 1.75 对齐 SIDEBAR-SPEC §7 主图标规格；死类 `.settingsAgentOption`/`.settingsAgentOptionBackend` 清理、identity gap 6→8px 对齐菜单行间距；`SettingsAgentSelector.test.tsx` backend 展示断言随决策改写为「展开后不可见」守卫新行为（不 .skip） | `SettingsAgentSelector.tsx`、`SettingsAgentSelector.test.tsx`、`SettingsCenter/index.module.less` |

**影响范围**：该组件消费点为设置侧边栏插槽与移动端 mobileNavigation 两处，均仅展示层精简，切换智能体逻辑（`setSelectedAgent`/`refreshAgents`）不动；`AgentStatusIndicator` 组件本体不动（其他页面仍在用）。

验证：触碰文件 eslint 0 错、`tsc -b` 通过、prettier 内容干净；SettingsCenter + cpd 套件 61/61 全绿。
复测要点：①下拉展开选项仅「图标+名称」，无绿点无 backend 小字；②选项/选中态的 Bot 图标与上下菜单行图标在同一垂直线（对照图片圈注）；③切换智能体功能正常；④移动端 mobileNavigation 内选择器同步生效。

## 13. 后续迭代入口

见 `./HANDOVER.md`：组件功能描述、改动代码清单、切回旧组件操作、迭代追加记录存档表、约束与禁止项。
