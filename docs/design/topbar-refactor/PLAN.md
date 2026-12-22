# 顶部区域重构 · 开发设计方案（PLAN）

> 版本：v1.0（设计定稿，待实施）| 日期：2026-10-29 | 作者：ZzNo1 + AI 协作
> 状态：**方案已定稿，不在本会话实施；另开任务按本方案开发**
> **2026-11-05 修订（实施后变更，优先于下文）**：左区改为**常驻品牌信息**（Logo `CPD_Logo.png` 24px + 系统名称 `ClawPartner.png` 18px + 版本号），总高 32px；**收起侧栏钮迁入聊天侧栏底栏动作组**（通知→设置→收起，折叠态仅保留展开钮）；**会话搜索钮迁入聊天侧栏视图分区标题行**（悬浮显形，点击仍开原搜索浮层）；`actionsDisabled` 设置页禁用逻辑随入口一并删除，顶栏品牌信息全页面常驻。详见 `docs/design/sidebar-refactor/HANDOVER.md` §2 R32 / §3.3。
> 实施基线：`release/v2.2.2post1` 分支 + 设置侧栏重构 v1.3 工作区状态之上（实施时以实际 git 状态为准）
> 开发规约：`console/docs/vibe-coding-guide.md`（v1.1）— 新文件只进 `cpd/`、样式只用 CPD Design 令牌、存量改动白名单+四要素留痕、三门禁完成定义

---

## 1. 背景与目标

控制台顶部当前无全局统一的标题栏：

- **聊天页**：`MainLayout` 挂载 `<Header showBrand={false} />`（antd Header），品牌区不显示，仅剩 `header.left` / `header.right` 插件 Slot，实际近乎空白（40px 高）；
- **设置页**：设置侧边栏重构 v1.1 已按手测反馈移除 Header（`{!settingsCenterActive && <Header/>}`）；
- **桌面端**：`tauri.conf.json` 未设 `decorations: false`，窗口使用**系统原生标题栏**，与 Web 内的顶部视觉割裂。

目标：参考 Trae / WorkBuddy / Qoder / Kimi 等桌面 Agent 应用，新建**全局不变的 TopBar**（品牌 Logo、系统版本号、积分/市场占位、桌面窗口操作三键），在聊天页与设置页顶部常驻展示，双主题经统一令牌适配。

## 2. 需求与范围决策（2026-10-29 用户拍板）

| #   | 决策项                                             | 结论                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 旧 Header（聊天页 40px 条）                        | **整体下线**：`MainLayout` 移除 `<Header>` 挂载与 import；**`Header.tsx` 源码保留不删**（同旧 Sidebar 下线模式，供回退与后续评估）                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2   | 参考图中的积分 pill、「前往Skills市场」链接        | **移植后隐藏展示**：元素 / 样式 / i18n / 占位常量均已落位，2026-10-30 用户裁决隐藏（`display: none`，见决策 11）；后端接口与跳转行为后续另行排期                                                                                                                                                                                                                                                                                                                                                                                                    |
| 3   | 版本号交互                                         | **v1 纯展示**：不可点击、不带更新检测（存量 `AppBrand` 更新流程维持原状，不在本次范围）                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 4   | 语言/主题切换按钮                                  | **不放**：TopBar 极简（Logo + 版本号 + 占位元素 + 窗口操作）；主题/语言入口继续由 ChatSidebar 设置弹层承担                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 5   | 参考图中「积分后的三个图标」（应用格子/文档/首页） | **不实现**（用户明示）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 6   | TopBar 归属                                        | 全局组件（聊天 + 设置 + 其余 MainLayout 路由均常驻），位置在最顶、横跨全宽                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 7   | 样式与主题                                         | 一律 CPD Design 令牌桥接 `--app-*`（同 ChatSidebar / SettingsSidebar 令牌策略），双主题零组件内分支                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 8   | Tauri 桌面壳配套                                   | **全取消**（2026-10-29 实施期拍板）：`tauri.conf.json` / `capabilities` / `data-tauri-drag-region` 均不改——实际使用无 Tauri 场景，后续将用 Electron 壳加载页面（§4.7 作废）                                                                                                                                                                                                                                                                                                                                                                         |
| 9   | 窗口三键 v1 行为                                   | **无条件渲染 UI**（不做 isDesktopApp 条件判断，页面一直渲染）；点击仅 `console.log` 打印，不实现具体功能；最小化/最大化/关闭后续经 Electron 壳通信接入（§4.4 窗口 API 依赖作废）                                                                                                                                                                                                                                                                                                                                                                    |
| 10  | 窗口键 i18n                                        | §4.6 勘误：`os.minimize` / `os.zoom` / `common.restore` 实际**不存在**于 locales（存量 WindowFrame 靠 i18next fallback 参数显示）；实施期拍板：zh/en 补齐这 3 个 key 定义（顺带修复存量缺口），TopBar 直接复用；`common.close` 已存在                                                                                                                                                                                                                                                                                                               |
| 11  | 顶栏高度与占位元素展示（2026-10-30）               | ① `--tb-h` 由 36px 调至 **40px**（Logo 偏 mini 的反馈；仍属桌面惯例 32–40px 区间上限，且与原聊天页 40px Header 等值，聊天页高度净变化 0）；②「前往Skills市场」与积分 pill **隐藏展示**（`display: none`；DOM / i18n / `constants.ts` 全部保留，后续接入真实数据时仅需删除该隐藏规则）                                                                                                                                                                                                                                                               |
| 12  | 顶栏重构（2026-10-30，**当前生效方案**）           | ① **删除 Logo 与版本号**（设计决定迁入 ChatSidebar 顶部，由 ChatSidebar 任务实现，本任务不改该组件）；② **删除**「前往Skills市场」与积分 pill（含 `constants.ts`、i18n key、全部样式）；③ 左区改为 **收起侧边栏 + 会话搜索** 两个功能按钮（参考用户图1；收起联动归 ChatSidebar 任务，本组件点击仅 console.log）；④ 搜索按钮唤起 **全量会话搜索浮层**（参考用户图2 排版，样式遵循 CPD Design）：按当前智能体维度、本地匹配「任务标题 + 工作目录」、↑↓/Enter/Esc 键盘导航、点击/Enter 跳转会话；⑤ `--tb-h` 40px → **32px**                            |
| 13  | 联动 / 浮层 / 细节调整（2026-10-30）               | ① **收起按钮实现联动**（用户批准 ChatSidebar 最小改动）：TopBar 写偏好 + 派发 `qwenpaw:sidebar-collapsed-changed`，ChatSidebar 监听同步折叠；label 随状态切换收起/展开；② **设置页禁用入口**：MainLayout 传 `actionsDisabled={settingsCenterActive}`，两按钮原生 `disabled`（此时侧栏为设置菜单，入口无目标）；③ 搜索浮层加 **全屏遮罩 `rgba(0,0,0,0.45)`**（阻断页面其他操作 + body 滚动锁定）；④ 行元信息改 **文件夹图标 + 工作目录**（去掉智能体名），「所有任务」行 **删除下边框**；⑤ `.topBar` `padding: 0 0 0 10px`、`.tbLeft` 上内边距 `2px` |
| 14  | 浮层位置还原（2026-10-30，**当前生效**）           | 搜索浮层位置**还原为决策 12 的贴顶定位**（`top: calc(var(--tb-h) + 6px)`、水平居中，宽度 `min(860px, 100vw - 24px)`）；**遮罩（0.45）与 body 滚动锁定保留**（决策 13 ③ 的"页面居中"作废）。实测：top=38px、水平中心与视口中心一致                                                                                                                                                                                                                                                                                                                   |

### 2.1 参考图（图1：ClawPartner 顶栏）元素移植对照表（**决策 12 后已作废，仅存档历史**）

> 2026-10-30 重构（决策 12）后：Logo / 版本号迁往 ChatSidebar；Skills 链接与积分 pill 删除；左区改为「收起侧边栏 + 会话搜索」。下表保留为方案演进记录。

| 参考图元素                                | v1 处置                                                                                                                     |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 品牌 Logo + 品牌名 + 副标题               | **移植**：使用用户提供的 Logo 素材图（图2，ClawPartner 横版 lockup），存入 `console/src/cpd/components/TopBar/assets/`      |
| 版本号 pill（带边框圈注）                 | **移植但去边框**：纯文本 `v{version}`（用户要求），12px、tertiary 色                                                        |
| 「前往Skills市场」紫色链接                | **占位移植后隐藏**（决策 11）：文本样式与品牌紫着色已实现、v1 无点击行为，2026-10-30 起 `display: none`                     |
| 积分 pill（图标 + 「积分」+ 数字 + 刷新） | **占位移植后隐藏**（决策 11）：胶囊样式 + 静态占位数字 `27,163,393` 已实现（刷新图标无交互），2026-10-30 起 `display: none` |
| 三图标（应用格子/文档/首页）              | **不做**                                                                                                                    |
| Windows 窗口操作三键                      | **实现**：最小化 / 最大化(还原) / 关闭，**无条件渲染**（决策 9 修订，不做桌面环境判断），v1 点击仅 console.log              |

## 3. 设计依据

| 来源                                                                                               | 用途                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 上传参考图 1（ClawPartner 顶栏 1920×60）                                                           | 布局秩序：左（Logo+版本+链接）→ 右（积分+窗口控制）；元素间距与权重参考                                                                                    |
| Trae / WorkBuddy / Qoder / Kimi 桌面顶栏惯例                                                       | 紧凑高度（32–40px）、标题栏与侧栏同底色融合、窗口三键 hit 区、标题栏可拖拽移动窗口                                                                         |
| `console/src/cpd/design/CPD Design/`（SKILL.zh.md + src/colors_and_type.css + components/\*.json） | R-C5 样式唯一规范：颜色/字号/圆角一律令牌（组件内 `--tb-*` 字面尺寸令牌 + `--app-*` 颜色桥接，同 ChatSidebar `--sb-*` 先例）                               |
| `cpd/components/ChatSidebar/index.module.less` 1–60 行                                             | 令牌桥接先例（品牌紫字面 `#4b3fe3` 唯一允许字面，本轮 TopBar 同源复用）                                                                                    |
| `docs/design/settings-sidebar/HANDOVER.md` §7                                                      | 设置页 v1.1 移除 Header 的背景；本任务以全局 TopBar 统一承接                                                                                               |
| `src/os/WindowFrame.tsx`                                                                           | 多窗口桌面体系的浮动窗框架（macOS 红绿灯 + 拖拽/snap）——**与主窗口 TopBar 互不相干**，窗口操作 API 与 i18n key（`os.minimize`/`common.close`）可参照其用法 |

## 4. 总体设计

### 4.1 布局方案（方案 A：mainLayout 纵向分层）

```
.mainLayout（antd Layout，flex-direction: row → column）
├── <TopBar />                     ← 新：32px 横排（决策 12），横跨全宽（flex: none）
└── <div class=mainBody>           ← 新：flex row + flex: 1 + min-height: 0（原内容行原样下沉）
    ├── <ChatSidebar />            ← 禁改区：高度由 flex stretch 自适应，零侵入
    └── <Layout class=mainContentLayout>  ← 几何不变（margin 8 8 8 0 / radius 22 / surface 卡）
```

- `.mainLayout` 现有 `flex-direction: row` 改为 `column`（[layouts/index.module.less] .mainLayout 规则，留痕）；新增 `.mainBody` 类（row / flex:1 / min-width:0 / min-height:0）。
- `.mainContentLayout` 的 `height: calc(100% - 16px)` 相对 `.mainBody` 计算不变，聊天页表面卡几何零回归。
- 设置页 `settingsContentShell`（v1.2）条件类不受影响。
- ChatSidebar / SettingsSidebar 高度均由父级 flex 决定，**禁改区零改动**。

### 4.2 组件落位与文件结构（as-built，决策 12 后）

```
console/src/cpd/components/TopBar/          # 全局共用组件 → cpd/components（R-D1/§2.3）
├── index.tsx                              # export default function TopBar()（左区两按钮 + 右区三键 + 搜索浮层挂载）
├── index.module.less                      # --tb-* 令牌块 + 顶栏与按钮样式
├── index.test.tsx                         # 行为单测 4 例（左区两按钮 / 搜索唤起 / 三键 a11y / 三键点击）
├── SessionSearch.tsx                      # 全量会话搜索浮层（搜索 / 键盘导航 / 跳转）
├── SessionSearch.module.less              # --ss-* 令牌块 + 浮层样式
├── SessionSearch.test.tsx                 # 行为单测 10 例（过滤 / 空态 / 键盘 / 跳转 / 关闭）
└── assets/
    └── brand-logo.jpg                     # Logo 素材暂存（本组件零引用，供 ChatSidebar 任务使用）
```

> `constants.ts`（CREDITS_PLACEHOLDER）已随积分占位删除。

### 4.3 DOM 结构（as-built，决策 12 后）

```tsx
<div className={styles.topBar}>
  <div className={styles.tbLeft}>
    <button type="button" className={styles.tbBtn} aria-label={t("sidebar.collapse")} title={...}>
      <PanelLeft size={16} strokeWidth={1.75} aria-hidden />   {/* 收起侧边栏：联动归 ChatSidebar 任务 */}
    </button>
    <button type="button" className={styles.tbBtn} aria-label={t("cpd.topbar.search")} title={...}>
      <Search size={16} strokeWidth={1.75} aria-hidden />       {/* 搜索引擎入口 */}
    </button>
  </div>
  <div className={styles.tbRight}>
    <div className={styles.tbWindowControls} role="group" aria-label={t("cpd.topbar.window")}>
      <button aria-label={t("os.minimize")} title={t("os.minimize")}><Minus size={14} strokeWidth={1.75} /></button>
      <button aria-label={t("os.zoom")} title={t("os.zoom")}><Square size={12} strokeWidth={1.75} /></button>
      <button className={`${styles.tbCtrlBtn} ${styles.tbCtrlClose}`} aria-label={t("common.close")} ...><X size={14} .../></button>
    </div>
  </div>
  {searchOpen && <SessionSearch onClose={() => setSearchOpen(false)} />}
</div>
```

`SessionSearch` 内部结构（排版参照用户图2）：

```tsx
<div className={styles.ssOverlay}>                                   {/* 决策 13/14：全屏遮罩（仅阻断操作），卡片自身贴顶定位 */}
  <div role="dialog" aria-modal="true" aria-label={t("cpd.topbar.search")} className={styles.sessionSearch}>
    <div className={styles.ssSearchRow}>
      <Search size={16} aria-hidden />
      <input className={styles.ssInput} placeholder={t("cpd.topbar.searchPlaceholder")} ... />
    </div>
    <div className={styles.ssMetaRow}>                              {/* 决策 13：去掉下边框 */}
      <span>{t("cpd.topbar.searchAll")}</span>
      <span><kbd>↑</kbd><kbd>↓</kbd> 选择 <kbd>Enter</kbd> 打开 · {count}</span>
    </div>
    <div className={styles.ssList}>
      <button className={styles.ssRow}>
        <span>{name}</span>
        <span><Folder size={12} />{projectDir}</span>              {/* 决策 13：文件夹图标 + 目录，无智能体名 */}
        <span>{date}</span>
      </button>
    </div>
  </div>
</div>
```

- **决策 13 交互契约**：TopBar 接收 `actionsDisabled`（设置页时两入口原生 `disabled`）；收起按钮 `setSidebarCollapsedPreference` + 派发 `qwenpaw:sidebar-collapsed-changed`（ChatSidebar 监听同步），按钮 label 随折叠状态切换 `sidebar.collapse` / `sidebar.expand`；浮层打开期间锁定 `body` 滚动、遮罩阻断页面其他操作。

- **a11y**：左右区按钮与三键均 `<button>` + `aria-label` + `title`（R-C9）；三键容器 `role="group"`；浮层 `role="dialog"` + `aria-label`，输入框带 `aria-label`；点击外部与 Esc 关闭。
- **图标**：lucide-react（`PanelLeft` / `Search` / `Minus` / `Square` / `X`），16px（左区按钮）/ 12–14px（三键）/ strokeWidth 1.75（对齐侧栏图标规格）。

### 4.4 数据与运行时依赖（as-built，决策 13 后）

| 依赖                           | 来源                                                                                                       | 说明                                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 会话数据                       | `useSessionListStore`（存量 `src/stores`，R-DEP1 只读复用）+ 打开浮层时 `sessionApi.getSessionList()` 刷新 | 与 ChatSidebar 同源；store 随 agent 切换自动清空，天然按当前选中智能体维度               |
| 折叠偏好                       | `getSidebarCollapsedPreference` / `setSidebarCollapsedPreference`（存量 `src/utils`）                      | 决策 13：TopBar 读写偏好并派发 `qwenpaw:sidebar-collapsed-changed`，ChatSidebar 监听同步 |
| 路由跳转                       | `sessionApi.getEffectiveSessionId` + `buildChatPath`（存量工具）                                           | 与 ChatSidebar 会话点击同一路由规则                                                      |
| 窗口操作                       | 无（v1）                                                                                                   | 三键仅 console.log；后续经 Electron 壳通信接入（决策 8/9，Tauri 依赖已作废）             |
| ~~智能体名~~                   | ~~`useAgentStore`~~                                                                                        | **决策 13 移除**（行元信息改为文件夹图标 + 工作目录，不展示智能体名）                    |
| ~~版本号~~                     | ~~`api.getVersion()`~~                                                                                     | **决策 12 删除**（版本号迁往 ChatSidebar）                                               |
| ~~桌面判定 / 窗口 API / 积分~~ | —                                                                                                          | **决策 8/9/12 全部作废**                                                                 |

### 4.5 令牌桥接表（`--tb-*`，定义于 `.topBar` 根类作用域）

| 令牌                       | 取值                             | 依据                                                                                                                                   |
| -------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `--tb-h`                   | `32px`                           | 紧凑标题栏（Trae/Qoder 桌面惯例 32–40px 下沿）。**2026-10-30 决策 12 由 40px 调至 32px**（Logo / 版本号迁出后不再需要容纳横版 lockup） |
| `--tb-pad-x`               | `10px`                           | 顶栏左内边距（**决策 13**：`padding: 0 0 0 10px`，取消移动端 8px 覆盖）                                                                |
| `--tb-gap`                 | `4px`                            | 左区按钮间距（32px 高度下收紧自 10px）                                                                                                 |
| `--tb-btn-w`               | `32px`                           | 左区功能按钮（收起侧边栏 / 搜索）命中区宽，高即 `--tb-h`（32×32）                                                                      |
| `--tb-ctrl-w`              | `40px`                           | 窗口按钮 hit 区宽（高即 `--tb-h`）                                                                                                     |
| `--tb-bg`                  | `var(--app-shell-bg)`            | 与侧栏同底融合（暗色自动接管，零分支）                                                                                                 |
| `--tb-text` / `-secondary` | `var(--app-text)` / `-secondary` | 中性文字 / 按钮默认色                                                                                                                  |
| `--tb-hover`               | `var(--app-fill)`                | 左区按钮与窗口按钮 hover                                                                                                               |
| `--tb-brand`               | `#4b3fe3`                        | 品牌紫字面（同 `--sb-brand` 先例）：按钮焦点环                                                                                         |
| `--tb-danger`              | `#e63737`                        | CPD Design `--brand-red-700` 字面（close hover 红，PLAN §9-5 裁决）                                                                    |

**尺寸分配（as-built 决策 12 / 13）**：`--tb-h` = **32px**；`.topBar` `padding: 0 0 0 10px`、`.tbLeft` `padding: 2px 0 0 0`（视觉居中微调）；左区两按钮 `width: var(--tb-btn-w)` + `height: 100%`，窗口三键 `width: var(--tb-ctrl-w)` + `height: 100%`，均撑满顶栏高度、无上下留白。实现要点：`.tbLeft` / `.tbRight` 显式 `align-self: stretch`（`.topBar` 为 `align-items: center`，不显式声明则右区高度退化为内容高度，曾导致三键仅 14px 高）。Logo / 版本号 / Skills 链接 / 积分 pill 及其样式与常量已全部删除（决策 12）。

**搜索浮层令牌（`--ss-*`，定义于 `.sessionSearch` 根类）**：`--ss-w: 860px`（`width: min(860px, calc(100vw - 24px))`）、`--ss-row-h: 40px`、`--ss-pad-x: 16px`、`--ss-radius: 14px`、`--ss-bg: var(--app-surface-raised)`、`--ss-border: var(--app-border-subtle)`、`--ss-fill: var(--app-fill-subtle)`（行 hover）、`--ss-fill-strong: var(--app-fill)`（键盘/鼠标高亮行）、`--ss-brand: #4b3fe3`（焦点环）。**布局（决策 14 生效）**：`.ssOverlay` 全屏 `position: fixed; inset: 0; z-index: 1000`，背景 `rgba(0,0,0,0.45)`（字面登记，取 antd Modal 默认量级）**仅承担遮罩与阻断**；`.sessionSearch` 自身 `position: fixed; top: calc(var(--tb-h) + 6px); left: 50%; transform: translateX(-50%); z-index: 1001`，`max-height: min(640px, calc(100vh - var(--tb-h) - 24px))`；打开期间锁定 `body` 滚动，关闭恢复。元信息行删除下边框；行元信息为文件夹图标 + 工作目录。

### 4.6 i18n（zh/en 两个文件，`cpd.` 前缀）

| key                                                           | zh                     | en                                        | 备注                                                                            |
| ------------------------------------------------------------- | ---------------------- | ----------------------------------------- | ------------------------------------------------------------------------------- |
| `cpd.topbar.window`                                           | 窗口控制               | Window controls                           | 新增（按钮组 aria-label）                                                       |
| `cpd.topbar.search`                                           | 搜索会话               | Search sessions                           | 决策 12：搜索按钮 aria-label / 浮层标签                                         |
| `cpd.topbar.searchPlaceholder`                                | 搜索任务标题或工作目录 | Search task titles or working directories | 决策 12：搜索框 placeholder                                                     |
| `cpd.topbar.searchAll`                                        | 所有任务               | All tasks                                 | 决策 12：浮层元信息行标题                                                       |
| `cpd.topbar.searchEmpty`                                      | 未找到匹配的任务       | No matching tasks                         | 决策 12：空态                                                                   |
| `cpd.topbar.searchCount`                                      | {{count}} 个           | {{count}} items                           | 决策 12：结果计数                                                               |
| `cpd.topbar.searchKeySelect`                                  | 选择                   | select                                    | 决策 12：↑↓ 快捷键提示                                                          |
| `cpd.topbar.searchKeyOpen`                                    | 打开                   | open                                      | 决策 12：Enter 快捷键提示                                                       |
| `os.minimize` / `os.zoom` / `common.restore` / `common.close` | —                      | —                                         | **复用现有 key**（WindowFrame 在用；`sidebar.collapse` 亦复用为收起按钮 label） |

**已删除 key**（决策 12）：`cpd.topbar.credits`、`cpd.topbar.skillsMarket`（zh/en 两文件已同步移除）。

### 4.7 桌面壳配套（窗口三键生效的前提）

1. `src-tauri/tauri.conf.json`：主窗口追加 `"decorations": false`（否则系统原生标题栏与自绘 TopBar **双标题栏**）。
2. Tauri v2 ACL 权限：`src-tauri/capabilities/` 增加 `core:window:default`（含 `allow-minimize` / `allow-toggle-maximize` / `allow-close` / `allow-start-dragging`；实施时按报错最小集补齐）。
3. `data-tauri-drag-region`：TopBar 根元素属性，空白区拖拽移动窗口；按钮 `stopPropagation` 防误拖。
4. ⚠️ **注意**：`tauri.conf.json` 当前已含桌面模式 WIP 未提交改动（`dragDropEnabled` 等），实施时同文件留痕并避免冲掉 WIP 行；decorations 变更影响所有桌面主窗口行为（resize 边缘、双击标题栏最大化），**需用户在桌面壳环境手测**（见 §8）。

## 5. 存量接线改动清单（白名单 + R-V3 报备）

| 文件                               | 改动                                                                                                                                                                                                                              | 类型                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `src/layouts/MainLayout/index.tsx` | ① import TopBar；② `<Layout mainLayout>` 内顶部插 `<TopBar />`；③ 原内容行包 `<div class=mainBody>`（ChatSidebar + mainContentLayout 下沉一层）；④ **移除 `<Header>` 挂载与 import**（Header.tsx 文件保留不删）；⑤ 每处四要素留痕 | 页面挂载（白名单§2.5-2）                |
| `src/layouts/index.module.less`    | ① `.mainLayout` `flex-direction: row → column`；② 新增 `.mainBody`（row/flex:1/min 尺寸守卫）；③ `.header*` 相关规则保留不动（Header.tsx 仍在）；留痕                                                                             | 存量样式接线                            |
| `src/layouts/index.module.test.ts` | 2 用例断言按新布局契约改写（Header 挂载断言 → TopBar 断言；侧栏/Header 位置断言 → TopBar/mainBody 纵向分层断言），四要素留痕                                                                                                      | 存量测试改写（as-built 新增，见下勘误） |
| `src/locales/zh.json` / `en.json`  | `cpd.topbar.*` 3 key + 补齐 `os.minimize` / `os.zoom` / `common.restore` 定义（§2 决策 10 勘误处置）                                                                                                                              | i18n（白名单§2.5-4）                    |
| `src-tauri/tauri.conf.json`        | ~~`decorations: false`~~（决策 8 取消，实况零改动）                                                                                                                                                                               | —                                       |
| `src-tauri/capabilities/*`         | ~~window ACL 权限~~（决策 8 取消，实况零改动）                                                                                                                                                                                    | —                                       |

**零改动（as-built 核对）**：`Header.tsx` / `AppBrand.tsx`（源码保留待后续评估）、`WindowFrame.tsx`、`ChatSidebar/*`（禁改）、`SettingsCenter/*`、`SettingsSidebar/*`、`src-tauri/*`（全部）。

**勘误（as-built）**：§5 原文「`layouts/index.module.test.ts` 其 Header 源码断言读的是 `Header.tsx` 文件内容，文件保留即绿」判断有误——其断言实际读 `MainLayout/index.tsx` 源码字符串（Header 挂载写法与位置关系），移除挂载即红；且前会话（设置侧栏 v1.2）将 mainContentLayout 改为模板字符串写法后 `indexOf("className={styles.mainContentLayout}")` 已失配遗留红。实况处置：两用例按新布局契约改写（见 HANDOVER §2.2），改写后 15 测试全绿。

**MainLayout.accessibility.test.tsx 注意**：该测试当前为分支级存量红（ChatSidebar WIP mock 缺 `useMenuItems`）。移除 `<Header>` 挂载后需重跑评估：若红因 Header 元素断言新增而扩大，按红单改写处置（不得 .skip）；若维持原 4 红，登记不修。**实况**：维持原 4 红（失败原因全部为 useMenuItems mock 缺失，与 TopBar/Header 改动无关），登记不修。

## 6. 分阶段计划（as-built：P0/P1/P3 完成，P2 按决策 8/9 取消）

| 阶段                | 目标                         | 交付                                                                                                                                                                                                 | 退出标准                                               |
| ------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| P0 组件骨架         | TopBar 静态渲染 + 占位元素   | `TopBar/` 四文件 + assets；浏览器态（无窗口键）：Logo / 版本号（api.getVersion 真数据）/ Skills 链接占位 / 积分 pill 占位；`--tb-*` 令牌全量；单测（版本渲染 / 占位元素 / isDesktop=false 无窗口键） | 新测试绿 + lint + prettier                             |
| P1 布局接线         | TopBar 挂载 + 旧 Header 下线 | MainLayout/index.tsx + layouts/index.module.less（§5 前两行）；聊天页/设置页 TopBar 常驻；`.mainBody` 包裹；Header 挂载移除                                                                          | tsc + 相关测试绿；聊天页无第二横条；设置页 TopBar 常驻 |
| ~~P2 桌面窗口控制~~ | ~~三键 + 壳配置~~            | **取消**（决策 8/9）：三键 UI 无条件渲染 + console.log 占位（已并入 P0 交付）；Tauri 壳配置（decorations/capabilities/drag-region）零改动；窗口操作后续经 Electron 壳通信接入另行排期                | —                                                      |
| P3 门禁交接         | 全量验证 + 文档收尾          | `npm run lint / format:check / test:run`（涉及壳配置再 `build`）；HANDOVER 存档回填 + 快照更新                                                                                                       | 门禁绿 + 本文档 as-built 修订                          |

**实况备注**：P0 交付含三键 UI（决策 9 改为无条件渲染，测试相应调整为三键常驻断言）；P1 完成后 `MainLayout.accessibility.test.tsx` 维持 4 红基线未扩大；P3 完成时全量 `test:run` 剩余失败均为已知存量红（详见 HANDOVER §7.1），lint 全量错误与 prettier 全仓红为分支级基线，改动文件本身全部绿。

**决策 12 追加阶段（2026-10-30，已完成）——顶栏重构**：P0 原交付中的「Logo / 版本号 / Skills 链接 / 积分 pill」全部下线（Logo 与版本号迁往 ChatSidebar，Skills/积分直接删除），上表 P0 行的交付物仅作历史记录；新增交付：左区「收起侧边栏 + 搜索」两按钮、`SessionSearch` 搜索浮层（3 文件）、`--tb-h` 32px、i18n key 重组（删 2 加 6）；测试从 6 例改为 TopBar 4 例 + SessionSearch 10 例（14/14 绿）。

## 7. 风险与对策

| 风险                                                              | 对策                                                                                                                                                             |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ChatSidebar 为用户并行 WIP 禁改区，布局变化影响其高度假设         | 方案 A 中 ChatSidebar 高度纯 flex 自适应（理论零改动）；P1 接线后聊天页布局回归交用户确认，若 WIP 侧有全高假设由用户在其任务内调整                               |
| `tauri.conf.json` 与桌面模式 WIP 同文件未提交改动                 | 实施时先 `git diff` 确认 WIP 行，仅追加 decorations 一行并留痕；必要时与用户确认归属                                                                             |
| `decorations: false` 影响窗口 resize/最大化/任务栏行为            | P2 桌面壳手测（§8）覆盖；出问题可单行回退 `decorations`（切回操作见 HANDOVER §3）                                                                                |
| 移除 `<Header>` 使 `MainLayout.accessibility.test.tsx` 存量红扩大 | P1 后重跑评估，按红单改写留痕，不 .skip 不放宽                                                                                                                   |
| Logo 素材暗色适配（**已转移**）                                   | 决策 12 后 Logo 迁往 ChatSidebar，白底适配问题随之转移给 ChatSidebar 任务（素材暂存 `TopBar/assets/`，见 §9-1）                                                  |
| 顶栏挤压内容可视高度（32px）                                      | 32px TopBar 相对原 40px Header/TopBar 少 8px（聊天页与设置页均净减 8px，可视区域略增），手测确认可接受                                                           |
| 搜索浮层数据依赖 ChatSidebar 同源 store                           | 设置页等无 ChatSidebar 场景 store 可能为空/过期 → 浮层打开时主动 `sessionApi.getSessionList()` 刷新（已实现）                                                    |
| 收起联动依赖 ChatSidebar 事件监听（决策 13 批准的最小改动）       | 契约固定为「写偏好 + 派发 `qwenpaw:sidebar-collapsed-changed`」；若 ChatSidebar 后续重构删除该监听，收起按钮立即失效——HANDOVER §2.1 已登记契约，改动方需同步维护 |

## 8. 用户手测清单（决策 13 后，`npm run dev`）

1. 聊天页与设置页 TopBar **常驻且完全一致**，页面切换不闪动、不位移；高度 32px；
2. 明暗双主题：顶栏底色 / 按钮图标 / 浮层底色与边框随令牌切换，无硬编码违和；
3. 左区两按钮：收起侧边栏（`PanelLeft`）与会话搜索（放大镜）图标位置、间距（4px）、hover 反馈；**收起按钮联动生效**（点击后侧栏 250px ↔ 48px、label 在收起/展开间切换）；**设置页时两按钮禁用（灰态、点击无反应）**，回到聊天页恢复可用；
4. 搜索浮层排版对照参考图：**贴顶定位（顶栏下方 6px、水平居中）+ 全屏遮罩**（页面其他内容不可操作、滚动被锁定）→ 搜索框（放大镜 + placeholder）→「所有任务」行（左侧标题 / 右侧 ↑↓·Enter 提示 + 计数，**无下边框**）→ 三列会话行（标题 / **文件夹图标 + 工作目录** / 日期），行 hover 与键盘高亮视觉；
5. 搜索功能：输入关键词按「任务标题 / 工作目录」过滤、空态提示、↑↓ 切换、Enter 打开、Esc 与点击遮罩关闭、点击行跳转对应会话；
6. 窗口三键**常驻渲染**，按钮 hover 区域完整覆盖 32px 高度，点击仅 console.log；
7. ≤768px：TopBar 两按钮与三键的窄屏适配（`padding-left` 固定 10px）、浮层宽度自适应（`min(860px, 100%)`）；
8. 旧 Header 下线后聊天页无第二横条，插件 `header.left/right` Slot 不再有宿主（如有外部插件依赖见 §9-6）；
9. **ChatSidebar 任务配套项（不在本任务验收）**：Logo + 版本号在侧栏顶部的展示效果（收起联动已于迭代#4 完成）。

## 9. 待确认项（实施前或 P0 手测后由用户裁决）

1. ~~**Logo 暗色适配**~~（**已随决策 12 转移**）：TopBar 已删除 Logo / 版本号，改由 ChatSidebar 顶部承载；白底素材的暗色适配问题移交 ChatSidebar 任务裁决。素材暂存 `console/src/cpd/components/TopBar/assets/brand-logo.jpg`（本组件零引用）。
2. ~~**积分占位数字**~~（**已作废 2026-10-30 决策 12**）：原先取 `27,163,393`，随后元素整体删除（含 `constants.ts` / i18n key）。
3. ~~**Skills 链接 v1 点击行为**~~（**已作废 2026-10-30 决策 12**）：元素整体删除。
4. ~~**移动端 ≤768px 占位元素去留**~~（**已作废 2026-10-30 决策 12**）：占位元素删除，移动端仅需适配左区两按钮与三键。
5. ~~**close hover 红色**~~（**已定案**）：CPD Design `--brand-red-700 (#E63737)` 字面登记为 `--tb-danger`。
6. **`header.left` / `header.right` 插件 Slot 宿主消失**：当前无内置消费方；若用户有外部插件依赖该 Slot 展示，需裁决迁移去向（TopBar 右侧加 Slot 或放弃）。

## 10. 后续迭代入口

见 `./HANDOVER.md`：功能契约、改动清单、切回操作、迭代存档表、约束与禁止项、会话交接。
