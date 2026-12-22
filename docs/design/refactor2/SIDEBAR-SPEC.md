# QwenPaw Console · 侧边栏设计规范（Sidebar Spec）

> **适用范围**：`docs/design/refactor2/` 五页共用的左侧壳体（窗口标题栏 + 侧边栏）
> **规范真源**：`TraeWorkDesign/SKILL.zh.md`「侧边栏纪律」+ `TraeWorkDesign/colors_and_type.css`
> **主题色偏离**：见 §2.1「已登记偏离」
> **图标**：`lucide-react` v0.562.0（唯一来源，见 SKILL.zh.md「图标规范」）
> **修订**：2026-10-14（v1.4）· 资源版本 `?v=20261014h`
> **基线视口**：1440×900（仅桌面；响应式未覆盖）

---

## 1. 一页速查表（实现时对照这一张就够）

| 类别 | 项目 | 取值 | 令牌 |
|---|---|---|---|
| **宽度** | 默认宽 | 240px | `--layout-sidebar` |
| | 拖拽范围 | 200–300px | `--layout-sidebar-min/max` |
| | 折叠态 rail | 72px | `--layout-sidebar-collapsed` |
| | 容器水平内边距 | 8px | `--spacer-8` |
| **行高** | 菜单项（新建对话/导航/智能体行） | **32px** | `--nav-item-h` |
| | 会话项 / 项目标题项 | **32px** | `--sb-item-h` |
| | 分区标题行 | 12px 上 + 4px 下 + 内容 | `.sb-group-head` |
| | 底栏总高 | **48px** | `--sb-foot-h` |
| | 底栏内用户行 | 40px | `--sb-foot-row-h` |
| **圆角** | 所有可交互行 | **8px** | `--radius-8` |
| | 分区内小图标钮 | 4px | `--radius-4` |
| | 头像 | full (999) | `--radius-full` |
| **内边距** | 所有行水平 | **10px** | `--sb-item-pad-x` |
| **间距** | 图标 ↔ 文字 | **8px** | `--sb-item-gap` |
| | 分组内行间距 | 2px | `--sb-group-gap` |
| | **列表视图会话行间距** | **2px**（行高 32 → 行距 34） | `--sb-group-gap` |
| | **项目视图会话行间距** | **0** | — |
| | 菜单项 ↔ 分区标题 | 0（无额外间距） | — |
| | 分区标题 padding | **`12px 4px 4px 10px`** | 右 4px 贴行末，左 10px 对齐行图标 |
| | 标题 ↔ 统计数 | 8px（由 label `flex: 1` 撑开） | — |
| | 统计数 ↔ 钮组 | 8px | `--spacer-8` |
| | 项目统计数右内边距 | **4px** | `--sb-dir-count-pad-r` |
| | 项目行内「新建会话」钮右缘 | **10px** | `--spacer-10` |
| **底色** | 侧栏 / 顶栏 / 画布 | **#FFFFFF** | `--bg-base-secondary` |
| | 页面卡 `.main` | #FAFAFB | `--surface-page` |
| | 悬浮 | `rgba(115,115,115,.08)` | `--bg-overlay-l1` |
| | 选中 | `rgba(115,115,115,.12)` | `--bg-overlay-l2` |
| **文字** | 会话项文字 | 14px / normal / `--text-default` | `--body-base-font-size` |
| | **项目标题文字** | 14px / normal / **`--text-secondary`** | — |
| | **分区标题文字** | 12px / 500 / **`--text-secondary`** | `--body-xs-font-size` |
| | 选中字重 | 500 | `--font-weight-medium` |
| | 图标色 | `--text-secondary` | |
| | 统计数 | body-xs / metric / tabular-nums / secondary | |
| **描边** | 所有描边宽度 | 恒 1px | `--border-width-default` |
| | 底栏上分隔线 | inset 0 1px 0 l1 | `--border-neutral-l1` |
| **图标** | 行内主图标 | 16×16 | `--icon-size-16` |
| | 行尾状态/操作图标 | 14×14 | `--icon-size-14` |
| **动效** | hover / focus | 120ms | `--dur-fast` |
| | 状态切换 | 200ms | `--dur-normal` |
| **垂直线** | 所有行主图标左缘 | **x = 18px**（单一取值） | — |

---

## 2. 结构与区域

```
┌────────────────────────────────────────────────┐
│ ① 窗口标题栏 .winbar          高 40px          │  ← #FBFAF9，与侧栏同底色、无下边框
│   [折叠] [🔍]              [−] [□] [×]         │
├────────────────────────────────────────────────┤
│ ② 侧栏主区 .sidebar-main    padding 0 8px       │
│   ┌──────────────────────────────────────────┐ │
│   │ 智能体选择器  h32  r8   ← 不设上外边距    │ │
│   ├──────────────────────────────────────────┤ │
│   │ 新建对话（品牌紫 CTA）h32 r8  m 4/0/8     │ │
│   ├──────────────────────────────────────────┤ │
│   │ 导航项 × 4   h32  r8  gap 2px（无下留白） │ │
│   ├──────────────────────────────────────────┤ │
│   │ ▸ 分区标题行  [标题][统计数] [钮组在右]   │ │
│   │ ▸ .sb-scroll  ← 唯一滚动区               │ │
│   │   列表视图：会话行间 2px                │ │
│   │   项目视图：会话行间 0                  │ │
│   └──────────────────────────────────────────┘ │
├────────────────────────────────────────────────┤
│ ③ 底栏 .sidebar-foot  h48  padding 0 8px 8px   │  ← 顶部 1px inset 分隔线
│   头像 + 用户名 + 设置入口        h40          │
└────────────────────────────────────────────────┘

右侧页面卡 `.main`：**四周描边完整**（含左边框，是壳体与内容区的唯一分界），
`margin-left: 0`（左缘贴侧栏），右侧/底部各留 8px `--layout-page-gap`。
```

### 2.1 已登记偏离（对 TraeWork 规范的有意偏离）

| 项 | 规范值 | 本项目取值 | 偏离理由 |
|---|---|---|---|
| 画布/侧栏/顶栏底色 | `#F5F5F5` | **`#FFFFFF`** | 用户 2026-10-14 指定：侧栏与内容区同纯白，改由页面卡描边 + 留白界定边界 |
| 菜单项高 | 36px | **32px** | 用户指定：与会话项统一，整列节奏一致 |
| 图文间距 | 10px | **8px** | 用户指定：32px 行高下 10px偏松 |
| 项目标题文字色 | 与会话项同色 | **`--text-secondary`** | 用户指定：区分「分组名」与「内容项」 |
| 分区标题文字色 | tertiary | **`--text-secondary`** | 用户指定：与项目标题统一 |

> **底色取值沿革**（均为用户决策，记录以免后人误改）：
> `#F1F2F3`（误取 PDF）→ `#F5F5F5`（规范值）→ `#FBFAF9`（暖白）→ **`#FFFFFF`（最终）**。
> 因侧栏与 `.main` 同为白/近白，**侧栏与内容区不再靠明度差分层**，
> 唯一分界是 `.main` 四周的 1px 描边——**不可去掉 `border-left`**。

---

## 3. 逐元素规格

### 3.1 窗口标题栏 `.winbar`

| 属性 | 取值 |
|---|---|
| 高度 | 40px（`--layout-winbar`），`flex: none` |
| 背景 | `--bg-base-secondary` |
| 下边框 | **无**（与侧栏视觉连成一片壳体） |
| 内边距 | `0 8px 0 12px` |
| 元素间距 | 8px |
| 折叠开关与搜索间距 | 2px（`.winbar-tools`） |
| 窗口控件 | 28×24，圆角 4px；关闭键 hover 变 `--status-error-default` |

### 3.2 侧栏容器 `.sidebar`

| 属性 | 取值 |
|---|---|
| 宽度 | 240px（可拖拽 200–300） |
| 背景 | `--bg-base-secondary` |
| 右边框 | **无** |
| 圆角 | 无 |
| 溢出 | `hidden` |
| 折叠态 | 72px，图标水平居中 |

> **约束**：`#sidebarMount` 必须 `display: flex`。默认 `block` 时 `.sidebar` 按内容撑高，
> 会话一多就把底栏顶出可视区并被 `.app { overflow: hidden }` 裁掉（表现为「设置按钮不见了」）。

### 3.3 侧栏主区 `.sidebar-main`

| 属性 | 取值 |
|---|---|
| 内边距 | `0 8px` |
| 溢出 | `hidden`（自身不滚动） |
| 滚动 | 下沉到 `.sb-scroll`（唯一滚动区） |

### 3.4 滚动区 `.sb-scroll`

| 属性 | 取值 |
|---|---|
| 溢出 | `auto` / `overflow-x: hidden` |
| 水平外边距 | `0 -8px`（负边距抵消父级内边距，让滚动条贴齐侧栏右缘） |
| 内边距 | `0 8px 8px` |
| 视图修饰类 | `.sb-scroll--list` / `.sb-scroll--dir` |

**视图差异（用户 2026-10-14 裁决）**

| 视图 | 会话行间距 | 实现 |
|---|---|---|
| 列表 | **2px**（行距 34px） | `.sb-scroll--list .sb-session:not(.sb-session--nested) { margin-bottom: 2px }` |
| 项目 | **0** | `.sb-scroll--dir` 不加该间距 |

**滚动条（仅悬浮时可见）**

| 属性 | 取值 |
|---|---|
| 宽度 | **6px**（比全局默认 8px 更窄） |
| 常态滑块色 | `transparent` |
| 悬浮滑块色 | `--border-neutral-l3` |
| 悬浮+滑块 hover | `--border-neutral-l2` |
| 轨道 | `transparent` |
| Firefox | `scrollbar-width: thin` + `scrollbar-color: transparent → hover 时 l3` |

> **约束**：列表足够长时底栏必须仍贴底可见，且**只有列表滚动**。
> 「新建对话 / 导航 / 分区标题」与底栏恒固定。

### 3.5 行基元（所有可交互行共用）

```css
.sb-new, .sb-nav__item, .sb-session, .sb-dir, .sb-user {
  height: var(--sb-item-h);        /* 32px */
  padding: 0 var(--sb-item-pad-x); /* 10px */
  gap: var(--sb-item-gap);         /* 8px */
  border-radius: var(--radius-8);  /* 8px */
  font-size: var(--body-base-font-size);  /* 14px */
  color: var(--text-default);
}
```

| 行类型 | 高度 | 圆角 | 水平内边距 | 图标 | 文字 | 行内间距 | 垂直外边距 |
|---|---|---|---|---|---|---|---|
| 智能体行 `.sb-agent` | 32px | 8px | 10px | 16px bot | 14px | 8px | **0** |
| 新建对话 `.sb-new` | 32px | 8px | 10px | 16px `message-circle-plus` | 14px/500 | 8px | 4px 上 / 8px 下 |
| 导航项 `.sb-nav__item` | 32px | 8px | 10px | 16px | 14px | 8px | 项间 2px，**无下外边距** |
| 会话项 `.sb-session` | 32px | 8px | 10px | 无占位 | 14px | 8px | 0 |
| 项目标题项 `.sb-dir` | 32px | 8px | 10px | 16px folder | 14px | 8px | 0 |
| 底栏用户行 `.sb-user` | 40px | 8px | 10px | 24px 头像 | 14px/500 | 8px | 0 |

### 3.6 分区标题行 `.sb-group-head`

分区标题行承担三件事：**分区名 + 统计数 + 右侧操作钮组**。

| 属性 | 取值 |
|---|---|
| 内边距 | **`12px 4px 4px 10px`**（右上右下右下左） |
| 字体 | `--body-xs-font-size`(12px) / 500 / **`--text-secondary`** |
| 字距 | `.2px` |
| 布局 | **标题居左 + 统计数 + 钮组居右** |
| 标题 | `.sb-group-head__label { flex: 1; min-width: 0 }`（单行省略） |
| 统计数 | `.sb-group-head__count`，格式 **`(x)`**，**嵌套在 `.sb-group-head__label` 内部**，紧跟标题文字左对齐排布（`margin-left: 4px`），metric 字体 / tabular-nums / `color: inherit`（继承标题色） |
| 钮组 | `.sb-group-head__actions { margin-left: auto; gap: 2px }` |
| 标题 ↔ 统计数 | 8px（由 label 的 `flex: 1` 自然撑开） |
| 统计数 ↔ 钮组 | 8px（`.sb-group-head__count + .sb-group-head__actions`） |

> **统计数口径**（用户 2026-10-14 裁决）
>
> | 分区 | 统计数 | 说明 |
> |---|---|---|
> | 置顶任务 | `(置顶数)` | 无置顶时**整区隐藏**（含标题） |
> | 会话 | `(非置顶会话数)` | 列表视图口径，**不含**置顶（避免重复计数） |
> | 搜索结果 | `(命中数)` | — |
> | 项目 | `(项目数)` | 项目视图口径，是**项目总数**（不是会话数） |

> **约束**：
> - 分区标题**前不得放图标**（原「置顶任务」前的图钉已移除）
> - 统计数格式统一 `(x)`，颜色**继承标题色**（用 `color: inherit`，不要另设颜色）
> - **统计数必须嵌套在 `.sb-group-head__label` 内部**，紧跟标题文字左对齐排布：
>   ```html
>   <span class="sb-group-head__label">置顶任务<span class="sb-group-head__count">(1)</span></span>
>   ```
>   它**不是**右对齐元素 —— 因此 `.sb-group-head__count` **不得**使用
>   `margin-left: auto`，也不得作为 `.sb-group-head__actions` 的相邻兄弟。
>   （早期版本曾把统计数做成 `.sb-group-head` 的直接子元素 + `margin-left: auto`
>   推到行末右对齐，与「跟在标题后方」的意图不符，已废止。）
> - 右内边距 4px（不是行内通用的 10px），让统计数/按钮贴齐行末
> - 视图切换按钮必须与分区标题同行；下拉菜单项为「图标 + 文字」，当前项打勾
> - 分区标题用区域实际名（「会话」「项目」），不要带「视图」二字
> - 按钮不得插到标题文字之前

### 3.7 行尾槽位（pin / loading / more 三者互斥）

三者同处 `.sb-session__actions`，**占同一个位置、尺寸一致（14×14）**，互斥切换时行尾不位移。

| 行状态 | 常态显示 | 悬浮时 | 可见性规则 |
|---|---|---|---|
| 置顶会话 | **pin** | pin 隐藏 → **more** 显示 | 操作区常驻可见 |
| 运行中会话 | **loading**（旋转） | 仍 loading（more 永不出现） | 操作区常驻可见 |
| 普通会话 | 无 | **more** | 仅悬浮/选中时可见 |

| 子元素 | 尺寸 | 圆角 | 说明 |
|---|---|---|---|
| `.sb-session__pin` | 14×14 | — | 图钉，`--text-tertiary` |
| `.sb-spinner` | 14×14 | — | 旋转圆环，`animation: sb-spin 1s linear infinite` |
| `.sb-session__btn[data-more]` | 14×14 | 4px | hover 底 `--bg-overlay-l3` |

### 3.7b 项目行尾槽位（统计数 ⇄ 新建会话钮）

项目行的行尾是**互斥槽位**：常态显示会话数，悬浮时让位给「新建会话」钮。

| 属性 | 取值 |
|---|---|
| 统计数 `.sb-dir__count` | 右内边距 4px，metric 字体 / tabular-nums / tertiary |
| 新建会话钮 `.sb-dir__new` | **绝对定位** `right: 10px`（`--spacer-10`），与统计数同位互斥 |
| 尺寸 | 14×14（与统计数同量级） |
| 图标 | **`message-circle-plus`**（lucide） |
| 常态 | `display: none` |
| 悬浮 | 显示，同时统计数 `visibility: hidden`（避免叠字） |
| 事件 |必须 `stopPropagation`，否则连带触发项目行展开/收起 |

> **为什么用绝对定位**：若按文档流把按钮放在统计数之后，
> 它会额外右移「统计数宽度 + gap」（实测多出 22px），不再与统计数同位。
> 这是 §19.2「行首叠加元素必须绝对定位」那条纪律的镜像应用（这次是行尾）。

> **为什么 `right: 10px` 而非跟统计数的 4px**：两者**故意不同**——
> 4px 是统计数自身的 `padding-right`（让数字不贴边），
> 10px 是按钮作为「操作」元素应遵循的**行内通用水平内边距**，
> 与菜单项、会话项的 10px 对齐。视觉上按钮比数字更靠内一点，是刻意的层次区分。

> **约束**：列表中**不提供终止按钮**；需要终止能力时放进「更多」菜单
> - loading 必须常驻可见，不能随 hover 消失
> - 状态图标**不得渲染成空容器**（空 `<span>` = 状态不可见且不报错）

### 3.8 视图切换：按钮 + 下拉菜单

按钮（`.sb-view-btn`）在分区标题行末；点击展开 `.ds-menu`，菜单项为「图标 + 文字」。

| 属性 | 按钮 | 下拉（`.sb-view-pop`） |
|---|---|---|
| 高度 | 20px | 由 `.ds-menu` 决定 |
| 内边距 | `0 6px` | — |
| 圆角 | 4px | 菜单自身契约 |
| 字体/图标 | 图标 14px | 图标 16px + 文字 |
| 图标 | **`list-filter`**（lucide，语义=列表+筛选=视图/排序） | 列表项 `list` / 项目项 `folder` |
| 文字 | **无**（仅图标） | 「列表视图」/「项目视图」 |
| 当前项 | — | 右侧 `check` 勾（`--text-brand`） |
| 最小宽 | — | 132px |
| 定位 | — | `position: fixed`，挂 `.sidebar` **之外**，由 `positionViewPop()` 定位 |
| 展开方向 | — | 向下（右缘对齐按钮）；下方不足则翻到上方 |
| z-index | — | 70 |
| 交互 | `aria-haspopup="menu"` / `aria-expanded` | `role="menuitemradio"` + `aria-checked` |

> **约束**：
> - 浮层必须挂 `.sidebar` 之外（同 `gear-pop`，见 HANDOVER §19.3），否则被 `overflow:hidden` 裁切
> - 选中**当前视图**时不应触发重渲染（`sessionMode` 未变则直接关菜单）
> - 关闭走 `document` 的 `mousedown`，**禁用 blur**
> - 折叠态（72px rail）下整个钮组隐藏

### 3.9 智能体下拉 `.sb-agent-pop`

| 属性 | 取值 |
|---|---|
| 定位 | 绝对定位，`top: calc(100% + 4px)`，`left/right: 0` |
| z-index | 40 |
| 菜单项最小宽 | 由 `.ds-menu` 提供 |
| 动画 | `--dur-normal` + `--ease-out-strong` |

### 3.10 底栏 `.sidebar-foot`

| 属性 | 取值 |
|---|---|
| 总高 | **48px**（`--sb-foot-h`），`flex: none` |
| 内边距 | **`0 8px 8px`**（下留白 8px） |
| 对齐 | `align-items: flex-start` |
| 分隔线 | **无**（顶部分隔线已移除；与侧栏同底色，靠留白区分） |
| 用户行 | 40px（`--sb-foot-row-h`） |

> **约束**：下留白由**容器 padding** 承担，**不得**靠压缩内部用户行高来腾空间。

### 3.11 齿轮菜单 `.gear-pop`

| 属性 | 取值 |
|---|---|
| 定位 | **`position: fixed`**，挂在 `.sidebar` **之外** |
| 挂载点 | `#sidebarMount`（`.sidebar` 有 `overflow: hidden`，放内部必被裁切） |
| 展开方向 | 向上（贴按钮左缘） |
| 视口钳制 | 左右不越界；上方不足则翻到下方；边距 8px |

---

## 4. 状态矩阵

| 行类型 | 常态 | 悬浮 | 选中 | 展开 |
|---|---|---|---|---|
| 智能体行 | 无底色 | `--bg-overlay-l1` | — | — |
| 新建对话（品牌紫） | `--bg-brand` | `--bg-brand-hover` | — | — |
| 导航项 | 无底色 | `--bg-overlay-l1` | `--bg-overlay-l2` + 字重 500 | — |
| 会话项 | 无底色 | `--bg-overlay-l1` | `--bg-overlay-l2` + 字重 500 | — |
| 项目标题项 | 无底色 | `--bg-overlay-l1` | — | **无高亮**（有意去掉，见下） |
| 底栏用户行 | 无底色 | `--bg-overlay-l1` | — | — |

### 4.1 文字颜色的三档层次

| 角色 | 字号 | 颜色 | 用途 |
|---|---|---|---|
| 内容项 | 14px | `--text-default` | 会话记录标题 |
| 分组名 | 14px | `--text-secondary` | 项目标题行 |
| 分区标识 | 12px / 500 | `--text-secondary` | 置顶任务 / 会话 / 项目 / 搜索结果标题 |
| 辅助信息 | — | `--text-tertiary` | 图标、统计数以外的弱提示 |

> 项目标题与分区标题**同为 `--text-secondary`**（用户裁决：三者统一），
> 与会话记录的 `--text-default` 形成「结构 vs 内容」的区分。

### 4.2 为什么项目展开态不做高亮

展开的项目标题**不做底色高亮**。理由：项目行的「展开」是**层级状态**，
高亮表达的是**交互反馈 / 当前选中**。两者混用会让用户分不清「这个项目开着」
还是「我在看这个项目」。故：

- 项目展开 → 仅靠**文件夹图标形态**（`folderOpen` 闭合↔`folder` 展开）+ 行尾统计数表达
- 高亮只保留在**会话项的悬浮与选中**上
- 纯 CSS 折叠（`grid-template-rows: 0fr→1fr`），点击时**就地替换**图标 SVG（DOM 不重建，模板里的图标互换不会执行）

---

## 5. 交互契约

| 交互 | 行为 | 实现要点 |
|---|---|---|
| 折叠 / 展开 | 侧栏 240 ⇄ 72px | 切换 `.is-collapsed`；折叠态挂载点必须 `display:flex` |
| 拖拽调宽 | 200–300px | 阈值**读自 CSS 令牌**，禁止硬编码像素 |
| 搜索 | 顶栏原位替换展开 | 输入过程**不得**走整树 `rerender()`（丢焦点），只更新列表区 |
| 视图切换 | 列表 ⇄ 项目 | 切换 `SB_STATE.sessionMode` 后 `rerender(false)` |
| 项目展开/收起 | 纯 CSS 折叠 | 只改 class，不重建 DOM；**必须就地替换文件夹图标** |
| 会话选中 | 点击即选中并保持 | 状态存 `SB_STATE.activeSession`；鼠标移开/切视图均保持 |
| 浮层关闭 | 点击外部关闭 | 用 `document` 的 **mousedown**，**禁用 blur**（blur 早于 click 会吞点击） |
| 智能体切换 | 点击展开下拉 | 当前项右侧打 check；选中即切换并重渲染 |
| 齿轮菜单 | 向上展开 | 显式 `position:fixed` + 视口钳制 |

---

## 6. 折叠态（72px rail）规格

| 项 | 行为 |
|---|---|
| 宽度 | 72px |
| 隐藏 | 所有文字、计数、操作区、行首占位、分组体、智能体选择器、视图切换钮 |
| 居中 | 所有行 `justify-content: center; padding: 0` |
| 保留 | 主图标（16px）水平居中 |
| 底栏 | 仍贴底；齿轮菜单仍须在视口内可弹出 |

> **约束**：折叠态必须给侧栏挂载点加 `display: flex`，
> 否则子元素的 `flex` / `min-height: 0` 全部失效，底栏会被内容顶出可视区。

---

## 7. 图标规格

| 项 | 规则 |
|---|---|
| 唯一来源 | `lucide-react`（项目依赖 v0.562.0），**禁止**第二图标库 / 图标字体 / emoji / CDN |
| 渲染 | 内联 SVG，`viewBox="0 0 24 24"`，`fill="none"`，`stroke="currentColor"`，`stroke-width="2"` |
| 尺寸档 | 侧栏仅用 **16px（主图标）** 与 **14px（行尾状态/操作）** |
| 着色 | 随所在组件 `color` 继承（`--text-secondary` / `--text-tertiary`） |
| 几何 | 保留原始 path/rect/circle，**不重写、不归一化描边、不手绘替代** |
| 禁止 | CSS `mask-image` 加载外部 SVG（`file://` 下被 CORS 全量拦截） |

**侧栏图标语义映射**

| 功能 | lucide slug |
|---|---|
| 技能 / 工具 | `wrench` |
| 定时任务 | `clock` |
| 文件 / 项目 | `folder` / `folder-open` |
| 智能体 | `bot` |
| 设置 | `settings` |
| 侧边栏设置 | `menu` |
| 频道 | `link` |
| 心跳 | `heart-pulse` |
| MCP | `plug` |
| ACP | `sparkles` |
| 运行配置 | `sliders-horizontal` |
| 模型 | `box` |
| 技能池 | `layers` |
| 环境变量 | `variable` |
| 安全 | `shield` |
| Token | `coins` |
| 备份 | `history` |
| 调试 | `bug` |
| 语音 | `mic` |
| 新建 | **`message-circle-plus`**（新建对话 / 项目内新建会话共用） |
| 折叠 | `panel-left` |
| 搜索 | `search` |
| 更多 | `ellipsis` |
| 置顶 | `pin` |
| 运行中 | `loader-circle` |
| 视图切换钮 | **`list-filter`** |
| 菜单项·列表视图 | `list` |
| 菜单项·项目视图 | `folder` |
| 当前项勾 | `check` |

---

## 8. 无障碍

| 项 | 要求 |
|---|---|
| 纯图标按钮 | 必须有 `aria-label` |
| 装饰性图标 | `aria-hidden="true"` + `focusable="false"` |
| 状态图标 | loading 用 `role="status"` + `aria-label="运行中"` |
| 分区标题 | 非交互项，不带 hover 高亮 |
| 项目标题项 | `role="button"` + `tabindex="0"` + `aria-expanded` |
| 导航选中项 | `aria-current="page"` |
| 视图切换钮 | `aria-haspopup="menu"` + `aria-label="切换会话视图"` |
| 视图菜单项 | `role="menuitemradio"` + `aria-checked`（当前项为 true） |
| 焦点环 | 主色 2px outline，**不可移除** |
| 动效 | 尊重 `prefers-reduced-motion`（loading 停转、过渡移除） |

---

## 9. 发布前自查清单（逐条可量测）

```
□ 1.  所有可交互行 height == 32px（新建/导航/智能体/会话/项目）
□ 2.  所有可交互行 border-radius == 8px，无其他档位
□ 3.  所有可交互行 padding-left == 10px
□ 4.  图标↔文字 gap == 8px（菜单项 / 会话项 / 项目项 / 底栏用户行）
□ 5.  列表视图会话行间距 == 2px（行距 34）；项目视图 == 0
□ 6.  项目标题文字色 == --text-secondary；**项目图标色 == 同一色**
□ 7.  分区标题行结构 == [标题][统计数][钮组]；标题前无图标
□ 8.  分区标题 padding == 12px 4px 4px 10px
□ 9.  统计数格式为 (x)，color == 标题色，且**嵌套在标题 label 内**（非右对齐兄弟）
□ 10. 各分区统计数正确（置顶=置顶数 / 会话=非置顶数 / 项目=**项目总数**）
□ 11. 无置顶任务时「置顶任务」整区（标题+内容）不渲染
□ 12. 项目分类标题行**无**「新建项目」钮
□ 13. 悬浮项目行：新建会话钮出现、统计数让位、**钮右缘距行末 10px**
□ 14. 点击新建会话钮**不**触发行展开/收起
□ 15. 新建对话图标 == message-circle-plus（3 path）
□ 16. .sb-nav margin-bottom == 0
□ 17. 项目统计数 padding-right == 4px
□ 18. 扫描所有行主图标 getBoundingClientRect().x → 只有一个取值（应 = 18）
□ 19. 列表视图会话标题 x == 菜单项图标 x（18）；项目内会话 x == 42
□ 20. 侧栏 / 顶栏背景 == rgb(255,255,255)
□ 21. .main 左边框存在（1px solid）—— 侧栏与内容区唯一分界，不可去掉
□ 22. 底栏：box-shadow == none 且 border-top == 0（顶部分隔线已移除）
□ 23. 底栏高 == 48px、padding == 0 8px 8px、内部用户行 == 40px、bottom == 视口高
□ 24. .sb-dir__chev == 0（项目行无展开箭头）
□ 25. 项目展开态 background == 透明（无高亮）
□ 26. 悬浮背景 == rgba(115,115,115,.08)；选中 == .12 + font-weight 500
□ 27. 选中项恒为 1 个；鼠标移开/切视图后仍保持
□ 28. pin 常态显示、悬浮时让位 more，两者同一位置（x 一致）
□ 29. 运行中 loading 常驻可见且 more 不出现；[data-stop] == 0
□ 30. 视图下拉：按钮图标为 list-filter；菜单含「列表视图」「项目视图」+图标；
     当前项打勾；浮层完整在视口内；点击外部关闭且 aria-expanded 复位
□ 31. 滚动条：宽 6px；未悬浮滑块透明、悬浮可见
□ 32. 列表足够长时底栏仍贴底；.sb-scroll 真滚动，滚动时底栏/新建/标题 top 不变
□ 33. 折叠态 72px；标题/统计数/钮组均隐藏；底栏齿轮菜单在视口内
□ 34. 图标全部为 lucide（viewBox 0 0 24 24）；span[data-ico] == 0
□ 35. 无横向溢出；console error / pageerror == 0
□ 36. 圆角仅 4/8/999；描边仅 0/1px；卡片零投影
□ 37. 选中态零品牌紫（品牌紫仅出现在「新建对话」）
```

---

## 10. 实现位置速查

| 关注点 | 文件 |
|---|---|
| 尺寸 / 颜色 / 间距令牌真源 | `refactor2/assets/tw-tokens.css` §布局令牌 |
| 图标几何 | `refactor2/assets/icons.js` → `LUCIDE_PATHS` |
| 外壳结构与全部侧栏样式 | `refactor2/assets/shell.css` |
| 侧栏渲染与交互 | `refactor2/assets/shell.js`（`renderAppSidebar` / `sessionRow` / `bindSidebarEvents`） |
| 规范条文 | `TraeWorkDesign/SKILL.zh.md`「侧边栏纪律」 |
| 负面清单 | `QwenPawDesign/donots.md` D2.6–D2.10 / D4.6 / D5.6 / D5.7 |
| 变更历史与踩坑 | `refactor2/HANDOVER.md` §19–§23 |

---

## 11. 无头验证脚本（可直接复用）

```bash
# 启动本地服务器（file:// 下 CSS mask 会被 CORS 拦截，故统一用 http）
cd docs/design && python -m http.server 8899 --bind 127.0.0.1 &

# 逐条核对本规范 §9 的断言
NODE_PATH=<node>/workspace/node_modules node verify-sidebar.js
```

**注意**：`/favicon.ico` 的 404 是浏览器自动请求，与页面无关，断言脚本需显式过滤：
```js
pg.on('console', m => { if (m.type()==='error' && !/favicon\.ico/.test(m.location().url||'')) cons.push(m.text()); });
```
