# QwenPaw 新侧边栏开发计划（PLAN-V2 · vibe-coding 规约版）

> **性质**：评审定稿版（v2.3，2026-10-22 裁决落定，进度标记持续维护）。本文档即实施依据，差异最终合并回 [README.md](./README.md)。
> **上位文档**：`console/docs/vibe-coding-guide.md`（v1.1，2026-10-22 生效，规约优先级最高）
> **规范真源**：`docs/design/refactor2/SIDEBAR-SPEC.md` v1.4（与 `console/src/cpd/design/SIDEBAR-SPEC.md` 内容一致，已核验）
> **基础方案**：[README.md](./README.md)（M0–M5 已定稿方案，本文档在其基础上按新规约与用户裁决修订）
> **文档分工（新会话接手必读）**：本文档 = **计划与裁决真源**（§0 裁决 / §3 目标架构 / §4 阶段任务 + 状态标记）；[HANDOVER.md](./HANDOVER.md) = **进度与现行规则真源**（§1 速览 / §2 进度表 / §3.2 踩坑 / §3.3 当前有效规则）；[ITERATIONS.md](./ITERATIONS.md) = **逐轮过程归档**（根因/改法/门禁，按需考古）。接手顺序：先读本文档 §0+§4（当前状态标记），再读 HANDOVER §1 + §3.3，过程细节查 ITERATIONS。
> **创建**：2026-10-22 · **修订**：v2.1（裁决落定 + 三点补充）· v2.2（Q-E 纯桌面裁决）· v2.3（拖拽线渐变优化 + 阶段状态标记机制）

---

## 0. 裁决记录（已全部落定，2026-10-22）

| # | 问题 | 裁决 | 备注 |
|---|---|---|---|
| Q-A | 目录落位 | **A1：`cpd/components/ChatSidebar/`** | 按 vibe-coding-guide v1.1（规约优先），cpd 骨架与设计资产已就位 |
| Q-B | 后端范围 | **B1：包含后端改造** | `list_chats` 追加 `project_dir` 等 3 字段 + pytest |
| Q-C | 设置侧栏 | **C1：本期仅聊天侧边栏，设置侧栏另立任务** | 两个独立任务分开交付，避免范围膨胀 |
| Q-D | 替换策略 | **D1：分支内直接替换**（用户纠正，原误记为开关并存） | feature 分支 MainLayout 直接指向新组件，旧文件保留至验收通过后本期删除，最终 diff = 直接替换 |
| Q-E | 移动端行为 | **E1：本期纯桌面，完全按设计规范实现**（2026-10-22 二次裁决） | 不做移动端检测与抽屉模式；侧栏宽度行为收敛为规范定义的 240px 默认 / 200–300px 拖拽调宽 / 72px 折叠 rail |

**评审补充三点（2026-10-22，用户指示）**：

| # | 补充 | 方案化结果 |
|---|---|---|
| S1 | **色系完全按设计规范，不出现任何橘色** | 新侧边栏内**禁止** `--app-accent`（跟随用户自定义主题的橘色系）与一切橘色值；品牌色仅限：新建对话 CTA（`--bg-brand` 品牌紫）与下拉当前项勾选（`--text-brand`）；选中/悬浮为中性灰 overlay（SPEC §4）。**覆盖 README D8「品牌橙」表述** |
| S2 | **拖拽/还原（浮动停靠）功能不需要** | **不复用 `DockableSidebar`**；保留 SPEC §5 的拖拽**调宽**（200–300px，阈值读 CSS token，自实现右缘 resizer）与折叠 rail 72px；完全按 refactor2 原型功能设计开发 |
| S3 | **折叠动画重新实现，禁止复用旧实现** | 全新 CSS 驱动过渡（宽度 `--dur-normal` 200ms + `--ease-out-strong`，文字渐隐 + 图标居中 transform），禁 JS 帧驱动 setState；性能验收 60fps 无抖动；`prefers-reduced-motion` 降级 |

---

## 1. 任务定义

**目标**：按 SIDEBAR-SPEC v1.4 原型风格结构级重建聊天页主侧边栏，样式与交互完全按设计规范重新开发（不参考旧样式、不复用旧动画实现），开发完成后直接替换现有 `Sidebar.tsx` 体系。

**核心保底（不可回归）**：
1. **智能体选择**：智能体行 + 下拉切换（含状态指示、当前项打勾、切换成功反馈）
2. **会话列表渲染与切换**：会话渲染、点击切换会话、搜索、置顶/重命名/归档/删除操作
3. **视图切换**：列表视图 ⇄ 项目视图（list/dir，分区标题行末 `list-filter` 钮 + 下拉菜单）

**遵循规约**：`console/docs/vibe-coding-guide.md` 全部条款（cpd 隔离区 / 命名 / 留痕 / 三门禁 / Conventional Commits）。

**沿用 README 已裁决决策**（不重开）：D1 结构重建（工具面板三态随之移除，导航平铺）、D3 令牌桥接、D7 date→list 映射、D9-A 动态目录分组、D10 组名规则、**D11 用户分组入口移除**（已确认）、D12 系统会话平铺、O1–O10 登记偏离。
**本计划覆盖/修订**：D4 目录落位（→cpd）、D8 品牌色（橘→紫，见 S1）、替换策略（→分支内直接替换，Q-D）。

**范围边界**：不含设置页侧栏（另立任务，Q-C）；不做浮动停靠/还原（S2）；不做 winbar（D6/O1 沿用）。

---

## 2. 侦察结论（源码事实，2026-10-22 核验）

### 2.1 替换点唯一且干净

`console/src/layouts/MainLayout/index.tsx` L58-60：

```tsx
{!settingsCenterActive && (
  <Sidebar selectedKey={selectedKey} hubMode={hubMode} />
)}
```

新组件保持相同 props 契约（`selectedKey`、`hubMode`），替换为接线白名单 §2.5-2 类改动（页面挂载），加四要素留痕注释。

### 2.2 旧侧边栏功能清单与去向

| 旧功能（Sidebar.tsx 1213 行） | 去向 | 依据 |
|---|---|---|
| AppBrand（品牌+版本+折叠钮） | 顶行复用（import 不动原件，Header 也依赖它） | O1 |
| 工具面板 toolsMode 0/1/2 三态 | **移除**，导航平铺为 sb-nav | D1 已裁决 |
| AgentSelector（compact） | 重写为 sb-agent 行 + 下拉浮层；数据复用 `useAgentStore` | B1 |
| 新建任务按钮 | `.sb-new--primary` **品牌紫** CTA，`message-circle-plus` | SPEC §3.5 + S1 |
| 插件槽 sider.top / sider.bottom | 保留原语义位置 | O8 |
| 会话列表（SidebarSessionList 1027 行） | 视图重写为 list/dir 两视图；数据管线复用 | D5/D7 |
| 收件箱徽标 + 摇动 | sb-nav 收件箱项保留 `NotificationBell` | §7 |
| 快捷设置 Popover（SidebarSettingsPanel） | 底栏 sb-user 点击弹出（组件原样复用） | §7 |
| 账号 Modal / hubAdmin 入口 / 登出 / auth-changed 头像重载 | 随底栏迁移（逻辑原样复用） | M1 |
| 折叠态 rail（72px）+ 智能体/历史 Popover | 保留折叠 rail；历史面板直接用新列表；**折叠动画全新实现（S3）** | SPEC §6 |
| **SidebarUsage 用量面板** | **挂起不迁移**（已裁决）；⚠️ 仅被旧 Sidebar 引用，旧组件删除后功能暂失，遗留待办已有记录 | §7 |
| **DockableSidebar 浮动拖拽/停靠还原** | **移除，不复用该组件**；仅保留拖拽调宽（自实现 resizer，S2） | 用户 2026-10-22 |
| 移动端抽屉 | **移除**（Q-E：本期纯桌面，完全按设计规范）；未来需要响应式再立项 | 用户 2026-10-22 |

### 2.3 数据层复用清单（import 只读，零重写）

- `useSidebarSessionListData`（排序/编辑/删除/归档/置顶）
- `sessionListStore`（zustand 共享数据源）
- `useChatGroups` / `localizeSystemGroups`（D12：仅用于数据过滤，不渲染系统分组头）
- `useSessionAttention`（未读标记）
- registry 管线：`useMenuItems` / `useRoutes` / `filterMenuForAgentCapabilities` / `filterSidebarMenuItems` / `orderSidebarEntries` / `flattenMenu`
- `SessionGroupDnd`（拖拽上下文，DnD 保留 O3）
- `AgentStatusIndicator` / `NotificationBell` / `AppBrand` / `SidebarSettingsPanel`
- `sessionApi.getSessionList` / `getEffectiveSessionId`（会话预取与路由解析）
- 项目目录链路（B1）：`chatProjectDirectory.ts` API / `pendingProjectDirectory.ts` / `loadSessionProjectDirs.ts`
- ~~`DockableSidebar`~~（S2 移除，不复用）

### 2.4 会话列表现状 → 目标视图差异

| 维度 | 现状 | 目标（SPEC） |
|---|---|---|
| 行高 | 38px | **32px** |
| 分组模式 | date / source / none 三态循环按钮 | **list / dir** 两视图 + 下拉菜单（D7 映射：date→list、source→dir、none→list） |
| 分区结构 | 吸顶分组头 + 三层分区 | 置顶任务(n) / 会话(n) / 项目(n) 分区标题（统计数嵌套 label 内，§9-9） |
| 行尾状态 | 分散呈现 | pin / loading / more **互斥同位槽** 14×14（§3.7） |
| 选中态 | 品牌橙 | **中性灰** overlay-l2 + 字重 500（品牌紫仅新建对话 CTA，S1） |
| 用户自建分组（group_id） | 建组/改名/拖拽入组/移动菜单 | **入口移除**（D11 已确认；数据与后端不动） |
| 侧栏定位 | 可拖出浮动 + 停靠还原 | **固定侧栏** + 拖拽调宽 200–300（S2） |
| 折叠动画 | 旧实现（体感卡顿） | **全新 CSS 驱动实现**（S3，性能验收 60fps） |

---

## 3. 目标架构（A1 裁决：cpd 落位）

### 3.1 目录结构

```
console/src/cpd/
├── components/ChatSidebar/            # 聊天侧边栏（单一功能模块）
│   ├── index.tsx                      # ChatSidebar 壳体（export default）：aside + 折叠态 + 调宽 resizer
│   ├── index.module.less              # 壳体样式 + 桥接 token（根类作用域，见 §3.3）+ 折叠动画
│   ├── ChatSessionList.tsx            # 会话列表：分区/统计/搜索 + list/dir 两视图 + 虚拟滚动 + DnD
│   ├── chatSessionList.module.less
│   ├── SessionRow.tsx                 # 会话行基元（行尾互斥槽位）+ 分区标题行
│   ├── ProjectRow.tsx                 # 项目行（dir 视图：folder 形态 + 统计数⇄新建钮互斥）
│   ├── AgentSelectorRow.tsx           # 智能体选择行 + 下拉浮层（sb-agent / sb-agent-pop）
│   ├── ViewToggle.tsx                 # 视图切换钮 + 下拉（list-filter / menuitemradio）
│   ├── index.test.tsx                 # 壳体测试（含折叠动画/调宽交互）
│   ├── ChatSessionList.test.tsx       # 列表测试（语义对齐 SidebarSessionList.test.tsx）
│   └── …（各子组件同名 .test.tsx）
├── hooks/useSidebarViewPreference.ts  # list/dir 偏好（读旧三值 key 映射，写新 key）
├── hooks/useSidebarWidthPreference.ts # 展开宽度偏好（200–300 拖拽持久化）
└── …（实施中按 §2.3 归属判定补充 utils/types，均带 cpd 前缀目录）
```

> 侧边栏当前仅 MainLayout 一个挂载方，按规约 §2.3 判定本应落 `cpd/pages/`；但它是全局壳体级模块（含 7+ 子组件、跨路由存在），且未来若其他壳体复用其行基元可上提——综合判定落 `cpd/components/ChatSidebar/`（评审已默认）。

### 3.2 DOM 结构（对照 SPEC §2，S2 修订：无 DockableSidebar 层）

```
<aside.sidebar [is-collapsed]>           # 250px · 拖 230–300（resizer） · 折叠 rail 48px
  <div.sb-resizer>                       # 右缘拖拽热区（自实现，阈值读 token）
  # sidebar-top 已按 2026-10-27 裁决移除（原 AppBrand / 版本号 / 收起钮）
  <div.sidebar-main>                     # padding 8px 8px 0，自身不滚动
    <div.sb-top-row>                     # 2026-10-29：智能体行 + 折叠钮同一行
      <AgentSelectorRow>                 # .sb-agent 32px + sb-agent-pop（浮层挂 aside 外）
      <button.sb-collapse-btn>            # 折叠/展开（panel-left）
    <button.sb-new--primary>             # 新建对话，品牌紫（唯一品牌色场景之一）
    <Slot name="sider.top">
    <nav.sb-nav>                         # registry 拍平项，收件箱保留 NotificationBell
    <ChatSessionList>
      .sb-scroll--list|--dir             # 唯一滚动区（负边距贴右缘 + 6px 悬浮滚动条）
        [.sb-group-head 置顶任务(n)]     # 无置顶整区不渲染
        [.sb-group-head 会话(n)|工作目录(n) + ViewToggle]
        list 视图：.sb-session × n（行距 2px）
        dir 视图：.sb-dir + 嵌套会话（行距 0，展开无高亮）
    <Slot name="sider.bottom">
  <div.sidebar-foot>                     # 48px（0 8px 8px）+ .sb-user 40px
    <Popover>SidebarSettingsPanel        # 复用快捷设置（gear-pop 对位）
    # 2026-10-29：底栏快捷钮收敛为 设置 + 通知；折叠钮上移顶行；
    # 折叠态只保留居中用户头像（点击弹设置菜单）
<浮层挂载点>                              # agent-pop / view-pop / settings，fixed 定位挂 aside 外
```

**折叠动画（S3 全新实现）**：
- 宽度过渡 `transition: width var(--dur-normal) var(--ease-out-strong)`（200ms），纯 CSS 驱动，禁 JS 逐帧 setState
- 文字/统计数/钮组 `opacity + transform` 渐隐，图标 `justify-content` 由 padding 过渡实现居中（SPEC §6）
- 动画期间 `will-change: width` 提升合成层，结束即移除
- `prefers-reduced-motion`: 过渡移除，直接切换
- 性能验收：DevTools Performance 录制 ≥ 60fps、无布局抖动、无滚动条闪现

### 3.3 桥接 token 策略（D3 沿用 + S1 色系修正）

- **尺寸/间距/圆角**：取值 = SIDEBAR-SPEC §1 速查表字面值（32px / r8 / 10px / gap8 / 48px 底栏…），在 `index.module.less` 的根类 `.chatSidebar { --sb-*: … }` 作用域内定义，子组件样式经 CSS 变量继承消费——不新增全局样式文件（R-C5）。
- **颜色（S1）**：
  - **中性色**走 `var(--app-*)`（`--app-shell-bg` / `--app-fill` / `--app-fill-strong` / `--app-text*`…），暗色与自定义 surface 主题自动跟随
  - **品牌色不走 `--app-accent`**（橘色系，禁用）：新建对话 CTA 与下拉勾选用品牌紫 token（`--bg-brand` / `--text-brand`），实施时从 `cpd/design/CPD Design/colors_and_type.css` 取值定义进桥接层（对齐 QwenPaw colorPrimary #624aff 色系）
  - 模块内**禁止** `.dark-mode` 分支、禁止任何橘色值出现
- **浮层作用域坑**：浮层挂 `aside` 之外（overflow:hidden 裁切规避，SPEC §3.8/§3.11），消费不到根类变量——浮层容器由组件自身包裹一层带 token 的 wrapper（React 层传 className），或浮层样式直接引 `--app-*` + 字面量尺寸。
- TraeWork 令牌定稿后只需改桥接层单点（D3 原语义保留）。

### 3.4 接线点与存量改动清单（全部留痕）

| # | 文件 | 改动 | 白名单类别 |
|---|---|---|---|
| 1 | `src/layouts/MainLayout/index.tsx` | import 与 JSX 替换为新组件（约 2 行） | §2.5-2 页面挂载 |
| 2 | `src/locales/zh.json` + `en.json` | `cpd.sidebar.*` 文案块（约 13 个 key，见 §3.5） | §2.5-4 i18n |
| 3 | （B1）后端 `src/qwenpaw/app/chats/api.py` 等 | `list_chats` 追加 3 字段（README §4.4.2 设计：复用 `resolve_effective_project_dirs`、workspace 级配置缓存、列表零磁盘 IO）+ pytest | 后端最小侵入，另行留痕 |

> S2 移除 DockableSidebar 后，原「阈值令牌化」存量小改一并消失——调宽阈值由新组件 resizer 直接读 token，零存量触碰。

### 3.5 i18n 新增文案（`cpd.` 前缀，替换 README §5.5 的 `sidebar.v2` 命名）

| key | zh | en |
|---|---|---|
| `cpd.sidebar.pinnedSection` | 置顶任务 | Pinned |
| `cpd.sidebar.sessionsSection` | 会话 | Sessions |
| `cpd.sidebar.projectsSection` | 项目 | Projects |
| `cpd.sidebar.searchResults` | 搜索结果 | Search results |
| `cpd.sidebar.defaultWorkspace` | 默认工作区 | Default workspace |
| `cpd.sidebar.listView` / `projectView` | 列表视图 / 项目视图 | List view / Project view |
| `cpd.sidebar.switchView` | 切换会话视图 | Switch session view |
| `cpd.sidebar.newChatHere` | 新建会话 | New chat here |
| `cpd.sidebar.moveToProject` 等 | 移动到项目… | Move to project… |

> 复用项（新建对话/设置/选择智能体/收件箱等）沿用现有 key 不新增。

---

## 4. 分阶段里程碑（P1–P5）

> 状态标记：✅ 完成 · 🔵 进行中 · ⬜ 未开始；**每阶段完成时同步更新本节标记 + HANDOVER §2 进度表**（两处一致即视为交接就绪）。
> 每阶段 = 独立可验收里程碑，完成即跑三门禁（`npm run lint` + `npm run format:check` + `npm run test:run`）+ 更新 HANDOVER。对应 README M0–M5 的映射关系已标注。

### P1 · 地基：token + 骨架 + 接线 + 调宽（=M0）✅ 2026-10-24

**任务**
1. 建立 `cpd/components/ChatSidebar/` 目录与文件骨架
2. `index.module.less`：桥接 token（§3.3，含品牌紫定义）+ 壳体骨架类（`.sidebar` / `.sidebar-main` / `.sb-scroll` / `.sidebar-foot`，含唯一滚动区负边距、6px 悬浮滚动条）
3. `ChatSidebar` 空壳（接受 `selectedKey` / `hubMode` props）
4. MainLayout 接线替换（Q-D：分支内直接替换；留痕注释）
5. **自实现拖拽调宽**：右缘 `.sb-resizer` 热区（pointer events），阈值 200–300 读 token，宽度偏好持久化（`useSidebarWidthPreference`）；**无浮动停靠（S2）**

> 本期纯桌面（Q-E）：不做移动端检测与抽屉模式；宽度行为只实现规范定义的 240px 默认 / 200–300px 拖拽调宽 / 72px 折叠 rail。

**验收**：空壳渲染无 console error；暗色底色跟随；拖拽调宽范围由 token 控制且刷新后保持；`npm run dev` 手动过一遍。

### P2 · 壳体：智能体行 + 新建 + 导航 + 底栏 + 折叠 rail（=M1）✅ 2026-10-25

**任务**
1. `AgentSelectorRow`：`.sb-agent` 32px 行（bot 16px + 名称 + chevron 14px）+ `.sb-agent-pop` 下拉（挂 aside 外、fixed 定位 + 视口钳制、当前项 check、`AgentStatusIndicator` 状态点、切换成功 message）——数据 `useAgentStore`
2. `.sb-new--primary`：**品牌紫 CTA** + `message-circle-plus`，点击复用 `handleNewChat` 逻辑（chat 页派发事件 / 跨页 sessionStorage + navigate）
3. `.sb-nav`：registry 管线原样（§2.3 清单），收件箱保留 NotificationBell 徽标与摇动、`handleInboxHover`
4. `.sidebar-foot` 48px + `.sb-user` 40px：头像/用户名/副标题 + settings 图标；Popover 弹 `SidebarSettingsPanel`（复用）；账号 Modal、hubAdmin 入口、`qwenpaw:auth-changed` 头像重载逻辑迁移
5. **折叠 rail 72px + 全新折叠动画（S3）**：顶行展开钮 + 智能体/新建/历史三钮（历史直接用新会话列表）+ 导航图标列；偏好沿用 `sidebarCollapsedPreference`；动画按 §3.2 性能方案实现并验收
6. 插件槽 `sider.top` / `sider.bottom` 保留

**验收**：SPEC §9-1~4/18/22/23/26/33/37；**智能体切换全流程正常（核心保底 #1）**；导航跳转、新建对话、快捷设置、账号操作、暗色矩阵、插件槽渲染；**折叠动画 60fps 无卡顿（Performance 录制验证）**。

### P3 · 会话列表 list 视图：分区 + 会话行 + 搜索（=M2）✅ 2026-10-25

**任务**
1. `ChatSessionList` 分区：置顶任务(n)（无置顶不渲染）/ 会话(n)（n=非置顶数）；分区标题结构 `[标题+嵌套统计数][钮组]`，padding `12px 4px 4px 10px`
2. `SessionRow`：标题单行省略 + 行尾互斥槽（loading 常驻 spinner / 置顶 pin 常驻悬浮让位 more / 普通悬浮显 more）；more 菜单承载置顶/重命名/归档/删除（**移动到分组入口按 D11 移除**）
3. 搜索：列表头搜索框（O2），输入只更新列表区（SPEC §5 禁整树重渲染丢焦点）；搜索时渲染「搜索结果(n)」平铺分区
4. 虚拟滚动迁移：`VariableSizeList` 行高 32px（头按新样式重测）、`resetAfterIndex`/`scrollToItem` 适配（O3/O4）
5. 选中态：路由派生 `currentSessionId`，点击保持（§9-27）
6. 数据管线不动：`useSidebarSessionListData` + `sessionListStore` + `useSessionAttention`；DnD 上下文保留（本阶段 list 视图暂无落点语义，P4 接项目行）

**验收**：SPEC §9-5/7~11/19/27/28/29/32；**会话渲染/点击切换/搜索/四操作全通（核心保底 #2 前半）**；`ChatSessionList.test.tsx` 对齐旧测试语义。

### P4 · 项目视图 dir + 视图切换 + 后端字段（=M3，B1）✅ 2026-10-26

**任务**（后端部分可与 P2/P3 并行）
1. ✅ 后端：`list_chats` 响应追加 `project_dir` / `project_dir_source` / `project_dir_label`（新增 `ChatSummary` 响应模型，不污染存储模型 `ChatSpec`；to_thread 批量解析、agent 配置每请求一次）；pytest 4/4 通过（conda `QP` 环境；含 HTTP 级回归用例 `test_list_chats_http_returns_200_with_status`）
2. ✅ 前端 API 类型追加（`chat.ts` ChatSpec 3 字段 + `chatSpecToSession` 透传 + `ExtendedSession`/`ExtendedChatSession` 字段）
3. ✅ `ViewToggle`：`sb-view-btn`（list-filter，20px 高）+ antd Dropdown 紧凑菜单（列表视图 list / 项目视图 folder + 当前项品牌紫 check）；选中当前项不触发重渲染
4. ✅ `ProjectRow`：按 `project_dir` 动态分组（组名 D10：`project_dir_label ?? basename`；`source != "session"` 归「默认工作区」）；folder/folder-open 形态；行尾统计数；展开态无高亮；折叠 = 行列表过滤（现行 `allRows`；标题行 R46 起回归列表）；**悬浮新建钮（SPEC §3.7b：与统计数同位互斥、右缘 10px、stopPropagation）+ DnD 落区（C3）**
5. ✅ 项目内新建（C2）：`setPendingProjectDirectory(agentId, "new", …)` → `handleNewChat` → 首条消息 `onSessionCreated` 自动迁移绑定（链路零改动）
6. ❌ 移动会话（C3）：**已移除（2026-10-26 用户裁决）**——项目即工作目录，会话工作目录选定后不可变更；「移动到项目」子菜单、DnD 落区/拖拽源、`PUT/DELETE /chats/{id}/project-dirs` 调用与相关 i18n/测试全部删除
7. ✅ 视图偏好：`cpd/hooks/useSidebarViewPreference.ts`（新键 `cpd.sidebar.view`；**旧三值映射仅在旧键显式存在时生效**——旧工具默认值 source 不代表用户选择，未设置时回落 list）
8. ✅ 项目展开状态持久化（`cpd.sidebar.projectCollapsed`，存折叠集、新组默认展开）

**验收**：SPEC §9-13/14/24/25/30；**视图切换全流程正常且选中会话保持（核心保底 #3）**；后端测试通过（pytest 4/4，QP 环境）；百会话响应无显著劣化。

> **用户验收后调整（2026-10-26，4 轮共 15 项）**：①500 修复；②导航白名单 / 标题行 / more 悬浮 / 下拉圆角 / 新建钮重叠 / 工作目录联动；③技能显示修正 / 标题行 actions 26px / 新建钮仅悬浮显示 / **「移动到项目」整体移除**（项目 = 工作目录，会话选定后不可变更）/ 下拉圆角双前缀；④**新建任务默认清除工作目录**（仅项目行新建关联）/ 标题行最终 32px / **全局弹层圆角 16→8px**（`workspace.css`，`.sbViewMenu` 局部覆盖还原）。细节见 HANDOVER §3.3。

### P5 · 收口：验收 + 旧组件下线（=M5）✅ 2026-10-26

**任务**
1. 无障碍全检（SPEC §8）：aria-label / role / 焦点环 / `prefers-reduced-motion`
2. 主题矩阵：light / dark / 自定义 surface·radius / `--app-font-scale` 字号缩放（**自定义 accent 主题下侧栏品牌色仍为紫，S1**）
3. SPEC §9 三十七条逐项核对（可参照 `verify-sidebar.js` 改写无头脚本）
4. 新组件测试补齐全绿 + 三门禁全绿
5. **旧组件处置**（2026-10-26 用户裁决改判：**保留旧组件源码，仅做替换操作，不删除文件**）：旧 `Sidebar.tsx` / `SidebarSessionList.tsx` / `DockableSidebar.tsx` / `SidebarUsage.tsx` / 旧样式 / 旧测试全部原样保留；MainLayout 已直接指向新组件（P1 接线），旧组件已无运行时引用；**替换相关操作清单与回切指引见 HANDOVER §4「旧组件保留与回切指引」**，用户可随时回切查看原组件能力
6. 更新 HANDOVER 进度表 + §3.3 实施期决策；差异合并回 README

**验收结果（2026-10-26）**：
- §9 代码可验项 37 条逐项核对，发现的偏差已在 cpd 模块内修复（焦点环橘色泄露 / 项目行图标 / aria-expanded / 死代码圆角 / 字号令牌化 / reduced-motion 停转）；登记偏离 2 项（§9-8 标题行 padding 用户裁决口径、§9-33 折叠 rail 64px 用户裁决口径）+ 1 项已验收偏离（§9-5 dir 视图行距保持 2px，用户裁决不改 SPEC 0）
- 主题矩阵：颜色桥接走 `var(--app-*)`、零橘色（grep 确认无 `--app-accent` 与橘色 hex）；焦点环伞状规则堵住 `--app-focus-ring`（默认橘）泄露；`--app-font-scale` 缩放全覆盖（行 14px 与微文本 12/13/11px 均走缩放令牌）
- 门禁：`eslint src/cpd` 0 error、`tsc -b --noEmit` 通过、`prettier` cpd 全绿、全量 vitest 通过；存量 lint 报备（`sessionApi/index.ts` 4 处已清理四要素留痕；全仓其余 63 文件存量 lint 挂起另立任务，非本重构引入）
- 旧组件：源码全部保留，无运行时引用，对应旧测试仍绿
- 桌面浏览器 + Electron 壳双宿主行为一致性：列入用户手动验证清单（npm run dev）

> **门禁口径（2026-10-26 用户裁决）**：`npm run lint`（`eslint .` 全仓）在 HEAD 上即有 63 文件约 200+ 存量 error（多为无关测试文件，非本重构引入），P5 内清零违反最小侵入原则；沿用历阶段口径 = `eslint src/cpd` 0 error + 全量 `tsc` + `prettier(cpd)` + 全量 `vitest`。全仓存量 lint 报备挂起、另立任务。

> P6（设置侧栏）已按 Q-C 裁决**移出本期范围，另立任务**（依据 README M4 + SIDEBAR-SPEC，独立 PR 交付）。

---

## 5. 显式风险提醒（已裁决但用户可感知的变化）

| # | 变化 | 依据 | 提醒 |
|---|---|---|---|
| 1 | **用量面板（SidebarUsage）暂失** | README §7 挂起裁决 | 旧组件删除后该功能整体下线；如不可接受，可改为复用挂载到新侧栏预留插槽（+1 处小改，工作量可控） |
| 2 | **工具面板三态移除** | D1 结构重建裁决 | 导航平铺为 sb-nav，所有导航项直接可见 |
| 3 | **用户自建分组入口移除** | D11 已确认（10-19） | 建组/改名/拖拽入组/「移动到分组」菜单消失；group_id 数据与后端不动 |
| 4 | **date 日期分组模式不迁移** | D7 | 映射为 list 平铺；日期分区如需要后续立项 |
| 5 | **系统会话（cron/subagents）不再有分组头** | D12 | 平铺入列 + 行内来源标签弱提示 |
| 6 | **浮动停靠/还原功能移除** | 用户 2026-10-22（S2） | 侧栏不再可拖出为浮动面板；拖拽调宽（200–300px）保留 |
| 7 | **移动端抽屉移除** | 用户 2026-10-22（Q-E） | 本期纯桌面按设计规范实现；窄屏访问 console 时侧栏无抽屉适配（体验退化），未来需要响应式再立项 |
| 8 | **品牌色策略变更** | 用户 2026-10-22（S1） | 新侧栏内零橘色；自定义 accent 主题不再影响侧栏品牌色（固定品牌紫） |

## 6. 验收与门禁（完成的硬定义）

- 每阶段：三门禁全绿（`cd console && npm run lint && npm run format:check && npm run test:run`）+ `npm run dev` 手动验证
- B1 后端：pytest 对应用例通过
- 最终：SPEC §9 三十七条 + 核心保底三项（智能体选择 / 会话列表渲染切换 / 视图切换）人工验证通过 + 折叠动画 60fps
- 提交规范：`feat(cpd): …`（新组件）与 `feat(console): …`（接线/locales）分 commit；后端 `feat(chats): …` 独立 commit

## 7. 与 README 原案的差异汇总（本计划修订点）

| 项 | README 原案 | 本计划（已裁决） | 理由 |
|---|---|---|---|
| 目录落位 | `layouts/SideBar/`（D4） | `cpd/components/ChatSidebar/` | vibe-coding-guide v1.1 后生效，规约优先（Q-A=A1） |
| i18n 前缀 | `sidebar.v2.*` | `cpd.sidebar.*` | R-C6 / R-V4 |
| 替换策略 | 运行时开关并存 → M5 下线 | feature 分支直接接线，验收后本期删除 | 用户指令「直接替换」（Q-D=D1） |
| 设置侧栏 | 排期内（M4） | 移出本期，另立任务 | 用户裁决（Q-C） |
| DockableSidebar | 复用（浮动停靠 + 移动端抽屉） | **不复用**：浮动停靠移除，调宽自实现 | 用户补充 S2 |
| 折叠动画 | 沿用现有 | **全新 CSS 驱动实现**，性能验收 60fps | 用户补充 S3（旧实现卡顿） |
| 品牌色 | `--app-accent` 橙（D8） | **品牌紫 token**（`--bg-brand`），零橘色 | 用户补充 S1 + SPEC §4 |
| 桥接 token 载体 | `shared/sidebar-tokens.css`（全局文件） | `index.module.less` 根类作用域 | R-C5 禁止新增全局样式 |
| 折叠态历史面板 | 旧列表 Popover 过渡 → M2 后替换 | 直接用新列表一步到位 | 整体开发完成后才接线，无过渡期 |

## 8. 变更记录

| 版本 | 日期 | 变更 |
|---|---|---|
| v2.0 | 2026-10-22 | 首版评审稿：四待裁决项 + 按推荐组合撰写主体 |
| v2.1 | 2026-10-22 | 四项裁决落定（A1/B1/C1/D1，Q-D 用户纠正为分支内直接替换）；吸收评审三点补充（S1 零橘色品牌紫 / S2 移除浮动停靠与 DockableSidebar / S3 折叠动画全新实现）；设置侧栏移出本期另立任务；新增移动端待确认项与风险表 6–8 |
| v2.2 | 2026-10-22 | Q-E 裁决：本期纯桌面实现，移动端抽屉与检测骨架裁剪（P1 任务 6 删除、DOM 结构图与风险表同步）；侧栏宽度行为收敛为规范定义的 240px 默认 / 200–300px 拖拽 / 72px 折叠 |
| v2.3 | 2026-10-24 | P1 完成（✅ 标记）；拖拽线改为品牌紫多段渐变（中心深、两端渐浅）；新增「文档分工 + 阶段状态标记」交接机制（本文档为计划真源，HANDOVER 为进度真源，两处状态同步维护） |
| v2.4 | 2026-10-25 | P2 完成（✅ 标记）：壳体功能落地 + 折叠动画纯 CSS 实现 + 门禁全绿；实施期决策（管理员入口位置 / 浮层策略 / rootClassName）落档 HANDOVER §3.3 |
| v2.5 | 2026-10-25 | P3 完成（✅）+ P4 进入进行中（🔵 C1 完成）：后端 ChatSummary 目录字段、前端类型链、ViewToggle、dir 分组渲染与双视图偏好；C2/C3 待做清单落档；HANDOVER §4 重写为「新会话接手指引」（三份文档阅读顺序 + 代码入口 + 验证命令 + 已知环境现象） |
| v2.6 | 2026-10-26 | **P4 完成（✅）**：C2 项目内新建（悬浮钮 + pending("new") 链路）+ C3 移动会话（菜单子菜单 + DnD + PUT/DELETE + 刷新换组）+ 项目展开状态持久化；专项 18/18 测试全绿；P5 收口为唯一剩余阶段 |
| v2.7 | 2026-10-26 | P4 验证回归修复：`GET /chats` 500（`ChatSummary` 构造时 `status` 重复传参）已修 + HTTP 级回归用例（pytest 4/4，conda `QP` 环境跑通——此前"无 Python 环境"结论已更正） |
| v2.8 | 2026-10-26 | P4 验证反馈调整（6 项，用户验收后）：导航白名单（只留 定时任务/技能/收件箱，其余移设置侧栏）、分区标题行 26px、会话行 more 悬浮去背景、视图下拉圆角统一 8px、项目行新建钮重叠修复、项目内新建 → 工作目录联动；**P5 接手话术落档 HANDOVER §4**（含"明确不做"清单防跑偏） |
| v2.9 | 2026-10-26 | P4 第三轮修正（5 项）：技能显示（白名单并入 focus 集合 + 白名单顺序）／标题行还原且改 `sbGroupHeadActions` 26px（行总高 42）／新建钮仅悬浮显示／**C3「移动到项目」整体移除**（项目=工作目录不可变更）／下拉圆角双前缀（`qwenpaw-*`，容器层压平 16px）；P5 话术补充「C3 不恢复」 |
| v3.0 | 2026-10-26 | P4 第四轮修正（3 项）：**菜单项「新建任务」清除 pending 工作目录**（仅项目行新建关联，`openNewChat(preserveProjectDir?)`）／分区标题行最终 32px（padding 4/4/2 + ViewBtn 26）／**全局弹层圆角 16→8px**（`src/styles/workspace.css` `:is(popover/dropdown)`，`.sbViewMenu` 局部覆盖还原） |
| v3.1 | 2026-10-26 | **P5 完成（✅）**：SPEC §9 代码可验项逐条核对，修复焦点环橘色泄露（全局 `--app-focus-ring` 桥接 `--app-accent-text`，模块加伞状 `button/[role=button]:focus-visible` 品牌紫规则堵住）、项目行图标 `Plus→MessageCirclePlus`（§3.7b）、ViewToggle `aria-expanded`（§3.8/§8）、死代码弹层圆角（`sbSessionMenu`/`sbQuickSettingsPopover` 被 workspace.css `8px !important` 压死）、字号令牌化（12/13/11px → `--app-font-caption`/`--app-font-secondary`/calc×`--app-font-scale`）、`sbAgentPop` 10→8px、reduced-motion 补 spinner 停转与行级过渡。**门禁口径裁决**：`eslint .` 全仓 HEAD 即有 63 文件存量 lint，沿用历阶段 cpd 范围口径；`sessionApi/index.ts` 4 处存量 error 清理（四要素留痕）。**旧组件处置裁决**：用户改判「保留旧组件源码，仅做替换操作」，旧文件全部保留、无运行时引用，回切指引见 HANDOVER §4。§9-5 dir 视图行距保持 2px 现状（用户裁决不改 SPEC 0，登记已验收偏离） |
| v3.2 | 2026-10-26 | P5 验证反馈第五轮（2 项）：**导航图标尺寸统一**——收件箱 `NotificationBell` 内部 19px 的 svg 逃逸 `.sbNavIcon > svg` 直接子代规则，改后代选择器统一 16px（SPEC §7，存量组件零改动）；**会话行 more 显隐与选中态解耦**——删除 `&.isActive` 常驻分支，改「仅悬浮 / 键盘聚焦显示」（用户裁决：移开即隐藏、与选中无关），置顶行让位规则同步补 focus 路径避免 14px 槽位重叠 |
| v3.3 | 2026-10-27 | P5 验证反馈第六轮（2 项 + 全局换色）：**全局 `--app-accent` 由橘改品牌紫**（用户裁决，`#ff7f16→#4b3fe3`，hover `#6a6fff`；暗色 `#6a6fff`/`#8894ff` = CPD brand-500/400）——4 个默认定义点同步：tokens.css 亮暗块 / App.tsx `colorPrimary` 兜底 / `themePresets` QwenPaw 预设 / Chat `defaultConfig` + 兜底；S1 徽标例外候选随之消解（NotificationBell 徽标文字深棕→白）；测试断言同步（App.runtime + defaultConfig，四要素留痕）。**项目视图会话行缩进失效修复**——`.sbSessionNested` 单类特异性被后定义的 `.sbSession { padding }` 简写覆盖，改双类复合选择器 `.sbSession.sbSessionNested`，SPEC §9-19 标题 x=42 恢复（与项目行标题文字对齐） |
| v3.4 | 2026-10-27 | P5 验证反馈第七轮（交互优化）：**会话行文字撑满 ⇄ 悬浮让位过渡**——more 显隐 display→`opacity+visibility`（可动画 + 延迟锁定键盘可达），普通行行尾槽位默认 `width:0` + 负 margin 抵消 gap（文字真正撑满），悬浮/焦点时展开 14px（120ms 过渡，按钮右移淡入形成过渡式遮挡）；pin/spinner 常驻行槽位恒 14px 不抖动；两种视图共用 `SessionRow` 同步生效；reduced-motion 一并降级 |
| v3.5 | 2026-10-27 | P5 验证反馈第八轮：**呼吸感**（让位交互时长 120→200ms + `--sb-ease` 强缓动）、**标题右端渐隐**（悬浮让位时 `mask-image` 渐变，不依赖行背景色，双视图通用）、**置顶行零跳感**（pin 改 opacity 交叉淡出 + more 绝对定位覆盖同槽位）；同时落档「过长标题渐变收起 + 悬浮滚动」需求预研结论（推荐 ResizeObserver + CSS 变量恒速 marquee 方案，未实现） |
| v3.6 | 2026-10-27 | P5 验证反馈第九轮：**过长标题悬浮无缝循环滚动落地**（用户裁决「WorkBuddy 是循环滚动」）——新增 `cpd/hooks/useTitleMarquee`（Range 量宽判溢出、恒定速度 40px/s、单圈下限 4s、ResizeObserver 重测、悬浮让位期与折叠态跳过测量）；`SessionRow` 标题改「视口 → 轨道 → 文本副本」结构，溢出时渲染第二份 `aria-hidden` 副本，`translateX(0→-50%) linear infinite` 严格无缝（副本 padding-right 24px 与 hook 常量同步）；仅悬浮标题文字 / 行 focus-visible 启动；纯 transform 合成层 + 仅动画期 `will-change`，无逐帧 JS；reduced-motion 停用；新增 hook 单测 2 例（专项 20/20） |
| v3.7 | 2026-10-27 | P5 验证反馈第十轮（三项需求）：①**顶部品牌区移除**（AppBrand/版本号/收起钮，`.sidebarMain` 补 8px 上留白，死样式与测试 mock 清理）；②**底栏重排**——左「头像+用户名」按钮（悬浮整块高亮、点击弹快捷设置）→ 最右「收起侧栏」钮（`panel-left` 28px），折叠态仅保留居中展开钮；③**会话行悬浮信息卡**（补回旧组件能力，自研）——标题/发起渠道（ChannelIcon+getChannelLabel）/日期（dayjs `YYYY/MM/DD HH:mm:ss`）/完整工作目录，antd Popover hover+focus + rightTop + 0.35s 延迟；portal 用 `--app-*` 令牌；i18n 新增 `cpd.sidebar.infoUpdatedAt` |
| v3.8 | 2026-10-27 | P5 验证反馈第十一轮（五项细化）：①信息卡紧贴行（arrow=false + align offset -4 抵消 antd 4px）、日期图标 Calendar/目录 Folder、渠道图标 18px 光学等大、悬停延迟 0.8s 防闪卡；②底栏收起钮 40px、用户名去 small 副标题、折叠 rail 48px、折叠态展开钮 32px；③项目展开/收起进出场动画（收起 140ms 退场后提交、展开 200ms 入场；虚拟列表不做高度动画，reduced-motion 停用）；④视图下拉加宽（min-width 180 / padding 6 / item 36px）；⑤more 菜单加宽（168 / 6 / 36 / item 圆角 8px）并修复 `qwenpaw-*` 双前缀缺失导致样式从未生效的根因 |
| v3.9 | 2026-10-27 | P5 验证反馈第十二轮：**more 菜单与信息卡互斥**——菜单打开后 more 按钮常驻（`isMenuOpen` 类）、pin 让位、槽位保持展开；信息卡 Popover 改完全受控 `open={infoOpen && !menuOpen}`，菜单开启强制关闭，trigger 收敛为仅 hover（去掉焦点冒泡误开）；未开菜单时悬浮行照常展示信息卡 |
| v4.0 | 2026-10-27 | P5 验证反馈第十三轮：**三处下拉菜单项高度统一 32px**（与侧栏行基元一致）——视图菜单 / more 菜单 item 36→32（cpd）；快捷设置面板 `.menuItem/.choiceItem` 36→32（存量 `layouts/sidebarSettingsPanel.module.less`，四要素留痕）；水平内边距与容器 padding 不变 |
| v4.1 | 2026-10-28 | **新功能迭代（第十四轮）：执行中会话 loading 标识修复**——用户反馈新建任务对话后无进行中标识；根因为数据断点（`chatSpecToSession` 只映射 status 从不设置 generating、carry-over 有门槛），旧组件靠 `generating\|\|status` 双口径展示。修复全在 cpd：消费点补 status==="running" 口径（四要素留痕）+ 图标 `LoaderCircle`→`Loader`（用户裁决）+ spinner 颜色 `--sb-text-secondary`→`--sb-brand-text`（用户裁决：当前主题品牌色，暗色自动提亮，不破 S1）；旋转动效为 P5 既有实现。专项 19/19。报备既存测试欠账（3 存量测试 mock 缺 `useMenuItems`，非本轮引入，另立任务）与候选缺口（项目内新建会话首条消息前不显示在项目组，待裁决） |
| v4.2 | 2026-10-28 | **页面优化迭代（第十五轮）：收件箱迁入底栏 + 设置快捷入口**——①loading 旋转调慢 1s→1.5s（用户裁决）；②收件箱移出导航（白名单收敛为 定时任务/技能），入口迁入底栏通知钮：`Bell`⇄`BellDot`（未读/待审批），点击跳 `/inbox`（待审批带 `?tab=approvals`，与原导航一致），联动沿用壳体 6s 轮询，摇动与 hover 停摇死逻辑清理；③底栏新增设置钮（`/settings/general` + returnTo），布局「用户 → 设置 → 通知 → 收起」**32px 方钮**（同轮二次调整：40px 三钮挤压用户信息区，统一收敛 32px = 侧栏行基元高度，收起钮同步 40→32，折叠态冗余尺寸覆盖清理），折叠态仅展开钮；④新增 `SidebarFoot.test.tsx` 4 例 + 导航断言同步，专项 23/23，门禁全绿；⑤「会话行待确认/需审批状态」方案已出（数据源 `PendingApproval` 含 session_id/severity/timeout 齐备，推荐行尾槽位四态优先级 + 信息卡附加行，颜色口径待裁决）。**工作目录预分组**用户裁决「记录待办、后续单独立项，不在侧边栏调整」 |
| v4.3 | 2026-10-29 | **智能体下拉卡片化（第十六轮）**——按 CPD 卡片规范 `cards.json` / `ds-card` 重构下拉条目：surface 底 + 1px 描边 + 新增 `--sb-radius-12` 令牌 + 三级结构（头像块 32px（状态点右下角标）+ 名称 14/600 + Pin + 勾选 / 描述 12px 2 行 clamp / ID meta 11px 等宽，均缩进 42px 对齐名称列）；选中对齐高亮卡片变体（overlay 底、无品牌描边）+ 品牌紫勾选；卡片间距 8px（容器 flex gap）；`--spacer-20` 内边距在下拉密集场景降档 12px；旧 `.sbMenuItem` 系列 10 个类名与 reduced-motion 旧条目清理。同轮**宽度令牌同步**：现值 250px 默认 / 230–300 拖拽 / 48 折叠（用户认可，CSS 与 `sidebarTokens.ts` 统一；§0 Q-E 与 S2 的 240/200–300/72 为历史裁决原文，以本行为现状口径）。门禁：专项 23/23 · eslint 0 · tsc ✓ · prettier(cpd) ✓ |
| v4.4 | 2026-10-29 | **第十七轮：C+ 档修正 + 交互移植 + 会话行五态 + 文档精炼**——①**卡片档位修正**：按 CPD `SKILL.md`「Card Discipline」判定智能体下拉应为 **C+ 档**（compact/nav + 38px 尾部槽），v4.3 的 B 档式三级结构选错档；重做为固定 72px 高 / 32px tile 内字形 18 / 名称 14·600 / 描述 12px 单行 / 水平 padding 16 / 卡片间距 12 / hover 阴影微抬升 + 描边加深 / 选中 overlay-l2 + 品牌紫勾选 / 禁用内容区 opacity .4；ID 行移除（标题 tooltip 保留）。②**交互移植**（旧 AgentSelector 能力不省略）：启用/禁用切换（`toggleAgentEnabled` + 启动中不可禁用 + 禁用当前项回退 default）、长按置顶（`useAgentLongPress` + `setAgentPinned`）、当前智能体失效回退守卫、超量滚动隔离（overscroll-behavior）。③**会话行五态**（用户裁决）：待审批/待确认 `CircleAlert`（`--app-warning`，按 `source_type` 区分 + `root_session_id` 上浮）/ 运行中 `Loader`（品牌紫）/ 完成 `CircleCheck`（`--app-success`，unseen 触发）/ 异常 `CircleX`（`--app-error`，**数据源待后端 `last_turn_outcome`，前端已预留接口**）；不展示超时倒计时。④**文档精炼**：新建 `ITERATIONS.md` 归档逐轮过程，HANDOVER §3.3 由 142 行压缩为「当前有效规则」（~40 行），§5 长行压缩 + 指针。门禁：专项 25/25 · eslint 0 · tsc ✓ · prettier(cpd) ✓ |
| v4.5 | 2026-10-29 | **第十八轮：错误态后端落地 + 卡片细节调整**——①**错误态回检**：消息级有 turn 终态（`qwenpaw_turn_state` 常量 / 前端 `messageDisplay` 的 error·interrupted），运行时错误只走 SSE 不持久化，`ChatSpec` 仅 idle/running → **列表层无依据**，补后端：`task_tracker._producer` 记录 outcome（completed/failed/canceled）→ `on_finished` 三参 → `mark_chat_finished(outcome)` 写 `chat.meta["last_turn_outcome"]` → `ChatSummary.last_turn_outcome` 透传 → 前端 `lastTurnOutcome` → `SessionRow error`；存量注释全保留 + 新增四要素标记；pytest 同步用例 5/5（新增终态透传用例）。②**卡片细节**（用户裁决）：tile 32→**38px**（与右侧两行文字总高齐平，内字形 20）；**ID 直接展示**于第二行（mono 11px）；置顶/选中移到**右侧 tail**；状态改**文字胶囊**（复用 `agent.status.*`；运行中 success / 启动中·待启动 warning / 启动失败 error / 已禁用 灰）替代小圆点；描述进 tooltip。③**环境报备**：QP conda 缺 `pytest-asyncio`（pyproject 已声明），`tests/unit/app/chats/` async 用例报 `async def functions are not natively supported`（既存缺口，非代码问题）。门禁：专项 25/25 · eslint 0 · tsc ✓ · prettier(cpd) ✓ · pytest 同步 5/5 |
| v4.6 | 2026-10-29 | **第十八轮补充：卡片布局二次明确（用户纠正）**——①**第一行 = 名称（左，过长省略）+ 右侧标识区**（状态小圆点 `AgentStatusIndicator` + 置顶 + 选中，gap 4，分居两侧）；②**第二行恢复描述**（12px secondary 单行，完整文案 tooltip）；③**ID 改为名称 tooltip**（不直接展示）；④**启停钮独立最右并收小至 28px**（图标 14，宽高与内边距收小）；⑤移除文字胶囊体系（`.sbAgentCardMeta/.sbAgentCardId/.sbAgentStatusTag/.sbAgentCardTail` 全部清理，旧类零残留）。**待验证记录**：会话行「错误态 / 待确认态」后端链路已就绪，需重启后端后手动验证（报错/中断 → 红 `CircleX`；审批 → 琥珀 `CircleAlert`）。门禁：专项 25/25 · eslint 0 · tsc ✓ · prettier(cpd) ✓ |
| v4.7 | 2026-10-29 | **第十九轮：会话列表防闪 + 搜索框隐藏**——①**闪烁根因**：agent / owner 切换时 `sessionListStore` 被订阅同步清空（`sessionListStore.ts` L99-103），而侧栏依赖 3s 轮询恢复，空窗期直接渲染「暂无会话」→ 从菜单页点会话回聊天页必闪。**修复（cpd 内，零存量改动）**：`ChatSessionList` 空态防抖（缓存最近非空列表，空窗 1.2s 内展示快照、确认后才置空）+ 空窗 250ms 主动 `refreshSessions()`。②**搜索框隐藏**（用户裁决）：`SHOW_SESSION_SEARCH = false` 条件渲染（实现保留可恢复），搜索用例改为断言输入框不存在。门禁：专项 25/25 · eslint 0 · tsc ✓ · prettier(cpd) ✓ |
| v4.8 | 2026-10-29 | **第二十轮：术语统一「项目 → 工作目录」+ 折叠钮上移 + 折叠态试装**——①文案层统一（用户裁决）：`cpd.sidebar.projectsSection` 项目→**工作目录**、`projectView` 项目视图→**工作目录视图**、`defaultWorkspace` 默认工作区→**默认工作目录**（zh/en 同步 + 组件 fallback）；代码 `project*` 字段名与 `projectCollapsed` 存储键不变。②**折叠钮上移至顶行**：新增 `.sbTopRow`（智能体选择器 flex + 32px 折叠钮，gap 2），`SidebarFoot` 移除折叠钮与 `onToggleCollapsed`/`collapsed` props，底栏只剩 设置 + 通知。③**折叠态试装（待用户验收，可能还原）**：顶部展开钮 → 新建对话图标 → 导航图标 → 底部居中用户头像（Popover 触发器不变，点击仍弹设置菜单下拉）；用户名 / 设置 / 通知隐藏，会话列表不渲染。门禁：专项 25/25 · eslint 0 · tsc ✓ |
| v4.9 | 2026-10-30 | **第二十一轮：视图下拉分组标题 + 快捷设置菜单精简**——①`ViewToggle` 增加分组小标题「视图」（antd 分组项），选项改名「目录视图」（`projectView` = 目录视图 / Directory view，新增 `viewMenuTitle`）；勾选色修正为全局 `--app-accent-text`（portal 内 `--sb-*` 失效）。②存量 `layouts/SidebarSettingsPanel.tsx` 加 `QUICK_SETTINGS_VISIBLE` 开关，暂时隐藏 头像管理 / 功能演示 / GitHub / 关于 QwenPaw / 外观中的桌面模式（四要素留痕，改 true 即恢复；分隔线与版本号随之隐藏）。③新增 `ViewToggle.test.tsx`；`SidebarSettingsPanel.test` 同步（隐藏项断言 + 开关门控）。门禁：6 文件 34 通过 2 跳过 · eslint 0 · tsc ✓ · prettier ✓ |
| v5.0 | 2026-10-30 | **第二十二轮：下拉对齐 + 主题色板对齐 CPD Design 新版 + 标题滚动修正**——①视图下拉分组标题/列表/选项行统一 4 类权重覆盖 antd 运行时规则（`margin: 0`、padding 10px 同缘），修复选项多缩进 8px；②全局中性令牌（`styles/tokens.css`）对齐 CPD：亮 canvas #F5F5F5 / content #FFFFFF / text #171717·#404040·#737373 / overlay rgba(115,115,115,·) / border .12·.18·.36，暗 canvas #0E0E11 / content #18181B / raised #242428 / text #EDEDED·#A1A1A1·#8A8A8A；品牌色、状态色不动；③会话标题滚动改为纳入悬浮压缩宽度 + 整行 hover 触发 + rAF 合并测量。门禁：专项 10 文件 56 通过 2 跳过 · eslint 0 · tsc ✓ |
| v5.1 | 2026-10-30 | **第二十三轮：品牌区还原 + 折叠钮归位 + 设置双卡片**——①`ChatSidebar` 顶部恢复 Logo + 版本号（`cpd/assets/brand-logo.png` 透明底、24px；折叠态隐藏）；②侧栏折叠钮整体移除，收起/展开由 TopBar 主导，保留 `qwenpaw:sidebar-collapsed-changed` 监听（用户明确要求保留）；③`SidebarSettingsPanel` 改双卡片：积分余额卡（`cpd/components/PointsBalanceCard`）+ 菜单卡；新增 `cpd/api/pointsBalance.ts` 直连网关（userId 暂 80010344），每次展开拉取、刷新再拉取、失败兜底 0；面板样式令牌化并删 dark-mode 分支。门禁：7 文件 38 通过 2 跳过 · eslint 0 · tsc ✓ |
| v5.2 | 2026-10-31 | **第二十四轮：布局与设置面板尺寸微调**——①`sidebarMain` padding `0 8px`；`mainContentLayout` margin `0 8px 8px 0` + height `calc(100% - 8px)`（顶栏贴齐）；②品牌 Logo 36px、版本号行末右对齐；③设置面板 232px / 容器 padding 6 / 卡片 padding 4 / 圆角统一 8px；④积分卡：余额与刷新钮同一行。门禁：8 文件 53 通过 2 跳过 · eslint 0 · tsc ✓ |
| v5.3 | 2026-11-01 | **第二十五轮（收口）：品牌区/顶栏/积分卡最终调整**——`.sbBrand` padding 0 + height 40 + margin-bottom 2；TopBar `.tbBtn` 32→30px；积分卡标题加 `Sparkle` 图标（与菜单图标同左缘 13px / 同色 / 同 10px 间距），查询态由「—」改为骨架条（84×20，扫光 1.2s，reduced-motion 停）。侧边栏与顶部区域重构需求到此收口。门禁：12 文件 73 通过 2 跳过 · eslint 0 · tsc ✓ |
| v5.4 | 2026-11-01 | **第二十六轮（最终收口）**——①积分卡：valueRow `space-between`、标题 13px 与菜单项一致；②余额数字可跳转（`POINTS_DETAIL_URL` 暂空，`openExternalLink` 打开新标签，空值不跳转）；③设置页：`.stsBack` 去 margin-top、内容卡 `.content` margin `0 8px 8px 0`。门禁：11 文件 65 通过 · eslint 0 · tsc ✓ |
| v5.5 | 2026-11-02 | **第二十七轮：会话分区折叠 + 版本号留白**——①新增 `cpd/components/ChatSidebar/SectionHeader.tsx`：标题 + 统计数 + 折叠箭头（箭头位于**标题文字之后**，标题区整体为按钮，点文字/箭头均可切换）；置顶任务 / 会话 / 工作目录三区统一支持折叠，折叠只隐藏分区内行，标题、统计数与视图切换钮保留；**仅内存态**（`useState`，刷新恢复全部展开，不写 localStorage）；`flatRows` 层过滤、数据层零改动；未来「协作项目」分区新增 `SidebarSectionKey` 即复用。②`.sbBrandVersion` 增加 `padding-right: 6px`。③补齐壳体测试 `refreshSessions` mock（消除空态 250ms 定时器未捕获异常）。门禁：专项 6 文件 34 通过 + cpd 全量 16 文件 98 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v5.6 | 2026-11-03 | **第二十八轮：折叠切视图统一展开 + 分组行悬浮底色**——①`ChatSessionList` 监听 `viewMode` 变化并清空 `collapsedSections`（`useRef` 跳过首挂载），列表/目录互切后三区默认展开；②`.sbGroupHead` 增加 `--sb-fill-hover` 悬浮底色 + 8px 圆角，与会话行/项目标题行一致（32px 行高）。门禁：cpd 16 文件 99 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v5.7 | 2026-11-03 | **第二十九轮：分区行内边距 + 知识库/项目占位入口**——①`--sb-group-head-pad` → `3px 4px 3px 10px`；②导航白名单扩为四项，新增 `core.knowledge-base`(15) / `core.projects`(16) 菜单与 `/knowledge-base`、`/projects` 路由，占位页由 `cpd/components/PlaceholderPage` + `pages/KnowledgeBase`、`pages/Projects` 承载，后续插件接管只换页面模块。门禁：cpd 17 文件 100 通过 · registry 通过 · eslint 0 error · tsc ✓ · prettier ✓ |
| v5.8 | 2026-11-05 | **第三十轮（验证反馈优化，4 项）**——①**项目行标题滚动统一**：过长目录名与会话行同款无缝循环滚动（`ProjectRow` 改 marquee 三层结构，复用 `useTitleMarquee`；项目行让位无布局过渡故不加错峰延迟；reduced-motion 停用 + title 兜底）；②**滚动条贴右缘 + 常驻留白**：`.sbScroll` 右 padding 归零让滚动容器贴 aside 右缘，`.sbVirtualList` 以 `scrollbar-gutter: stable` + `padding-right: calc(8px - var(--sb-scroll-width))` 常驻 **8px 留白**（6px 滚动条 + 2px 呼吸间距）——无滚动条时即 8px 间距、滚动条在留白内贴右缘滑出、**显隐零布局位移**，行背景恒止于右缘内 8px；用户已确认取舍——与右缘拖宽热区（resizer 6px z-20）完全重叠，滚动条为纯指示器（不可拖拽，滚轮不受影响）；③**默认工作目录组补齐悬浮新建钮**：`handleNewInProject(path\|null)`，null = 清除 pending + 双广播，新会话回落 agent 默认 → workspace 兜底（与菜单「新建任务」同语义）；Chat 页 WorkingDirectoryPicker 监听事件重读（**picker 零改动**，与其「不指定工作目录」同链路）；统计数让位规则加 `:has(.sbProjectNew)` 守卫；C2 测试改写双钮断言；④**性能三连击**（大数据量悬浮滚动/折叠展开卡顿）：会话 3s 轮询引用稳定化（新 util `cpd/utils/sessionListSignature.ts` 内容指纹——消灭周期性全列表重渲染，**UI 新增消费字段须同步补签名**）+ 壳体 `pendingApprovals` 6s 轮询 setState 内容守卫 + `useTitleMarquee` 溢出判定双阈值迟滞（进入 +1px / 退出余量 4px，防宽度过渡期副本反复挂卸）+ 会话行滚动 `animation-delay: 200ms`（与让位 width 过渡错峰）+ `overscanCount` 10→6。门禁：cpd 19 文件 129 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v5.9 | 2026-11-05 | **第三十一轮：底栏通知钮补通知红点**——用户反馈未读/待审批仅 `Bell→BellDot` 图标替换肉眼不可感知。通知钮（32px 方钮）右上角叠加 **8px 语义错误色圆点**（`--app-error`，双主题令牌自适应）+ **2px 侧栏底色描边环**（`--sb-bg`，悬浮背景上不粘连），按钮补 `position: relative`；红点装饰性（`aria-hidden` + `pointer-events: none`），**静态表达**——沿用 2026-10-28「移除摇动动效」裁决不恢复动画；覆盖无未读/有未读/仅待审批（未读 0）三态测试。已知边界：折叠态 rail 隐藏快捷动作组，红点不可见（既有裁决未改）。门禁：cpd 19 文件 130 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v6.0 | 2026-11-05 | **第三十二轮（顶栏 / 侧栏排版重构，4 项）**——①**品牌区上移顶栏**：`CPD_Logo.jpg`/`ClawPartner.jpg` 派生同名透明 PNG（白底色差→alpha + 反白混合 + 透明裁边；原 JPG 保留），TopBar 左区 = Logo(24px) + 系统名称(18px) + 版本号（11px/500/三级文字色，间距 8+2px），总高 32px；新增 `cpd/hooks/useAppVersion`（模块级缓存单飞，TopBar + 侧栏设置面板共用）；侧栏 `.sbBrand` 区块与旧资产 `brand-logo.png` 删除。②**收起/搜索入口内迁**：收起钮入底栏动作组（顺序 **通知→设置→收起**，`PanelLeftClose/Open`），折叠态仅保留展开钮竖排于头像上方（foot 高度自适应，唯一展开入口）；搜索钮入视图分区标题行、位于视图切换钮前方（槽位常驻 + 悬浮/聚焦显形，零布局位移），`SessionSearch` 迁至 `cpd/components/SessionSearch/`；TopBar 删除 `actionsDisabled` 与设置页禁用逻辑（MainLayout 接线清理，四要素留痕）。③**导航图标替换**：定时任务 `alarm-clock-check` / 技能 `sparkles` / 知识库 `book-open-text` / 项目 `users`（`SidebarNav` 消费端覆盖，registry 不动，设置侧栏不受影响）。④**行尾对齐修正**：分区标题视图切换钮 / 会话行 more / 项目行新建钮图标中心线统一距右缘 **20px**。门禁：cpd 19 文件 135 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v6.1 | 2026-11-05 | **第三十三轮：验收微调（4 项）**——①TopBar 品牌：Logo **28px** / 系统名称 **22px** / 左内边距展开 **13px**、折叠 **11px**（监听折叠事件切 `.isSidebarCollapsed`）/ 版本号 **12px** 且与名称字标**基线对齐**（名称+版本包 `align-items: baseline` 容器）；②目录视图项目行统计数右 padding 4→**7px**，数字视觉中心对齐 20px 图标中心线；③收起钮图标**回退固定 `PanelLeft`**（撤销 PanelLeftClose/Open 切换，仅 aria-label 随态变化）；④搜索浮层定位根因修复：`top` 原依赖仅存在于 `.topBar` 作用域的 `var(--tb-h)`，迁入侧栏后失效回退贴顶 → 显式 `--ss-top: **72px**`。导航图标未生效为 dev server 模块缓存（代码/测试已验证，重启 `npm run dev`）。门禁：cpd 20 文件 147 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v6.2 | 2026-11-05 | **第三十四轮：品牌微调 + 一键全部收展**——①TopBar：名称 `tbName` 22→**20px**，名称+版本容器**高度锁定 20px** 与 Logo（28px）中线严格重合（修正此前偏高），版本号基线与字标底缘保持同线；②新增 dir 视图「一键展开/收起全部项目」：悬浮「工作目录」标题行、位于搜索钮**前方**，双态按钮（全部展开 → `Minimize2` 收起全部；存在折叠 → `Maximize2` 展开全部），点击直接提交折叠集合并持久化（`cpd.sidebar.projectCollapsed`），不做逐组动画；与搜索钮共用槽位常驻 + 悬浮显形；i18n 新增 `expandAllProjects` / `collapseAllProjects`（zh/en）。门禁：cpd 19 文件 138 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v6.3 | 2026-11-07 | **第三十五轮：设置中心补入口 + 隐藏项**——①聊天侧栏维持白名单硬编码（用户裁决），`core.inbox` 只走底栏通知钮；②四个无入口页面按作用域补入设置中心：智能体配置组 ← `core.files` / `core.agent-stats` / `core.checkpoints`（随 selectedAgent），全局设置组 ← `core.sessions`（全局 `/chats`）；③新增隐藏机制 `HIDDEN_SETTINGS_IDS`（页面 key / 菜单路由 id 单入口，核心页 + 扩展页双过滤，直达路径回落 general），当前隐藏 `core.voice-transcription`；④通用设置页「侧边栏」配置模块（NavigationSettings）整节注释下线，相关 3 个集成测试 skip。门禁：SettingsCenter + cpd 28 文件 187 通过 / 3 skip · eslint 0 · tsc ✓ · prettier ✓ |
| v6.4 | 2026-11-09 | **第三十六轮：菜单调整二期**——①`core.files` 迁回聊天侧栏白名单（技能之后），显示名「工作区」（`SidebarNav` 文案覆盖 `cpd.sidebar.workspace`）、图标 `layout-grid`；设置中心移除该页与对应描述文案；②模型菜单接口开关：新增 `api/modules/featureFlags.ts`（`GET /models/ui-enable` → `{ enabled }`）+ `useModelsMenuEnabled`（失败/缺字段默认展示），SettingsCenter 按 `page.key === "models"` 过滤；③扩展页无 `tab` 参数默认 Skills，`MarketplaceHeader.showSectionSwitch=false` 隐藏分段切换器（AppCenter 保留）；④`SHOW_EXTENSION_SETTINGS_GROUP=false` 隐藏扩展配置分组（页面直链仍可打开），相关 2 例测试 skip。门禁：cpd 20 文件 144 通过 · SettingsCenter/Market 12 文件 60 通过 5 skip · eslint 0 · tsc ✓ · prettier ✓ |
| v6.5 | 2026-11-09 | **第三十七轮：TopBar 窗口三键对接 Electron**——新增 `cpd/utils/desktopWindowControls.ts` 适配层，复用既有 `QwenPawDesktopBridge`（`window.CMBPalBridge ?? window.qwenpawDesktop`，与原生选目录同一桥），调用可选方法 `minimizeWindow` / `toggleMaximizeWindow` / `closeWindow`；无桥（Web/Tauri）或抛错时降级 console 占位（先 warn 后回落）。Electron 侧约定：preload `contextBridge` 暴露三方法 + 主进程 IPC `window:minimize` / `window:toggle-maximize` / `window:close`。门禁：cpd 21 文件 148 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v6.6 | 2026-11-09 | **第三十八轮：顶栏原生拖拽**——`.topBar` 声明 `-webkit-app-region: drag`（整条顶栏可拖动，除三键区），`.tbWindowControls` / `.tbCtrlBtn` 设 `no-drag`；纯 CSS，无 IPC；双击拖拽区由 Electron 原生切换最大化；Electron 壳需 `frame: false` 或 `titleBarStyle: "hidden"`；浏览器/Tauri 忽略该属性。门禁：cpd 21 文件 148 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v6.7 | 2026-11-10 | **第三十九轮：webview 拖拽兜底**——`<webview>` 场景 app-region 不生效，桥新增可选 `startWindowDrag/endWindowDrag`；TopBar 手动模式下 mousedown 上报屏幕坐标、mouseup/blur 结束、双击自实现最大化，并加 `data-manual-drag` 切 `no-drag` 防 guest 吞事件；壳侧 IPC + 16ms 光标轮询 `setPosition` + Windows `WM_LBUTTONUP` 兜底。门禁：cpd 21 文件 150 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v6.8 | 2026-11-11 | **第四十轮：视图默认 + 纵向节奏**——`useSidebarViewPreference` 无存储时默认 **目录视图**（旧键显式 date/none 仍为列表、source→dir）；`.sbTopRow` margin-top 4 / margin-bottom 0，`.sbNew` 上下 2px 与导航项 gap 统一；新增 hook 4 例测试，ChatSessionList 两文件固定 list 基线。性能优化诊断另档 `pal_sdd/feat_sidebar_perf/perf-plan.md`（未实施）。门禁：cpd 22 文件 154 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v6.9 | 2026-11-11 | **第四十一轮：通知钮状态联动**——图标固定 `Bell`（取消 `BellDot` 切换，仅红点表达）；收件箱侧 `useInboxData` 在单条已读 / 全部已读 / 删除后派发 `qwenpaw:inbox-read`（`detail.all`），ChatSidebar 监听后立即重拉未读状态（全部已读先本地清零再校正），并补并发守卫 + 排队补拉。门禁：cpd + Inbox 31 文件 309 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v7.0 | 2026-11-11 | **第四十二轮：分区标题吸附**——标题行（置顶 / 会话 / 工作目录 / 搜索结果）移出虚拟列表、固定渲染于 `.sbSectionHead`（滚动仅数据区）；`allRows` 派生 `headerRows` + `flatRows`，`scrollToItem` 索引同步；标题与导航区间距 8px、**右间距 8px**（`.sbScroll` 的 `margin: 0 -8px` 使右缘直达侧栏边缘，补后与 `.sbVirtualList` 滚动条留白同缘）；清理标题专用 data 字段与 `GROUP_HEADER_HEIGHT`。门禁：cpd 22 文件 155 通过 · Inbox 9 文件 154 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v7.1 | 2026-11-11 | **第四十三轮：分区标题行内边距**——`--sb-group-head-pad` `3px 7px 3px 10px` → **`3px 10px`**（左右对称、3+26+3 = 行高 32 不变，内容左右边缘与行基元 `--sb-item-pad-x: 10px` 齐平）；视图切换 / 搜索 / 一键收展钮图标中心线随之距标题行右缘 24px，§3.3 的 20px 对齐基线在标题行侧被取代（**R47 已回调为 `3px 7px 3px 10px`**）。门禁：cpd 22 文件 155 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v7.2 | 2026-11-12 | **第四十四轮：通知红点双向联动**——此前红点「出现」只有 6s 轮询一条路，后台标签被节流后滞后可达分钟级。①`useInboxData` 轮询到未读数增长时派发 `qwenpaw:inbox-unread`（首轮建基线，持平/下降不派发），侧栏立即重拉；②侧栏监听 `window.focus` + `visibilitychange(visible)` 即时校正；③新增 4 例测试。门禁：cpd + Inbox 31 文件 313 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v7.3 | 2026-11-13 | **第四十五轮：会话行 failed/canceled 拆分降级**——`error` 布尔拆为 `failed`（`CircleX` 红）/ `canceled`（`CircleSlash` 深灰 `--sb-text-secondary`）两个独立 prop（i18n 新增 `cpd.sidebar.sessionCanceled`）；两者降级出互斥槽位、渲染在标题后与 more 共存——行尾独占仅剩待审批/待确认与运行中；`hasStatus` 挂载收窄为 `pendingKind`；数据链路零改动。门禁：ChatSidebar 专项 6 文件 49 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v7.4 | 2026-11-13 | **第四十六轮：分区标题吸顶重构（取代 R42 固定区）**——标题行回归虚拟列表、与所属数据相邻（修复置顶数据被视图标题隔开）；吸顶改由 `.sbStickyHead` 浮层实现：`onScroll` 滚动偏移 + 行高前缀和（header 32 / session·project 34 / empty 60）二分定位当前分区，真实标题滚出顶部后浮层接管、被下一标题压顶时向上位移（push），被覆盖真实标题行 `aria-hidden`；吸顶状态仅在索引/位移变化时 setState；新增 `cpd/utils/sidebarStickyHeader.ts` 纯函数 + 6 例单测；`HEADER_ROW_HEIGHT` 恢复与 CSS 双同步，顶部 8px 间距改由 `.sbListBody` margin-top 承担。门禁：ChatSidebar + utils 11 文件 90 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| v7.5 | 2026-11-13 | **第四十七轮：吸顶底色色差修复 + 标题内边距回调**——①`.sbStickyHead` `z-index: 2` 与 MainLayout `.ambientLight`（品牌色环境光层，z-index 2、DOM 在前）同级且在后，浮层叠到环境光之上成裸色（吸附条 `#f5f5f5` vs 列表区 `#f1f1f5`）→ `z-index: 2 → 1`，环境光继续覆盖浮层；②`--sb-group-head-pad` `3px 10px` → **`3px 7px 3px 10px`**（右 10→7px，行高 32 不变）。纯样式改动，prettier + 专项回归通过 |
| v7.6 | 2026-11-16 | **第四十八轮：终态标识互斥修复**——取消会话重新发消息进入运行中后取消图标仍与 Loader 同屏（R45 降级后图标脱离 generating 分支）、且 failed/canceled/unseen 可叠加。修复：`resolveTerminalStatus` 纯函数收敛终态标识——运行中一律不展示（仅 Loader），非运行中按 failed > canceled > completed 只展示一种、与 more 共存。门禁：ChatSessionList 26/26 · eslint 0 · tsc ✓ · prettier ✓ |
| v7.7 | 2026-11-16 | **第四十九轮：状态流转全链路审计（七态单一状态机）**——状态源 6 路核对（generating 双口径 + idle carry-over 清理 / last_turn_outcome / unseen / pending root 上浮 / archived 过滤 / editing 覆盖），根因是渲染层三处条件链各自演化。`resolveRowStatus` 七态状态机（approval > confirm > running > failed > canceled > completed > normal），槽位 / 槽外终态 / hasStatus 同源派生；待审批与终态并存时警示优先；新增 7 行全状态矩阵测试。门禁：ChatSessionList 27/27 · eslint 0 · tsc ✓ · prettier ✓ |
| v7.8 | 2026-11-18 | **第五十轮：待审批匹配修复 + 跨 agent 隔离**——①审批记录的会话键是运行时 `session_id`（`request_context.session_id`），非 chat UUID；侧栏匹配链由 `realId → rootSessionId` 扩为 `realId → session.sessionId → rootSessionId`，修复「切走会话后侧栏仍显示运行中」；②`/console/push-messages` 返回全部 agent 的审批（全局单例，不按 X-Agent-Id 过滤），`pendingBySession` 建图前按 `owner_agent_id \|\| agent_id === selectedAgent` 裁剪，与聊天页 `isApprovalInCurrentScope` 同口径，消除「侧栏亮待审批、聊天页无卡片」的幽灵状态（selectedAgent 未就绪时不裁剪）。新增 2 例测试：真实双 ID 命中（含 owner 优先级）、跨 agent 不污染。门禁：ChatSessionList 29/29 · eslint 0 · tsc ✓ · prettier ✓ |
| v7.9 | 2026-11-25 | **第五十一轮：取消态图标移除**——用户裁决取消是不必考虑的状态：`resolveRowStatus` 收为六态，canceled 输入显式落位 normal 并压制 unseen 完成态（防绿勾补位）；删 CircleSlash 渲染 / `.sbSessionCanceled` / `cpd.sidebar.sessionCanceled`（zh/en）；canceled prop 保留为状态机输入；测试断言重写（无图标 / more 可达 / unseen 压制）。门禁：cpd 23 文件 172 通过 · eslint 0 · tsc ✓ · prettier（本轮文件）✓ |
| v8.0 | 2026-12-01 | **第五十二轮：置顶空组保留**——dir 建组来源改为 `filteredSessions`（含置顶），组存在性="目录有关联会话"；组内只收集未置顶会话、计数同口径（全置顶即 0），展开时渲染 `empty.nested` 占位「暂无任务」（34px，与 nested 行同缘）；新增 `cpd.sidebar.projectNoTasks`（zh/en）；零会话目录仍不出现（O9）。门禁：cpd 23 文件 174 通过 · eslint 0 · tsc ✓ · prettier（本轮文件）✓ |
