# QwenPaw Console · 侧边栏重构实施方案（Sidebar Refactor Plan）

> **范围**：`console/src` 两个侧边栏 —— 聊天页主侧边栏（智能体选择/导航/会话列表）+ 设置页左侧菜单栏
> **规范真源**：`docs/design/refactor2/SIDEBAR-SPEC.md`（v1.4）+ `docs/design/TraeWorkDesign/SKILL.zh.md`「侧边栏纪律」
> **原型参考**：`docs/design/refactor2/pages/chat.html`、`docs/design/refactor2/pages/settings.html`（**只参考侧边栏**，不含 winbar / 页面内容区）
> **文档性质**：实施方案（本文件）+ 交接文档（[HANDOVER.md](./HANDOVER.md)）。本文档决策完备，可按阶段直接实施。
> **创建**：2026-10-16
> **文档状态（2026-11-18 标注）**：本文件为 2026-10-16 方案定稿存档，其中「功能对照 / 阶段计划」为规划时判断；**当前实现与进度以 [HANDOVER.md](./HANDOVER.md) §1/§2 为准（已迭代至 R49）**，裁决以 [PLAN-V2.md](./PLAN-V2.md) §0 为准。

---

## 1. 背景与目标

现有侧边栏由多代功能叠加而成（工具面板三态折叠、三种分组模式、DnD、虚拟列表、用量面板等），
视觉与 `refactor2` 原型定稿的侧边栏规范（SIDEBAR-SPEC v1.4）差距较大。

本重构目标：

1. **结构级重建**（用户裁决 Q1=A）：按原型壳体结构新写 Sidebar，与旧组件并存开发；
   后续版本迭代直接以新 Sidebar 整体替换，不再在旧结构上打补丁。
2. **设置侧栏独立重建**（用户裁决 Q2=B）：新写独立布局组件，后续直接替换
   `SettingsCenter` 的侧栏部分；不并入聊天页壳体，不改动 MainLayout 路由层。
3. **令牌桥接**（用户裁决 Q3）：TraeWorkDesign 令牌体系尚未稳定，采用桥接层——
   新代码只消费 `--sb-*` 桥接令牌，颜色映射到现有 `--app-*`（暗色自动跟随），尺寸用字面量。
4. **数据层复用、视图层重写**：会话数据管线（store/hooks/菜单注册）全部复用，只重写视图组件。

**改造性质**（用户 2026-10-16 补充裁决）：大部分为**样式与排版对齐规范**，少部分功能调整
（工具面板移除、项目视图为新增功能）；实施前必须先通读并掌握现有侧边栏全部功能（M1 Task 3 前置）。

**非目标**：
- 不动 winbar（窗口标题栏）、Header、MainLayout 路由结构
- 不迁移 `SidebarUsage`（用量面板，见 §7 功能对照表）
- 不改后端会话数据模型与存储（项目视图仅追加列表响应字段，见 §4.4 / D9）

---

## 2. 决策记录

| # | 决策项 | 裁决 | 说明 |
|---|---|---|---|
| D1 | 聊天侧栏改造深度 | **A：结构级重建** | 按原型壳重写 Sidebar，新旧并存，后续整体替换（用户 2026-10-16） |
| D2 | 设置侧栏处置 | **B：独立重建** | 新写独立布局组件直接替换 `SettingsCenter` 侧栏；不并入统一壳体（用户 2026-10-16） |
| D3 | 设计令牌策略 | **桥接层** | 新建 `--sb-*` 桥接令牌；颜色指向 `--app-*`，尺寸字面量；TraeWork 令牌调整时只改桥接层（用户 2026-10-16 提出令牌未定，方案裁定） |
| D4 | 新组件位置与命名 | `console/src/layouts/SideBar/` | 单一新文件夹；内部 `chat/` + `settings/` 两个**互相独立**的布局子目录，`shared/` 放共享令牌；组件语义命名（ChatSidebar/SettingsSidebar，不用 V2 后缀）（用户 2026-10-16） |
| D5 | 数据层 | **全部复用** | `sessionListStore` / `useSidebarSessionListData` / `useChatGroups` / 菜单注册管线不动 |
| D6 | 原型 winbar | **不在范围** | 折叠开关放侧栏内部顶行（沿用现 AppBrand 位置）；搜索保留在会话列表头部 |
| D7 | 会话分组模式 | list / dir 两视图 | 现有 `date` 模式暂不迁移（映射为 list），见 §7 |
| D8 | 选中态颜色 | 中性灰（遵循 TraeWork） | 规范禁品牌色选中；品牌色（橙）仅用于「新建对话」CTA；暗色由桥接层提供值 |
| D9 | 项目视图数据方案 | **A：动态有效目录分组**（已按源码深化，见 §4.4） | 按会话「有效项目目录」动态分组：后端列表响应追加目录摘要；移动会话=设 `project_dirs` override（API 已有）；项目内新建会话=复用现有 pending 机制（API 已有）。备选 B（持久「项目」实体）仅在动态分组不满足时再立项（用户 2026-10-16：要求读源码后给最合理方案） |
| D10 | 项目视图组名与默认组 | 组名=目录 basename；默认目录组显示「默认工作区」 | `source==session` 的会话按其 override 目录 basename 命名分组；跟随 agent/workspace 默认目录的会话统一归「默认工作区」组（i18n）。排序=组内最新会话时间降序。**无空项目组**（动态分组固有差异，登记 §3.2/O9） |
| D11 | **用户自建分组（group_id）去留** | **移除入口（已确认，用户 2026-10-19）** | 原型无用户分组概念：list 视图平铺、dir 视图按目录。现有 source 分组模式（用户建组/改组名/拖拽入组/「移动到分组」菜单）在新侧栏**移除入口**；`group_id` 数据与后端 API 不动（cron/subagents 系统归类仍依赖），旧侧栏存续期间该能力仍可用，整体替换后如需恢复再立项 |
| D12 | cron/subagents 系统会话处理 | 平铺展示 + 行内 source 标识 | 新 list/dir 视图均不渲染系统分组头（对齐原型平铺语义）；cron/subagents 会话照常入列，行内以现有频道/来源标签弱提示区分；`useChatGroups` 的系统组归类逻辑仅用于数据过滤不再生成视图分组头 |

---

## 3. 规范基线与登记偏离

### 3.1 遵循的规范要点（来自 SIDEBAR-SPEC v1.4 §1 速查表）

| 类别 | 取值 |
|---|---|
| 侧栏宽 240px（拖拽 200–300，折叠 rail 72px） | 容器水平内边距 8px |
| 所有可交互行：高 32px / 圆角 8px / 水平内边距 10px / 图文 gap 8px | |
| 行主图标 16×16，行尾状态/操作图标 14×14 | 所有行主图标左缘垂直线 x=18px |
| 分区标题行 `[标题][统计数(x)][钮组]`，padding `12px 4px 4px 10px`，12px/500/secondary | |
| 悬浮 `overlay-l1`、选中 `overlay-l2` + 字重 500（中性灰，禁品牌色） | |
| 项目展开态**无高亮**，仅文件夹图标形态表达；纯 CSS 折叠 | |
| 行尾槽位 pin / loading / more 三者互斥同位（14×14） | |
| 视图切换：标题行末 `list-filter` 钮 + 下拉菜单（列表视图/项目视图，当前项打勾） | |
| 底栏 48px（用户行 40px + 8px 下留白），无顶部分隔线 | |
| 滚动：`.sb-scroll` 唯一滚动区；滚动条 6px 常态透明悬浮显色 | |
| 图标唯一来源 lucide-react（项目已有依赖），禁止第二图标库 | |

### 3.2 登记偏离（真实工程 vs 原型，均有理由，禁止后人"修正"）

| # | 偏离 | 理由 |
|---|---|---|
| O1 | **不做 winbar**。折叠开关放侧栏内部顶行（原 AppBrand 位置），行高对齐现有 Header | 原始需求「只参考侧边栏」；真实应用 Header 承担搜索/语言/主题等，不在本期动 |
| O2 | **会话搜索框保留在列表头部**（现 SidebarSessionList 模式），视觉按规范对齐 | 原型搜索在 winbar；O1 不做 winbar 后搜索必须有着落 |
| O3 | **保留虚拟滚动（react-window VariableSizeList）+ DnD**，行高 38→32 | 真实会话量级远超原型 mock；性能不可回退 |
| O4 | 项目折叠用「flatRows 剔除行」而非原型「纯 CSS 0fr→1fr 折叠」 | 与 O3 同因：虚拟列表按行渲染，折叠语义等价（不重建数据、保留展开状态持久化） |
| O5 | 设置侧栏**不含底栏用户行** | Q2=B 不并入壳体；SettingsCenter 是独立全页布局 |
| O6 | 品牌紫 → 品牌橙（`--app-accent`） | 项目品牌色为橙；规范约束的是「品牌色只给主 CTA」这一纪律 |
| O7 | 侧栏底色跟随 `--app-shell-bg`（米白）而非原型 `#FFFFFF` | O1 无 winbar，侧栏与 Header 需同底色连成壳体；`#FFFFFF` 是原型 winbar 存在时的登记偏离，此处不适用 |
| O8 | 保留插件槽 `sider.top` / `sider.bottom` | 架构能力，不能因重构丢失（位置：新建对话钮下方 / 会话列表下方） |
| O9 | 项目视图**无空项目组**（原型 mock 有空目录+「此目录下暂无会话」占位） | D9-A 动态分组按会话聚合，无会话的目录不出现；空项目/手动排序/跨目录聚合需 D9-B 持久实体，本期不做。**2026-12-01 细化（R52）**：目录内会话全部置顶时保留组（计数 0 + 「暂无任务」占位，保住「在此新建」入口）；零会话目录仍不出现 |
| O10 | 导航项来自 **registry 动态菜单**（能力过滤+排序），非原型固定 4 项 | 真实应用菜单由 builtinMenu+插件注册驱动；视觉按 sb-nav 规范，数据管线不动 |

---

## 4. 现状源码地图

### 4.1 聊天页主侧边栏

| 文件 | 行数 | 职责 | 重构处置 |
|---|---|---|---|
| [Sidebar.tsx](file:///e:/AI/github/QwenPaw/console/src/layouts/Sidebar.tsx) | 1213 | 壳体：AppBrand + 工具面板（toolsMode 0/1/2 三态）+ AgentSelector + 新建任务 + 插件槽 + 会话列表挂载 + SidebarUsage + 底部身份行/快捷设置 Popover + 账号 Modal + 折叠态 rail（Popover 式智能体/历史面板） | **视图重写**（新组件）；数据/事件逻辑迁移 |
| [SidebarSessionList.tsx](file:///e:/AI/github/QwenPaw/console/src/layouts/SidebarSessionList.tsx) | 1027 | 会话列表：搜索、三模式分区（date/source/none）、flatRows 拍平、VariableSizeList 虚拟滚动、DnD（SessionGroupDndProvider）、置顶/归档/重命名/移动、吸顶分组头 | **视图重写**（新组件）；分区算法重做为 list/dir 两视图 |
| [useSidebarSessionListData.ts](file:///e:/AI/github/QwenPaw/console/src/layouts/useSidebarSessionListData.ts) | ~500 | 会话排序/编辑/删除/归档/置顶业务 hooks | **复用不动** |
| [DockableSidebar.tsx](file:///e:/AI/github/QwenPaw/console/src/layouts/DockableSidebar.tsx) | ~400 | 拖拽调宽 + 移动端抽屉 | **复用**，阈值改为读 CSS 令牌（§6 M1） |
| [SidebarUsage.tsx](file:///e:/AI/github/QwenPaw/console/src/layouts/SidebarUsage.tsx) | ~250 | 用量面板 | **挂起不迁移**（§7） |
| [SidebarSettingsPanel.tsx](file:///e:/AI/github/QwenPaw/console/src/layouts/SidebarSettingsPanel.tsx) | ~450 | 快捷设置 Popover 内容 | **复用**，挂到新底栏用户行 |
| [sidebarA.module.less](file:///e:/AI/github/QwenPaw/console/src/layouts/sidebarA.module.less) / [sidebarSessionList.module.less](file:///e:/AI/github/QwenPaw/console/src/layouts/sidebarSessionList.module.less) / [index.module.less](file:///e:/AI/github/QwenPaw/console/src/layouts/index.module.less) | — | 现有样式 | 新组件不引用；旧样式随旧组件下线时删除 |
| [SessionItem.tsx](file:///e:/AI/github/QwenPaw/console/src/components/SessionItem) / [SessionGroupHeader](file:///e:/AI/github/QwenPaw/console/src/components/SessionGroupHeader) / [SessionDateHeader](file:///e:/AI/github/QwenPaw/console/src/components/SessionDateHeader) | — | 会话行/分组头视图 | **重写**为新行基元（`SessionRow`/`ProjectRow`） |
| [SessionGroupDnd](file:///e:/AI/github/QwenPaw/console/src/components/SessionGroupDnd) | — | 拖拽移动上下文 | **复用** |
| [AgentSelector](file:///e:/AI/github/QwenPaw/console/src/components/AgentSelector) | — | 智能体选择器（compact 模式） | 新壳体改用原型式 `sb-agent` 行；下拉数据复用 `useAgentStore` |
| [registry/](file:///e:/AI/github/QwenPaw/console/src/layouts/registry)（builtinMenu/adapter/capabilities/sidebarEntries） | — | 菜单注册、拍平、能力过滤、排序 | **复用不动** |

### 4.2 设置页侧边栏（SettingsCenter）

| 文件 | 职责 | 重构处置 |
|---|---|---|
| [SettingsCenter/index.tsx](file:///e:/AI/github/QwenPaw/console/src/pages/SettingsCenter/index.tsx) L520-L627 | `aside.sidebar`：返回按钮 + 搜索 Input + 分组导航（SETTINGS_GROUPS 三组 + 扩展组）+ SettingsAgentSelector + 搜索结果内联项 | **侧栏部分重写**为新组件；页面主体/搜索逻辑不动 |
| [SettingsCenter/index.module.less](file:///e:/AI/github/QwenPaw/console/src/pages/SettingsCenter/index.module.less) | 侧栏样式（280px 网格、navItem 44px 高、accent 选中） | 新组件用独立样式文件；`.body` 网格列宽改读桥接令牌 |
| [SettingsAgentSelector.tsx](file:///e:/AI/github/QwenPaw/console/src/pages/SettingsCenter/SettingsAgentSelector.tsx) | agent-configuration 组内智能体切换 | **复用** |
| [settingsSearch.ts](file:///e:/AI/github/QwenPaw/console/src/pages/SettingsCenter/settingsSearch.ts) / [useSettingsSearchTarget.ts](file:///e:/AI/github/QwenPaw/console/src/pages/SettingsCenter/useSettingsSearchTarget.ts) | 设置内搜索 | **复用不动** |

### 4.3 主题与令牌体系（Q3 调查结论）

- [ThemeContext.tsx](file:///e:/AI/github/QwenPaw/console/src/contexts/ThemeContext.tsx)：light/dark/system，切换 `<html>` 的 `.dark-mode` class
- [styles/tokens.css](file:///e:/AI/github/QwenPaw/console/src/styles/tokens.css)：`--app-*` 语义令牌唯一真源；浅色在 `:root`、深色在 `html.dark-mode`；**模块禁止自写暗色覆盖**
- [App.tsx](file:///e:/AI/github/QwenPaw/console/src/App.tsx#L426-L450)：用户主题（accent/surface/radius）以 `style.setProperty` 内联覆盖个别变量；`--app-font-scale` 驱动字号
- 结论：**新侧栏颜色必须经由 `--app-*` 才能获得暗色/用户主题能力**——这是 D3 桥接策略的依据

### 4.4 项目视图设计与源码溯源（D9-A 最终方案）

> 用户 2026-10-16 要求：先读当前源码，给出最合理的方案。溯源结论：
> **「按工作目录划分会话」当前不存在，但目录机制的读/写/待定三段链路已全部就绪**，
> 项目视图只需「列表带出摘要 + 前端分组 + 两处既有 API 接线」，无需新数据模型、无需数据迁移。

#### 4.4.1 源码证据链

| 环节 | 事实 | 证据 |
|---|---|---|
| 会话模型 | `ChatSpec` 有 `group_id`（用户自建分组）/`pinned`/`archived_at`/`source`，**无目录字段**；目录绑定存在 `meta.runtime_context.project_dirs`（`{"path","label"}` 列表，主目录在前） | [chats/models.py](file:///e:/AI/github/QwenPaw/src/qwenpaw/app/chats/models.py) L119-163；[chats/manager.py](file:///e:/AI/github/QwenPaw/src/qwenpaw/app/chats/manager.py) L503-559 |
| 目录解析 | `resolve_effective_project_dirs(workspace_dir, agent 配置, 会话 override)` → 主目录 + `source`；source 取值：`session`（有 override）/`agent`/`workspace_fallback`（回落 workspace_dir）/`request`/`mode`/`fork` | [services/project_directory.py](file:///e:/AI/github/QwenPaw/src/qwenpaw/services/project_directory.py) L428-637（`primary_path` 无配置时回落 `workspace_dir`） |
| 写路径（改绑定） | `GET/PUT/DELETE /chats/{id}/project-dirs` 完整 CRUD；前端已有封装 `chatProjectDirectoryApi` | [chats/api.py](file:///e:/AI/github/QwenPaw/src/qwenpaw/app/chats/api.py) L615-714；[chatProjectDirectory.ts](file:///e:/AI/github/QwenPaw/console/src/api/modules/chatProjectDirectory.ts) L59-99 |
| 新会话绑定（pending） | 新会话无 chatId 时的目录走 **pending storage**（按 `agentId+sessionId` 键控），创建后迁移生效；已有 `setPendingProjectDirectory` / `getPendingProjectDirectory` / `migratePendingProjectDirectory` 导出 | [pendingProjectDirectory.ts](file:///e:/AI/github/QwenPaw/console/src/features/project-directory/pendingProjectDirectory.ts) L73-126；[loadSessionProjectDirs.ts](file:///e:/AI/github/QwenPaw/console/src/features/project-directory/loadSessionProjectDirs.ts) L43-110 |
| 列表接口 | `GET /chats` 仅返回 `ChatSpec`+status，**无目录信息**——唯一后端缺口 | [chats/api.py](file:///e:/AI/github/QwenPaw/src/qwenpaw/app/chats/api.py) L288-328 |
| 列表数据流 | `sessionApi.getSessionList()` → `api.listChats()` → `applyChatsToSessionList`（去重/realId/generating 合并）→ `sessionListStore` → 侧边栏 `useSidebarSessionListData` | [sessionApi/index.ts](file:///e:/AI/github/QwenPaw/console/src/pages/Chat/sessionApi/index.ts) L1391-1418、L1239-1314 |

#### 4.4.2 最终设计

**后端（唯一改造点）**：`list_chats` 响应为每会话追加：

```
project_dir: str                  # 有效主目录（override > agent 配置 > workspace_dir）
project_dir_source: str           # session | agent | workspace_fallback | request | mode | fork
project_dir_label: str | None     # override 条目的 label（若有），供前端直接显示组名
```

- 解析复用 `_project_dirs_response` 的 `resolve_effective_project_dirs` 逻辑；
  **`load_agent_config` 按 workspace 缓存一次**（detail 端点逐会话加载的模式不可照搬）；
  **列表摘要不做磁盘 IO**（不调 `is_dir`，`exists` 只在 detail 端点），单会话解析为纯路径计算
- 响应模型为**追加字段**，向后兼容；补 pytest（有/无 override、agent 默认、workspace 回落三态）

**前端分组（`ChatSessionList.tsx` dir 视图）**：

1. 按 `project_dir` 字符串分组；组名 = `project_dir_label ?? basename(path)`；
   `source != "session"` 的会话统一归**「默认工作区」**组（i18n key，D10）
2. 组序 = 组内最新 `updated_at` 降序；组内排序沿用现有（置顶已在独立分区，组内非置顶按时间）
3. 项目行（`ProjectRow.tsx`）：folder/folder-open 形态、统计数（组内非置顶数）⇄ 悬浮新建钮互斥（SPEC §3.7b）
4. **项目内新建会话**：点行内新建钮 → `setPendingProjectDirectory(agentId, 当前占位sessionId, [{path, label}])`
   → 复用 `handleNewChat` → 首条消息创建会话时 pending 自动迁移生效（现有链路零改动）；
   本地 placeholder 会话在列表中按 pending 目录临时归组
5. **移动会话到项目**：DnD 落到项目行或 more 菜单选择目标 →
   `PUT /chats/{id}/project-dirs`（单条目列表，主目录=目标目录）→ `refreshSessions()`
   → override 后 `source=session`，目录变化自然换组；**不触碰 group_id 语义**。
   边界：移动回「默认工作区」= `DELETE /chats/{id}/project-dirs` 清除 override；
   C2 写入的 pending 在用户未发送即切走时由现有 pending 生命周期清理（`withPendingProjectDirectory`
   迁移语义，实施时验证残留场景）
6. 搜索/dir 视图叠加：搜索时仍渲染「搜索结果(n)」平铺分区（视图语义让位搜索，与原型一致）

**方案对比结论（为何 D9-A 最合理）**：

| 方案 | 后端工作量 | 前端工作量 | 产品能力 | 结论 |
|---|---|---|---|---|
| **A 动态有效目录分组** | 列表追加 3 字段（~50 行） | 分组渲染 + 2 处既有 API 接线 | 绑定/移动/新建全通；缺空项目、手动排序 | ✅ 采用：三段链路已就绪，改动最小且语义与「工作目录空间」一致 |
| B 持久「项目」实体 | 新模型+CRUD+迁移+API | 项目管理 UI | 空项目/排序/重命名/聚合 | 备选：仅在 A 验收后产品仍需要时立项（R8） |
| C 会话表加 cwd 快照字段 | 模型迁移+创建流程改造 | 同 A | 历史会话无字段，仍需回填 | ❌ 与 override 机制重复，两份真源，弃 |

### 4.5 需求 vs 源码差距分析（全量自检留档）

> 用户 2026-10-16 要求：项目视图只是新功能之一，须对 SIDEBAR-SPEC + 原型全部需求与当前源码
> 逐一对比，识别所有新功能并给出设计与难度评估。结论：**纯样式排版 10 项（A 类）、
> 交互重组 13 项（B 类）、新功能 6 项（C 类，其中仅 C1 涉及后端）**。C 类均已有设计落点，
> 实施难度集中在 M3（C1/C2/C3），其余阶段为视图重建 + 逻辑迁移。

#### A 类 · 纯样式/排版对齐（数据与逻辑已有，仅重写视图；低难度）

| # | 需求 | 现状差距 | 落点 |
|---|---|---|---|
| A1 | 行基元 32px/r8/10px/gap8，图标 16/14 两档，垂直线 x=18 | 现 38px 行、18px 图标混用、内边距不一 | M1/M2 样式 |
| A2 | 中性灰 hover/selected + 字重 500 | 现品牌橙 `--app-nav-selected-*` | D8 桥接令牌 |
| A3 | 底栏 48px + 用户行 40px、无分隔线 | 现 identity 行样式不同 | M1 |
| A4 | 折叠 rail 72px 图标居中 | 已有折叠能力（72/56），样式不同 | M1 |
| A5 | 分区标题样式 `12px 4px 4px 10px`/12px/500 | 现 historyHeader 完全不同 | M2 |
| A6 | `.sb-scroll` 唯一滚动区 + 6px 悬浮滚动条 | 现 sessionList 滚动样式不同 | M0 骨架 |
| A7 | 新建对话品牌橙 CTA（唯一品牌色） | 现 newTask 按钮非品牌底 | M1 |
| A8 | 侧栏 240px（拖 200-300 读令牌） | 现 280px、DockableSidebar 硬编码阈值 | M0 |
| A9 | 搜索框/输入框视觉对齐 | 功能已有，样式不同 | M2/M4 |
| A10 | 设置侧栏 32px 菜单项/分组标题/返回行 | 现 44px 高、accent 选中 | M4 |

#### B 类 · 交互重组（前端已有能力重新编排；中低难度）

| # | 需求 | 现状 | 落点 |
|---|---|---|---|
| B1 | 智能体选择器 → sb-agent 独立行+下拉浮层 | AgentSelector compact 已有（数据/切换逻辑复用），呈现不同 | M1 |
| B2 | 收件箱徽标/摇动挂在平铺导航项 | NotificationBell 逻辑已有 | M1 |
| B3 | 快捷设置挂底栏 sb-user | SidebarSettingsPanel 复用，触发点变化 | M1 |
| B4 | 置顶会话独立分区「置顶任务(n)」 | pinned 字段已有；现仅排序提升+pin 图标 | M2 |
| B5 | 分区统计数口径（非置顶数/命中数/项目总数） | 前端统计逻辑新增（简单） | M2/M3 |
| B6 | 视图切换=钮+下拉（menuitemradio+勾） | 现三态循环按钮，改下拉 | M3 |
| B7 | 视图偏好持久化（list/dir 两值） | `sessionGroupModePreference` 机制改造，旧值映射 | M3 |
| B8 | 会话操作归拢 more 菜单 | SessionItem 操作集已有，重排为行尾槽位；「移动到分组」（group_id）入口按 D11 移除，「移动到项目」（project-dirs）在 dir 视图提供（C3） | M2/M3 |
| B9 | pin/loading/more 互斥同位槽 | generating/pinned 现分散呈现 | M2 |
| B10 | 设置搜索打平为「搜索结果·N」分组 | 现逐项内联展开 searchResult；打平不影响 `useSettingsSearchTarget` 定位（target 按 page+itemKey） | M4 |
| B11 | DnD 落点语义 group → dir | SessionGroupDnd 基建复用，落点目标改 | M3 |
| B12 | 虚拟列表 38→32 行高及定位适配 | VariableSizeList 已有 | M2 |
| B13 | 折叠态历史 Popover 指向新列表 | Popover 方案已有 | M1→M2 |

#### C 类 · 新功能（需新增逻辑；核心难度区）

| # | 需求 | 设计落点 | 涉及 | 难度 |
|---|---|---|---|---|
| C1 | **项目视图按工作目录分组** | §4.4.2 全套设计 | 后端 list_chats + 前端分组渲染 | **高**（唯一含后端） |
| C2 | **项目行内新建会话**（在指定目录中新建） | 复用 pending 机制：`setPendingProjectDirectory` → `handleNewChat` → 首条消息创建时自动绑定（§4.4.2-4） | 纯前端接线 | 中 |
| C3 | **移动会话到项目**（DnD/菜单） | `PUT /chats/{id}/project-dirs` 接线 + 刷新（§4.4.2-5） | 纯前端接线 | 中 |
| C4 | 项目组排序/组名/默认组规则 | D10（basename/默认工作区/时间降序） | 纯前端 | 低 |
| C5 | 视图切换下拉 + 偏好 | B6/B7（归 B 类实现，此处标注其为原型新增交互） | 纯前端 | 低 |
| C6 | 分区标题行钮组（视图钮挂标题行末） | 结构新增（简单） | 纯前端 | 低 |

> 设置侧栏（M4）经全量对比**无 C 类新功能**：返回/搜索/分组/菜单项/智能体选择器全部已有，
> 全部为 A10 + B10 的样式与交互重组——实施难度最低，可并行推进。

---

## 5. 目标架构

### 5.1 新组件目录（D4：`layouts/SideBar/` 单一文件夹，两个独立布局，语义命名）

```
console/src/layouts/SideBar/
├── shared/
│   └── sidebar-tokens.css       # 桥接令牌（两栏共用，§5.3）
├── chat/                        # 聊天侧栏（独立布局，仅 MainLayout 引用）
│   ├── ChatSidebar.tsx          # 壳体：顶行(品牌+折叠) + 智能体选择行 + 新建对话 + 导航 + 插件槽(top) + 会话列表 + 插件槽(bottom) + 底栏 + 快捷设置
│   ├── ChatSessionList.tsx      # 会话列表：分区标题/统计数/视图切换 + list/dir 两视图 + 虚拟滚动 + DnD
│   ├── SessionRow.tsx           # 会话行基元（行尾槽位 pin/loading/more 互斥）+ 分区标题行
│   ├── ProjectRow.tsx           # 项目行（dir 行 + 嵌套会话渲染）——项目视图为新功能（C1/C2/C3），独立组件
│   ├── AgentSelectorRow.tsx     # 智能体选择行 + 下拉（sb-agent / sb-agent-pop）
│   ├── ViewToggle.tsx           # 视图切换钮 + 下拉菜单（list-filter，浮层挂 aside 外）
│   ├── chatSidebar.module.less  # 聊天侧栏全部样式（类名对齐原型 .sb-*）
│   └── index.ts                 # export ChatSidebar + USE_NEW_CHAT_SIDEBAR 开关
└── settings/                    # 设置侧栏（独立布局，仅 SettingsCenter 引用）
    ├── SettingsSidebar.tsx      # 返回应用 + 搜索 + 分组标题 + 32px 菜单项 + SettingsAgentSelector
    ├── settingsSidebar.module.less
    └── index.ts                 # export SettingsSidebar + USE_NEW_SETTINGS_SIDEBAR 开关
```

> 独立性约束（用户 2026-10-16）：`chat/` 与 `settings/` **互不引用**（含样式），
> 仅共享 `shared/sidebar-tokens.css`；任一侧边栏可单独整体替换，互不牵连。

### 5.2 DOM 结构（对照原型 shell.js renderSidebar/renderAppSidebar）

```
<DockableSidebar>                       # 复用：拖拽 200-300、移动端抽屉
  <aside.sidebar [is-collapsed]>
    <div.sidebar-top>                   # O1 偏离：品牌 + 折叠开关（原 AppBrand 位置）
    <div.sidebar-main>                  # padding 0 8px，自身不滚动
      <AgentRow>                        # .sb-agent-wrap > .sb-agent + .sb-agent-pop（下拉挂 sidebar 外，fixed）
      <button.sb-new.sb-new--primary>   # 新建对话，品牌橙 CTA
      <Slot name="sider.top">           # O8 插件槽（保留现位置语义）
      <nav.sb-nav>                      # flattenMenu 拍平项，32px 行，is-active 选中
      <SidebarSessionListV2>
        <div.sb-scroll.sb-scroll--list|--dir>   # 唯一滚动区，负边距贴右缘
          [.sb-group-head 置顶任务 (n)]         # 无置顶不渲染
          [.sb-group-head 会话 (n) | 项目 (n) [sb-view-btn]]
          list: .sb-session*（行距 2px）
          dir:  .sb-dir* + .sb-group-body（嵌套会话，lead 缩进，行距 0）
      <Slot name="sider.bottom">
    <div.sidebar-foot>                  # 48px：.sb-user 40px（头像+名称+副标题+settings 图标）
      <Popover> SidebarSettingsPanel    # 复用快捷设置面板（对应原型 gear-pop）
    <浮层挂载点>                         # agent-pop / view-pop 挂 aside 之外（overflow:hidden 裁切规避，SPEC §3.8/§3.11）
</DockableSidebar>
```

折叠态（72px rail，SPEC §6）：隐藏所有文字/计数/操作区/分组体/智能体选择器/视图钮；
保留 16px 主图标水平居中；底栏收为齿轮钮；展开开关在顶行。

### 5.3 桥接令牌（`console/src/layouts/SideBar/shared/sidebar-tokens.css`）

```css
/* 尺寸/间距/圆角 —— 字面量，真源 = SIDEBAR-SPEC §1 速查表 */
:root {
  --sb-width: 240px;
  --sb-width-min: 200px;
  --sb-width-max: 300px;
  --sb-width-collapsed: 72px;
  --sb-item-h: 32px;
  --sb-item-pad-x: 10px;
  --sb-item-gap: 8px;
  --sb-group-gap: 2px;
  --sb-foot-h: 48px;
  --sb-foot-row-h: 40px;
  --sb-radius: 8px;
  --sb-radius-sm: 4px;
  --sb-icon: 16px;
  --sb-icon-sm: 14px;
  --sb-dir-count-pad-r: 4px;
  --sb-group-head-pad: 12px 4px 4px 10px;
}

/* 颜色 —— 全部指向 --app-*，暗色/用户主题自动跟随（tokens.css 纪律） */
:root {
  --sb-bg: var(--app-shell-bg);                 /* O7 */
  --sb-hover: var(--app-fill);                  /* ≈ overlay-l1 */
  --sb-selected: var(--app-fill-strong);        /* ≈ overlay-l2；中性灰，禁品牌色（D8） */
  --sb-text: var(--app-text);
  --sb-text-secondary: var(--app-text-secondary);
  --sb-text-tertiary: var(--app-text-tertiary);
  --sb-brand: var(--app-accent);                /* 仅「新建对话」CTA（O6） */
  --sb-brand-hover: var(--app-accent-hover);
  --sb-border-subtle: var(--app-border-subtle);
  --sb-menu-bg: var(--app-surface);             /* 浮层菜单底 */
  --sb-scrollbar-thumb: transparent;
  --sb-scrollbar-thumb-hover: var(--app-scrollbar-thumb);
}
```

> TraeWork 令牌将来定稿后：只需把本文件的颜色行改为指向新令牌（或并入 tw-tokens），
> 组件代码零改动。选中态字重 500、悬浮/选中中性灰等纪律在组件样式层执行。

### 5.4 替换开关

两个侧边栏各有独立开关（可分别切换/回退）：

```ts
// console/src/layouts/SideBar/chat/index.ts
export const USE_NEW_CHAT_SIDEBAR = false;      // M0–M4 开发期切换；M5 验收后删除旧组件并内联
// console/src/layouts/SideBar/settings/index.ts
export const USE_NEW_SETTINGS_SIDEBAR = false;  // 同上（M4 起生效）
```

- `MainLayout/index.tsx` L59 按开关渲染 `ChatSidebar` 或旧 `Sidebar`（props 契约不变：
  `selectedKey`、`hubMode`）
- `SettingsCenter/index.tsx` 按开关渲染 `SettingsSidebar` 或现有 `aside.sidebar` 内联 JSX

### 5.5 i18n 新增文案清单（实施时补齐 en/zh 语言包）

| key（建议） | zh | en | 用于 |
|---|---|---|---|
| `sidebar.v2.pinnedSection` | 置顶任务 | Pinned | 置顶分区标题 |
| `sidebar.v2.sessionsSection` | 会话 | Sessions | list 分区标题 |
| `sidebar.v2.projectsSection` | 项目 | Projects | dir 分区标题 |
| `sidebar.v2.searchResults` | 搜索结果 | Search results | 搜索分区标题 |
| `sidebar.v2.defaultWorkspace` | 默认工作区 | Default workspace | D10 默认组名 |
| `sidebar.v2.listView` | 列表视图 | List view | 视图菜单项 |
| `sidebar.v2.projectView` | 项目视图 | Project view | 视图菜单项 |
| `sidebar.v2.switchView` | 切换会话视图 | Switch session view | 视图钮 aria-label |
| `sidebar.v2.newChatHere` | 新建会话 | New chat here | 项目行悬浮钮 aria-label |
| `sidebar.v2.backToApp` | 返回应用 | Back to app | 设置侧栏返回行 |
| `sidebar.v2.moveToProject` | 移动到项目 | Move to project | more 菜单项（C3） |
| `sidebar.v2.moveSuccess` | 已移动到 {{name}} | Moved to {{name}} | C3 成功提示 |
| `sidebar.v2.selectProject` | 选择目标项目 | Select target project | C3 菜单弹层标题 |

> 命名空间 `sidebar.v2` 仅作占位，实施时可并入现有 `sidebar.*`/`chat.*` 体系；
> 复用项（新建对话/设置/选择智能体/收件箱等）沿用现有 key 不新增。

---

## 6. 分阶段实施计划（M0–M5）

> 每阶段 = 一个可验收里程碑。验收 = 自动化测试 + 浏览器人工/无头核对（§8）+ 更新 [HANDOVER.md](./HANDOVER.md)。
> 阶段内文件操作全部发生在新目录或明确的替换点，不触碰旧组件行为。

### M0 · 地基：令牌 + 骨架 + 开关

**目标**：桥接令牌生效；`layouts/SideBar/` 目录与空壳组件可被开关渲染。

任务：
1. 新建 `layouts/SideBar/shared/sidebar-tokens.css`（§5.3 全量内容）
2. 新建 `layouts/SideBar/chat/chatSidebar.module.less`：先落壳体骨架类（`.sidebar`/`.sidebar-main`/`.sb-scroll`/`.sidebar-foot`），
   含滚动区负边距、6px 悬浮滚动条（SPEC §3.4）
3. 新建 `ChatSidebar.tsx` 空壳（接受 `selectedKey`/`hubMode` props）+ `index.ts` 开关 `USE_NEW_CHAT_SIDEBAR`（默认 false）
4. `MainLayout` 接开关（开发期手动切 true）
5. `DockableSidebar` 拖拽阈值改造：min/max 从 `getComputedStyle` 读 `--sb-width-min/max`（SPEC §5「禁止硬编码像素」）

验收：
- [ ] 开关开启渲染空白壳体（顶行/主区/底栏占位），无 console error
- [ ] 暗色模式下壳体底色跟随 `--app-shell-bg` 暗色值；改令牌值样式随之变化
- [ ] 拖拽范围 200–300 由令牌控制
- [ ] 切回旧 Sidebar 后行为不变（回归现测试）

### M1 · 聊天侧栏结构：智能体行 + 新建对话 + 导航 + 底栏 + 折叠 rail

**目标**：除会话列表外的壳体元素全部按规范落地。

> **前置任务（用户 2026-10-16 要求）**：动手前按 §4.1 通读旧侧边栏全部功能与数据流
> （Sidebar.tsx / SidebarSessionList.tsx / 相关 hooks），产出「功能 → 新组件归属」核对清单
> 追加到 [HANDOVER.md](./HANDOVER.md) §3.3，确认无遗漏后再写码。本阶段大部分工作为
> **样式与排版重建**，逻辑以迁移复用为主（改造性质裁决）。

任务：
1. `AgentSelectorRow.tsx`：`.sb-agent` 32px 行（bot 16px 图标 + 名称 + chevron 14px），
   下拉 `.sb-agent-pop` 挂 `aside` 之外、`position` 计算 + 视口钳制（SPEC §3.9/§3.11）；
   数据复用 `useAgentStore`（availableAgents / selectedAgent / setSelectedAgent），
   当前项 `check` 勾；保留 `AgentStatusIndicator` 状态点
2. `.sb-new--primary` 新建对话行：品牌橙底、`message-circle-plus` 16px、白字、32px/8px/10px；
   点击行为复用现 `handleNewChat` 逻辑（chat 页内派发事件 / 跨页导航）
3. `.sb-nav` 导航区：数据复用 `useMenuItems("primary.agentScoped")` + `filterMenuForAgentCapabilities`
   + `filterSidebarMenuItems` + `orderSidebarEntries` + `flattenMenu`（registry 管线原样）；
   行渲染 16px 图标 + label，`aria-current="page"`；收件箱项保留 `NotificationBell` 徽标与
   `handleInboxHover`；保留 `Slot name="sider.top"/"sider.bottom"`
   （工具面板 toolsMode 三态**不迁移**——导航平铺为 sb-nav，见 §7）
4. `.sidebar-foot`：48px 容器（padding `0 8px 8px`）+ `.sb-user` 40px 行（头像 24px + 用户名/副标题 +
   settings 16px）；点击弹 `SidebarSettingsPanel`（复用，浮层挂 aside 外）；账号 Modal、
   hubAdmin 入口、`qwenpaw:auth-changed` 头像重载逻辑全部迁移
5. 折叠 rail：`.is-collapsed` 72px；顶行展开钮 + 智能体/历史/新建三钮（历史用现有
   SidebarSessionList Popover 过渡方案，M2 后换新列表）+ 导航图标列；
   折叠偏好沿用 `sidebarCollapsedPreference` 工具

验收（对照 SPEC §9 相关条目）：
- [ ] 所有行 32px / r8 / pad-x 10px / gap 8px（§9-1~4）
- [ ] 所有行主图标 x 坐标唯一（=18，§9-18）
- [ ] 新建对话是唯一品牌色元素（§9-37）
- [ ] 选中态中性灰 + 字重 500，无品牌色（§9-26）
- [ ] 底栏 48px 贴底、用户行 40px、无顶部分隔线（§9-22/23）
- [ ] 折叠态 72px、文字全隐、图标居中、齿轮菜单在视口内（§9-33）
- [ ] 智能体下拉：当前项打勾、点击外部关闭（mousedown）、aria-expanded 复位
- [ ] 插件槽插件（若有已装插件注册 sider.*）仍渲染

### M2 · 会话列表（列表视图）：分区标题 + 会话行 + 搜索

**目标**：list 视图完整可用，替换现会话列表在展开态的渲染。

任务：
1. `ChatSessionList.tsx` 基础分区：
   - 置顶分区：`.sb-group-head`（`置顶任务(n)`，count 嵌套在 label 内）+ 会话行；无置顶不渲染（§9-11）
   - 会话分区：`.sb-group-head`（`会话(n)`，n=非置顶数）+ 行尾 `ViewToggle`（本任务先渲染钮，M3 接菜单）
   - 行间 2px 由 `.sb-scroll--list` 提供
2. `SessionRow.tsx` 会话行：标题单行省略 + 行尾互斥槽位（SPEC §3.7）：
   - 运行中 → `.sb-spinner`（loader-circle 14px 旋转，常驻，more 永不出现）
   - 置顶非运行 → `pin` 14px 常驻，悬浮让位 `more`
   - 普通 → 仅悬浮/选中显 `more`；`more` 菜单承载：置顶/取消置顶、重命名、归档、删除
     （菜单能力对齐现 `SessionItem` 操作集；「移动到分组」按 D11 移除，「移动到项目」dir 视图提供见 M3；
     数据回调复用 `useSidebarSessionListData`）
   - 选中态：`activeSession` 由路由派生（现 `currentSessionId` 逻辑），点击保持
3. 搜索：保留列表头部搜索框（O2），输入只更新列表区（不整树重渲染丢焦点——SPEC §5）；
   搜索时渲染 `搜索结果(n)` 分区
4. 虚拟滚动迁移：`VariableSizeList` 行高改 32（头 36→分区头按新样式重测）、
   `getRowHeight`/`resetAfterIndex`/`scrollToItem` 适配；空态/loading 文案沿用现有 i18n key
5. 数据管线不变：`useSidebarSessionListData` + `sessionListStore` + `useSessionAttention`

验收：
- [ ] §9-5（列表行距 2px）、§9-7/8/9/10（分区标题结构/padding/统计数嵌套/口径）
- [ ] §9-28（pin↔more 同位互换）、§9-29（loading 常驻且无终止钮）
- [ ] §9-27（选中恒 1 个，移开鼠标/切视图保持）
- [ ] §9-32（列表滚动时底栏/新建/标题 top 不变）
- [ ] 重命名/删除/归档/置顶操作全通（对齐 SidebarSessionList.test.tsx 现有用例语义；「移动到分组」入口按 D11 不再提供）
- [ ] 搜索输入不丢焦点；搜索结果计数正确

### M3 · 项目视图（dir）——**新增功能，含后端改造**（D9-A）

**目标**：dir 视图完整可用（前后端打通）；视图切换下拉打通；DnD 兼容。

> 用户 2026-10-16 裁决：项目视图是**新加功能**，当前项目未实现按工作目录空间划分会话，
> 必须基于源码溯源做前后端对接改造（溯源结论见 §4.4）。

任务（后端部分可与 M1/M2 并行）：
1. **后端**：`list_chats` 响应为每会话追加 `project_dir`（主目录）+ `project_dir_source`
   （解析复用 `resolve_effective_project_dirs`；`load_agent_config` 按 workspace 缓存一次，
   禁止逐会话重复加载，见 §4.4 性能注记）；响应模型追加字段向后兼容；补 pytest
2. **前端 API**：`chat.ts` 列表类型追加目录字段
3. `ViewToggle.tsx`：`sb-view-btn`（list-filter 14px，20px 高）+ `.sb-view-pop` 下拉
   （「列表视图 list」/「项目视图 folder」+ 当前项 check，`menuitemradio`）；
   浮层挂 aside 外、`positionViewPop` 式定位（右缘对齐、向下、越界翻转，SPEC §3.8）；
   状态持久化用新目录专用 key（`list`/`dir` 两值；
   旧三值偏好的读取映射：date→list、source→dir、none→list，D7）
4. **dir 分组渲染**（`ProjectRow.tsx`）：按 `project_dir` 动态分组——组名=D10 规则
   （`project_dir_label ?? basename`；`source != "session"` 归「默认工作区」组）；
   `.sb-dir` 行：folder/folder-open 16px（图标色=标题色）+ 名称 + 行尾互斥槽
   （统计数 pad-r 4px ⇄ 悬浮 `message-circle-plus` 新建钮，绝对定位 right:10px，SPEC §3.7b）；
   点击新建 `stopPropagation`；展开态**无高亮**（§4.2）
5. **项目内新建会话（C2）**：新建钮 → `setPendingProjectDirectory(agentId, 占位sessionId, [{path,label}])`
   → `handleNewChat` → 首条消息创建时 pending 自动迁移绑定（现有链路零改动，§4.4.2-4）
6. 嵌套会话行：`--nested` 修饰（lead 占位缩进，标题 x=42，§9-19）；行距 0（`.sb-scroll--dir`）
7. 折叠：展开状态持久化（新目录专用 key）；flatRows 剔除行实现（O4）
8. DnD：`SessionGroupDndProvider` 保留；`SessionDropZone` 挂到 dir 分区头与嵌套行；
   拖到项目 = `PUT /chats/{id}/project-dirs` 设置 override（C3，复用现有 API）——**不触碰 group_id 语义**

验收：
- [ ] `GET /chats` 返回目录摘要；无 override 会话返回默认目录；后端测试覆盖
- [ ] §9-13/14（悬浮新建钮出现/统计数让位/右缘 10px/不触发展开）
- [ ] §9-19（嵌套会话 x=42）、§9-24（无 chevron）、§9-25（展开态无高亮）
- [ ] §9-30（视图下拉：图标/菜单/勾/浮层在视口/外点关闭）
- [ ] 视图切换后选中会话保持；折叠状态刷新后保持
- [ ] 拖拽会话到项目成功且提示文案正确；拖拽中列表不滚动跳动
- [ ] 百会话列表响应时间无显著劣化（配置缓存生效）

### M4 · 设置侧栏独立重建

**目标**：SettingsCenter 侧栏替换为规范样式新组件，页面主体不动。

任务：
1. `layouts/SideBar/settings/SettingsSidebar.tsx`：结构对齐原型 `renderSettingsSidebar`（shell.js L381-419）——
   「返回应用」32px 行（back 16px 图标）+ `.sb-scroll`（唯一滚动区）+
   分组 `.sb-group-head`（12px/500/secondary，无统计数无钮组）+ `.sb-nav__item` 32px 菜单项
2. 数据/逻辑复用：`SETTINGS_GROUPS` 定义、`availableGroups` 计算（插件扩展组合并）、
   `settingsSearch` 搜索与 `searchResult` 内联结果项、`useSettingsSearchTarget`、
   `SettingsAgentSelector`（agent-configuration 组内）、`openPage` 导航
3. 选中态：中性灰 l2 + 字重 500（替换现 accent 橙 `navSelection` 动效层；
   可保留 motion layoutId 滑块但底色改 `--sb-selected`）
4. `SettingsCenter/index.tsx`：按 `USE_NEW_SETTINGS_SIDEBAR` 开关渲染新侧栏；
   `index.module.less` 的 `.body` 网格列宽 `280px → var(--sb-width)`（移动端断点行为保持）；
   验收稳定后（M5）再删除被替换的旧侧栏样式块（保留内容区样式）
5. 移动端 `mobileNavigation` 行为保持不变

验收：
- [ ] 菜单项 32px/r8/10px/gap8；主图标 x 唯一；分组标题规范样式
- [ ] 搜索过滤、内联结果跳转、高亮定位（`data-search-highlight`）不回归
- [ ] 暗色/用户主题下颜色正确（全部经 `--app-*`）
- [ ] 现有 SettingsCenter 测试（index.test.tsx / NavigationSettings.test.tsx / useSettingsSearchTarget）通过或按新结构适配

### M5 · 回归、无障碍、替换收口

**目标**：全量验收 + 旧组件下线预案 + 文档收尾。

> **P5 验收裁决（2026-10-26，覆盖原 Q-D「本期删除」口径）**：用户改判——**保留旧组件源码，仅做替换操作，不删除文件**。旧 `Sidebar.tsx` / `SidebarSessionList.tsx` / `DockableSidebar.tsx` / `SidebarUsage.tsx` / 旧样式 / 旧测试全部原样保留（无运行时引用），便于随时回切查看原组件能力。下文任务 5「删除」口径以此裁决为准——实际执行为「替换 + 保留」，回切指引见 [HANDOVER.md](./HANDOVER.md) §4.x。P5 收口完整成果见 PLAN-V2 §4 P5 + HANDOVER §3.3 P5 决策块。

任务：
1. 无障碍全检（SPEC §8）：纯图标钮 aria-label、装饰图标 aria-hidden、loading role="status"、
   项目行 role="button"+tabindex+aria-expanded、焦点环 2px 不可移除、`prefers-reduced-motion`
   （spinner 停转、过渡移除）
2. 暗色 + 用户主题（自定义 accent/surface/radius）+ 字号缩放（`--app-font-scale`）三矩阵过一遍
3. 对照 SPEC §9 三十七条逐项核对（浏览器无头脚本可参照 `docs/design/refactor2/verify-sidebar.js` 改写）
4. 回归现有测试面：`Sidebar.render.test.tsx` / `SidebarSessionList.test.tsx` /
   `useSidebarSessionListData.test.ts` / `DockableSidebar.test.tsx` —— 旧组件测试随旧组件保留至下线；
   新组件补齐同语义测试
5. 旧组件下线：确认开关稳定后，删除 `Sidebar.tsx`/`SidebarSessionList.tsx`/`sidebarA.module.less`/
   `sidebarSessionList.module.less`/旧 SessionItem 视图链及对应测试，`MainLayout` 内联新组件；
   `SettingsCenter` 内联新侧栏并删除旧侧栏 JSX 与样式块；移除两个开关
6. 更新 [HANDOVER.md](./HANDOVER.md)：标记各阶段状态、记录实施期新增决策与踩坑

验收：
- [ ] SPEC §9 清单全绿（新侧栏开启态）
- [ ] `console` 测试套件全绿；无 console error/pageerror
- [ ] Tauri 桌面壳与浏览器两种宿主下行为一致（重点：拖拽、折叠、浮层）

---

## 7. 现有功能 → 新结构对照表（不丢功能承诺）

| 现有功能 | 去向 | 阶段 |
|---|---|---|
| AppBrand（品牌+版本+折叠钮） | sidebar-top 行保留（O1） | M1 |
| AgentSelector（compact） | `AgentRow`（sb-agent 行+下拉） | M1 |
| 工具面板 toolsMode 0/1/2 | **移除**（导航平铺为 sb-nav；导航数据管线不变）——这是 D1 结构重建的组成部分 | M1 |
| 新建任务按钮（两处） | `.sb-new--primary` 一处 | M1 |
| 插件槽 sider.top/bottom | 保留原语义位置（O8） | M1 |
| SidebarUsage 用量面板 | **挂起**：新侧栏预留 `sidebar-foot` 上方可选插槽，暂不迁移；后续独立决策（避免本期范围膨胀） | 不排期 |
| 快捷设置 Popover（SidebarSettingsPanel） | 底栏 `.sb-user` 点击弹出（gear-pop 对位） | M1 |
| 账号 Modal / hubAdmin 入口 / 登出 | 随快捷设置面板迁移（原样复用） | M1 |
| 收件箱徽标 + 摇动提醒 | sb-nav 收件箱项保留 NotificationBell | M1 |
| 折叠态智能体/历史 Popover | 折叠 rail 沿用 Popover 过渡；历史面板 M2 后指到新列表 | M1/M2 |
| 会话搜索 | 列表头部搜索框（O2） | M2 |
| date/source/none 三分组 | list/dir 两视图（date→list 映射，D7）；日期分区如后续需要再立项 | M2/M3 |
| **用户自建分组（建组/改名/移动到分组）** | **入口移除（D11，⚠️待用户确认）**：`group_id` 数据与后端不动，cron/subagents 归类不受影响；整体替换后如需恢复再立项 | M2 |
| **cron/subagents 系统会话（D12）** | 平铺入列 + 行内来源标签，不渲染系统分组头 | M2 |
| **项目视图按工作目录分组（C1 新功能）** | D9-A 动态分组：后端列表目录摘要 + 前端分组（§4.4） | M3 |
| **项目行内新建会话（C2 新功能）** | 复用 pending 目录机制，首条消息创建时自动绑定 | M3 |
| **移动会话到项目（C3 新功能）** | `PUT /chats/{id}/project-dirs` 接线（DnD + more 菜单双入口） | M3 |
| 会话行操作（重命名/删除/归档/置顶） | more 菜单承载；「移动到项目」dir 视图提供（C3） | M2/M3 |
| 未读/生成中/频道标签状态 | 运行中→spinner 槽位；未读与频道标签保留在行内（标题行内弱提示，样式对齐规范） | M2 |
| 吸顶分组头 | ~~list 视图无分组头（平铺）；dir 视图不需要吸顶（项目头即分组）——现有 sticky 逻辑随旧视图下线~~（**规划时判断已作废**：2026-11-11 R42 起分区标题固定、2026-11-16 R46–R49 落地「标题回归列表 + 吸顶浮层」，两视图均吸顶；见 HANDOVER §2） | M3 |
| DnD 拖拽移动 | 保留（M3） | M3 |
| 虚拟滚动 | 保留（O3） | M2 |
| 设置侧栏全部能力 | M4 复用清单（§6 M4 任务 2） | M4 |

---

## 8. 测试与验证策略

1. **单元/组件测试**（Vitest + Testing Library，沿用现有设施）：
   - 每阶段为新组件补测试，语义对齐现有用例（`Sidebar.test.tsx`、`SidebarSessionList.test.tsx`、
     `Sidebar.render.test.tsx`、`SidebarSettingsPanel.test.tsx` 为蓝本）
   - 样式断言仿 `index.module.test.ts`（编译后 CSS 断言令牌/关键规则存在）
2. **规范符合性**：SIDEBAR-SPEC §9 清单（37 条）逐项核对；可改造
   `docs/design/refactor2/verify-sidebar.js` 为 v2 无头验证脚本（Playwright，起 http 服务跑断言）
3. **主题矩阵**：light / dark / 自定义主题 / 字号缩放 四态截图比对
4. **回归门禁**：每阶段结束跑全量 console 测试 + `tsc` + lint；旧组件测试在下线前持续保持绿色

---

## 9. 风险与开放问题

| # | 风险/开放项 | 缓解 |
|---|---|---|
| R1 | 虚拟列表行高变更（38→32）引发滚动定位回归 | M2 单独验收 scrollToItem/吸顶替代逻辑；保留旧列表组件可回退 |
| R2 | 折叠态历史 Popover 复用旧列表，双列表并存期间数据双拉 | store 层已共享（sessionListStore），仅多一次挂载渲染；M3 后统一 |
| R3 | 插件通过 `Slot name="sider.*"` 注入的 UI 在新样式下观感不达标 | 插件槽容器只约束占位与内边距，不强制内部样式；验收时抽查已装插件 |
| R4 | `more` 菜单操作集与现 SessionItem 长按/右键等隐性交互差异 | M2 验收用例显式列出操作集对照；缺失项回补 |
| R5 | date 分组模式用户习惯迁移 | D7 已裁决；HANDOVER 记录为「后续可选立项」 |
| R6 | TraeWork 令牌后续调整导致视觉漂移 | D3 桥接层单点改值；M5 后如令牌定稿再做一次对齐 pass |
| R7 | 列表接口批量解析目录的性能放大（逐会话 `load_agent_config` + 磁盘 `is_dir`） | workspace 级配置缓存一次 + `asyncio.to_thread`；M3 验收含百会话响应时间抽查 |
| R8 | 动态目录分组与用户预期偏差（无空项目、无手动排序、默认组可能过大） | D9-B（持久项目实体）作为后续可选立项；M3 验收时收集反馈再定 |
| R9 | ~~D11 功能裁剪争议~~ **已消解**：用户分组入口移除已获用户确认（2026-10-19） | D11 已定稿，M2 可按裁剪后操作集实施；如未来需恢复入口，作为独立小需求追加 |
| Q-开放 | SidebarUsage 是否以新形态回归 | 挂起，待侧栏定稿后单独决策 |
| Q-开放 | 搜索框最终位置（列表头 vs 顶行） | 暂按 O2；若后续做 winbar 再迁移 |
| Q-开放 | D9-B（持久「项目」实体）是否立项 | M3 上线后按用户反馈决策；当前按 D9-A 动态分组实施 |

---

## 10. 实施顺序总览

```
M0 地基(令牌/骨架/开关) → M1 壳体(前置通读→智能体/新建/导航/底栏/折叠)
→ M2 列表视图(分区/会话行/搜索) → M3 项目视图(后端目录摘要∥前端 dir 渲染/DnD)
→ M4 设置侧栏(独立重建) → M5 回归/下线/收口
```

依赖关系：M2/M3/M4 依赖 M0 令牌与骨架；M3 依赖 M2 的行基元，**M3 后端任务仅依赖仓库现状，
可与 M1/M2 并行**；M4 与 M2/M3 无依赖可并行；M5 收尾依赖全部。
每阶段完成即更新 [HANDOVER.md](./HANDOVER.md) 并可独立验收。

> 配套实施契约：`.trae/specs/refactor-sidebars/`（spec.md / tasks.md / checklist.md）。
> 实施时以 tasks.md 勾选推进，checklist.md 全绿后方可执行旧组件下线（Task 14）。
