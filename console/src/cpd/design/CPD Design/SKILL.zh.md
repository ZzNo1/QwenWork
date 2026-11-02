---
name: "TraeWork Design System"
title: "TraeWork 设计系统（中文规约）"
---

# TraeWork 设计系统

## 目录结构（Library Layout）

```
TraeWork/
├── colors_and_type.css    # 权威 token 源（浅色默认 + 深色覆盖）+ 兼容性别名
├── css.json          # 机器可读的 token 投影
├── components.css       # 稳定原子类 + 来自 preview 标记块的组件定义
├── library-consumption.json  # 下游消费契约
├── uikit-plan.json      # 组件白名单 + UIKit 页面蓝图
├── assets/icons/       # 官方内置 SVG 图标
├── components/        # 含 token、DOM、资源、溯源元数据的组件契约
├── preview/          # 组件预览页面
└── ui_kits/          # 页面级浅色/深色展示页
```

## 数据源边界（Source Boundary）

本 skill 仅作用于本 TraeWork 包内随附的文件。除非用户明确提供，否则不要假设能访问原始 Figma、产品或上游设计源证据。当前组件契约使用 `sourceKind: "preview-contract"` 且置信度为中等，因此应将预览页面、`components.css` 与组件 JSON 视为**可执行契约**，而非原始设计意图的证明。

## 必读消费顺序（Required Consumption Order）

1. 先读 `README.md`，了解包范围、已知限制与编写规则。
2. 读 `library-consumption.json`，为任务选择正确的层级。
3. 读 `uikit-plan.json`，了解当前组件白名单与 UIKit 蓝图。
4. 读 `colors_and_type.css` 与 `css.json`，获取 token。
5. 读 `components/index.json` 与 `components/{slug}.json`，了解组件关系。
6. 读 `components.css` 与最接近的 `preview/component-*.html`，获取可复用标记。
7. `ui_kits/*/index.html` 仅作为页面级展示证据，不作为生产页面模板。

## 设计原则（Design Principles）

- **双主题（浅色 + 深色）**：浅色为默认（`<html>` 不加 `data-theme`）；深色通过在根元素设置 `data-theme="dark"` 启用。切换主题只覆盖语义颜色 token——不要硬编码颜色，也不要按主题在组件 CSS 里写分支。
- **token 优先**：每一个颜色、圆角、间距、字体选择都必须落到已有的 TraeWork token 或组件类上。
- **默认安静**：用中性表面、克制的边框和排版来承载页面层级。主操作按钮（`.ds-btn--primary`）是页面上唯一常规使用品牌紫的元素；其余色彩仅当某个操作或状态真正需要时才出现。
- **排版优先，装饰次之**：在加图标或插画之前，先用文案、布局、字号、字重、间距解决层级问题。
- 产品基线保持在 `body-base`（`14px / 20px`）。更小的文字仅保留给已有的微缩或密集原子。
- 每屏只使用一种语言。若提示未显式要求中文，默认使用英文文案。

## 品牌要素（Brand Essentials）

- 主题范围：浅色 + 深色。默认 surface token 解析到浅色；`colors_and_type.css` 中的 `[data-theme="dark"]` 块把同一套语义 token 重新指向深色调色板。
- 品牌强调色（同时是主按钮色）：`--bg-brand`。
- 页面表面：`--bg-base-default`。
- 卡片 / 面板表面：`--bg-base-secondary`。
- 正文基线：`--body-base-font-size`、`--body-base-line-height`。
- 默认容器圆角：`--radius-8`；默认卡片 / 弹窗圆角：`--radius-12`。
- 指标展示数字使用 `--font-family-metric`；紧凑数值使用 `--code-editor-font-family`。

## 圆角纪律（Corner / Radius Discipline）

圆角承载着「专业 vs. 拼凑」的信号。严格强制**三级圆角**，层级间最小相差 4px；同一屏内绝不混用随意半径。

| 层级 | 用途 | Token | px |
|---|---|---|---|
| 大 / 软 | 卡片、弹窗、模态、面板 | `--radius-12` | 12 |
| 标准 | 按钮、输入框、标签、容器、浮层 | `--radius-8` | 8 |
| 紧凑 | 标签与小控件 | `--radius-4`..`--radius-6` | 4-6 |
| 圆形 | 头像、状态点、胶囊 | `--radius-full` | 999 |

- `--radius-16 / 20 / 24 / 32` 仅留给特殊超大表面（如 hero 面板），且必须按组件记录；不要用于常规原子。
- **软硬搭配**：大块保持圆润安静，小控件保持锐利。绝不要让卡片比其内部的按钮更尖。
- 本库不提供切角（cut/chamfered）圆角。若某屏引入切角，同一组件类型的每个实例必须保持切角位置、角度、尺寸完全一致。

### 发布前圆角自查清单（Pre-ship Corner Checklist）

缩小渲染预览，一眼核对：
1. 屏幕上是否只有三个圆角档位？
2. 同级别边框是否共享相同的宽度与 alpha？
3. 切角位置 / 角度 / 尺寸是否一致？
4. 大块是否比小控件更软（存在软硬对比）？

## token 与色彩纪律（Token And Color Discipline）

- 不要硬编码新调色板、原始状态色，或临时 alpha 叠加。使用 `colors_and_type.css` 中的语义 token。
- 品牌紫是主操作色：`.ds-btn--primary` 直接使用 `--bg-brand`（原 `.ds-btn--brand` 变体已并入 primary）。除主按钮与**导航选中态**外，品牌色仍是稀缺资源——不要用于通用 hover 行、非激活边框或装饰性填充。
- 交互中性态应沿叠加阶梯递进：默认表面 → `--bg-overlay-l1` → `--bg-overlay-l2` → `--bg-overlay-l3`（按下或选中态）。
- 状态色是语义化的。仅对真实的信息 / 成功 / 警告 / 提醒 / 错误含义使用 `--status-*-default` 及对应的 `--status-*-surface-*`。
- 当某个 token 已编码 alpha 时，不要在其上再叠加 `opacity`。

## 兼容性契约（Compatibility Contract）

标准变量持续保留，未经破坏性变更说明不得移除：

- `--radius-2 / 4 / 6 / 8 / 10 / 12 / 16 / 20 / 24 / 32`
- `--radius-xs / sm / md / lg / xl`
- `--color-*`
- `--bg-layout-1`, `--bg-layout-2`, `--border-1`
- `--brand-green-*`
- `--brand-1..4`

这些别名值有意解析到新的浅色模式视觉系统。

## 布局与表面纪律（Layout And Surface Discipline）

- 表面模型——灰画布、白内容：页面画布（`body` 背景、侧边栏、顶栏）用 `--bg-base-secondary`；所有内容表面（`.ds-card`、面板、表格容器、吸顶表头、输入框、下拉、分页项）用 `--bg-base-default`（白）浮在画布上，靠标准 1px `--border-neutral-l1` 描边区分。内容永远是「灰底白卡」，禁止在白页面上堆灰卡。
- 深色表面模型——画布最深、表面层层抬升：在 `[data-theme="dark"]` 下，页面画布（`html, body`）用 `--bg-base-secondary`（#0E0E11，最暗），内容表面（`.ds-card` 等）用 `--bg-base-default`（#18181B，抬升一层），浮动浮层（菜单、浮层、弹窗）用 `--bg-menu` / `--bg-white`（#202024+）。边框用白色 alpha（`--border-neutral-l1..l3` = rgba(255,255,255,.10/.14/.24)）。「白卡浮在灰画布」的层级关系保持不变，只是亮度反转——绝不允许把同亮度表面无边框地堆叠在一起。
- 主题切换是纯 token 覆盖：`colors_and_type.css` 中的 `[data-theme="dark"]` 块把每个语义颜色 token（bg / text / icon / border / brand / status / code / viz）重新指向深色值；`components.css` 与 radius / spacer / font token 一律不动。页面通过在 `<html>` 上加属性来启用（例如一个持久化到 `localStorage` 的切换按钮）；不加该属性即为浅色。
- 每个页面都要按双主题设计，而非只按浅色：不要硬编码颜色，也不要假定固定的背景亮度（不要写 `background:#fff` / `color:#333`；落到 `--bg-base-*` / `--text-*` token，让表面在暗色下正确反转）。图标与内联图形必须用 `currentColor`，自动跟随文字颜色。发布前每个新页面或组件都要在**浅色和暗色**两种主题下验证（视觉走查或截图）；重点检查对比度、焦点环、阴影，以及任何可能不会反转的内嵌图片 / 第三方组件。
- 浮动菜单用 `--bg-menu`；白卡内部的装饰性灰（进度条轨道、禁用填充）仍可用 `--bg-overlay-*`。不要嵌套填充表面：每张卡只一层白表面，内部靠分隔线与间距区分。
- 页面内边距桌面默认 `--spacer-32`，移动端 `--spacer-16`。
- 容器间间距必须透气：相关卡片间至少 `--spacer-16`，不同卡片组间 `--spacer-24`，页面区段间 `--spacer-32`，主要区域间 `--spacer-48`。
- 不要用 `--spacer-4`、`--spacer-6` 或 `--spacer-8` 作为容器间间距。这些留给图标-文字对、行内控件和紧凑行内部。
- 避免嵌套的带边框或填充容器。不要把 `.ds-card` 放进 `.ds-card`；改为用单一表面 + 内部分隔线 + 间距。

## 应用外壳 / 侧边栏纪律（App Shell / Sidebar Discipline）

- 侧边栏是一级布局区，不只是导航条。它遵守与系统其余部分相同的三级圆角与 1px 边框纪律。
- 宽度 token（theme-stable）：`--layout-sidebar`（240px）、`--layout-sidebar-collapsed`（72px 折叠 rail）、`--layout-sidebar-min/max`（200–300px 拖拽区间）。外壳高度用 flex 驱动；把侧栏挂载点设为 `display: flex`、滚动区作为唯一滚动子节点，才能把底栏钉在底部（否则长列表会把底栏顶出可视区）。
- 交互行（导航项、会话/项目行、底栏用户行）共用**同一套基元**：高度 `--nav-item-h`（32px）、`border-radius: var(--radius-8)`、水平内边距 `0 var(--sb-item-pad-x)`（10px）、图标↔文字间距 `var(--sb-item-gap)`（8px）、字体 `--body-base-font-size`、颜色 `--text-default`。不同行类型间不要改高度或圆角。
- 分组标题行承载三件事：标题（左）、可选计数（**嵌套在**标题 label 内、`color: inherit`、格式 `(n)`）、可选操作组（经 `margin-left:auto` 推到右侧）。标题前不放图标。
- 状态矩阵：hover → `--bg-overlay-l1`；选中 → `--bg-overlay-l2` + `font-weight: 500`。品牌紫**只**出现在主操作 CTA（如「新建对话」）上；绝不用在 hover / 选中行。
- 图标遵守图标规范：优先 `lucide-react`、`currentColor`，行主图标 16px、行尾状态/操作图标 14px。
- 无障碍：纯图标按钮需 `aria-label`；装饰性图标 `aria-hidden="true"`；焦点环 2px `--border-brand`，不可移除；尊重 `prefers-reduced-motion`。
- 画布同样遵循灰画布白内容：侧栏与主体画布都用 `--bg-base-secondary`（灰），内容表面用 `--bg-base-default`（白）。侧栏与页面**不采用**白画布（`#FFFFFF`）方案——系统只有「灰画布白内容」，没有白画布变体。

## 卡片纪律（分档与层级，Card Discipline）

卡片是主要的内容容器。按**信息密度**选档，而非按审美。

- **分档**（由卡片要承载多少内容决定）：
 - **A — 聚合 / 大卡**：一张卡讲清一类（工具集、技能组）。44px 图标 tile（与「标题 + 副标题」等高）+ 16px/600 标题 + 12px 单行副标题 + ≤4 列表项（可带右对齐 tertiary 计数）+ **描述区（最多 3 行、不设最小高度，位于列表与卡底之间）** + 单一卡底操作。**固定高度 280px**。
 - **B — 实体 / 中卡**：一个具体对象（提供商、技能、应用、插件），描述下可多一行 12px/tertiary 次要说明（如鉴权方式）。44px tile + 14px/600 名称 + 12px 单行描述 + 卡底计数 + ≤2 操作。高度 178px。设置类页面的默认档位。必须**独占一个网格**。
 - **C — 紧凑 / 导航**：名称 + 一行描述 + 右侧尾区插槽。插槽共三型：**对勾 `--ok`** 与**图标按钮 `--act`** 占满 **38×38**；**文字角标 `--tag`** 为**高 20px、宽度自适应**的软底标签（12px 字，非 38×38 方形）——同一时刻只用一型。44px tile + 14px/600 名称。高度 72px。网格间距 16px。紧凑档唯一档位。
 - **D — 市场 / 商店卡**：安装 / 添加场景（技能、插件、模板市场）。头部行 = 44px tile（与标题 + 副标题等高）+ 16px/600 标题 + 12px 单行副标题（来源 · 使用人数，tertiary，**可追加 ≤1 个 tag 标识**，**hover 默认不弹 tooltip**）+ **右上角 `…` 图标**（hover / focus 展开操作菜单，≤2 项）；头部下方为全宽描述区（12px + secondary，**最多 3 行，不设 `min-height`**，超出 `-webkit-line-clamp: 3` 省略，hover 描述经全局 tooltip 显全文）。高度**固定 145px**（描述最多 3 行，超出截断）。必须**独占一个网格**。
- **表面**：背景 `--bg-base-default`、`border: 1px solid var(--border-neutral-l1)`、`border-radius: var(--radius-12)`。每张卡只一层表面；内部用分隔线（`inset 0 1px 0 var(--border-neutral-l1)`）与间距表达结构，绝不嵌套 `.ds-card`。
- **圆角配对**：卡片圆角（12）必须大于内部控件圆角（8）——绝不让卡片比其按钮更尖。
- **层级——静止扁平、hover 微抬升（已登记系统偏离）**：卡片静止时扁平（`box-shadow: none`），**不要**加常驻投影。在 `:hover` / `:focus-visible` 时叠加 `--shadow-card-hover`（Y≤2px、模糊≤12px、α≤.10、≤120ms）并把边框加深到 `--border-neutral-l3`。**所有档位 hover 均不改变背景颜色**（背景保持不变）。所有档位**共用同一档** hover 投影——不要按档位分级。选中与加载态保持扁平（`box-shadow: none`）；只有瞬时 hover 可抬升。
- **选中**：`--bg-overlay-l2` + `font-weight: 500`，中性——绝不用品牌紫。
- **禁用**：`opacity: 0.4` + `pointer-events: none`，去掉 hover。
- **状态保持尺寸**：hover / 选中 / 禁用不得改变几何尺寸。
- **头部度量纪律（图标与「标题 + 副标题」等高，全档共用）**：四档卡片的头部行只有一种算法——**标题行高 20px + 间距 4px + 副标题行高 20px = 头部文本块 44px**。标题与副标题一律**单行省略**（`white-space: nowrap` + `overflow: hidden` + `text-overflow: ellipsis`），不许换行把文本块撑成两行。图标 tile 取 **44×44 正方形 · r8**，与头部文本块**等高**，内嵌字形 **20px**——四档完全同一个数，不按档分级。副标题里的 tag / 状态标识（圆点 + 文案）一律放入副标题的 **flex 行**（`.subtitle{display:flex;align-items:center;gap:6px;line-height:20px;height:20px}`，文本另包一层可省略的 `.sub-text`），保证只占钉死的 20px 行盒，不许把行高撑到 21px。
- **统一间距与排版标准（全档共用）**：① 内边距统一 `--spacer-16`（16px）；A/B/D 四边 16px，C 为固定高 72px 的导航行、水平 16px、垂直随高居中。② 标题：A/D `16px/600`，B/C `14px/600`（一律 600 字重，不再用 13px 这类中间值）。③ 描述：`12px` + `--text-secondary`；次要信息 / 计数 `--text-tertiary`。④ 描述字号全档统一 12px，不再分档。
- **描述纪律（A / D 档）**：描述区是**独立区块**（A 档位于主体列表与卡底之间，D 档位于头部下方全宽），**只约束上限为 3 行**（`display:-webkit-box` + `-webkit-line-clamp:3` + `overflow:hidden`），**不得设 `min-height` / 固定行高占位**——短描述不占位、不撑爆卡面（四档卡高全部锁定）。文案超出 3 行则截断并显示省略号。鼠标 hover 描述时，用 tooltip 显出完整内容（CSS `::after` + `attr(data-tip)`，配 `--bg-menu` / `--border-neutral-l3` / `--shadow-card-hover`，暗色下自动反转）。此纪律用于 **A / D 档**——B / C 档保持单行描述。
- **副标题 tooltip 纪律（全档共用）**：卡片副标题**默认不弹 tooltip**——即使 `text-overflow: ellipsis` 截断也不提示全文。副标题只承载来源、计数、状态等辅助信息，弹层是噪音；只有描述区（A 档描述块 / D 档 3 行描述）在**真实超出**时 hover 才显全文。实现：全局 tooltip 的命中函数须带副标题黑名单（`.subtitle` / `.ds-card__subtitle`），命中即跳过；`data-tip` 为显式 opt-in 通道，优先级**高于**黑名单。配套截断判据：元素必须 `overflow: hidden / clip` **且**内容确实超出才算截断；`overflow: visible` 的容器一律不算——绝对定位浮层（`…` 菜单）会把祖先 `scrollHeight` 撑高，若把 visible 也算作截断，hover 卡片头部会弹出「标题 + 副标题」拼接的怪异浮层。
- **图标**：仅 `lucide-react`、`currentColor`；tile **全档统一 44×44**（A/B/C/D 同值），内嵌字形 **全档统一 20px**——与头部文本块（44px）等高，见「头部度量纪律」。
- **网格**：**四档一律用固定列数**（不用 `auto-fill`、**不写卡宽下限**——卡宽由列数决定，不设 `minmax(下限,...)`）：A `repeat(2, minmax(0,1fr))`、B `repeat(3, minmax(0,1fr))`、C `repeat(3, minmax(0,1fr))`、D `repeat(3, minmax(0,1fr))`，间距均 16。窄屏按断点降列：A ≤760px→1 列；B ≤960px→2 列、≤640px→1 列；C/D ≤1000px→2 列、≤680px→1 列。`align-items: stretch` 保证同行等高。同一网格 = 同一档；C 可同网格。
- **混排规则（唯一判据）**：卡片只在高度相同时同网格混排。B 高度唯一（178px）独占网格；C 紧凑行高 72px 独立网格；D 高 145px 独占网格（一行 3 张）。

## 复合模式纪律（筛选栏）

`.ds-card`、`.ds-input`、`.ds-btn` 是原子；系统不随附复合布局，因此组合时务必遵守以下强制模式。

### 无冗余区域标题（No Redundant Section Titles）

- 不要在页面模块内的筛选栏、表格卡、或 stat 卡片行上方添加解释性标题（例如筛选卡上方的「查询条件」、表格卡上方的「项目列表」）。内容本身即标识了区域。
- 一页只保留一个页面级标题；每个内部区域默认无标题，除非用户显式要求某区域带标题。

### 筛选 / 搜索栏（Filter / Search Bars）

- 筛选栏是紧凑的单行组合：每个字段在一条基线上 `label + control` 行内排列，承载于带 `--spacer-12..16` 内边距的 `.ds-card` 中。
- 不要在筛选栏内把标签堆到控件上方；堆叠标签布局仅保留给完整表单与弹窗。
- 字段标签用 `body-sm` + `--text-tertiary`，加 `white-space: nowrap`；每个控件弹性伸展到 `150px+` 最小宽度；操作（重置 / 查询 / 主操作）通过 `margin-left: auto` 右对齐。
- 若字段超出一行，用 `--spacer-12` 行间距换行，并保持操作块在最后一行。

### 表单字段与数据录入（Form Fields & Data Entry）

- **标签位置一致性**：字段标签默认置于控件**左侧**、在一条基线上行内排列（与筛选栏规则一致）。若某屏必须把标签移到控件**上方**（如文案过长或英文语境），整个系统须统一切换——绝不在同一页内或跨产品混用左置与上方两种标签。
- **字段帮助文字**：短提示（不足一句）放在控件**下方**作为辅助文字；较长说明用信息图标或 `.ds-tooltip`。不要把说明塞进 label。当用户选择不要 placeholder 时，优先用控件下方的辅助文字替代 placeholder。
- **文本截断必带 hover 全文**：任何出现省略号（单行 `text-overflow:ellipsis` 或多行 `-webkit-line-clamp`）的文本，鼠标悬停时必须可查看完整内容。**仅当文本确实被截断时才显示提示**，未截断不弹层。实现用自动检测截断的全局浮层（如 `.ds-tip-float`），优先取 `data-tip` 文案、否则取元素全文；浮层用设计 token 配色（`--bg-tooltip` + `--border` / `-neutral-l3`，深色自动反转），不引入独立样式。
- **下拉 vs 单选**：选项**超过 5 个**用 `.ds-select`；**2–5 个互斥、且需并列比较**的选项用 `.ds-radio`。下拉项按业务语义排序，保持文案完整。
- **复选框**：`.ds-check` 用于**需配合提交动作的多选集合**。单个表达两态开关的复选框，语义上等同于开关——应改用 `.ds-switch`。
- **开关**：`.ds-switch` 在拨动时**立即生效**，不要配保存 / 提交按钮。其行内标签必须写清对立态（如 启用/禁用、允许/不允许）。
- **清除按钮**：可承载值的文本 / 选择类录入控件，在有值且非禁用时应提供一键清除按钮。用 `close-small.svg` 资源作 `currentColor` 图标，置于控件右侧；清除后回到空态。控件为空或禁用时不显示清除按钮。
- **校验状态**：输入 / 选择控件共用一套校验视觉语言——`.ds-input.is-error`（系统已提供）表示错误；若需要 warning 一级，新增遵循同等样式的 `.ds-input.is-warning`（用 warning 状态 token）。绝不用品牌色或 placeholder 文字表达校验。

## 排版与数据（Typography And Data）

- 字体 token 当作完整集合使用：family、size、line-height、weight、letter-spacing 都应来自同一 text style。
- 正文、控件、列表行、表格单元格、表单标签、辅助文字、标签、胶囊默认 `body-base`，除非已有组件定义了更密集的样式。
- 紧凑数值、计数、ID、表格数字、图表坐标轴、代码、键盘提示使用 `--code-editor-font-family` + 等宽数字。
- 大型 KPI、记分卡、分析、营收、用量、转化等展示数字使用 `--font-family-metric`，而非等宽字体。
- Hero 与营销展示文字是排版内容，不是数据；不要对其套用等宽或数字工具样式。

## 组件（Components）

将这些类作为稳定的组件 API 使用：

| 分组 | 类 |
|---|---|
| 操作 | `.ds-btn`, `.ds-btn-group` |
| 表单 | `.ds-input`, `.ds-textarea`, `.ds-select`, `.ds-check`, `.ds-radio`, `.ds-switch`, `.ds-slider` |
| 展示 | `.ds-card`, `.ds-tag`, `.ds-avatar`, `.ds-table`, `.ds-progress`, `.ds-code`, `.ds-kbd` |
| 导航 | `.ds-tabs`, `.ds-breadcrumb`, `.ds-pagination`, `.ds-menu` |
| 浮层 | `.ds-dialog`, `.ds-popover` |
| 反馈 | `.ds-notif`, `.ds-alert`, `.ds-skeleton` |

组件清单是 TraeWork 专属的。不要仅为匹配另一个设计系统包而添加或推断组件；仅当 TraeWork 源证据确有要求时才扩展。

## 图标规范（Iconography）

图标尺寸指渲染后的宽高，与 SVG `viewBox` 无关。

- 在 React 界面中优先使用 `lucide-react` 作为首选图标源：先在其图标目录中查找所需字形。若没有合适的图标，再按下面的图标规范生成一个（单色、`currentColor` 蒙版、正确尺寸档），优先使用 SVG；新生成的图标可提交到 `assets/icons/` 供复用。不要使用 emoji 图标、图标字体或 CDN 图标包。
- 功能性单色图标应使用来自 `assets/icons/` 的本地 SVG 资源，保留尺寸，且当与可见文字成对出现时加装饰性 `aria-hidden="true"`。在 `--bg-brand` 等着色控件（如 `.ds-btn`）内部，优先使用经校验的本地 URL 的 `currentColor` CSS 蒙版，使图标在直接的 `file://` 预览中继承按钮变体颜色。路径解析相对于消费它的 CSS 规则：`components.css` 用于共享组件规则，页面文件用于页面级规则。多色品牌图稿用 `<img>`。
- 保留 SVG 几何、viewBox、填充 / 描边模型与视觉比例。不要重写路径、归一化描边或手绘替代字形。
- 默认图标必须渲染为 `16px` × `16px`。
- 紧凑图标在密集控件、菜单、输入框装饰、标签及其他紧凑 UI 行中可渲染为 `14px` × `14px`。
- 大型辅助图标在以文案为主的页面或卡片中可渲染为 `24px` × `24px`，此时图标用作更强的视觉锚点。
- 不要引入其他图标尺寸，除非组件显式要求例外且该例外随组件记录。
- 每个图标占位符必须在资源加载前预留最终宽高，以避免布局位移。
- 不要在单一视图中混用图标来源或视觉风格。
- 若 `lucide-react` 与你生成的图标集中都找不到合适图标，优先用文字、语义接近的现有字形，或移除图标——不要替换一个风格不一致的字形。

### 官方图标清单（演示页已用）

演示页（`cards-tiers.html`，即 A/B/C/D 四档卡片示例）内联的 SVG 全部来自 lucide 同款 path，登记如下，便于 React 项目直接 `import { X } from 'lucide-react'` 对齐引用。所有图标均为单色、`currentColor` 蒙版、lucide 24×24 描边风格；tile 尺寸全档统一 44×44，尾区小图标 18px。

| 语义（中文） | lucide 名 | 用在演示页 | tile 尺寸 | 着色 |
|---|---|---|---|---|
| 主题·月亮 | `Moon` | 顶栏主题切换（暗色态） | 16px | currentColor |
| 主题·太阳 | `Sun` | 顶栏主题切换（亮色态） | 16px | currentColor |
| 图层 / 堆叠 | `Layers` | A 档「组件库」 | 44×44 | 品牌紫 / currentColor |
| 书本 / 文档集 | `BookOpen` | A 档「技能包」 | 44×44 | 成功绿 `--status-success-default` |
| 数据库 | `Database` | B 档「PostgreSQL」 | 44×44 | currentColor |
| 云上传 | `CloudUpload` | B 档「对象存储 OSS」 | 44×44 | 主色 `--status-primary-default` |
| 锁 | `Lock` | B 档「GitHub OAuth」 | 44×44 | currentColor |
| 校验圆 | `CircleCheck`（check-circle） | B 档「企业微信」 | 44×44 | 成功绿 `--status-success-default` |
| 网格 / 宫格 | `Grid` | C 档「工作台」 | 44×44 | currentColor |
| 面板 / 顶部分隔 | `PanelTop` | C 档「项目空间」（选中态） | 44×44 | currentColor |
| 文档 | `FileText` | C 档「需求文档」 | 44×44 | currentColor |
| 时钟 | `Clock` | C 档「定时任务」 | 44×44 | currentColor |
| 设置 / 齿轮 | `Settings` | C 档「系统设置」 | 44×44 | currentColor |
| 对勾 | `Check` | C 档「需求文档」尾区（已锁定角标） | 18px | currentColor |
| 加号 | `Plus` | C 档「定时任务」尾区（单次操作按钮） | 18px | currentColor |
| 演示 / 展示 | `Presentation` | D 档「归藏PPT技能」 | 44×44 | currentColor |
| 柱状图 | `BarChart3` | D 档「数据看板技能」 | 44×44 | currentColor |

> 规则：以上图标在 React 项目一律走 `lucide-react`，不要手敲内联 SVG；若某场景 lucide 缺字形，按上文「图标规范」自己生成 SVG 并提交到 `assets/icons/`，不要引入第二套图标库。

## 组件使用规则（Component Usage Rules）

- 在添加页面级样式之前，先用 `.ds-*` 原语组合新 UI。
- 主操作使用 `.ds-btn--primary`（品牌紫），一屏内主操作数量保持克制；若两个操作权重相等，将两者都降级为 Secondary / Tertiary 中性变体。
- **按钮文字必须横排，禁止竖排（king_2026 补充，2026-10-26）**：任何按钮（含图标+文字按钮、顶栏操作按钮）的文字一律单行横向显示，绝不允许多字换行成「一字一行」的竖排。实现强制为 `.ds-btn{ white-space: nowrap; }` 并配合 `flex: none`（避免被父级 flex 空间压缩到折行）；若文字过长，优先缩短文案或改用图标按钮，而非让其竖排。
- **表单 label 与 control 默认横向排列（king_2026 补充，2026-10-26）**：任何表单 / 设置项的「label（标签）+ control（控件，含输入框、下拉、开关、文本域等）」默认在同一行内左右排布——label 居左（右对齐贴近控件）、control 占据剩余宽度（`flex:1`），且 label 与 control 在垂直方向上下居中对齐（不顶对齐）。纵向堆叠（label 在上、control 在下）**仅当用户显式指定时才允许**；任何场景下都不得默认纵向摆放 label 与 control。实现参考：`.field{display:flex;align-items:center;gap:12px} .field > .label{flex:none;width:92px;text-align:right} .field > input,.field > textarea{flex:1}`。（设计系统示例见 `ai-assistant-skills/index.html` 的编辑抽屉；注：该抽屉的纵向 label/control 为用户显式指定的例外场景，横向默认布局仍以本条实现参考为准。）

- **卡片描述最多 3 行（king_2026 修订 2026-10-28，原为「锁定 3 行高度」）**：任何卡片的描述文本（`.skill-desc` 等）**只截断到 3 行，不再锁定 3 行高度**——内容超出 3 行时在末行末尾以省略号 `…` 截断（不无限撑高卡片）；内容不足 3 行时**不占位、不塌陷出额外空白**，卡高随内容收缩。实现：只用 `-webkit-box` 多行截断组合 `display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden;`，**不要加 `min-height`**（原 13px/1.55 行高下的 `min-height:60px` 已取消）。（示例见 `ai-assistant-skills/index.html` 的 `.skill-desc`；该页面同时演示了不足 3 行的短描述卡与超出 3 行的长描述卡。）
- 表单聚焦使用对比与中性叠加，而非品牌辉光或装饰性光环。
- 卡片用表面着色与边框表达层级。静止时扁平（无投影）；在 `:hover` / `:focus-visible` 时叠加已登记的 `--shadow-card-hover` 微抬升（见卡片纪律）。不要加常驻、持久或按档分级的投影。
- **导航选中态 = 品牌色（king_2026 更新，2026-10-26）**：Tab 选中（`.ds-tab.is-active`）= 文字 `--text-brand` + 2px 下划线 `--bg-brand`；Tab hover 同样 `--text-brand`；Breadcrumb 当前项（`.ds-breadcrumb__current`）= `--text-brand`；分页激活页码（`.ds-pagination__item.is-active`）= 品牌底 `--bg-brand` + 白字 `--text-onbrand`。其余通用选中（表格行选中、菜单项、卡片选中）仍走中性叠加（overlay 阶梯），不得使用品牌填充。
- 通知与提醒保持正文中性；状态通过图标与状态表面 / 边框 token 传达。
- 表格应使用行分隔线与行内状态标签。不要为状态整行染色。
- **表格底栏（总数 + 分页）**：表格包进带边框圆角容器（`.ds-table-wrap`：1px `--border-neutral-l1`、`--radius-12`、`overflow:hidden`）。表头下方一条底栏，顶部 1px 分隔线。底栏用 `justify-content: space-between`：**左侧 = 数据总数**（「共 N 条」，`--text-secondary` + `--body-sm`），对齐 16px 左内边距；**右侧 = 一组控件**——分页（`.ds-pagination`，`‹ 1 [2] 3 … N ›`）、每页条数下拉（「10 条/页」）、跳页输入框（「跳至 [n] 页」）——对齐 16px 右内边距。颜色与间距全部走 token，保证暗色下正确反转。（规范示例见 `design-system-overview.html`。）

## 视觉组合（Visual Composition）

- 优先精致的组件组合，而非装饰性插画。大型视觉卡片应由 `.ds-card`、`.ds-tag`、`.ds-avatar`、`.ds-progress`、`.ds-code`、`.ds-table`、文本样式与 1px 分隔线组装。
- 避免装饰性 SVG 背景、渐变光斑、用作装饰的图标簇、吉祥物、辉光效果、假图表与任意抽象形状。
- 若必须插画，保持扁平、基于 token、克制：使用 `currentColor` 加至多一个品牌强调色。
- 图表必须为系列、坐标轴、标签、图例、工具提示、背景使用图表与语义 token。不要引入随机图表调色板。

## 动效与交互（Motion And Interaction）

- 保持动效短且功能化：hover 或 focus 120ms，组件状态切换 200ms，布局展开最多 300ms。
- 优先使用透明度与小幅位移。位移应控制在 4px 内；避免 scale 超过 1.05。
- 状态切换不得改变布局几何。hover、active、selected、disabled 状态应保留组件尺寸。
- 尊重 `prefers-reduced-motion`，移除非必要过渡与位移。

## 无障碍（Accessibility）

- 维持可读对比度：正文 4.5:1，图标与大号文字至少 3:1。
- 焦点必须可见。不要在无等价替代的情况下移除焦点环。
- 交互元素必须在视觉顺序上可被键盘触达。
- 纯图标按钮必须提供 `aria-label`。
- 装饰性图标与插画应使用 `aria-hidden="true"`；有意义的 SVG 需要可访问文本。

## 编写规则（Authoring Rules）

1. 不要更改文件名或目录名。
2. 不要硬编码新调色板。使用 `colors_and_type.css` 中的语义 token。
3. 保留旧 token 别名以兼容下游。
4. 将组件 CSS 留在匹配的 `preview/component-*.html` 标记块内，然后在 `components.css` 中同步这些改动。
5. 将 preview 专属的布局、demo、展示辅助样式放在组件标记块之外，使其不进入 `components.css`。
6. 不要添加根级 preview-shell CSS 文件。preview 专属辅助样式应内联在 `preview/component-*.html`；稳定 `.ds-*` 原子属于 `components.css`。
7. 当变更稳定 `.ds-*` 组件 API 时，更新这些维护说明；显式指出任何破坏性变更。
8. 图标优先用 `lucide-react`，并遵守上述图标规范；缺字形时按规范生成 SVG 图标，而不是再引入另一个图标库。
9. 浅色与深色都要保持正确：每个新颜色都必须落到同时拥有浅色值（`:root`）与深色值（`[data-theme="dark"]`）的语义 token；不要只加浅色或只加深色 token 而缺配对覆盖。
10. 当组件 API 或 UIKit 用法变更时，保持 `components/{slug}.json`、`components/index.json`、`library-consumption.json`、`uikit-plan.json`、`ui_kits/*/quality-report.json` 同步。
11. 发布前，对照最接近的 preview 或 UI kit，核对表面深度、图标尺寸、排版阶梯、品牌色用法、无障碍标签，以及上述圆角清单。
12. 强制三级圆角纪律：卡片 / 弹窗 / 模态用 `--radius-12`，按钮 / 输入框 / 标签 / 容器用 `--radius-8`，标签与小控件用 `--radius-4`..`--radius-6`，头像 / 状态点用 `--radius-full`。不要将 `--radius-16/20/24/32` 用于常规组件；它们仅留给有记录的异常大表面。
13. 所有边框保持 `--border-width-default`（1px），通过 `--border-neutral-l1..l3` alpha 阶梯区分强弱，而非改变边框宽度。除非有记录的例外要求，否则不要引入 1.5-2px 外框。
14. 每次发布前运行发布前圆角自查清单：缩小预览，确认只有三个圆角档位、同级别边框统一、切角一致（若有）、且软大 / 脆小对比存在。
15. 对筛选 / 搜索栏（紧凑单行行内 label+control、操作右对齐）强制复合模式纪律；堆叠标签仅保留给完整表单与弹窗。
16. 强制表格复合模式纪律：滚动容器上固定表头、`.ds-btn--icon` 操作列配 tooltip / aria-label、表格下方单处分页、行数并入分页区、通过 `.ds-tag` / `.ds-avatar` / `.ds-progress` 表达行内状态（不整行染色）。
17. 强制表单标签位置一致：标签默认行内左置（与筛选栏一致）；若某屏移到控件上方，须全系统统一切换，绝不在一页内混用。
18. 短字段提示放在控件下方作为辅助文字；较长说明用信息图标或 `.ds-tooltip`——不要把 label 塞爆。用户不要 placeholder 时，优先用控件下方辅助文字。
19. 选项超过 5 个用 `.ds-select`，按业务语义排序、文案完整；短的可比集合不要下拉。
20. 2–5 个互斥、需并列比较的选项用 `.ds-radio`；更多选项用 `.ds-select`。
21. `.ds-check` 用于配合提交动作的多选集合；单个两态复选框语义是开关，应改用 `.ds-switch`。
22. `.ds-switch` 拨动即生效、不配保存按钮；行内标签须写清对立态（启用/禁用、允许/不允许）。
23. 可承载值的文本 / 选择类录入控件，在有值且非禁用时提供一键清除按钮，用 `close-small.svg` 作 `currentColor` 右侧图标；空值或禁用时隐藏。
24. 输入 / 选择控件共用一套校验视觉语言：错误用 `.ds-input.is-error`，warning 用遵循同等样式的 `.ds-input.is-warning`（warning 状态 token）；绝不用品牌色或 placeholder 表达校验。
25. 强制卡片纪律：按信息密度选 A/B/C/D 档；卡片静止扁平、仅在 hover/focus 用 `--shadow-card-hover`；选中态中性（`--bg-overlay-l2` + 字重 500），绝不用品牌紫；绝不嵌套 `.ds-card`。
26. 强制应用外壳 / 侧边栏纪律：所有交互行共用一套基元（高度 `--nav-item-h` 32px、`radius-8`、`0 var(--sb-item-pad-x)` 10px、`var(--sb-item-gap)` 8px）；分组标题为 [标题][计数][操作]；品牌紫只出现在主操作 CTA，绝不在 hover / 选中行。
