# 设置视图侧边栏重构 · 功能记录与改动点（HANDOVER）

> 版本：v1.3（含 2026-10-29 智能体选择器选项精简优化）| 日期：2026-10-29 | 作者：ZzNo1 + AI 协作
> 基线 commit：`3c11e7ee`（旧内联侧边栏最后状态）
> 配套文档：`./PLAN.md`（设计方案与分阶段实施记录）
> **后续 AI/人工在本组件上追加功能或优化前，必须先读本文档 §5 约束与 §4 存档表。**

---

## 1. 新组件功能描述

**位置**：`console/src/cpd/pages/SettingsCenter/SettingsSidebar/`

| 文件 | 职责 | 行数 |
|---|---|---|
| `index.tsx` | 主组件：返回行 → 唯一滚动区（分组 h2 + 导航行）→ 右缘拖拽手柄 | 148 |
| `index.module.less` | `--sts-*` 令牌块（尺寸字面 + `--app-*` 颜色桥接 + 唯一品牌字面 `--sts-brand-text`）+ 全部样式 | 202 |
| `index.test.tsx` | 行为单测 8 用例（渲染/active/点击/返回/插槽/扩展项/拖拽钳制/空态） | 200 |
| `index.module.test.ts` | 样式契约单测 5 用例（规格令牌/色值与主题分支守卫/行 UA 重置/选中零品牌紫/移动端隐藏） | 65 |

**结构**：`<aside style={width}>` ＞ 拖拽手柄 `role="separator"` ＞ 返回行（`stsRow stsBack`）＞ `<nav class=stsScroll aria-label>` ＞ 每分组 `<section>` ＞ `<h2 class=stsGroupHead>` +（仅 `agent-configuration` 组）插槽 + `.stsNav` ＞ 每页 `<button class="stsRow [isActive]">` ＞ 16px 图标 span（空占位保垂直线）+ label span。

**Props**：`groups`（key/label/pages{key,label,icon?,isActive}）、`onBack()`、`onSelect(pageKey)`、`agentSelectorSlot?`。菜单数据与切换逻辑全部由 `SettingsCenter` 计算下发（含插件扩展合并），组件无路由/store 依赖。

**行为**：
- 宽度：`useSidebarWidthPreference()`（localStorage `cpd.sidebar.width`，钳制 200–300，与聊天侧栏共享）；拖拽 pointer capture + 拖拽中直改 DOM、松手持久化；
- 选中态：中性 overlay（`--app-fill-strong`）+ 字重 500 + 图标加深，**零品牌紫**；
- 暗色：纯令牌桥接，模块内零主题分支；
- 行基元：`border: 0; background: transparent; cursor: pointer;` 重置 UA 默认按钮样式（v1.1 手测反馈#2）；
- 拖拽线：ChatSidebar 同款品牌紫渐变指示线（`--sts-brand-text` 唯一字面；常态隐形/悬浮 0.8/拖拽中 3px 常显，v1.1 手测反馈#3）；选中态仍零品牌紫；
- 滚动区滚动条：完全隐藏但保留滚动功能（v1.2 手测反馈#2，取代 SPEC §3.4「6px 悬浮可见」，写法同 layouts `.sider` 先例）；
- ≤768px：`display:none`（导航由存量 mobileNavigation 承担）；
- i18n：零新增 key（复用 `settingsCenter.backToApp` / `settingsCenter.groups.*` / `nav.settings` / `cpd.sidebar.resizeLabel`）。

**DOM 语义契约（存量与自身测试依赖，迭代勿破坏）**：nav landmark、分组 `<h2>`、页面项 `<button>`+文本名、唯一 `aria-current="page"`、返回按钮名 = `t("settingsCenter.backToApp")`、手柄 `role="separator"`。

## 2. 改动代码清单

### 2.1 新增（cpd 隔离区，4 文件 / 572 行）
见 §1 表格。

### 2.2 存量修改（8 文件，均带中文四要素留痕；首版净 -424/+45 行，v1.1–v1.3 追加见末 7 行）

| 文件 | 改动点 |
|---|---|
| `console/src/pages/SettingsCenter/index.tsx` | ① 文件头变更记录块；② imports 清理（`Input`、lucide `Search`、`motion/react` 整行、`useReducedMotion` 调用）；③ 新增 `import SettingsSidebar from "@/cpd/pages/SettingsCenter/SettingsSidebar"`；④ `renderIcon(menuIcon, 18→16)`；⑤ 原 520–627 行内联 `<aside>`（搜索 Input、LayoutGroup/motion pill、搜索子项、noResults）整段替换为 `<SettingsSidebar …/>`（groups 映射 / onBack / onSelect / agentSelectorSlot） |
| `console/src/pages/SettingsCenter/index.module.less` | ① `.body` 列 `280px→auto minmax(0,1fr)`；② 死类删除：`.sidebar`(×4)、`.backButton`(×3)、`.searchInput`(×2)、`.navigation`(×2)、`.navGroup`(×2)、`.navItem`(×4 含嵌套 `.navItemLabel`)、`.navItemActive`(×4)、`.navSelection`、`.searchResult`、`.noResults` 及媒体块内引用；③ **保留** `.settingsAgentSelector*`、`.mobileNavigation` 全部规则 |
| `console/src/pages/SettingsCenter/index.test.tsx` | 删除桌面搜索断言 3 处（placeholder/子项深链/空结果）；删除 `finds nested settings…` 用例（功能随搜索移除）；留痕注释 3 处 |
| `console/src/pages/SettingsCenter/index.module.test.ts` | 移除移动端 48vh 断言；删除 2 个旧侧栏样式用例（守卫迁移至 cpd `index.module.test.ts`）；留痕 2 处 |
| `console/src/layouts/MainLayout/index.tsx`（v1.1） | 设置视图不渲染顶部 Header：`{!settingsCenterActive && <Header showBrand={false} />}`；留痕 1 处（手测反馈#1） |
| `console/src/pages/SettingsCenter/index.module.less`（v1.1 追加） | `.root` 背景改 `transparent`、删除径向渐变覆盖块，画布透出 MainLayout 表面卡与聊天页一致；留痕 2 处（手测反馈#4） |
| `console/src/layouts/MainLayout/index.tsx`（v1.2） | 设置视图下 `mainContentLayout` 追加条件类 `settingsContentShell`（设置态去表面卡边框线/外边距，圆角移交内容卡）；留痕 1 处（手测反馈#1） |
| `console/src/layouts/index.module.less`（v1.2，**本次新触碰**） | 新增 `.mainContentLayout.mainContentLayout.settingsContentShell` 覆盖规则（specificity 0-3-0）：`margin: 0 / height: 100% / border: 0 / border-radius: 0 / background: transparent`，仅设置视图挂载生效，聊天页等其余路由零影响；留痕 1 处 |
| `console/src/pages/SettingsCenter/index.module.less`（v1.2 追加） | `.content` 内容卡几何对齐聊天页表面卡：`margin: 8px 8px 8px 0 + border-radius: 22px + background: var(--app-surface)`、无边框；两处滚动条完全隐藏（`scrollbar-width: none` + `::-webkit-scrollbar { display: none }`，保留滚动）；≤768px 媒体块内容卡 `margin: 0 / radius: 0` 贴边；留痕 3 处（手测反馈#1/#2） |
| `console/src/cpd/pages/SettingsCenter/SettingsSidebar/index.module.less`（v1.2） | `.stsScroll` 滚动条完全隐藏（保留滚动），删除 SPEC 6px 悬浮规则与死令牌 `--sts-scroll-w`、`--sts-border`；文件头注释同步 |
| `console/src/pages/SettingsCenter/SettingsAgentSelector.tsx`（v1.3） | labelRender/optionRender 精简为 Bot 图标(16px/1.75)+名称：移除开头 `AgentStatusIndicator` 状态点与尾部 `agent.backend` 小字；删除随之无用的 `agentById` 与 import；文件头变更记录块（手测反馈 v1.3） |
| `console/src/pages/SettingsCenter/SettingsAgentSelector.test.tsx`（v1.3） | backend 展示断言随决策改写：展开选项后 `qwenpaw`/`codex` **不可见**（守卫新行为）；切换功能断言保留；留痕 1 处 |
| `console/src/pages/SettingsCenter/index.module.less`（v1.3 追加） | 删除死类 `.settingsAgentOption`/`.settingsAgentOptionBackend`；`.settingsAgentOptionIdentity` gap 6px→8px 对齐侧栏菜单行图标-文字间距；留痕 1 处 |

### 2.3 零改动（明确不动）
`locales/*`（零新增 key）、`builtinRoutes.tsx`、`settingsSearch.ts`、`useSettingsSearchTarget.ts`（仍被 mobileNavigation 使用）、`cpd/components/ChatSidebar/*`（禁改）。
（注：`SettingsAgentSelector.tsx` 原属零改动清单，v1.3 起按用户反馈优化其选项展示，已移入 §2.2 修改清单。）

### 2.4 提交约定（未提交，待用户指令）
按规约 R-S2/R-S3 拆两个 commit：`feat(cpd): add settings sidebar component (需求#…)` 与 `feat(console): wire settings sidebar replacement (需求#…)`；存量 diff 单独可 review。

## 3. 如何切回旧组件

旧内联侧边栏完整源码存在于基线 commit `3c11e7ee`。按当前提交状态二选一：

**A. 尚未提交本次改动时（当前状态）**
1. 恢复接线文件到基线：
   `git checkout 3c11e7ee -- console/src/pages/SettingsCenter/index.tsx console/src/pages/SettingsCenter/index.module.less`
   ⚠️ **不要**对 `index.test.tsx` / `index.module.test.ts` / 整个目录执行 checkout——同文件还含他人/本人其他 WIP（如 `themePresets.ts` 系列改动），整文件恢复会一并冲掉；测试文件请手工还原本文 §2.2 所列删除点。
2. cpd 新组件可保留（无引用即无害）或删除 `console/src/cpd/pages/SettingsCenter/SettingsSidebar/` 目录。
3. 跑 `npx tsc -b --noEmit` + SettingsCenter 测试确认恢复。

**B. 已按 §2.4 拆分提交后**
1. `git revert <feat(console) 接线 commit>` 即恢复旧侧边栏接线与样式；
2. 可选 `git revert <feat(cpd) commit>` 或删除 cpd 目录彻底移除新组件。

**注意**：切回即恢复桌面搜索框与 motion 选中 pill（旧行为）；切回期间勿再向 cpd 组件追加引用。

## 4. 迭代追加记录存档（后续每次改动必填一行）

| 日期 | 作者 | 类型 | 内容概述 | 涉及文件 | commit |
|---|---|---|---|---|---|
| 2026-10-27 | ZzNo1+AI | 新建 | 组件首版落地（P0–P3），替换存量内联侧边栏 | 见 §2 | `3cc4e9a89` |
| 2026-10-27 | ZzNo1+AI | 修复 | v1.1 手测反馈 4 项：设置页去 Header、行去 UA 边框、拖拽线改聊天同款渐变、画布背景对齐聊天页 | MainLayout/index.tsx、SettingsCenter/index.module.less、SettingsSidebar/index.module.less、index.module.test.ts | `3cc4e9a89` |
| 2026-10-28 | ZzNo1+AI | 修复 | v1.2 手测反馈 2 项：①设置视图去表面卡边框线与外边距、内容区 22px 圆角对齐聊天页；②设置侧栏与内容区滚动条完全隐藏（滚动功能保留）。同轮排查「扩展设置」分组缺失：代码链路与基线零差异、测试全绿，定性为运行时插件菜单未注册（见 PLAN §11） | layouts/MainLayout/index.tsx、layouts/index.module.less、SettingsCenter/index.module.less、SettingsSidebar/index.module.less | `3cc4e9a89` |
| 2026-10-29 | ZzNo1+AI | 优化 | v1.3 手测反馈 1 项：智能体选择器选项精简为图标+名称（去开头绿色状态点、去尾部 backend 小字），图标改 16px/1.75 与菜单项同规格同一垂直线；labelRender/optionRender 同步、清理死类与无用引用、backend 展示断言改写守卫新行为 | SettingsCenter/SettingsAgentSelector.tsx、SettingsCenter/SettingsAgentSelector.test.tsx、SettingsCenter/index.module.less | `3cc4e9a89` |
| 2026-11-27 | ZzNo1+AI | 功能 | ①设置侧栏补「工作区」入口（智能体配置组、技能之后，文案/图标对齐聊天侧栏）；②插件扩展组由「整组开关」改为插件 id 白名单，只放开 qwenpaw-pet；③工作区页在内容卡内 flush 铺满并跳过 core-settings 样式帧 | SettingsCenter/index.tsx、SettingsCenter/index.module.less、SettingsCenter/index.test.tsx、`pal_sdd/feat_settings_workspace_entry/` | `4b223c5d7` |
| 2026-11-30 | ZzNo1+AI | 功能 | 白名单插件设置页内嵌设置内容卡渲染（routeId 注入、不赋 legacyPath；组件缺失保留 legacyPath 兜底跳出）——点击后不再脱离设置布局跳聊天侧栏；URL 直达 extension 页可渲染（此前空白） | SettingsCenter/index.tsx、SettingsCenter/index.test.tsx、`pal_sdd/feat_settings_plugin_embedded/` | 待提交 |
| | | | | | |

填写约定：类型 ∈ 新建/功能/优化/修复/样式/测试；内容概述一句话；涉及文件列相对路径；commit 列 hash 或「待提交」。

commit 列补记（2026-11-30 回填）：v1.0–v1.3 四行均含于 `3cc4e9a89`（feat(console): replace settings inline nav with cpd SettingsSidebar，2026-11-02）；v1.4 含于 `4b223c5d7`（fix(sidebar): 工作区菜单+插件白名单，2026-11-27）。另有设置中心关联但非本族文档管辖的两轮独立提交：`a500c9f8b`（2026-11-09，featureFlags 模型菜单开关 useSettingsFeatureFlags）、`fa632faf9`（2026-11-16，隐藏桌面模式配置/语言只留中英文/智能体管理隐藏 QwenPaw）。

## 5. 约束与禁止项（后续 AI 必读）

1. **规约**：遵循 `console/docs/vibe-coding-guide.md`——新文件只进 `cpd/`；存量改动限白名单 + 中文四要素留痕；禁 `any`/`@ts-ignore`/内联 style（动态宽度除外）/硬编码文案；CSS Modules + camelCase。
2. **样式**：唯一规范 `console/src/cpd/design/CPD Design`；尺寸取 `--sts-*` 字面令牌（值源 SIDEBAR-SPEC §1），颜色只桥接 `--app-*`；禁硬编码色值、禁组件内主题分支、禁新增全局样式；卡片类另循 `CARD-SPEC.md`。
3. **禁改** `cpd/components/ChatSidebar/*`（用户正在并行调整）；借鉴只读。
4. **DOM 语义契约**（§1 末段）为存量测试依赖，重构渲染结构时须同步评估 `SettingsCenter/index.test.tsx` 与自身两套测试。
5. **i18n**：新增文案 key 必须 `cpd.` 前缀且只改 `zh.json`/`en.json`；当前组件零自有 key，保持复用优先。
6. **门禁**：`cd console && npm run lint && npm run format:check && npm run test:run`（涉及构建再 `npm run build`）。分支级存量红（autocrlf 致 prettier 全仓报红、ChatSidebar WIP 的 lint/mock 缺口、pawapp-sdk 钩子超时）与本组件无关，**不得**为消红放宽配置或 skip 用例。
7. **验证分工**：功能/运行时手测归用户（`npm run dev`，清单见 PLAN §9）；代理只跑门禁命令。

## 6. 相关文档索引

| 文档 | 内容 |
|---|---|
| `./PLAN.md` | 设计方案、范围决策、分阶段实施记录、验证结果 |
| `docs/design/refactor2/SIDEBAR-SPEC.md` | 侧边栏规格真源（速查表 §1） |
| `docs/design/refactor2/pages/settings.html` | 设置页原型（不移植 page-foot） |
| `console/docs/vibe-coding-guide.md` | 开发规约 v1.1 |
| `console/src/cpd/README.md` | cpd 目录约定 |
| `docs/design/sidebar-refactor/` | 聊天侧边栏重构同族文档（ChatSidebar HANDOVER） |

## 7. 会话交接与新会话续作

> 目的：任何新会话（新 AI 或人工）只读本章 + §4/§5 即可恢复上下文并继续工作，无需重新勘察。

### 7.1 当前进度快照（更新：2026-11-30）

- 代码：v1.0–v1.3（`3cc4e9a89`）+ v1.4 工作区入口/插件白名单（`4b223c5d7`）均已提交；2026-11-30 追加白名单插件设置页**内嵌渲染**（routeId 注入、不赋 legacyPath，点击后留在设置布局、URL 直达可渲染）已实施待提交（见 §4 存档表末行与 `pal_sdd/feat_settings_plugin_embedded/`）；
- 门禁（2026-11-30 内嵌改动）：触碰文件 eslint 0 错、`tsc -b --noEmit` 通过、prettier 行尾归一后干净（默认模式报红仅 autocrlf CRLF 存量现象）；`SettingsCenter + cpd SettingsSidebar + layouts` 29 文件 281 通过 / 7 跳过（+1 为新增 deep link 用例）；独立检视五类必查无发现、1 条建议级断言已修（见 acceptance §五）；
- 分支级存量红（与本组件无关，勿顺手修）：autocrlf 致 `prettier --check .` 全仓报红；`pawapp-sdk/sessionRouting.test.ts` 钩子超时；
- 提交状态：v1.0–v1.4 已落库（见 §4 commit 列补记）；**内嵌渲染改动在工作区未提交**，等用户复测（验收要点见 `pal_sdd/feat_settings_plugin_embedded/acceptance_*.md` §七）后提交。

### 7.2 待办清单

1. 用户手测 2026-11-30 内嵌渲染改动（验收要点：点击宠物留在设置布局、URL 直达可渲染、直链 `/plugin/...` 聊天布局不变、移动端一致——见 acceptance §七 6 条）；
2. 复测通过后提交内嵌改动（建议 message：`fix(sidebar): 插件设置页内嵌设置中心渲染`）；
3. 存量遗留（非本次引入，择机处理）：测试文件两组重复用例（`allows a plugin settings page...` / `does not treat a similarly named...`）；`useMemo` 依赖含冗余 `componentByRouteId`+`routes`（存量写法）。

### 7.3 新会话启动步骤

1. 读 `./HANDOVER.md` §1–§5（组件契约、改动清单、切回操作、约束）与 `./PLAN.md`（设计与分阶段记录）；
2. `git status` + `git diff --stat` 核对工作区与 §7.1/§7.2 是否一致（若已提交，以 `git log` 找 feat(cpd)/feat(console) commit）；
3. 迭代开发：先登记 §4 存档行 → 遵守 §5 约束（禁改 ChatSidebar、DOM 语义契约、令牌桥接、i18n 零新增 key 优先）→ 跑 §5.6 门禁；
4. 收尾：更新 §4 commit 列、§7.1 快照、§7.2 待办；功能验证交用户手测（§5.7）。

---

## 8. 2026-11-27 追加：工作区入口 + 插件扩展白名单（v1.4）

### 8.1 需求与决策

| # | 需求 | 决策 |
|---|---|---|
| 1 | 设置侧栏补「工作区」入口（此前只在聊天侧栏） | 归「智能体配置」组，位置在「技能」之后；文案沿用聊天侧栏的 `cpd.sidebar.workspace`（工作区 / Workspace），图标 `LayoutGrid` 与聊天侧栏一致 |
| 2 | 插件扩展组由整组开关细化为只放开宠物插件 | 改为**插件 id 白名单**：`EXTENSION_SETTINGS_ALLOWED_PLUGINS = new Set(["qwenpaw-pet"])`；命中 `legacy:<id>:` 菜单 id 或 `/plugin/<id>/` 路径才进侧栏；白名单为空等价原整组隐藏 |

### 8.2 实现要点（都在 `pages/SettingsCenter/`）

- **入口**：`SETTINGS_GROUPS[agent-configuration]` 新增 `key: "files"` 页（`routeId: "core.files"`），复用 `pages/Files` 组件，URL 为 `/settings/files`。
- **图标优先级**：原逻辑「registry 菜单图标覆盖一切」对小节新增的显式图标不成立 → 改为 `页面自带 icon 优先，其次 registry`（其余页均未带 icon，行为不变）。
- **内容区**：工作区是全屏双栏工作台，给 `main` 增加 `data-settings-flush`，`.content[data-settings-flush] { padding: 0; overflow: hidden }` 让它铺满内容卡并自身滚动；同时该页跳过 `data-core-settings` 样式帧（不继承设置页对 antd 按钮/卡片的圆角覆盖）。
- **扩展白名单**：`isAllowedExtensionEntry(entry)` 在 `HIDDEN_SETTINGS_IDS` 之后、`representedRoutes` 去重之前执行；分组仅在命中项 > 0 时渲染。

### 8.3 影响面

| 面向 | 影响 |
|---|---|
| 其它设置页 | 菜单计算只多一个白名单判断；几何/样式帧按页 key 判定，其余页零变化 |
| 聊天侧栏 | 未改动（图标/文案只读借鉴） |
| 插件 | 其它插件设置入口仍不显示，但直链与 App Center 行为不变 |
| 移动端 | Select 导航由 `visibleGroups` 派生，自动包含工作区、自动排除非白名单插件 |

### 8.4 验证

触碰文件 eslint 0 错、`tsc -b --noEmit` 通过、prettier 干净；`SettingsCenter/index.test.tsx` 22 通过 / 5 跳过，设置中心 + cpd SettingsSidebar + layouts 合计 29 文件 280 通过。手测归用户（见 `pal_sdd/feat_settings_workspace_entry/acceptance_*.md` §验证建议）。

### 8.5 已知取舍

工作区页头部标题仍是「文件」（来自 `pages/Files`，与 `/files` 路由共用），与菜单文案「工作区」存在措辞差异；改标题会同时影响聊天路由，故本次不动。
