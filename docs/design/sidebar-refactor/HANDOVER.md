# HANDOVER · 侧边栏重构交接文档

> **用途**：跨会话进度交接。新会话从此文件入手，读完「一页速览」+「新会话启动指引」即可继续实施。
> **规则**：每完成一个阶段（或中途暂停），必须更新本文件 §2 进度表 + §3.3 决策 + §5 变更历史，**并同步 [PLAN-V2.md](./PLAN-V2.md) §4 对应阶段的状态标记**（两处一致即视为交接就绪）。
> **主文档**：[README.md](./README.md)（完整方案：源码地图 / 目标架构 / M0–M5 / 功能对照 / 验收标准）

---

## 1. 一页速览

| 项 | 内容 |
|---|---|
| 目标 | 按 refactor2 原型规范（SIDEBAR-SPEC v1.4）结构级重建聊天侧边栏；代码全部落在 **`console/src/cpd/components/ChatSidebar/`**（vibe-coding-guide v1.1 规约落位，覆盖旧 D4 的 `layouts/SideBar/`），MainLayout 单点接线（已直接替换旧 Sidebar，旧组件保留至 P5 删除） |
| 硬约束 | 数据层复用不重写；颜色必须经 `--app-*`（暗色/主题兼容，零橘色 S1）；图标仅 lucide-react；不做 winbar/Header 改动；MainLayout 仅白名单接线；改造以样式排版为主，实施前先通读现有功能；**改动注释改动人一律写 git 账号名 `ZzNo1`，禁止应用/工具名称（vibe-coding-guide v1.2 §4.2，2026-11-05 用户裁决）**。**侧栏宽度现值（2026-10-29 同步）**：250px 默认 / 230–300px 拖拽调宽 / 48px 折叠 rail（CSS 令牌与 `sidebarTokens.ts` 常量两处一致） |
| 已决策 | D1 结构重建（Q1=A）· D2 设置侧栏独立重建（Q2=B）· D3 令牌桥接层 · D4 `layouts/SideBar/`+语义命名 · D7 list/dir 两视图 · D8 中性灰选中态 · D9 项目视图最终设计（已确认，README §4.4）· D10 组名/默认组规则 · **D11 移除用户分组入口（已确认 2026-10-19）** · D12 系统会话平铺 · 差距分析 A10/B13/C6（README §4.5）· 文档体系保留 spec 三件套 + README/HANDOVER（已确认 2026-10-19） |
| 当前阶段 | **P1–P5 全部完成并经用户验证**。P5 收口（2026-10-26）：SPEC §9 代码可验项逐条核对，cpd 模块内修复焦点环橘色泄露（伞状 `button/[role=button]:focus-visible` 品牌紫规则）/ 项目行图标 `Plus→MessageCirclePlus` / ViewToggle `aria-expanded` / 死代码弹层圆角（`sbSessionMenu`+`sbQuickSettingsPopover`，被 workspace.css `8px!important` 压死）/ `sbAgentPop` 10→8px / 字号令牌化（12/13/11px→缩放令牌）/ reduced-motion 补 spinner 停转与行级过渡；§9-5 dir 视图行距保持 2px 现状（用户裁决）；旧组件处置改判「保留源码仅做替换」（回切指引见 §4）；`sessionApi/index.ts` 4 处存量 lint 清理（四要素留痕）；门禁 `eslint src/cpd`+`tsc`+`prettier(cpd)`+全量 `vitest`（486/486·5066/5066）全绿。**此后进入功能迭代**，最近完成第五十二轮（2026-12-01）：置顶空组保留（目录内会话全置顶仍显示组与「在此新建」入口，详见 §2 R52 / §5） |
| 阻塞 | 无。后端 pytest 可跑（2026-10-26 定位到专用 conda 环境 `QP`：`E:\Users\17109\miniforge3\envs\QP\python.exe -m pytest …`，qwenpaw 为源码可编辑安装）；**改后端代码后需重启后端服务生效** |
| 遗留待办 | 全仓存量 lint 清零（63 文件约 200+ error，HEAD 即有，多为无关测试文件 → **另立任务**，非本重构引入）；SidebarUsage 回归形态待定（挂起；旧组件保留期间随旧侧栏回切恢复）；搜索框最终位置待 winbar 立项后复议（O2）；D9-B（持久项目实体）视 P4 反馈决策；路由首次导航 chunk 加载慢（存量懒加载行为，非侧栏重构引起）→ 后续独立优化；**桌面浏览器 + Electron 壳双宿主行为一致性手动验证**（npm run dev）；**工作目录预分组（2026-10-28 记录，单独立项）**：项目内新建会话在首条消息发送前不归属项目组（本地会话无 projectDir，dir 视图暂归「默认工作区」，落库后才换组）——用户裁决「先记录，后续单独立任务实现整体环节，不在侧边栏相关中调整」；方向 A=dirGroups 读 pending 预分组（纯 cpd）/ B=createSession 注入字段（动存量 sessionApi）；**会话行「错误态 / 待确认态」待手动验证（2026-10-29 记录；R45 拆分、R49 状态机收口）**：后端 `last_turn_outcome` 链路已实现（pytest 同步 5/5），需重启后端后实测：回复报错 → 红 `CircleX`、中断/取消 → 深灰 `CircleSlash`、完成未查看 → 绿 `CircleCheck`（三者互斥、与 more 共存）；审批 → 琥珀 `CircleAlert`（独占 more，且优先于历史终态）；运行中 → 仅 Loader；**存量测试 mock 欠账**：`MainLayout.accessibility.test.tsx` / `plugins/pawapp-sdk/sessionRouting.test.ts` / `layouts/index.module.test.ts` 缺 `useMenuItems` mock 导出（另立任务）；**QP 环境缺 `pytest-asyncio`**（pyproject 已声明），async 用例既存报错，全量验证前需安装；**分区折叠交互已于 2026-11-03 手动验证通过**（收起展开 / 点文字与箭头 / 刷新恢复 / 折叠态视图切换均正常）；验证中提出的「切视图统一展开」「分组行悬浮底色」已在 R28 修正 |
| 代码进度 | P1–P5 全部交付：`cpd/components/ChatSidebar/`（含 P5 修复）+ hooks + constants，MainLayout 接线 + locales + 后端 ChatSummary；迭代期新增 `SectionHeader.tsx`（分区折叠，2026-11-02）；旧组件源码与旧测试全部保留（无运行时引用），**回切步骤见 §4.x「旧组件保留与回切指引」** |

## 2. 阶段进度表

| 阶段 | 内容 | 状态 | 完成日期 | 备注 |
|---|---|---|---|---|
| P1（=M0） | 地基：桥接 token + 壳体骨架 + MainLayout 接线 + 拖拽调宽（自实现 resizer，纯桌面） | ✅ 完成 | 2026-10-24 | 交付 `cpd/components/ChatSidebar/{index.tsx,index.module.less,index.test.tsx}` + `cpd/hooks/useSidebarWidthPreference.ts` + `cpd/constants/sidebarTokens.ts`；接线 MainLayout + zh/en 文案（`cpd.sidebar.resizeLabel`）；门禁：eslint ✓、tsc ✓、新测试 5/5 ✓、全量 484/485 文件通过（唯一 Market worker 超时偶发，单独重跑通过）；待用户 `npm run dev` 手动验证 |
| P2（=M1） | 壳体：智能体行 / 新建对话 / 导航 / 底栏 / 折叠 rail + 全新折叠动画（S3） | ✅ 完成 | 2026-10-25 | 交付 AgentSelectorRow（自建下拉浮层，document mousedown 关闭）/ SidebarNav（registry 管线复用 + 收件箱徽标 + 折叠态 Tooltip）/ SidebarFoot（用户行 + SidebarSettingsPanel Popover + 账号弹窗）/ AccountModal（旧表单与提交逻辑原样迁移）/ useSidebarAuth（身份态迁移）；折叠动画纯 CSS（width 200ms + 文字 flex 归零渐隐，60fps 待用户实录确认）；管理员入口置于滚动区下；测试 5 用例（结构/智能体切换/新建派发/折叠持久化/调宽）；`index.module.test.ts` 挂载点断言同步更新（留痕）；门禁：eslint ✓ / tsc ✓ / prettier ✓ / 专项 16/16 ✓ / 全量 483 文件·5050 用例全通过（3 个 forks worker 启动超时为并发资源偶发，单独重跑 21/21 通过）；待用户 `npm run dev` 手动验证（智能体切换/新建/导航/底栏设置/折叠动画流畅度/暗色主题） |
| P3（=M2） | 列表视图：分区标题 / 会话行 / 搜索 / 虚拟列表 32px | ✅ 完成 | 2026-10-25 | 交付 `ChatSessionList.tsx`（置顶任务(n)/会话(n=非置顶)/搜索结果(n) 三口径分区、列表头搜索、VariableSizeList 行高 34/36、scrollToItem 定位、空态/加载态）+ `SessionRow.tsx`（32px 行基元、行尾 pin/loading/more 互斥槽位、重命名行内编辑、antd Dropdown 四操作菜单，D11 无移动分组入口）；index.tsx 接线会话点击导航（realId 解析）；i18n 新增 3 个分区 key；折叠态隐藏列表；测试 7 用例 + 壳体 5 用例全绿；门禁：eslint ✓ / tsc ✓ / prettier ✓ / 全量 486 文件·5076 用例全通过（1 个 forks worker 启动超时为并发资源偶发，单独重跑 2/2 通过）。**修复轮（2026-10-25 用户验证反馈）**：①「历史会话不可见」根因定位——数据链路经集成测试证明正常（store 空→拉取→渲染），真正缺陷是列表在高度测量失败（`listHeight === 0`）时**完全不渲染且无兜底提示**；修复：高度兜底 320px + 虚拟行改 memo 组件 + itemData（消除每帧重挂行）；新增 `ChatSessionList.store.test.tsx` 集成测试（真实 store/hook，仅 mock 后端）护航升级兼容；②「无会话看不到视图切换」修复：分区标题行**恒常驻**（空态改为分区内列表行），为 P4 ViewToggle 提供常驻承载位 |
| P4（=M3） | 项目视图（**新功能**）：后端 list_chats 目录字段（B1）+ dir 渲染 / 视图切换 / DnD | ✅ 完成 | 2026-10-26 | **C1（2026-10-25）**：后端 `ChatSummary` 3 字段（`models.py` + `api.py`，to_thread 批量、agent 配置每请求一次）；前端类型链透传；`ViewToggle`（list-filter + 紧凑菜单 + 品牌紫 check）；`useSidebarViewPreference`（新键 + 旧键显式映射）；dir 分组渲染（D10：label ?? basename / 非 override 归默认工作区、组序按最新会话、项目行折叠、嵌套缩进 24px）；list/dir 双视图 + 空态常驻分区头。**C2/C3（2026-10-26）**：ProjectRow 悬浮新建钮（§3.7b 同位互斥/右缘 10px/stopPropagation）+ `setPendingProjectDirectory(agentId,"new",…)` 链路（首条消息 onSessionCreated 自动迁移，零改动）；SessionRow「移动到项目」子菜单 + SessionGroupDnd 复用（Provider 包虚拟列表、项目行/会话行落区）→ `PUT /chats/{id}/project-dirs` / 移回默认 DELETE override → refreshSessions 换组 + 提示；项目展开持久化（`cpd.sidebar.projectCollapsed`）；测试 18/18（含 C2 pending 断言、C3 PUT/DELETE 断言、折叠持久化重挂载断言）；DnD 拖拽交互需 `npm run dev` 手动验证（jsdom 无真实指针序列，自动化测试不覆盖）。**验证回归修复（2026-10-26）**：`GET /chats` 500（`ChatSummary(**model_dump(), status=…)` 重复传参）→ `model_dump(exclude={"status"})` 修复 + HTTP 级回归用例；pytest 4/4（conda `QP` 环境） |
| P5（=M5） | 回归 / 无障碍 / SPEC §9 三十七条验收 / 旧组件处置 / 收口 | ✅ 完成 | 2026-10-26 | §9 代码可验项逐条核对；cpd 模块修复 7 项（焦点环橘色泄露伞状规则 / 项目行图标 MessageCirclePlus / ViewToggle aria-expanded / 死代码弹层圆角 / sbAgentPop 10→8 / 字号令牌化 / reduced-motion 补全）；登记已验收偏离 1 项（§9-5 dir 视图行距保持 2px）；旧组件处置改判「保留源码仅做替换」——旧文件全部保留无运行时引用，回切指引见 §4；存量 lint `sessionApi/index.ts` 4 处清理（四要素留痕）；门禁 `eslint src/cpd` 0 error / `tsc -b` 通过 / `prettier(cpd)` 全绿 / 全量 vitest 486/486·5066/5066 通过（2 个 forks worker 启动超时为并发资源偶发，单独重跑 18/18 通过）；桌面浏览器+Electron 壳双宿主一致性列入用户手动验证清单；**第五轮验证反馈（2 项）**：导航图标统一 16px（NotificationBell 19px svg 逃逸 `> svg` 规则，改后代选择器）/ 会话行 more 改仅悬浮显示（与选中态解耦，focus 路径保留键盘可达）；**第六轮（2026-10-27）**：全局 `--app-accent` 换品牌紫 `#4b3fe3`（4 个默认定义点同步：tokens 亮暗 / App.tsx colorPrimary 兜底 / QwenPaw 预设 / Chat 默认主题）+ NotificationBell 徽标文字改白；项目视图会话行缩进级联 bug 修复（`.sbSessionNested` 单类被基础 `padding` 简写覆盖 → 双类复合选择器，标题 x=42 恢复）；**第七轮（交互优化）**：会话行默认文字撑满、悬浮时 more 淡入 + 标题宽度平滑收缩让位（display→opacity/visibility + 槽位 width 过渡，双视图共用；pin/spinner 常驻行槽位不变）；**第八轮**：让位节奏 120→200ms（`--sb-dur-normal`+`--sb-ease` 呼吸感）/ 标题右端 16px mask 渐隐 / 置顶行 pin→more 交叉淡入零位移（pin opacity + more 绝对定位）；**第九轮**：过长标题悬浮无缝循环滚动（自研 `useTitleMarquee`：Range 量宽 + 恒速 40px/s + `translateX(-50%)` 双副本循环，仅悬浮文字触发，reduced-motion 停用）；**第十轮**：顶部品牌区移除（折叠开关下移底栏）/ 底栏重排（头像+用户名按钮 → 最右 panel-left 收起钮；折叠态仅展开钮）/ 会话行悬浮信息卡（标题·发起渠道·日期·完整工作目录，antd Popover hover+focus）；**第十一轮**：信息卡紧贴行 + 悬停 0.8s + 图标统一（Calendar/Folder/渠道 18px 光学等大）/ 底栏收起钮 40px、用户名单行、折叠 rail 48px + 展开钮 32px / 项目展开收起进出场动画 / 视图与 more 下拉加宽（并修复 `qwenpaw-*` 前缀缺失根因） |
| R27（功能迭代） | 会话分区折叠 + 版本号右留白 | ✅ 完成 | 2026-11-02 | 新增 `SectionHeader`（标题 + 统计数 + 箭头，箭头在**标题文字之后**；标题区整体为按钮，点文字/箭头均可切换）；置顶任务 / 会话 / 工作目录三区可折叠，**仅内存态**（刷新恢复全部展开），折叠只隐藏分区内行、标题/统计数与视图切换钮保留；`flatRows` 层过滤、数据层零改动；未来「协作项目」分区新增 `SidebarSectionKey` 即复用；`.sbBrandVersion` 增加 `padding-right: 6px`；补齐壳体测试 `refreshSessions` mock（消除空态 250ms 定时器未捕获异常）。门禁：专项 6 文件 34 通过 + cpd 全量 16 文件 98 通过 · eslint 0 · tsc ✓ · prettier ✓；待用户手动验证折叠交互 |
| R28（功能迭代） | 折叠切视图展开 + 分组行悬浮底色 | ✅ 完成 | 2026-11-03 | ①`viewMode` 变化时清空 `collapsedSections`（`useRef` 跳过首次挂载）→ 列表/目录视图互切后三区统一展开；②`.sbGroupHead` 增加 `--sb-fill-hover` 悬浮底色 + 8px 圆角，与会话行 / 项目标题行一致（行高 32 = padding 4+26+2）。测试新增「切换视图后三区统一展开」。门禁：cpd 16 文件 99 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| R29（功能迭代） | 分区行内边距 + 知识库/项目入口 | ✅ 完成 | 2026-11-03 | ①`--sb-group-head-pad` 4/4/2/10 → **3/4/3/10**（上下对称，总高仍 32）；②新增 `core.knowledge-base`（知识库, order 15）/ `core.projects`（项目, order 16）菜单项与 `/knowledge-base`、`/projects` 路由，排在「技能」之后；页面为占位（`cpd/components/PlaceholderPage`，标题+建设中+插件提示），后续插件接管只换页面模块；侧栏白名单扩为四项。门禁：cpd 17 文件 100 通过 · registry 测试通过 · eslint 0 error · tsc ✓ · prettier ✓ |
| R30（验证反馈优化） | 目录名滚动统一 + 滚动条贴右缘 + 默认组新建 + 性能优化 | ✅ 完成 | 2026-11-05 | ①**项目行标题与会话行统一循环滚动**（`ProjectRow` 改 marquee 三层结构：视口/轨道/双副本，复用 `useTitleMarquee`；悬浮/键盘聚焦整行触发；项目行让位是 opacity 交叉无布局过渡，滚动不加错峰延迟；reduced-motion 停用 + `title` 兜底保留）。②**会话列表滚动条贴右缘 + 常驻留白**（第一版右 padding 归零后按用户二次修正的排版交互落地）：`.sbScroll` 右 padding 归零让滚动容器贴 aside 右缘，`.sbVirtualList` 以 `scrollbar-gutter: stable` + `padding-right: calc(8px - 6px)` 常驻 **8px 右侧留白**——无滚动条时即 8px 间距，滚动条（6px）在该留白内贴右缘滑出，**滚动条出现/消失零布局位移**；行背景恒止于右缘内 8px（与导航行同缘）；**用户已确认取舍**：与右缘拖宽热区 `.sbResizer`（6px，z-20）完全重叠 → 滚动条为纯指示器不可拖拽，滚轮不受影响）。③**默认工作目录组补齐悬浮新建钮**（`handleNewInProject(path\|null)`：null = 清除 pending + 广播，新会话回落 agent 默认 → workspace 兜底，与菜单「新建任务」同语义；Chat 页 WorkingDirectoryPicker 监听广播重读显示「默认工作目录」，**picker 零改动**（与该任务「不指定工作目录」同链路）；统计数让位规则加 `:has(.sbProjectNew)` 守卫；C2 测试改写为双钮断言）。④**性能三连击**（用户反馈大数据量悬浮滚动/折叠展开卡顿）：会话 3s 轮询引用稳定化（新 util `cpd/utils/sessionListSignature.ts` 内容指纹，数据未变沿用旧引用 → 下游 memo 链全稳定，消灭周期性全列表重渲染）+ 壳体 6s 轮询 `pendingApprovals` setState 内容守卫 + marquee 溢出判定双阈值迟滞（进入 +1px / 退出余量 4px，防宽度过渡期副本反复挂卸）+ 会话行滚动启动延迟 200ms（与行尾让位 width 过渡错峰）+ `overscanCount` 10→6。门禁：cpd 19 文件 129 通过 · eslint 0 · tsc ✓ · prettier ✓；**待用户手动验证**（见下方清单） |
| R31（通知样式） | 底栏通知钮补通知红点 | ✅ 完成 | 2026-11-05 | 用户反馈：未读/待审批时仅 `Bell→BellDot` 图标替换，肉眼感知不到有消息。修复：通知钮右上角叠加 **8px 语义错误色圆点**（`--app-error`，双主题令牌自适应）+ **2px 侧栏底色描边环**（`--sb-bg`，悬浮背景上不粘连）；按钮补 `position: relative`；红点 `aria-hidden` + `pointer-events: none`（装饰元素，交互语义仍由 aria-label 承担）；**静态表达**——沿用 2026-10-28「移除摇动动效、静态表达状态」裁决，不恢复动画。覆盖三态：无未读无红点 / 有未读或待审批有红点 / 仅待审批（未读 0）有红点。门禁：cpd 19 文件 130 通过 · eslint 0 · tsc ✓ · prettier ✓。已知边界：折叠态 rail 隐藏快捷动作组，红点不可见（既有裁决，未改） |
| R32（顶栏/侧栏排版重构） | 品牌区上移顶栏 + 收起/搜索入口内迁 + 图标替换 | ✅ 完成 | 2026-11-05 | ①**品牌区移植顶栏**：`CPD_Logo.jpg` / `ClawPartner.jpg` 派生透明 PNG（去白底 + 反白混合 + 裁边，原 JPG 保留），TopBar 左区 = Logo 24px + 系统名称 18px + 版本号（11px/500/三级色，间距 8+2px），总高 32px；新增 `cpd/hooks/useAppVersion`（模块级缓存单飞，TopBar 与设置面板共用）；侧栏 `.sbBrand` 区块与旧资产 `brand-logo.png` 删除。②**收起/搜索入口内迁**：收起钮入底栏动作组（顺序 **通知→设置→收起**，`PanelLeftClose/Open`），折叠态仅保留展开钮、竖排于头像上方（foot 高度自适应，唯一展开入口）；搜索钮入视图分区标题行、位于视图切换钮前方，槽位常驻 + 悬浮/聚焦显形（零布局位移），点击仍开居中搜索浮层（`SessionSearch` 迁至 `cpd/components/SessionSearch/`）；TopBar 移除 `actionsDisabled`（设置页禁用逻辑随入口删除，MainLayout 接线清理已留痕），品牌信息全页面常驻。③**图标替换**：定时任务 `alarm-clock-check` / 技能 `sparkles` / 知识库 `book-open-text` / 项目 `users`，在 `SidebarNav` 消费端覆盖（registry 不动）。④**对齐修正**：视图切换钮 / 会话行 more / 项目行新建钮图标中心线统一距右缘 **20px**（group-head 右 padding 7、session actions margin-right 3、project new right 10）。门禁：cpd 19 文件 135 通过 · eslint 0 · tsc ✓ · prettier ✓；**待用户手动验证**（见 §4 R32 清单） |
| R33（验证微调） | 品牌尺寸/基线 + 统计数对齐 + 收起图标回退 + 搜索浮层定位 | ✅ 完成 | 2026-11-05 | 用户验收反馈四项：①TopBar 品牌：`tbLogo` 24→**28px**、`tbName` 18→**22px**、左内边距展开 **13px** / 折叠 **11px**（TopBar 重新监听折叠事件切 `.isSidebarCollapsed`，仅用于该对齐）、版本号字号 11→**12px** 且与名称字标**基线对齐**（名称+版本包 `align-items: baseline` 容器）；②目录视图项目行统计数 `.sbProjectCount` 右 padding 4→7px，数字视觉中心对齐 20px 图标中心线；③收起钮图标回退为**固定 `PanelLeft`**（用户指出不应自作主张切换 PanelLeftClose/Open，已回退，仅 aria-label 随态切换）；④搜索浮层贴顶根因修复——`top` 原依赖 `var(--tb-h)`（仅 `.topBar` 作用域），迁入侧栏后变量缺失回退贴顶；改显式 `--ss-top: 72px`。**导航图标未生效为 dev server 模块缓存所致**：代码与测试均验证 `NAV_ICON_OVERRIDES` 生效（`.lucide-alarm-clock-check` 等断言通过），需重启 `npm run dev` 刷新 Vite 模块图。门禁：cpd 20 文件 147 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| R34（品牌微调 + 一键展开） | 名称 20px 中线对齐 + 全部项目展开/收起 | ✅ 完成 | 2026-11-05 | ①TopBar：`tbName` 22→**20px**，名称+版本容器**高度锁定 20px** 使其与 Logo（28px）中线严格重合（此前偏高），版本号基线与字标底缘保持同线；②**新增 dir 视图「一键展开/收起全部项目」**：悬浮「工作目录」标题行时在搜索钮前方渲染双态按钮——全展开 → `Minimize2` 收起全部 / 存在折叠 → `Maximize2` 展开全部；点击直接提交折叠集合并持久化（`cpd.sidebar.projectCollapsed`），不做逐组动画；与搜索钮共用槽位常驻 + 悬浮显形规则；i18n 新增 `expandAllProjects` / `collapseAllProjects`（zh/en）。门禁：cpd 19 文件 138 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| R35（设置中心补入口） | 四个运营页入设置中心 + 隐藏语音转写 + 侧栏配置模块下线 | ✅ 完成 | 2026-11-07 | ①聊天侧栏维持白名单硬编码（用户裁决），`core.inbox` 只走底栏通知钮；②四个无入口页面按作用域补入设置中心侧栏：**智能体配置组** ← `core.files` / `core.agent-stats` / `core.checkpoints`（均随 `selectedAgent` 切换：Files 传 `agentId`、AgentStats 展示当前智能体、Checkpoints 监听 selectedAgent 重载），**全局设置组** ← `core.sessions`（`chatApi.listChats()` 全局 `/chats`、带 user/channel 筛选）；页定义用 `routeId` 复用独立路由组件、嵌在设置壳内渲染（点击不切侧栏）；③新增隐藏机制 `HIDDEN_SETTINGS_IDS`（按页面 key / 菜单路由 id，核心页 + 扩展页双过滤，直达 `/settings/<key>` 回落 general），当前隐藏 `core.voice-transcription`；④通用设置页「侧边栏」配置模块（NavigationSettings）import 与整节注释下线（新侧栏白名单下配置不生效），依赖它的 3 个集成测试随模块 skip。门禁：SettingsCenter + cpd 28 文件 187 通过 / 3 skip · eslint 0 · tsc ✓ · prettier ✓ |
| R36（菜单调整二期） | 文件→工作区入聊天侧栏 + 模型接口开关 + 扩展页 Skills 优先 + 扩展配置组隐藏 | ✅ 完成 | 2026-11-09 | ①`core.files` 迁回聊天侧栏白名单（技能之后），显示名「工作区」（`NAV_LABEL_OVERRIDES` → `cpd.sidebar.workspace`）、图标 `layout-grid`；设置中心移除该页与 `descriptions.files` 文案；②模型菜单接口开关：新增 `api/modules/featureFlags.ts`（`GET /models/ui-enable`）+ `useModelsMenuEnabled`（失败/缺字段默认展示），SettingsCenter 按 `page.key === "models"` 过滤；③扩展页默认 Skills（`tab ?? "skills"`）+ `MarketplaceHeader.showSectionSwitch=false` 隐藏分段切换器（AppCenter 保留）；④`SHOW_EXTENSION_SETTINGS_GROUP=false` 隐藏扩展配置组（直链可开）。门禁：cpd 20 文件 144 通过 · SettingsCenter/Market 12 文件 60 通过 5 skip · eslint 0 · tsc ✓ · prettier ✓ |
| R37（桌面壳桥接） | TopBar 窗口三键对接 Electron | ✅ 完成 | 2026-11-09 | ①新增 `cpd/utils/desktopWindowControls.ts`：复用既有 `QwenPawDesktopBridge` 契约（`window.CMBPalBridge ?? window.qwenpawDesktop`），调用可选的 `minimizeWindow` / `toggleMaximizeWindow` / `closeWindow`；无桥（Web/Tauri）或桥方法抛错时降级 console 占位（先 `console.warn` 再回落，不冒泡到 UI）；②`cpd/types/workingDirectory.ts` 扩展桥契约（三方法可选，与原生选目录同一桥，preload 只需一处暴露）；③TopBar 三键改为调用适配层。Electron 侧：preload `contextBridge.exposeInMainWorld("qwenpawDesktop", {...})` + 主进程 `window:minimize` / `window:toggle-maximize` / `window:close` 三个 IPC。门禁：cpd 21 文件 148 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| R38（顶栏拖拽） | 顶栏原生拖拽区（Electron） | ✅ 完成 | 2026-11-09 | `.topBar` 增加 `-webkit-app-region: drag`（整条顶栏可拖动，含品牌区与空白区），`.tbWindowControls` 与 `.tbCtrlBtn` 设 `no-drag` 保证最小化/最大化/关闭可点；双击拖拽区由 Electron 原生切换最大化，**无需 IPC**；浏览器 / Tauri 忽略该属性、零副作用。Electron 壳前提：`frame: false`（或 `titleBarStyle: "hidden"`）。门禁：cpd 21 文件 148 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| R39（webview 拖拽） | webview 场景改为 IPC 手动拖拽 | ✅ 完成 | 2026-11-10 | 用户环境为 `<webview>` 引入页面——CSS `app-region` 只在宿主主 frame 生效，guest 内拖不动窗口。实现：桥新增可选 `startWindowDrag` / `endWindowDrag`；存在该能力时 TopBar 在 `mousedown`（左键、非 `[data-no-drag]` 区）上报 `screenX/screenY`，`mouseup` / `blur` 结束，并把顶栏切为 `no-drag`（`data-manual-drag`）避免 guest 吞鼠标事件；双击改由渲染层调 `toggleMaximizeWindow`；无该能力时保持原生 CSS 拖拽（直接 loadURL 的壳零开销）。壳侧：主进程 16ms 轮询 `screen.getCursorScreenPoint()` + `win.setPosition`，Windows 用 `hookWindowMessage(WM_LBUTTONUP)` 兜底结束。门禁：cpd 21 文件 150 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| R40（视图默认 + 纵向节奏） | 默认目录视图 + 新建任务间距统一 | ✅ 完成 | 2026-11-11 | ①`useSidebarViewPreference` 兜底值 list → **dir**（未配置 / 本地无存储时默认目录视图），旧键显式 `date` / `none` 仍尊重为列表视图、`source` 映射 dir；②纵向节奏：`.sbTopRow` `margin-top: 4px / margin-bottom: 0`，`.sbNew` `margin: 4px 0 8px` → **2px 0**，与导航项 gap 2px 统一（flex 列外边距不折叠）；③测试：新增 hook 4 例，ChatSessionList 两个文件显式固定 list 基线。门禁：cpd 22 文件 154 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| R41（通知钮状态） | 固定 Bell 图标 + 已读即时联动 | ✅ 完成 | 2026-11-11 | ①图标不再 Bell/BellDot 切换（红点已足够表达，用户裁决）；②红点更新滞后根因：未读状态仅靠 6s 轮询，收件箱已读后无事件通知；实现 `qwenpaw:inbox-read` 事件（`pages/Inbox/hooks/useInboxData` 在单条已读 / 全部已读 / 删除后派发，`detail.all` 表示全部），ChatSidebar 监听后立即重拉，全部已读先本地清零再校正；③未读拉取增加并发守卫 + 排队补拉（避免事件触发时撞上在途轮询被丢弃）。门禁：cpd + Inbox 31 文件 309 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| R42（分区标题吸附） | 标题固定 + 区块间距 | ✅ 完成 | 2026-11-11 | ①分区标题行（置顶 / 会话 / 工作目录 / 搜索结果）从虚拟列表移出，固定渲染在 `.sbSectionHead`，滚动只作用于数据区（`allRows` → `headerRows` + `flatRows`，`scrollToItem` 索引同步）；②标题区与导航区间距 8px，形成区块划分；③清理仅标题使用的 `SessionRowData` 字段与 `GROUP_HEADER_HEIGHT` 常量；④同日补 `.sbSectionHead` 右间距 8px——`.sbScroll` 的 `margin: 0 -8px` 使标题右缘直达侧栏边缘（贴住吸附边界），补 8px 后与 `.sbVirtualList` 的 8px 滚动条留白同缘。门禁：cpd 22 文件 155 通过 · Inbox 9 文件 154 通过 · eslint 0 · tsc ✓ · prettier ✓。**⚠️ 本方案已被 R46 取代**（固定区导致置顶数据割裂）：标题回归列表，吸顶改浮层，见 §2 R46 |
| R43（标题行内边距） | 分区标题行 padding 收为 3px 10px | ✅ 完成 | 2026-11-11 | 用户裁决 `.sbGroupHead` 内边距改为 `3px 10px`：右内边距 7→10px 与左缘对齐，上下仍 3px（3+26+3 = 行高 32 不变）；内容左右边缘自此与行基元 `--sb-item-pad-x: 10px` 完全齐平。**副作用留档**：视图切换 / 搜索 / 一键收展钮的图标中心距标题行右缘由 21px 变 24px，不再落在 §3.3「行尾动作图标对齐基线 20px」上（该基线此前已因 `.sbSectionHead` margin-right 8px 偏移）。门禁：cpd 22 文件 155 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| R44（红点双向联动） | 新未读即时点亮 + 回焦校正 | ✅ 完成 | 2026-11-12 | 用户质疑「已读能灭、新未读能不能亮」，核查后确认「亮」原本只有 6s 轮询一条路，且后台标签会被节流到分钟级。①收件箱页 `useInboxData` 在轮询到未读数**增长**时派发 `qwenpaw:inbox-unread`（首轮只建基线、持平/下降不派发），ChatSidebar 监听后立即重拉——页面看到新消息的同时红点亮起；②ChatSidebar 增加 `window.focus` 与 `visibilitychange`（转 visible）即时校正，抵消后台节流；③新增 4 例测试（侧栏事件点亮 / 回焦点亮、hook 增长派发 / 持平不派发）。门禁：cpd + Inbox 31 文件 313 通过 · eslint 0 · tsc ✓ · prettier ✓ |
| R45（会话行状态拆分降级） | failed/canceled 拆分独立状态并降级共存 | ✅ 完成 | 2026-11-13 | 用户裁决两项：①`last_turn_outcome` 的 failed 与 canceled 原共用一个 `error` 布尔（红圈叉同图标同色），拆为两个独立 prop——failed 保持 `CircleX` 语义错误色，canceled 新增 `CircleSlash` 圈斜杠 + 深灰 `--sb-text-secondary`（i18n 新增 `cpd.sidebar.sessionCanceled`，zh/en）；②两种状态**降级出互斥槽位**：渲染位置移到标题后（与 unseen 完成态同位），悬浮时 more 按钮照常可达——行尾独占（more 不渲染、菜单不可达）仅剩**待审批/待确认**与**运行中**两种。数据链路零改动（后端字段本就区分三值，塌缩只发生在消费点）；`hasStatus` 挂载条件收窄为 `pendingKind`；数据签名 util 已覆盖 `lastTurnOutcome` 无需动。新增测试：failed/canceled 各自图标 + more 共存可达断言、待审批行 more 不可达回归断言。门禁：ChatSidebar 专项 6 文件 49 通过 · eslint 0 · tsc ✓ · prettier ✓；**待用户手动验证**（重启后端实测报错/中断点亮） |
| R46（标题吸附重构） | 标题回归列表 + 吸顶浮层（修复置顶数据割裂） | ✅ 完成 | 2026-11-13 | 用户反馈 R42 固定区方案导致「置顶任务标题与置顶数据被视图标题隔开」（数据割裂），裁决参 WorkBuddy：①**标题行回归虚拟列表**——删除 `headerRows`/`flatRows` 拆分与 `.sbSectionHead` 固定区，顺序恢复「置顶标题 → 置顶数据 → 视图标题 → 视图数据」；②**吸顶浮层**（react-window 行绝对定位，CSS sticky 不可用）：`onScroll` 偏移 + 行高前缀和（header 32 / session·project 34 / empty 60）二分定位当前分区，真实标题滚出顶部后 `.sbStickyHead` 浮层接管，下一个标题进入 32px 窗口时向上压走（push），被覆盖的真实标题行 `aria-hidden`；③吸顶状态仅在「索引变化 / 压顶位移变化」时 setState，分区内正常滚动零重渲染；④新增 `cpd/utils/sidebarStickyHeader.ts` 纯函数 + 6 例单测；⑤行高常量 `HEADER_ROW_HEIGHT` 恢复（与 CSS 3+26+3=32 双同步），顶部 8px 间距改由 `.sbListBody` margin-top 承担。门禁：ChatSidebar + utils 11 文件 90 通过（ChatSessionList 24/24）· eslint 0 · tsc ✓ · prettier ✓；**待用户手动验证**（吸顶/压顶/分组顺序） |
| R47（吸顶底色 + 标题内边距） | 浮层 z-index 修正 + 标题行 padding 回调 | ✅ 完成 | 2026-11-13 | 用户反馈两项：①**吸顶条底色与菜单底色有色差**——根因：`.sbStickyHead` 的 `z-index: 2` 与 MainLayout 的 `.ambientLight`（品牌色环境光覆盖层，`inset:0`、`z-index: 2`、DOM 在侧栏之前）同级且在后，浮层叠到环境光之上，背景成了**未经染色的裸 `--sb-bg`**，而周围侧栏被环境光染成淡紫（截图实测：吸顶条 `#f5f5f5` vs 列表区 `#f1f1f5`）。修复：`z-index: 2 → 1`，让环境光继续覆盖浮层，吸附条与菜单底色恒一致（1 仍高于列表行 z-auto，遮罩能力不变）；②`--sb-group-head-pad` 回调 **`3px 7px 3px 10px`**（右 10→7px，行高 3+26+3=32 不变），动作钮图标中心线向 R32 对齐基线回拢。纯样式改动（`index.module.less` 两处）。门禁：prettier ✓ · ChatSidebar 专项回归通过；**待用户手动验证**（滚动时吸附条与列表底色一致、标题行右侧留白 7px） |
| R48（终态标识互斥修复） | 运行中抑制终态图标 + 三选一 | ✅ 完成 | 2026-11-16 | 用户验证反馈：取消的会话重新发消息进入运行中后，取消图标仍与 Loader 同屏——根因 R45 把 failed/canceled 移出行尾互斥槽位后，两者脱离 `generating` 分支约束；且 failed/canceled/unseen 三图标可叠加。修复：新增 `resolveTerminalStatus(generating, failed, canceled, unseen)` 纯函数收敛为单一派生值——**运行中一律 null**（行尾只有 Loader、more 不可达）；非运行中按 **failed > canceled > completed** 只展示一种，与 more 共存；三处独立图标渲染合并为一个 `terminalStatus` 三选一渲染块（嵌套三元按可读性规约抽为 guard-clause 函数）。新增 2 例回归测试：运行中取消图标被抑制、failed/canceled 存在时不叠加「完成待查看」。门禁：ChatSessionList 26/26 · eslint 0 · tsc ✓ · prettier ✓；**待用户手动验证**（取消会话重新发消息，运行期间只剩 spinner） |
| R49（状态流转全链路审计） | 七态单一状态机收口 | ✅ 完成 | 2026-11-16 | 用户要求整体梳理状态流转、杜绝简单互斥缺口。**审计结论**：状态源 6 路（`generating`=generating‖status=running，带 idle carry-over 清理 issue #4903；`last_turn_outcome` 透传；`unseen` attention 对比 `lastFinishedAt`；`pendingBySession` 按 root 上浮；`archived` 列表层过滤；`editing` 行内覆盖），缺口在渲染层**三处条件链各自演化**（槽位三元链 / 槽外终态条件 / hasStatus 类）——R45、R48 两次回归同源。**改法**：`resolveTerminalStatus` 升级为 **`resolveRowStatus` 七态单一状态机**——`approval > confirm > running > failed > canceled > completed > normal`；槽位渲染、槽外终态标识、`hasStatus` 类全部由 `rowStatus` 派生，禁止新增独立条件链；**待审批/待确认与终态并存时警示优先**（修复 R48 遗留边界：此前 pending+failed 会双图标）。新增 7 行全状态矩阵测试（待审批+失败、待确认+运行+取消、运行+失败、失败+未查看、取消+未查看、完成+未查看、正常+置顶），锁死「一行至多一个状态图标 + 独占态无 more」。门禁：ChatSessionList 27/27 · eslint 0 · tsc ✓ · prettier ✓；**待用户手动验证**（矩阵路径见 §4 R49） |
| R50（待审批匹配修复 + 跨 agent 隔离） | 补运行时 sessionId 匹配 + 按 agent 过滤审批 | ✅ 完成 | 2026-11-18 | 用户实测：会话触发文件白名单审批后切到其他会话，侧栏该行仍显示「运行中」而非「待审批」。**根因①（ID 口径）**：审批记录的键是**运行时 session_id**（`tool_guard` 取 `request_context.session_id`、`driver_policy` 取 `ctx.session_id`），而侧栏只按 `realId`（chat UUID）与 `rootSessionId` 匹配——控制台会话 `chat.session_id` 是独立生成的（`${Date.now()}-${randomBase36(7)}`），两套 ID 永不相等，审批永远命中不了（测试 mock 里 `session_id` 恰好等于 `realId`，把双 ID 结构抹平了）。**根因②（agent 口径）**：`/console/push-messages` 返回进程内**全部 agent** 的待审批（全局单例 `_pending`，不按 `X-Agent-Id` 过滤），侧栏建图时未按 agent 裁剪，而聊天页 `isApprovalInCurrentScope` 按 `ownerAgentId === selectedAgent` 过滤——跨 agent 撞上同一会话身份时会出现「侧栏亮待审批、聊天页无卡片」的幽灵状态。**改法**：①匹配链补 `session.sessionId`（`realId → sessionId → rootSessionId`）；②`pendingBySession` 建图前按 `owner_agent_id || agent_id === selectedAgent` 过滤（selectedAgent 未就绪时不裁剪），与聊天页同口径。新增 2 例测试：真实双 ID 命中（含 `owner_agent_id` 优先于 `agent_id` 的子会话口径）、跨 agent 审批不污染当前侧栏。门禁：ChatSessionList 29/29 · eslint 0 · tsc ✓ · prettier ✓；**待用户手动验证**（切会话/切 agent 路径见 §4 R50） |
| R51（取消态图标移除） | canceled 落位 normal，取消行无图标 | ✅ 完成 | 2026-11-25 | 用户裁决：取消是"不必考虑的状态"，会话手动取消后侧栏行按正常效果展示（无状态图标，悬浮照常出 more）。实现于单一真源 `resolveRowStatus`：状态机收为六态（approval > confirm > running > failed > completed > normal），canceled 输入**显式落位 normal 并压制 unseen 完成态**（取消回合也会推动 lastFinishedAt，不截断绿勾会补位出现）；删除 `CircleSlash` 渲染块与 `.sbSessionCanceled` 样式、i18n `cpd.sidebar.sessionCanceled` 死键（zh/en）；canceled prop 保留为状态机输入（ChatSessionList 照传）。测试重写三处断言 + 状态矩阵更新（取消行无图标、more 可达、unseen 被压制）。门禁：cpd 23 文件 172 通过 · eslint 0 · tsc ✓ · prettier（本轮文件）✓ |
| R52（置顶空组保留） | 目录内会话全置顶仍保留组与新建入口 | ✅ 完成 | 2026-12-01 | 用户反馈：自定义目录内唯一会话被置顶后整组消失（dirGroups 只遍历 unpinnedSessions），「在此新建」入口丢失。**定性**：无空项目组是 D10/O9 明文设计，但「置顶致空」属设计盲区。**修复**：建组来源改为 `filteredSessions`（含置顶）——组存在性按「目录是否有关联会话」判定，组内仍只收集未置顶会话（置顶区不重复嵌套）；计数同口径（全置顶即 0，用户裁决不做含置顶计数）；展开时渲染缩进占位行「暂无任务」（`FlatRow.empty.nested`，行高 34 与 nested 会话行同缘 34px）；i18n 新增 `cpd.sidebar.projectNoTasks`（zh/en）。**边界**：零会话目录仍不出现（O9 不变），目录注册表（coding_projects）不进侧栏链路。门禁：cpd 23 文件 174 通过 · eslint 0 · tsc ✓ · prettier（本轮文件）✓ |
| R40（分支检视） | `zl_222_origin` 分支级独立检视 + 修复执行手册（B1–B10） | ⏸ 暂停 | 2026-11-11 | 4 个独立检视上下文分片（后端 / 侧边栏 / 选择器 / 核心接线）+ 机器门禁：tsc ✓ / eslint ✓ / QP env 补装 pytest-asyncio 后实测 **87 passed / 1 failed**（唯一失败 = `task_tracker.py:337` `on_finished` 三参签名 vs 测试两参回调 → B1 修）。产出：问题全集 58 条（`pal_sdd/feat_sidebar_refactor/review_sidebar_refactor.md`，A 级 7 条含两处比较函数缺新字段致目录分组不刷新）+ **修复执行手册**（`pal_sdd/feat_sidebar_refactor/fix-plan.md`：B1–B10 批次卡片 / 进度表 / 红线 / 新会话开场白模板）+ 规约 §7.4 报告（`console/src/cpd/docs/reviews/20261111-zl_222_origin.md`）。规约专项：12 处 WorkBuddy 署名（B9.1 清单）/ 15 个 i18n key 缺 `cpd.` 前缀 / R-V3 大改未报备 / 39 个核心文件无审批登记；P2 技术债 15 条候选待登记。**等用户通知后按 fix-plan.md 批次执行** |

> 原 M4（设置侧栏独立重建）已按 Q-C 裁决**移出本期，另立任务**。

状态标记：⬜ 未开始 · 🔵 进行中 · ✅ 完成（附验收要点勾选结果）· ⏸ 暂停（附原因）

---

## 3. 决策与注意事项（实施期持续追加）

### 3.1 已裁决决策（详见 README §2）

- **D1/Q1=A**：结构级重建，新旧并存，最终整体替换旧 Sidebar。工具面板（toolsMode 三态）随重建移除，只保留智能体选择器（以原型壳为准）；导航平铺。
- **D2/Q2=B**：设置侧栏新写 `SettingsSidebar`，直接替换 `SettingsCenter` 的 aside 部分；不并入聊天壳体、不动 MainLayout。
- **D3/Q3**：TraeWork 令牌未定 → 桥接层策略。`sidebar-tokens.css` 中颜色一律 `var(--app-*)`，尺寸字面量；令牌定稿后只改桥接层。
- **D4（2026-10-16 最终）**：两个侧边栏重构代码统一落 **`console/src/layouts/SideBar/`** 单一新文件夹：
  `chat/`（ChatSidebar/ChatSessionList/SessionRow/ProjectRow/AgentSelectorRow/ViewToggle）+
  `settings/`（SettingsSidebar）+ `shared/sidebar-tokens.css`。**两栏互不引用**，组件语义命名（不用 V2 后缀），可各自整体替换。
- **D6/O1**：不做 winbar；折叠开关在侧栏顶行（原 AppBrand 位置；**2026-10-29 调整为顶行智能体选择器右侧**，见 §3.3）；搜索留在列表头部（O2）。
- **D8**：选中/hover 用中性灰（`--app-fill`/`--app-fill-strong`），品牌橙只给「新建对话」。**禁止**把 `--app-nav-selected-*`（橙）用于行选中。
- **D9（2026-10-16 定稿）**：项目视图是**新增功能**。按源码溯源（README §4.4.1）目录机制
  读/写/pending 三段链路已就绪，采用方案 A「动态有效目录分组」：后端 `GET /chats` 追加
  `project_dir`/`project_dir_source`/`project_dir_label`（复用 `resolve_effective_project_dirs`，
  `load_agent_config` 按 workspace 缓存、列表不做磁盘 IO）；**C2 项目内新建**=复用
  `setPendingProjectDirectory` pending 机制（首条消息创建时自动绑定，链路零改动）；
  **C3 移动会话**=`PUT /chats/{id}/project-dirs`（现有 API）。方案对比（B 持久实体 / C cwd 快照）
  见 README §4.4.2，B 仅在动态分组不满足时立项。**全量差距分析 A10/B13/C6 见 README §4.5。**
- **D10（2026-10-16 新增）**：dir 视图组名 = `project_dir_label ?? basename(path)`；
  `source != "session"` 的会话统一归「默认工作区」组（i18n）；组序 = 组内最新会话时间降序；
  **无空项目组**（动态分组固有差异，登记 O9；需空项目/手动排序时立项 D9-B）。
  **2026-12-01 细化（R52）**：目录内会话**全部被置顶**时**保留该组**——组的存在性按「目录是否有关联会话」判定（含置顶），组内只渲染未置顶会话、计数同口径（全置顶即 0）并显示「暂无任务」占位，保住「在此新建」入口；**零会话目录仍不出现**（O9 不变）。置顶区照旧平铺展示，不重复嵌套。
- **D11（已确认，用户 2026-10-19）**：**功能裁剪**——新侧栏移除用户自建分组
  （group_id）的展示与全部入口（建组/改名/拖拽入组/「移动到分组」菜单），对齐原型
  （原型无用户分组概念）。`group_id` 数据与后端 API 不动（cron/subagents 归类依赖）；
  旧侧栏存续期间该能力仍可用；整体替换后如需恢复再立项。
- **D12（2026-10-16 新增）**：cron/subagents 系统会话平铺入列 + 行内来源标签，
  不渲染系统分组头（对齐原型平铺语义；`useChatGroups` 系统组逻辑仅用于数据过滤）。
- **O10**：导航项来自 registry 动态菜单（能力过滤+排序），非原型固定 4 项——视觉按规范，数据管线不动。
- **i18n**：新增文案清单见 README §5.5（13 个建议 key，实施时并入现有语言包）。

### 3.2 已知踩坑预警（来自规范与原型 HANDOVER，实施时必读）

1. **浮层必须挂 `aside.sidebar` 之外**：`.sidebar` 有 `overflow:hidden`，智能体下拉/视图下拉/快捷设置菜单放内部会被裁切（SPEC §3.8/§3.11，原型 HANDOVER §19.3）。
2. **统计数必须嵌套在 `.sb-group-head__label` 内部**、`color: inherit`，不得 `margin-left:auto` 右对齐（SPEC §3.6）。
3. **折叠态挂载点需要 `display:flex`**，否则 flex/min-height:0 失效、底栏被内容顶出可视区（SPEC §3.2 约束）。
4. **`.main` 左边框是侧栏与内容区唯一分界**——本项目对应 `SettingsCenter`/内容区容器的 border，不可为无缝感去掉（SPEC §2.1）。
5. **拖拽阈值读 CSS 令牌**，禁止脚本硬编码 200/300（SPEC §5）。
6. **项目行「新建会话」钮必须 `stopPropagation`**，且用绝对定位 `right:10px` 与统计数同位互斥（SPEC §3.7b）。
7. **虚拟列表行高与 CSS 必须严格一致**（padding+line-height+margin=声明的常量），否则行背景粘连（现 SidebarSessionList.tsx 头注释）。
8. **浮层外点关闭用 document mousedown**，禁用 blur（blur 早于 click 会吞点击，SPEC §5）。
9. **搜索输入不得整树重渲染**（丢焦点），只更新列表区（SPEC §5）。
10. **深色模式纪律**：模块样式禁止自写 `.dark-mode` 颜色覆盖，只消费 `var(--app-*)`（tokens.css 头注释）。

### 3.3 实施期新增决策（当前有效规则）

> 逐轮实施与验证反馈的**过程细节**（根因/改法/门禁）已归档至 [ITERATIONS.md](./ITERATIONS.md)；本节只保留**仍然生效的规则**，不再逐轮追加，避免无限膨胀。

**范围与目录**
- A1/B1/C1/S1/S2/S3/Q-E 等评审裁决见 PLAN-V2 §0；本节只记实施期新增。
- 新代码一律落在 `console/src/cpd/`；存量改动四要素留痕并告知改造范围。

**门禁口径（2026-10-26 裁决，沿用）**
- `eslint src/cpd` 0 error + `tsc -b --noEmit` + `prettier --check src/cpd/**/*.ts` + 专项/全量 vitest。
- 全仓 `eslint .` 存量 63 文件约 200+ error（HEAD 即有）挂起另立任务，不计入本期。

**导航与底栏（2026-10-28 裁决，底栏布局 2026-10-29 调整，折叠钮 2026-10-30 迁出）**
- 导航白名单 = **定时任务 / 技能 / 工作区 / 知识库 / 项目**（2026-11-03 四项，2026-11-09 增工作区）；收件箱移出导航 → 底栏通知钮（**图标固定 `Bell`**，未读 / 待审批只以 **通知红点** `.sbNotifyDot` 表达——2026-11-11 用户裁决取消 `BellDot` 图标切换；红点为静态表达，不恢复已裁决移除的摇动动效），点击 `/inbox`，待审批带 `?tab=approvals`。
  - **已读联动（2026-11-11）**：收件箱标记已读 / 删除消息后派发 `qwenpaw:inbox-read`（`detail.all` 表示全部已读）；ChatSidebar 监听后**立即重拉**未读状态（全部已读先本地清零再以服务端校正），不再等 6s 轮询。未挂载监听时事件无副作用。
  - **新未读联动（2026-11-12，双向补齐）**：红点「出现」原只有 6s 轮询一条路。①收件箱页轮询发现未读数**增长**时派发 `qwenpaw:inbox-unread`（无 detail，数量以服务端为准），ChatSidebar 立即重拉 → 页面与红点同刻亮起；②ChatSidebar 监听 `window.focus` 与 `visibilitychange`（转 visible）后立即校正一次，抵消后台标签对定时器的分钟级节流——最小化期间来的未读，回前台即刻点亮。首轮只建立基线不派发，未读持平 / 下降不派发（下降由 `inbox-read` 负责）。
- **知识库 / 项目为占位入口（2026-11-03 用户裁决）**：菜单项 `core.knowledge-base`（order 15）/ `core.projects`（order 16）挂在 `core.workspace-group` 下、排在「技能」之后；路由 `/knowledge-base`、`/projects`，组件为 `pages/KnowledgeBase` / `pages/Projects`，内部复用 `cpd/components/PlaceholderPage`（图标 + 标题 + 「功能建设中」+ 插件接入提示）。**页面后续以插件形式接入**：插件接管时只替换页面模块，菜单 id / 路由 id 保持不变。（页面壳放 `src/pages/` 的原因：`lazyImportWithRetry` 的 glob 仅覆盖 `../pages/**`，cpd 目录不在其中。）
- **品牌区（2026-11-05 迁出）**：Logo / 系统名称 / 版本号整体迁至 **TopBar**（见下方「顶栏」条），侧栏不再渲染 `.sbBrand` 区块；旧资产 `cpd/assets/brand-logo.png` 随之删除（git 历史可回溯）。
- **顶行**：仅智能体选择器（`.sbTopRow`）。
- **纵向节奏（2026-11-11 用户裁决）**：智能体选择器 `margin-top: 4px`、`margin-bottom: 0`；「新建任务」按钮上下各 **2px**（原 4/8），与导航项 `gap: 2px` 统一（`.sidebarMain` 为 flex 列，外边距不折叠，故由按钮自身承担间距）。
- **底栏动作组（2026-11-05 用户裁决）**：顺序 **通知 → 设置 → 收起**（通知/设置既有裁决 2026-10-28，收起钮从 TopBar 迁入）；收起钮图标**固定 `PanelLeft`、不随折叠态切换**（2026-11-05 用户裁决修正，原 PanelLeftClose/Open 方案作废），仅 `aria-label/title` 随态切换。
- **折叠联动**：底栏收起钮写偏好并派发 `qwenpaw:sidebar-collapsed-changed`，ChatSidebar 监听后同步本地 state（事件契约保留；监听侧不重复写偏好）。
- **折叠态 rail（48px）**：智能体行隐藏 → 新建对话图标 → 导航图标 → 底栏**展开钮（唯一展开入口）+ 用户头像**竖排（`flush`：动作组 `column-reverse` 置于头像上方，foot 高度自适应）；通知/设置隐藏，会话列表不渲染。
- **TopBar（2026-11-05 重构，同日三次微调；2026-11-09 窗口三键桥接）**：左区常驻品牌信息 **Logo（CPD_Logo.png，**28px** 高）→ 系统名称（ClawPartner.png，**20px** 高）→ 版本号（**12px** / 500 / 三级文字色）**；名称+版本号包一层 `align-items: baseline` 容器且**容器高度锁定 20px**——容器在 32px 顶栏内居中后，名称盒中线与 Logo（28px）中线严格重合（用户反馈此前偏高约 1px 量级），版本号文字基线与名称字标底缘同线（降部溢出容器但不裁切）；Logo 与名称间距 8px、名称与版本 10px；左内边距**随侧栏折叠微调：展开 13px / 折叠 11px**（TopBar 监听 `qwenpaw:sidebar-collapsed-changed` 切 `.isSidebarCollapsed`）；右区窗口三键不变；**不承载任何操作按钮、不区分设置页**。顶栏高 32px。
- **窗口三键桌面桥（2026-11-09）**：右区最小化 / 最大化切换 / 关闭经 `cpd/utils/desktopWindowControls.ts` 适配层调用——复用既有 `QwenPawDesktopBridge` 契约（`window.CMBPalBridge ?? window.qwenpawDesktop`，与原生选目录同一桥），方法名 `minimizeWindow / toggleMaximizeWindow / closeWindow`（均为**可选**）；无桥（Web / Tauri）或桥方法抛错时降级为 console 占位日志（抛错先 `console.warn` 再回落，不冒泡到 UI）。Electron 侧约定：preload 通过 `contextBridge` 暴露上述三方法，IPC 通道 `window:minimize` / `window:toggle-maximize` / `window:close`。
- **顶栏原生拖拽（2026-11-09；2026-11-10 增 webview 兜底）**：`.topBar` 声明 `-webkit-app-region: drag` —— 除窗口三键区外**整条顶栏**都可按住拖动窗口（纯 CSS，**无 IPC**）；`.tbWindowControls` / `.tbCtrlBtn` 设 `no-drag` 保证按钮可点；双击拖拽区的最大化↔还原由 Electron 原生处理。Electron 壳需 `frame: false` 或 `titleBarStyle: "hidden"`；浏览器 / Tauri 忽略该属性。**新增交互元素必须显式 `no-drag`**，否则点击会被拖拽区吞掉。
  - **webview 例外（2026-11-10）**：页面被 `<webview>` 引入时 app-region 不作用于宿主窗口 → 桥若实现 `startWindowDrag / endWindowDrag`，TopBar 自动切换为**手动拖拽**（`mousedown` 上报屏幕坐标 → 主进程 `setPosition`；`mouseup`/`blur` 结束；双击自实现最大化），同时顶栏加 `data-manual-drag` 强制 `no-drag` 防止 guest 吞事件；未实现则保持原生 CSS 拖拽。
  - **切回原生拖拽（2026-11-10 备忘）**：壳若改为 `win.loadURL()`（或 `loadFile`）直接把页面装进 BrowserWindow 主 frame，**删掉 preload 里的 `startWindowDrag / endWindowDrag` 两个方法即可**——`hasManualWindowDrag()` 返回 false → 渲染层不接手动拖拽、`data-manual-drag` 消失，CSS `app-region: drag` 立即生效，壳侧 main 的手动拖拽 handler 可一并删除。窗口三键仍走 IPC，不受影响。
- **一键展开 / 收起全部项目（2026-11-05 用户裁决新增，dir 视图）**：悬浮「工作目录」分区标题行时，在搜索钮**前方**渲染双态按钮——全部展开 → `Minimize2`（语义「收起全部项目」）；存在折叠组 → `Maximize2`（语义「展开全部项目」）；点击**直接提交折叠集合并持久化**（`cpd.sidebar.projectCollapsed`，不做逐组进出场动画，避免批量动画叠加卡顿）；按钮与搜索钮共用槽位常驻 + 悬浮显形规则（零布局位移）；i18n `cpd.sidebar.expandAllProjects` / `collapseAllProjects`；list 视图 / 置顶分区不渲染。
- **透明 PNG 派生资产（2026-11-05）**：`CPD_Logo.jpg` / `ClawPartner.jpg` 为纯白底 JPG，经「白底色差 → alpha + 反白混合 + 透明裁边」派生同名 `.png`（保留原 JPG 不动）；深色主题无白块、无白边光晕。
- **顶栏版本号数据源**：新增 `cpd/hooks/useAppVersion`（模块级缓存单飞，`api.getVersion()` 只发一次）；TopBar 与 ChatSidebar（设置面板「关于」区）共用。
- **会话搜索入口（2026-11-05 用户裁决）**：从 TopBar 迁入**视图分区标题行**（`SectionHeader`，仅 `showViewToggle` 行渲染）；位置在视图切换钮**前方**；槽位常驻 + `opacity` 悬浮/键盘聚焦显形——**出现/消失零布局位移**；点击仍打开居中搜索浮层（`SessionSearch` 迁至 `cpd/components/SessionSearch/`，交互不变）；**浮层定位 2026-11-05 修正**：原 `top: calc(var(--tb-h) + 6px)` 依赖仅存在于 `.topBar` 作用域的令牌，迁入侧栏后变量失效 → 回退贴顶；改为显式 `--ss-top: 72px`（距视口顶部 120px，用户指定）；i18n 命名空间同步由 `cpd.topbar.search*` 归位为 `cpd.sessionSearch.*`（trigger / placeholder / allTasks / empty / count / keySelect / keyOpen，仅改 zh/en）。
- **行尾动作图标对齐基线（2026-11-05 用户裁决，含二次修正）**：分区标题视图切换钮 / 会话行 more / 项目行新建钮的**图标中心线统一距右缘 20px**（`--sb-group-head-pad` 右 7px、`.sbSessionActions` margin-right 3px、项目行新建钮 right 10px）；**目录视图项目行统计数**（`.sbProjectCount`，右 padding 7px）数字视觉中心亦落在该 20px 线上；悬浮显形的按钮一律预留槽位，不改变其他元素位置。**2026-11-11 曾被部分取代**：标题行内边距改为 `3px 10px` 且 `.sbSectionHead` 右移 8px。**2026-11-13（R47）已回调**：右内边距恢复 7px（`3px 7px 3px 10px`），且 R46 移除了 `.sbSectionHead`，标题行重新回到列表内——几何回到 R32 基线口径。
- **导航图标（2026-11-05 用户裁决）**：定时任务 `alarm-clock-check` / 技能 `sparkles` / 知识库 `book-open-text` / 项目 `users`；在 `SidebarNav` 消费端以 `NAV_ICON_OVERRIDES` 覆盖，**registry（builtinMenu）不动**——设置侧栏等其它消费方保持原图标（并行任务边界）。
- **主内容卡几何（2026-10-31 用户裁决）**：`.mainContentLayout` margin `0 8px 8px 0`、height `calc(100% - 8px)` —— 顶部紧贴 TopBar（去掉 8px 上间距），右/下仍留 8px。
- **设置页几何（2026-11-01 用户裁决）**：设置侧栏 `.stsBack` 去掉 `margin-top: 8px`（与首项统一由容器 `gap` 控制）；设置右侧内容卡 `.content` margin `8px 8px 8px 0` → **`0 8px 8px 0`**（flex 拉伸项，自动补足高度，无需改 height）。

**设置中心菜单（2026-11-07 裁决，2026-11-09 调整）**
- **聊天侧栏白名单硬编码扩为 5 项**（2026-11-09 用户裁决）：定时任务 / 技能 / **工作区** / 知识库 / 项目；`core.inbox` 维持只走底栏通知钮、不回菜单。
  - 工作区 = `core.files`：从设置中心迁回聊天侧栏，**排在技能之后**；显示名「工作区」（`SidebarNav` 的 `NAV_LABEL_OVERRIDES` → `cpd.sidebar.workspace`，registry 文案不动）、图标 `layout-grid`（`NAV_ICON_OVERRIDES`）。
- **设置中心运营页**（2026-11-07 补入）——`files` 已于 2026-11-09 迁出，现存三项：
  - **智能体配置组**（跟随所选智能体）：`core.agent-stats`（展示当前智能体统计）、`core.checkpoints`（监听 `selectedAgent` 重载）。
  - **全局设置组**（跨智能体）：`core.sessions`（数据源 `chatApi.listChats()` → `/chats` 全局，不传 agent；带 user/channel 筛选）。
  - 实现：`pages/SettingsCenter/index.tsx` 的 `SETTINGS_GROUPS` 增加页定义（`routeId` 复用独立路由组件，嵌在设置壳内渲染，点击不会切换侧栏）。
- **模型菜单接口开关（2026-11-09 新增）**：可见性由后端 `enabled` 控制（true 显示 / false 隐藏）。
  - 接口：`src/api/modules/featureFlags.ts` — `featureFlagsApi.getModelsEnabled()`，**接口 `GET /models/ui-enable` → `{ enabled }`（常量 `MODELS_UI_ENABLE_PATH`）**。
  - 消费：`pages/SettingsCenter/useSettingsFeatureFlags.ts` 的 `useModelsMenuEnabled()`——请求失败 / 超时 / 缺字段一律**默认展示**（catch → true），后端未就绪不影响使用；SettingsCenter 在 `availableGroups` 中按 `page.key === "models"` 过滤。
- **扩展页（市场）默认 Skills（2026-11-09）**：`pages/Market/index.tsx` 无 `tab` 参数时默认 `skills`（原 Apps）；`MarketplaceHeader` 新增 `showSectionSwitch` 属性，扩展页传 `false` **隐藏「应用 / 插件 / Skills」分段切换器**（AppCenter 仍保留切换器）；显式 `?tab=plugins` 直链仍可用。
- **扩展配置分组开关（2026-11-09）**：`pages/SettingsCenter/index.tsx` 的 `SHOW_EXTENSION_SETTINGS_GROUP = false` — 隐藏插件 settings 菜单聚合出的「扩展设置」整组（页面仍可直链打开）；后续放开改回 true。
- **隐藏机制（单一入口）**：`pages/SettingsCenter/index.tsx` 的 `HIDDEN_SETTINGS_IDS`（Set，按"页面 key 或菜单/路由 id"隐藏）——核心页过滤 `isHiddenSettingsPage`，扩展页过滤 `entry.key`/`item.route`；隐藏页不进侧栏/搜索，直达 `/settings/<key>` 自动回落 `/settings/general`。**后续隐藏其它设置项只需往该集合加 id**。当前隐藏：`core.voice-transcription`（语音转写）。
- **通用设置页「侧边栏」配置模块暂时隐藏**（2026-11-07 用户裁决）：`GeneralSettings.tsx` 中 `NavigationSettings` 的 import 与 `<section>` 整节注释保留（新侧栏白名单下 `focusItemIds` 不生效，避免误导）；恢复时去注释即可。

**术语统一（2026-10-29 裁决，2026-10-30 调整）**
- dir 视图一律称「**工作目录**」：分区标签 `工作目录(n)`、无 override 的兜底组「默认工作目录」；代码内 `project*` 字段名与 `projectCollapsed` 存储键**不改**（仅文案层）。
- **视图切换下拉**（2026-10-30 用户裁决；默认值 2026-11-11 调整）：顶部加分组小标题「**视图**」（antd `type: "group"`，12px tertiary），选项文案改为「列表视图 / **目录视图**」（原「工作目录视图」）；勾选色改用全局 `--app-accent-text`（浮层 portal 内 `--sb-*` 不可用）。**默认视图改为目录视图**：`cpd.sidebar.view` 无存储时回落 `dir`（原 `list`）；旧键 `qwenpaw_session_group_mode` 显式 `date` / `none` 仍尊重为列表视图，`source` 映射 dir（见 `useSidebarViewPreference.ts`）。
- 分组标题 / 分组列表 / 选项行需 **4 类权重**覆盖 antd 运行时规则（`:where()` 后仍剩 3 类且晚注入）：`margin: 0`、`padding: 4px 10px 2px` / `0 10px`，确保标题与选项左缘严格对齐（2026-10-30 用户反馈缩进）。

**快捷设置菜单入口显隐（2026-10-30 用户裁决）**
- 暂时隐藏：**头像管理**（`LocalAvatarPicker`）、**功能演示**、**GitHub**、**关于 QwenPaw**（含版本号行与前置分隔线）、**外观 → 桌面模式**。
- 实现方式：`SidebarSettingsPanel` 内导出 `QUICK_SETTINGS_VISIBLE`（`Record<entry, boolean>`）统一开关，按钮 JSX / 事件绑定原样保留，改 `true` 即恢复；仅消费端条件渲染，设置中心与其他入口零改动。
- 恢复时无需改代码结构；对应测试用 `it.runIf(QUICK_SETTINGS_VISIBLE.xxx)` 自动恢复执行。

**快捷设置面板排版与积分（2026-10-30 用户裁决，2026-10-31 尺寸微调）**
- **双卡片**：卡一 = 积分余额（新组件 `cpd/components/PointsBalanceCard`），卡二 = 全部菜单入口；卡壳 `.panelCard`（`--app-surface` + 1px `--app-border` + **r8** + 轻投影），容器 `.panel` **232px / padding 6 / gap 6**，卡片内边距 **4px**；二级浮层圆角同步统一 8px。
- **积分卡排版**：标题行 = `Sparkle` 图标（16px，`--app-text-secondary`）+ 文字（**13px，与菜单项同字号**），**与下方菜单项图标同左缘（13px）/ 同间距（10px）**；第二行 `justify-content: space-between`：余额靠左、刷新钮（28px）靠最右。
- **余额可跳转**：数字为 `<a>`，常量 `POINTS_DETAIL_URL` 暂留空（待补）；填值后经 `openExternalLink` 在系统浏览器新标签打开，空值时 `preventDefault` 且 `aria-disabled`（纯文本观感）。
- **查询态**：不使用占位符「—」，改展示 **84×20 骨架条**（`--app-fill` ⇄ `--app-fill-strong` 渐变扫光，1.2s；reduced-motion 下停动画），与数值同位置同高度。
- **积分接口**：`GET {BASE}/gw/mgr/open-api/platform/points/account/balance?userId=80010344`，`BASE = http://open-assistant-hub-gateway.paasoa.cmbchina.cn`（`cpd/api/pointsBalance.ts`）；`userId` 暂写死，后端未实现，仅前端调用。
- **触发时机**：面板内容随 Popover `destroyOnHidden` 销毁 → **每次展开菜单重新挂载并请求一次**；点刷新钮再请求一次。
- **兜底**：网络 / 跨域 / 非 2xx / 解析失败 / 8s 超时一律显示 0；加载中显示「—」且刷新钮禁用转圈。
- 二级浮层（外观 / 消息展示）仍为单卡片（`.flyoutPanel` / `.choicePanel`）。

**主题色板（2026-10-30 对齐 CPD Design 新版）**
- 中性阶梯统一取 CPD 新版（`cpd/design/CPD Design/src/colors_and_type.css`）：
  - 亮色：canvas（侧栏 / 画布 / sticky）= `#F5F5F5`（`--bg-base-secondary`）、content = `#FFFFFF`（`--bg-base-default`）、overlay `rgba(115,115,115,.08/.12/.16/.20)`、border `rgba(115,115,115,.12/.18/.36)`、文字 `#171717 / #404040 / #737373`。
  - 暗色：canvas `#0E0E11`、content `#18181B`、raised `#242428`、overlay `rgba(255,255,255,.06/.10/.14/.18)`、border `.10/.14/.36`、文字 `#EDEDED / #A1A1A1 / #8A8A8A`。
  - 四级文字（`--app-text-quaternary`）规范无对应档，取等亮度中性值 `#C7C7C7` / `rgba(255,255,255,.32)`。
- 只在令牌层改取值（`styles/tokens.css`），组件消费方式零改动；品牌紫与语义状态色未动（status 是否对齐另行裁决）。
- 遗留：旧侧栏（`layouts/Sidebar.tsx`，未挂载）内仍有暖色硬编码 `#f9f8f4` / `rgba(26,23,22,·)`，回切旧侧栏前需同步。

**会话标题滚动（2026-10-30 修正）**
- overflow 判定必须包含「悬浮让位后」的压缩宽度：静止态刚好放得下、悬浮被行尾槽位挤压缩短的标题，也要进入滚动展示（原实现悬浮期间跳过测量 → 只剩死省略号）。
- 动画触发由「仅标题自身 hover」放宽为**整行 hover / 键盘聚焦**（鼠标落在行尾 more 上也能滚动）；仍只作用于当前行。
- 测量经 rAF 合并（每帧最多一次），避免 200ms 宽度过渡期间逐帧读取布局。

**项目视图与工作目录**
- dir 分组：仅 `project_dir_source === session` 按目录分组（组名 `label ?? basename`），其余归「默认工作目录」；组序按组内最新会话时间降序。
- C2 项目内新建：pending 键 = `new` → 首条消息注入 `request_context.session_project_dirs` → `onSessionCreated` 迁移 → 后端校验落库；label 用原值（不透传翻译）。
- `openNewChat(preserveProjectDir?)`：菜单新建清 pending；项目行新建保留。
- **默认工作目录组新建（2026-11-05 用户裁决补齐）**：默认组悬浮也出现「在此新建」钮——`handleNewInProject(path | null)` 的 null 分支 = 清除 pending（`setPendingProjectDirectory(agentId, "new", null)`）+ 双广播，新会话回落 agent 默认目录 → workspace 兜底，与菜单「新建任务」同语义；Chat 页 WorkingDirectoryPicker 监听 `qwenpaw:pending-project-dir-changed` 重读、触发器显示「默认工作目录」（**picker 零改动**，与该任务「不指定工作目录」操作同链路，联动结论已在该任务 PROGRESS 确认范围外无冲突）。统计数让位规则加 `:has(.sbProjectNew)` 守卫（无钮行不得凭空隐藏统计数）。
- **项目行标题滚动（2026-11-05 用户裁决统一）**：过长目录名与会话行同款无缝循环滚动——`ProjectRow` 标题改「视口 → 轨道 → 双副本」三层结构（复用 `useTitleMarquee`），悬浮/键盘聚焦整行触发；项目行让位是统计数 opacity 交叉（无布局宽度过渡），滚动**不加** 200ms 错峰延迟；reduced-motion 停用、`title` 原生 tooltip 兜底保留。
- **C3 不恢复**；工作目录预分组（首条消息前归属项目组）用户裁决另立任务，不在侧边栏调整。

**视图偏好与折叠**
- 默认 list；旧键仅在显式存在时映射（`source`→dir，其余→list）。
- 项目折叠集存 `cpd.sidebar.projectCollapsed`（存折叠集，新组默认展开）。
- **分区折叠（2026-11-02 用户裁决）**：置顶任务 / 会话 / 工作目录三区均可折叠；折叠箭头位于**标题文字之后**（标题区整体为按钮，点文字或箭头均可切换），不违反 SPEC §3.6「标题前不得放图标」；折叠只隐藏分区内行，标题、统计数与视图切换钮保留；状态**仅内存态**（`useState`，刷新恢复全部展开，不写 localStorage）；搜索结果等临时分区不参与折叠；未来「协作项目」分区新增 `SidebarSectionKey` 即复用同一机制。
  - **切换视图后统一展开（2026-11-03 用户裁决）**：`viewMode` 变化时清空 `collapsedSections`（`useRef` 记录上一次值跳过首次挂载，避免多余 setState）；项目级折叠 `collapsedProjects` 属独立持久化状态，不在此重置范围。
  - **分组行悬浮底色（2026-11-03 用户裁决）**：`.sbGroupHead` 加 `background: var(--sb-fill-hover)` + `--sb-radius-8`，与会话行 / 项目标题行一致；行高 32（padding 4+26+2）与行基元同高，悬浮块天然对齐。
- **搜索框默认隐藏**（2026-10-29 用户裁决：侧栏暂不展示搜索区）：`ChatSessionList` 用 `SHOW_SESSION_SEARCH = false` 条件渲染，实现保留、开关即可恢复。

**视觉与交互纪律**
- 状态色：语义状态用 `--app-warning / --app-success / --app-error`（设计规范 status tokens），品牌紫仅 CTA / 勾选 / 运行中 loader；零橘色 S1 不破。
- 会话行状态（2026-10-29 五态裁决 → **2026-11-13 拆分降级** → **2026-11-25 取消图标移除**）：行尾互斥槽位仅**待审批/待确认 `CircleAlert`（--app-warning）与运行中 `Loader`（品牌紫 1.5s）**独占（more 不渲染、菜单不可达）；置顶 `Pin` 常驻、悬浮让位 more；普通会话仅悬浮/选中显示 more。**失败为非阻塞标识（2026-11-13 用户裁决降级）**：failed `CircleX`（--app-error）渲染在标题后（与 unseen 完成态 `CircleCheck` 同位、互斥槽位之外），悬浮时 more 照常可达；**取消态自 2026-11-25 起不渲染任何图标（用户裁决"取消是不必考虑的状态"）**——canceled prop 保留为状态机输入，显式落位 normal 并**压制 unseen 完成态**（取消回合也会推动 `lastFinishedAt`，若不截断绿勾会顶上来补位），取消的会话行按正常行展示、悬浮照常出 more；`lastTurnOutcome` 单值使 failed/canceled 天然互斥。完成态 `CircleCheck`（unseen 触发，success 色）；待处理按 `root_session_id` 上浮匹配。**终态数据源**：后端 `last_turn_outcome`（completed/failed/canceled，`mark_chat_finished` 写 chat.meta → `ChatSummary` 透传 → 前端 `lastTurnOutcome`，消费点直接拆传不再布尔塌缩）；不展示超时倒计时。**2026-11-16 全链路审计（R49，2026-11-25 R51 收为六态）**：状态判定收口为 `resolveRowStatus` **单一状态机**——`approval > confirm > running > failed > completed > normal`（canceled 输入落位 normal）；槽位渲染、槽外终态标识、`hasStatus` 类全部由 `rowStatus` 派生，**禁止新增独立条件链**（R45/R48 两次互斥缺口均源于三处条件各自演化）；待审批/运行中不展示终态图标，一行至多一个状态图标；待审批与终态并存时警示优先。
- **待审批/待确认数据口径（2026-11-18 修复，R50）**：审批记录的会话键是**运行时 session_id**（后端 `request_context.session_id` / `driver_policy` 的 `ctx.session_id`），**不是 chat UUID**；侧栏匹配链必须为 `realId → session.sessionId → rootSessionId`（`rootSessionId` 仅承担子会话上浮）——只按 `realId` 匹配会让控制台会话永远停留在「运行中」。`/console/push-messages` 返回**全部 agent** 的待审批（进程级全局单例，不按 `X-Agent-Id` 过滤），`pendingBySession` 建图前必须按 `owner_agent_id || agent_id === selectedAgent` 裁剪（与聊天页 `isApprovalInCurrentScope` 同口径），否则出现「侧栏亮待审批、聊天页无卡片」的幽灵状态；`selectedAgent` 未就绪时不裁剪，避免初始化期清空全部状态。
- **审批来源清单 + 已知盲区（2026-11-18 审计留档，R50 延伸；`/console/push-messages` 全量生产者）**：
  - `tool_guard` —— 运行时工具守卫 / 治理策略 ASK（危险命令、敏感文件、MCP `ask`、STRICT、沙箱越界重跑）：创建点 `runtime/tool_guard.py` L362、`governance/tool_adapter.py` L711；会话键 `request_context.session_id` / `root_session_id`，归属 `root_agent_id || agent_id` → **侧栏可识别**。
  - `driver_policy` —— Driver 调用策略：`approvals/driver_gate.py` L64；`ctx.session_id` 缺失时直接抛 `ApprovalRequiredError`、不建单（L47–51）→ **可识别**。
  - `reme_action` —— ReMe 记忆动作：`runtime/builtin_commands.py` L357；会话键取自命令上下文 → **可识别**。
  - `qoder` —— Qoder 外部智能体（含文件白名单 `blocked_path`）：`harnesses/qoder/adapter.py` L542；键 = `run_turn` 的 session_id（即运行时 ID），`root_session_id` 同值 → **可识别**。
  - `codex` —— Codex 命令 / 文件变更 / 权限请求：`harnesses/codex/adapter.py` L681；键 = `run_turn` 的 session_id → **可识别**。
  - 定时任务内的 `tool_guard` 审批：cron 执行前 `get_or_create_chat(session_id=…)`（`crons/executor.py` L211–222），有会话行可挂 → **可识别**。
  - **已知盲区（均非前端匹配问题，本次仅留档、未改动）**：①ACP 外部智能体 `permission_request`（`agents/acp/client.py` L201–272）只 emit 会话消息、**不写审批服务** → 侧栏无状态（控制台当前也无对应卡片，由 `delegate_external_agent(action="respond")` 回复；若后续做成审批弹窗，必须在创建点注册 approval 记录）；②heartbeat 运行固定 `session_id="main"` 且不注册 ChatSpec（`crons/heartbeat.py` L230）→ 无会话行可挂，仅全局收件箱可见；③app-owned（PawApp）会话被列表 `include_app_owned:false` 排除（`sessionApi` L1471–1474）→ 仅收件箱可见（设计如此）；④归档会话被列表与侧栏双重过滤 → 归档期审批无行可挂；⑤Qoder/Codex 的 `owner_agent_id` 取 `agent_id` 而非 `root_agent_id`，在 spawn 子 agent 内运行时会被侧栏与聊天页**同时**隐藏（两侧口径一致，非幽灵状态）；⑥fork 会话在 Chat 记录创建前触发审批属瞬态无行可挂。**处置**：前端匹配层不再扩展；②③④⑤⑥ 待产品 / 后端裁决。
- 智能体下拉 = CPD 卡片 **C+ 档**（固定 72px 高 / **38px tile**（与两行文字总高齐平，内字形 20）/ 启停钮 **28px 独立最右**（宽高与内边距收小，图标 14px）/ **第一行 = 名称（过长省略）+ 右侧标识区（状态点 + 置顶 + 选中，gap 4）** / **第二行 = 描述**（12px secondary 单行省略，完整文案 tooltip）/ **ID 走名称 tooltip**（不直接展示）/ 卡片间距 12；hover 阴影微抬升 + 描边加深、选中 overlay-l2 + 品牌紫勾选、禁用内容区 opacity .4）。状态点沿用 `AgentStatusIndicator`（running 绿 / 启动中琥珀脉冲 / 失败红 / 禁用灰）。
- 下拉菜单项高度统一 32px（与侧栏行基元一致）。
- 浮层：fixed 挂 aside 外、`qwenpaw-*` 双前缀、圆角 8px、portal 内一律 `--app-*`（`--sb-*` 不越作用域）。
- 深色模式：模块内禁写 `.dark-mode` 分支；字号走 `--app-font-scale`；reduced-motion 覆盖过渡与 spinner 停转。
- **列表空态防抖**（2026-10-29 用户反馈闪烁）：agent/owner 切换会同步清空 `sessionListStore`，侧栏在空窗期必须展示「最近一次非空列表快照」（1.2s 防抖）并主动补一次刷新（250ms），确认空态后才渲染「暂无会话」——禁止在数据短暂清空时直接渲染空态。
- **分区标题吸顶（2026-11-13 用户裁决，R46 重构；取代 R42 固定区方案）**：标题行回归虚拟列表、与所属数据相邻（修复置顶数据割裂）；吸顶由 `.sbStickyHead` 浮层实现——`onScroll` 滚动偏移 + 行高前缀和二分定位当前分区，真实标题滚出顶部后浮层接管、被下一个标题压顶时向上位移（push），被覆盖的真实标题行 `aria-hidden`。**不变量**：`HEADER_ROW_HEIGHT`（ChatSessionList）与 CSS `.sbGroupHead` 行高（3+26+3=32）必须同步；行高口径改动需同时改 `rowHeightOf` 与 `getRowHeight`；`scrollToItem`/`resetAfterIndex` 索引基于全量行（含标题）。浮层右缘 `right: 8px` 与列表 8px 滚动条留白同缘，不遮滚动条。**浮层 `z-index` 必须低于 `.ambientLight`（当前 1 < 2）**——否则吸顶条叠到环境光覆盖层之上、失去全应用统一的强调色染色，与菜单底色产生色差（R47 实测：吸顶条 `#f5f5f5` vs 列表区 `#f1f1f5`）。
- 侧栏宽度现值：250px 默认 / 230–300 拖拽 / 48 折叠（CSS 令牌与 `sidebarTokens.ts` 必须双同步）。

**性能与动画（2026-11-05 轮，用户反馈大数据量悬浮滚动/折叠展开卡顿）**
- **轮询引用稳定化**（消灭周期性全列表重渲染，卡顿主刀）：会话 3s 轮询与审批 6s 轮询每次都产生新数组/新对象引用，内容未变时引用全变会让下游 memo 链（`resolvedSessions → sortedSessions → effectiveSessions → attention Set → dirGroups/flatRows/rowData`）全部失效、可视区全部行重渲染——数据量越大主线程尖峰越长，动画每 3s/6s 周期性掉帧。修复：`ChatSessionList` 对 store 会话做**内容指纹稳定化**（新 util `cpd/utils/sessionListSignature.ts`；签名覆盖 UI 消费字段，**⚠️ UI 未来新增消费字段必须同步补进签名**，否则内容变化会被稳定化吞掉）；壳体 `pendingApprovals` setState 加内容签名守卫（同内容返回 prev，React bail out）。
- **marquee 溢出判定双阈值迟滞**（`useTitleMarquee`）：进入溢出需超出 1px、退出需 4px 余量——侧栏折叠/展开与悬浮让位的 200ms 宽度过渡期间，可用宽度逐帧变化，单阈值判定会在阈值附近来回翻转 → 第二份文本副本反复挂卸（DOM 抖动）；迟滞保证单向变化至多翻转一次。
- **会话行滚动启动延迟 200ms**（`animation-delay: var(--sb-dur-normal)`）：行尾让位是 width 布局动画（每帧 reflow），与 transform 滚动动画同帧叠加会掉帧；错峰后先完成让位再匀速滚动。
- **`overscanCount` 10→6**：收窄预渲染行数，降低折叠/展开宽度动画期逐帧 reflow 的子树规模。
- **滚动条贴右缘 + 常驻 8px 留白（2026-11-05 用户裁决，含二次修正）**：`.sbScroll` 右 padding 归零让滚动容器贴 aside 右缘；**内容留白与滚动条槽位由 `.sbVirtualList` 承担**——`scrollbar-gutter: stable` 常驻槽位 + `padding-right: calc(8px - var(--sb-scroll-width))`（= 2px），合计恒 **8px**：无滚动条时即 8px 间距，滚动条（6px）在该留白内贴右缘悬浮滑出，**出现/消失不引起任何布局位移**；行 hover 背景恒止于右缘内 8px（与导航行同缘）。**已确认取舍**：与右缘拖宽热区 `.sbResizer`（6px，z-20）完全重叠 → 滚动条为纯指示器（不可拖拽，滚轮滚动不受影响），右缘指针操作优先命中调宽。
- 折叠/展开动画本体是 S3 裁决的 CSS 宽度过渡（布局动画），每帧 reflow 为设计内成本；本轮优化消除的是叠加其上的重渲染与 DOM 抖动，仍有卡顿再评估「动画期冻结列表测量」等重手段。

**旧组件处置**
- 旧 Sidebar 体系源码与测试全部保留、无运行时引用；回切指引见 §4.x。

---

## 4. 新会话接手指引（按此顺序读，记忆不丢失）

> **只需三份文档即可完整续上进度，全部在 `docs/design/sidebar-refactor/` 与 `console/docs/`：**

| 顺序 | 文档 | 读哪几节 | 作用 |
|---|---|---|---|
| 1 | [PLAN-V2.md](./PLAN-V2.md) | §0 裁决记录 + §4 阶段状态标记（P1–P5）+ §8 变更记录（最新版） | 范围边界、已定裁决、当前版本 |
| 2 | 本文件 HANDOVER.md | §1 一页速览 + §2 进度表 + §3.3 当前有效规则 + §3.2 踩坑预警 | 进度、现行规则、坑与待办 |
| 3 | `console/docs/vibe-coding-guide.md` | §2 cpd 隔离区 + §4 留痕 + §6 三门禁 | 开发必须遵守的规约（新文件只进 src/cpd 等） |

> **按需查阅（不必通读）**：[ITERATIONS.md](./ITERATIONS.md) —— 逐轮实施/验证反馈的过程归档（根因/改法/门禁），需要考古某轮为什么这么改时查这里；HANDOVER §3.3 只保留现行规则。
> 设计细节：`docs/design/refactor2/SIDEBAR-SPEC.md`（§1 速查表 / §3 逐元素 / §9 验收 37 条）；卡片/色彩规范：`console/src/cpd/design/CPD Design/SKILL.md` 与 `components/*.json`；历史决策背景：README.md §4.4 / §4.5。

**代码入口（现状）**：
- 新侧边栏（全部在 cpd 隔离区）：`console/src/cpd/components/ChatSidebar/`
  - `index.tsx` 壳体 · `AgentSelectorRow.tsx` 智能体行 · `SidebarNav.tsx` 导航 · `SidebarFoot.tsx` 底栏 · `AccountModal.tsx` 账号弹窗 · `ChatSessionList.tsx` 列表（list/dir）· `SessionRow.tsx` 会话行 · `ProjectRow.tsx` 项目行 · `ViewToggle.tsx` 视图切换
  - hooks：`cpd/hooks/`（useSidebarWidthPreference / useSidebarViewPreference / useSidebarAuth）· 常量：`cpd/constants/sidebarTokens.ts`
- 接线点：`console/src/layouts/MainLayout/index.tsx`（唯一挂载）+ `src/locales/{zh,en}.json` 的 `cpd.sidebar.*`
- 复用数据层（不改）：`layouts/useSidebarSessionListData.ts` / `stores/sessionListStore.ts` / `layouts/registry/`
- 后端：`src/qwenpaw/app/chats/{models,api}.py`（list_chats 目录字段）+ `tests/unit/app/chats/test_list_chats_project_dir.py`

**验证命令**：
- 前端门禁：`cd console && npx eslint src/cpd && npx tsc -b --noEmit && npx prettier --check "src/cpd/**/*.{ts,tsx,less}"`
- 前端测试：`cd console && npx vitest run src/cpd/components/ChatSidebar`（全量 `npm run test:run`）
- 后端：`"E:/Users/17109/miniforge3/envs/QP/python.exe" -m pytest tests/unit/app/chats/test_list_chats_project_dir.py -q`（⚠️ 此前误以为本机无 Python 依赖；QP 环境为项目专用 conda env，qwenpaw 源码可编辑安装。**改后端代码后需重启后端服务**）
- ⚠️ 已知环境现象（非回归）：全量 vitest 偶发 forks worker 启动超时（单独重跑即过）；`prettier --check .` 全量报 CRLF 存量差异（只查 cpd 目录即可）；`console/src/pages/Chat/sessionApi/index.ts` 有 4 个**存量** lint error（HEAD 版本即存在，非本重构引入，P5 收口时可报备清理）

**P5 已完成（2026-10-26）**：本期侧边栏重构 P1–P5 全部交付。P5 收口成果见 §2 进度表 + §3.3 P5 决策块。

---

### 4.x 旧组件保留与回切指引（2026-10-26 用户裁决）

**裁决**：原 Q-D「本期删除旧组件、最终 diff = 直接替换」→ P5 阶段用户改判「**保留旧组件源码，仅做替换操作，不删除文件**」。旧文件全部原样保留，便于随时回切对照原组件能力（浮动停靠 / 移动端抽屉 / 用户分组入口 / 用量面板 / 工具面板三态等已裁决移除的能力，回切后即恢复）。

**替换相关操作清单（存量改动，全部四要素留痕）**

| # | 文件 | 改动 | 白名单类别 |
|---|---|---|---|
| 1 | `console/src/layouts/MainLayout/index.tsx` L5-6（import）+ L59-61（JSX 挂载点） | 旧 `import Sidebar from "../Sidebar"` → 新 `import ChatSidebar from "@/cpd/components/ChatSidebar"`；挂载点 `<Sidebar selectedKey={selectedKey} hubMode={hubMode} />` → `<ChatSidebar selectedKey={selectedKey} hubMode={hubMode} />`；props 契约（`selectedKey` / `hubMode`）不变 | §2.5-2 页面挂载 |
| 2 | `console/src/layouts/index.module.test.ts` L49-50 | 挂载点文本断言 `<Sidebar` → `<ChatSidebar`（其余用例仍校验旧 Sidebar.tsx 源码文本，旧文件保留即仍绿） | 测试同步 |

> 其余存量改动（`features/project-directory/SessionProjectDirectory.tsx` pending-dir-changed 监听、`styles/workspace.css` 弹层圆角 16→8、`locales/{zh,en}.json` 的 `cpd.sidebar.*` 文案、`api/types/chat.ts` + `stores/sessionListStore.ts` + `layouts/useSidebarSessionListData.ts` 目录字段透传、后端 `qwenpaw/app/chats/{models,api}.py` ChatSummary）均为**附加式（additive）**，对旧侧栏无破坏；旧侧栏挂载时这些字段/监听被忽略。

**保留的旧组件文件（无运行时引用，源码 + 测试全部原样保留）**

- `console/src/layouts/Sidebar.tsx`（1213 行）—— grep 确认已无任何 `import` 引用
- `console/src/layouts/SidebarSessionList.tsx`（1027 行）—— 仅被旧 `Sidebar.tsx` 引用
- `console/src/layouts/DockableSidebar.tsx` —— 仅被旧 `Sidebar.tsx` + 自身测试引用
- `console/src/layouts/SidebarUsage.tsx` / `SidebarUsageDialog.tsx` / `SidebarUsageTrend.tsx` —— 仅被旧 `Sidebar.tsx` + 自身测试引用（用量面板随旧组件保留，回切即恢复）
- `console/src/layouts/sidebarPlacement.ts` —— 仅被 DockableSidebar / SidebarUsageDialog 引用
- 旧样式：`sidebarA.module.less` / `sidebarSessionList.module.less` / `dockableSidebar.module.less` / `sidebarSettingsPanel.module.less`
- 旧测试：`Sidebar.test.tsx` / `Sidebar.render.test.tsx` / `SidebarSessionList.test.tsx` / `DockableSidebar.test.tsx` / `SidebarUsage.test.tsx` / `SidebarUsageDialog.test.tsx` / `useSidebarSessionListData.test.ts`（hook 复用，仍绿）

**回切步骤（随时查看原组件能力）**

1. `console/src/layouts/MainLayout/index.tsx`：恢复 `import Sidebar from "../Sidebar";` 与挂载点 `<Sidebar selectedKey={selectedKey} hubMode={hubMode} />`（删除两处 `[WorkBuddy|2026-10-24]` 留痕注释与新 import 即可，或 `git revert` 对应 commit 一键回退）
2. `console/src/layouts/index.module.test.ts` L49-50：挂载点断言 `<ChatSidebar` 改回 `<Sidebar`
3. 重新加载页面 —— 旧侧栏（含浮动停靠 / 移动端抽屉 / 用户分组入口 / 用量面板 / 工具面板三态等已裁决移除的能力）全部恢复

> 新旧侧栏互不引用，回切为单点操作；其余附加式改动对旧侧栏透明，无需联动回退。

**P5 明确不做（防止跑偏）**：
- ❌ 设置侧栏（Q-C 已移出本期，另立任务）
- ❌ 后端新功能（仅允许修 bug；改后必须跑 QP 环境 pytest）
- ❌ 重开已裁决项（S1 零橘色 / S2 移除浮动停靠 / S3 折叠动画重写 / Q-E 纯桌面 / D11 移除用户分组 / O2 搜索框位置）
- ❌ 导航项恢复（2026-10-26 用户裁决：侧栏只留定时任务 / 技能 / 收件箱，其余在设置侧栏访问）
- ❌ **恢复「移动到项目」/ 侧栏 DnD**（2026-10-26 用户裁决：项目 = 工作目录，会话工作目录选定后不可变更，C3 已整体移除）

**手动验证清单（P4 新增项，`npm run dev`）**：
- 导航区显示 定时任务 / 技能 / 收件箱 三项（技能此前因不在工作台勾选集被过滤，已修）
- **菜单项「新建任务」：应打开不关联任何项目目录的新会话（默认工作目录）**——即使此前点过项目行新建，也不得残留上次目录
- 分区标题行总高 32px（与项目行/会话行一致）；右侧视图按钮 26px
- 项目行：**仅鼠标悬浮该行**时 `+` 出现（点击后移出鼠标应消失）；点击打开空白 composer，**右侧聊天框顶栏工作目录同步变为该项目目录**，发一条消息后新会话落在该项目组内
- 会话行 `···`：悬浮无背景块、仅图标变深；菜单只剩 置顶/重命名/归档/删除（无「移动到项目」）
- 项目折叠 → 刷新页面 → 折叠状态保持
- 弹层圆角：视图切换下拉 / 智能体下拉 / 快捷设置 **外框与内部高亮圆角统一 8px**（全局规则 `workspace.css` 已从 16px 改 8px）

**手动验证清单（R30 新增项，`npm run dev`）**：
- 目录视图：**过长工作目录名悬浮该行时无缝循环滚动**（与会话行同款交互；移开即停，短名称仍省略号 + tooltip）
- 会话列表：**无滚动条时右侧保持 8px 留白**（行 hover 背景止于留白内，与导航行同缘）；滚动条在该留白内贴右缘滑出，**出现/消失时内容宽度不变**（可切换会话数量不同的智能体验证无位移）；滚轮滚动正常；右缘拖拽仍是调宽（已确认取舍）
- **默认工作目录组悬浮出现「在此新建」钮**（统计数让位）；点击后打开空白 composer，右侧聊天框工作目录选择器显示「默认工作目录」，发消息后新会话落回默认组
- 大数据量（多会话）下：悬浮会话行——让位过渡完成后标题开始匀速滚动，**不再周期性卡顿**；侧栏收起/展开动画明显更顺滑；若仍可感知卡顿，用 DevTools Performance 录制反馈，下一轮再上重手段（动画期冻结列表测量）
- **分区标题吸附（2026-11-11 裁决，R46 重构；验证项见 §4 R46 三条）**：R42 曾把标题行移出虚拟列表固定在上方，导致置顶标题与置顶数据被视图标题隔开（2026-11-13 用户反馈）；现标题行回归列表与数据相邻，吸顶改由 `.sbStickyHead` 浮层实现（`.sbListBody` 内绝对定位，`--sb-bg` 不透明底；`right: 8px` 与列表滚动条留白同缘）。实现与不变量见 §3.3「分区标题吸顶（R46）」。
- 置顶/重命名/归档/删除、视图切换、项目折叠、分区折叠等既有交互无回归
- （R31）通知钮：有未读 / 待审批时右上角出现**语义红点**（带底色描边环，悬浮时也清晰），无未读时为普通 Bell 无红点；红点出现/消失不影响按钮布局；light/dark 双主题下颜色正常
- （R32）**顶栏**：左侧 Logo + ClawPartner 字标 + 版本号，32px 内视觉平衡（深色主题无白块/白边）；右侧窗口三键不变；顶栏**不再有**收起/搜索按钮
- （R32）**底栏动作组**：顺序 通知 → 设置 → 收起；点击收起 → 48px rail **只显示「展开钮 + 头像」**（展开钮在头像上方，无通知/设置）；点击展开钮还原宽度与完整底栏
- （R32）**搜索入口**：悬浮「会话 / 工作目录」分区标题行 → 视图切换钮左侧浮现搜索钮（**无布局位移**）；点击打开搜索浮层（Esc/遮罩关闭）；移出鼠标按钮隐去；「置顶」分区标题行无搜索钮
- （R32）**导航图标**：定时任务=闹钟勾选、技能=星芒、知识库=书本文本、项目=用户群（lucide 样式，16px）
- （R32）**行尾对齐**：分区标题视图切换钮 / 会话行 more / 项目行新建钮的图标中心在同一条垂直线上（距右缘一致），悬浮时按钮不推挤其他元素
- （R32）**设置页**：顶栏品牌信息正常展示（不再禁用/隐藏任何顶栏内容）；设置页无聊天侧栏（既有行为）
- （R33）**顶栏品牌**：Logo 28px / 名称 22px / 版本号 12px 且与名称字标下缘基线对齐；展开侧栏时左内边距 13px、收起时 11px（切换侧栏可见品牌整体微移）
- （R33）**目录视图**：项目行会话统计数数字中心与标题行视图切换图标同一条垂直线
- （R33）**收起钮图标**：始终为 `panel-left`，收起/展开不换图标（aria-label 仍随态切换）
- （R33）**搜索浮层**：打开后距页面顶部约 **72px**（不再贴顶；120→72px 为用户二次微调终稿）
- （R34）**顶栏**：名称 20px，名称+版本号整体与 Logo（28px）中线重合；版本号基线与名称字标底缘同线（视觉上"跟文字底部对齐"）
- （R34）**目录视图一键全部收展**：悬浮「工作目录」标题行 → 搜索钮前方出现双态按钮（全展开时显示"收起"图标，存在折叠组时显示"展开"图标）；点击一次收起全部项目、按钮翻转为展开图标，再点恢复全部展开；刷新后状态保持；列表视图 / 置顶分区无此按钮
- （R35）**设置侧栏**：智能体配置组出现 文件 / Agent 统计 / 检查点；全局设置组出现 会话；点击均在设置壳内打开（侧栏不切换）
- （R35）**语音转写**：设置侧栏不再出现；直接访问 `/settings/voice` 自动回落到通用设置
- （R35）**通用设置页**：不再渲染「侧边栏」配置模块（编辑态 / 已显示入口区域整体消失）
- （R35）**隐藏入口备忘**：隐藏/恢复设置项 → 增删 `pages/SettingsCenter/index.tsx` 的 `HIDDEN_SETTINGS_IDS` 条目；恢复侧栏配置模块 → 去掉 `GeneralSettings.tsx` 中 import 与 section 的注释
- （R36）**聊天侧栏**：技能之后出现「工作区」（layout-grid 图标），点击进入文件页；设置中心不再有「文件」
- （R36）**模型菜单开关**：接口 `enabled=false` 时设置侧栏不出现「模型」；`true` 时出现；接口不通时仍显示
- （R36）**扩展页**：直接打开 `/market` 默认展示 Skills 内容，头部无「应用 / 插件 / Skills」切换器；应用中心仍保留切换器
- （R36）**扩展配置组**：设置侧栏不再出现「扩展设置」分组（插件设置页直链仍可打开）
- （R36）**后续开关位置**：模型开关接口 → `src/api/modules/featureFlags.ts` 的 `MODELS_UI_ENABLE_PATH`（`GET /models/ui-enable`）；扩展配置组 → `pages/SettingsCenter/index.tsx` 的 `SHOW_EXTENSION_SETTINGS_GROUP`
- （R37）**顶栏窗口三键**：Electron 壳内点击应真实最小化 / 最大化↔还原 / 关闭；Web 或 Tauri（无桥）下仅打印占位日志；桥方法抛错时只 warn、不报错不白屏
- （R37）**桥契约备忘**：preload 把三方法挂在 `window.qwenpawDesktop`（或 `CMBPalBridge`），与 `selectDirectory` 同一对象；方法名固定 `minimizeWindow / toggleMaximizeWindow / closeWindow`
- （R38）**顶栏拖拽**：Electron 无边框窗口内，按住顶栏任意非按钮区域可拖动窗口（含品牌区与空白区）；三键点击不受影响；双击拖拽区由壳原生切换最大化
- （R38）**浏览器 / Tauri**：拖拽属性被忽略，无副作用；后续在顶栏新增交互元素时须补 `-webkit-app-region: no-drag`
- （R39）**webview 拖拽**：壳实现 `startWindowDrag/endWindowDrag` 后，按住顶栏可拖动宿主窗口（16ms 光标跟随）；抬起 / 窗口失焦 / Windows 左键抬起消息均结束拖拽；双击顶栏切换最大化
- （R39）**模式自检**：顶栏有 `data-manual-drag="true"` 即手动模式（此时 CSS `drag` 失效、事件不被吞）；无该属性则走原生 CSS 拖拽
- （R40）**默认视图**：清空 `cpd.sidebar.view` 后刷新 → 会话区默认「目录视图」；手动切到列表并刷新 → 保持列表
- （R40）**纵向节奏**：智能体选择器上方 4px；「新建任务」上下各 2px（与导航项行距一致）；切换折叠态无异常
- （R41）**通知钮图标**：无论有无未读，图标始终是 Bell（不出现 BellDot）
- （R41）**红点联动**：在收件箱点「全部已读」/ 单条已读 / 删除消息后，侧栏红点应立即消失或减少，不需要离开页面再回来
- （R41）**兜底**：红点仍按 6s 轮询校正；接口失败时保持上一次状态、不闪烁
- （R44）**新未读点亮**：清空红点后，让后端再产生一条未读（触发任务 / 新推送）→ 若收件箱页开着，红点应几乎同时出现；页面关着则最多 6s 内出现
- （R44）**回焦校正**：把窗口最小化一段时间、期间产生未读，再切回窗口 → 红点立即出现，不等下一轮轮询
- （R44）**不误报**：已读 / 删除导致未读下降时不重复触发（下降仍由 `qwenpaw:inbox-read` 负责），红点不闪回
- （R46，取代 R42 三项）**分组顺序**：置顶任务标题紧贴其会话数据（标题 → 数据 → 视图标题 → 视图数据），不再出现「置顶数据挂在视图标题下方」的数据割裂
- （R46）**分区标题吸顶**：滚动时当前分区标题吸在列表顶部（视图切换 / 搜索 / 一键收展仍可点）；置顶数据滚完后，「会话 / 工作目录」标题向上把置顶标题顶走并接管吸附；全程顶部至多一个标题
- （R46）**区块间距 / 右侧留白**：列表顶部与导航区间距 8px 保留；吸顶标题右缘与下方行 hover 背景右缘齐平（8px），吸附时不遮住右侧滚动条；滚动到底部无浮层残留
- （R49）**状态矩阵**：待审批 + 历史失败 → 只显示警示；运行中 + 历史取消 → 只显示 Loader；失败 + 未查看 → 只显示失败；完成 + 未查看 → 绿勾；正常 → 无状态图标
- （R49）**独占态**：待审批 / 运行中的行悬浮不出现 more；失败/完成行悬浮出现 more 并正常打开菜单
- （R51）**取消态无图标**：手动取消一个正在运行的会话 → 该行不出现任何状态图标（无 CircleSlash、也不得冒出完成绿勾），与普通会话行视觉一致；悬浮该行 more 按钮正常出现、菜单可打开
- （R51）**取消后重新运行**：取消过的会话再次发消息 → 正常进入运行中 Loader → 完成后按 completed/failed 规则展示，不受历史取消影响
- （R52）**置顶空组**：自定义目录只有一个会话时置顶它 → 目录组仍在（计数 0）、展开显示「暂无任务」、悬浮组行「在此新建」可点并在该目录建会话
- （R52）**取消置顶回组**：取消置顶后会话回到所属目录组（缩进行），「暂无任务」占位消失
- （R52）**零会话目录不出现**：仅创建/选择过、从未有会话的目录不得出现在目录视图（O9 边界）
- （R50）**切走会话仍能看见待审批**：在某会话触发工具/文件审批 → 切到其他会话（或收件箱等页面）→ 侧栏原会话行显示「待审批」而非「运行中」；批准 / 拒绝 / 超时后一个 6s 轮询周期内恢复正常
- （R50）**跨 agent 隔离**：agent A 存在待审批时切到 agent B，B 的侧栏不应出现任何「待审批/待确认」行；切回 A 后恢复显示（全局收件箱仍可看到该审批，属预期）
- （R43）**标题行内边距**：分区标题行左右内边距均为 10px，标题文字左缘与右侧动作钮右缘分别和下方会话行的文字 / 图标边缘齐平；行高仍 32px（上下 3px）

**性能优化待办（2026-11-11）**：侧栏 / 路由切换性能诊断与方案已归档 `pal_sdd/feat_sidebar_perf/perf-plan.md`（**未实施**，待单独立项；含 P0/P1/P2、风险规避与测量方法）。

**完成阶段后**：更新 §2 进度表 + §3.3 决策 + §5 变更历史，**并同步 PLAN-V2 §4 状态标记**（两处一致即交接就绪）。

---

## 5. 变更历史

| 日期 | 变更 | 操作者 |
|---|---|---|
| 2026-10-16 | 方案定稿：README（源码分析 + M0–M5 实施方案）+ 本交接文档；未动源码 | Claude（方案会话） |
| 2026-10-16 | 吸收用户四点补充：D4 更新为单一新目录+语义命名（两栏独立互不引用）；M1 增加前置通读任务；新增 D9（项目视图=新功能，动态目录分组方案，溯源 README §4.4）与 M3 前后端拆分；新增 spec 契约 `.trae/specs/refactor-sidebars/`；明确暂不实施 | Claude（spec 会话） |
| 2026-10-16 | 按用户反馈修订：D4 目录定为 `console/src/layouts/SideBar/`；项目视图深读源码后定稿 D9-A 最终设计（新增 pending 机制复用 C2、方案三路对比、D10 组名/默认组规则、O9 无空项目登记）；完成**需求 vs 源码全量差距分析**（A 类样式 10 / B 类交互 13 / C 类新功能 6，README §4.5 留档）；阶段划分维持 M0–M5；spec/tasks/checklist 同步更新；仍未动源码 | Claude（spec 会话） |
| 2026-10-16 | 二次自检补盲点：新增 **D11（移除用户分组入口，⚠️待用户确认，风险 R9）**、**D12（cron/subagents 平铺 + 来源标签）**、**O10（registry 动态导航偏离）**；新增 §5.5 i18n 文案清单（13 key）；C3 补「移动回默认工作区=DELETE override」与 pending 残留清理边界；修正 E2 验收项与 B10 打平表述一致性；spec/tasks/checklist 同步 | Claude（spec 会话） |
| 2026-10-19 | 用户裁决落档：**D11 确认移除**（R9 消解）、**D9-A 方案确认**、文档体系确认保留（spec 三件套 + README/HANDOVER）、文档结构不再调整；当前状态 = **方案定稿，停止实施，等待用户评审通过后通知启动 M0** | Claude（spec 会话） |
| 2026-10-24 | **P1 完成**：新侧边栏壳体落地——`cpd/components/ChatSidebar/`（桥接 token 作用域 + aside/resizer/main/scroll/foot 骨架 + 拖拽调宽 pointer capture + 拖拽中直改 DOM 松手落 state）、`useSidebarWidthPreference`（cpd.sidebar.width 持久化 + 越界钳制）、`sidebarTokens.ts`（JS 兜底常量，与 CSS 令牌同源注释互指）；MainLayout 接线替换（四要素留痕）；zh/en 补 `cpd.sidebar.resizeLabel`。踩坑记录：项目 ESLint 未配 `argsIgnorePattern`，未消费 props 用 `void props` 占位 + 注释；prettier 全量 warn 为 Windows CRLF 检出环境现象（1600 文件），新文件全绿、git diff 干净，非本阶段引入 | ZzNo1 |
| 2026-10-25 | **P2 完成**：壳体功能齐活——AgentSelectorRow（自建下拉，document mousedown 关闭，当前项品牌紫勾选）、新建对话品牌紫 CTA、SidebarNav（registry 管线复用 + 收件箱 NotificationBell + 折叠态 Tooltip）、SidebarFoot（用户行 + SidebarSettingsPanel Popover + 账号弹窗迁移）、useSidebarAuth；折叠动画纯 CSS（width 200ms + 行 padding + 文字 flex 归零 + 渐隐，isDragging 禁过渡，reduced-motion 降级）；管理员入口置滚动区下；`index.module.test.ts` 挂载点断言更新留痕；门禁全绿（专项 16/16、全量 5050 用例全通过、3 个 worker 超时单独重跑通过） | ZzNo1 |
| 2026-10-25 | **P3 完成 + 两轮修复**：ChatSessionList/SessionRow（分区/搜索/虚拟滚动/互斥槽位/四操作菜单）；修复轮：①会话行全部误判选中（`undefined === undefined` 缺守卫）②列表高度测量失败不渲染（加 320 兜底）③虚拟行改 memo+itemData ④空态分区头常驻（视图切换位）⑤数据链路集成测试 | ZzNo1 |
| 2026-10-25 | **P4 C1 完成（部分）**：后端 `ChatSummary` 3 字段（models/api，to_thread + 每请求一次 agent 配置，pytest 三态待环境）+ 前端类型链透传 + ViewToggle（list-filter + 品牌紫 check）+ useSidebarViewPreference（默认 list，旧键仅显式映射）+ dir 分组渲染（D10 口径/组序/折叠/嵌套缩进）+ 双视图测试；C2/C3 待做；HANDOVER §4 重写为新会话接手指南 | ZzNo1 |
| 2026-10-26 | **P4 完成（✅）**：C2 项目内新建（ProjectRow 悬浮新建钮 §3.7b + `pending("new")` 链路 + 父级 handleNewChat 接线）、C3 移动会话（SessionRow「移动到项目」子菜单 + SessionGroupDnd 复用 DnD + PUT/DELETE + refreshSessions 换组 + 提示）、项目展开持久化（`cpd.sidebar.projectCollapsed`）；i18n 5 个新 key；测试 18/18（C2 pending、C3 PUT/DELETE、折叠持久化重挂载）；踩坑：dnd-kit 自带 `role="status"` 与 spinner 撞角色（断言改 aria-label）、antd Dropdown 模拟常驻菜单文本需 testid 精确化；DnD 拖拽列入手动验证 | ZzNo1 |
| 2026-10-26 | **P4 验证回归修复**：`GET /chats` 500 —— `ChatSummary(**spec.model_dump(), status=status, …)` 中 `ChatSpec` 自带 `status`，Pydantic 抛 `multiple values for keyword argument 'status'`；修复为 `model_dump(exclude={"status"})`；新增 HTTP 级回归用例（TestClient 走完整 response_model）+ 真实解析函数冒烟（回落 `dirs=()` / override `.label` 与 api 取值一致）；**定位项目专用 conda 环境 `QP`，pytest 4/4 通过，解除"无 Python 环境"阻塞** | ZzNo1 |
| 2026-10-26 | **P4 验证反馈调整（第二轮，6 项）**：①导航白名单（只留定时任务/技能/收件箱，消费端过滤，registry 零改动）②分区标题行 26px（token + 虚拟行高常量同步）③会话行 more 悬浮去背景仅图标高亮 ④视图下拉圆角容器/选项统一 8px ⑤项目行新建钮 focus-within 时统计数让位（修重叠）⑥项目内新建 → 工作目录联动（侧栏广播 `qwenpaw:pending-project-dir-changed` + `SessionProjectDirectory` 监听 refresh，存量改动留痕）；新增导航白名单测试，壳体 6/6 | ZzNo1 |
| 2026-10-26 | **P4 验证反馈调整（第三轮，5 项修正）**：①技能菜单不显示——`filterSidebarMenuItems` 只放行固定项（仅 inbox）与勾选集，白名单须并入 `focusItemIdSet` 且按白名单顺序稳定排序 ②标题行还原（padding 12/4、去显式 height），改 `sbGroupHeadActions` 26px（行总高 42，虚拟行高同步）③新建钮移除 `:focus-within` 显示，仅 hover 显示（键盘 `:focus-visible` 保留）④**「移动到项目」整体移除**（项目=工作目录不可变更；删子菜单/DnD/API 调用/i18n/C3 测试）⑤下拉圆角改用 `qwenpaw-*` 双前缀并在容器层压平 16px（prefixCls=qwenpaw 导致上轮 `.ant-*` 选择器未命中）；门禁全绿 | ZzNo1 |
| 2026-10-26 | **P4 验证反馈调整（第四轮，3 项）**：①`openNewChat(preserveProjectDir?)` 拆分——菜单项「新建任务」清除 pending 目录（默认不关联项目），项目行「在此新建」保留，修复上次项目目录残留 ②分区标题行最终 32px（padding 4/4/2 + ViewBtn/Actions 26，虚拟行高同步）③**全局弹层圆角 16px→8px**（`src/styles/workspace.css` 的 `:is(popover/dropdown)` 规则，存量样式 + 留痕），`.sbViewMenu` 局部圆角覆盖全部还原；测试补「新建任务清 pending」断言，专项 18/18 | ZzNo1 |
| 2026-10-26 | **P5 完成（✅）**：SPEC §9 代码可验项逐条核对；cpd 模块修复 7 项（焦点环橘色泄露伞状规则 / 项目行图标 `Plus→MessageCirclePlus` / ViewToggle `aria-expanded` / 死代码弹层圆角清理 / `sbAgentPop` 10→8 / 字号令牌化 / reduced-motion 补 spinner 停转与行级过渡）；§9-5 dir 视图行距保持 2px 现状（用户裁决不改 SPEC 0，登记已验收偏离）；旧组件处置改判「保留源码仅做替换」（回切指引见 §4.x）；存量 lint `sessionApi/index.ts` 4 处清理（四要素留痕，+20/-4）；门禁 `eslint src/cpd` 0 error / `tsc -b` 通过 / `prettier(cpd)` 全绿 / 全量 vitest 486/486·5066/5066 通过（2 forks worker 超时偶发，单独重跑 18/18）；全仓存量 lint 63 文件约 200+ error 挂起另立任务（非本重构引入） | ZzNo1 |
| 2026-10-28 | 第十四轮：执行中 loading 标识修复——根因=数据断点（chatSpecToSession 不设 generating），消费点补 status 口径 + Loader + 品牌紫 1.5s（详见 ITERATIONS） | ZzNo1 |
| 2026-10-28 | 第十五轮：收件箱迁入底栏通知钮（Bell⇄BellDot / 待审批直达 approvals）+ 设置快捷钮 + 底栏三钮 32px；导航白名单收敛两项（详见 ITERATIONS） | ZzNo1 |
| 2026-10-29 | 第十六轮：智能体下拉卡片化初版（ds-card 三级结构），后判定档位选错（详见第十七轮） | ZzNo1 |
| 2026-10-29 | 第十七轮：智能体下拉改 **C+ 档**（72px/32tile/38 尾部槽/gap12）+ 交互移植（启用切换 / 长按置顶 / 失效回退 / 滚动）+ 会话行五态（error>pending>running>pin>more，完成 CircleCheck）+ **文档精炼**（新建 ITERATIONS.md，§3.3 压缩为现行规则）。门禁：专项 25/25 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-10-29 | 第十八轮：**错误态后端落地**（task_tracker outcome → mark_chat_finished 写 meta → ChatSummary 透传 → 前端 lastTurnOutcome，存量注释全保留）+ **卡片细节**（tile 38 齐平两行文字 / 第一行名称+右侧标识区（状态点·置顶·选中）/ 第二行描述 / ID 走名称 tooltip / 启停钮 28px 独立最右）。门禁：专项 25/25 · eslint 0 · tsc ✓ · prettier ✓ · pytest 同步 5/5。环境报备：QP 缺 pytest-asyncio，async 用例既存失败；**会话行错误态/待确认态待手动验证** | ZzNo1 |
| 2026-10-29 | 第十九轮：**会话列表防闪**（agent/owner 切换清空 store → 空态防抖 1.2s + 空窗 250ms 主动刷新，零存量改动）+ **搜索框隐藏**（`SHOW_SESSION_SEARCH=false`，实现保留）。门禁：专项 25/25 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-10-29 | 第二十轮：**术语统一「项目 → 工作目录」**（`projectsSection` / `projectView` / `defaultWorkspace`，zh+en）+ **折叠钮上移顶行**（与智能体选择器同行，`.sbTopRow`；`SidebarFoot` 移除折叠钮与 `onToggleCollapsed`/`collapsed` props，底栏只剩设置+通知）+ **折叠态试装新布局**（顶部展开钮 → 新建/导航图标 → 底部用户头像，点击仍弹设置菜单下拉；`.sbUser` 收 32px、`.sbUserText`/`.sbFootActions` 隐藏）。门禁：专项 25/25 · eslint 0 · tsc ✓ | ZzNo1 |
| 2026-10-30 | 第二十一轮：**视图下拉分组标题 + 目录视图改名**（`ViewToggle` 用 antd 分组项加「视图」小标题，选项「工作目录视图」→「目录视图」，勾选色改全局 `--app-accent-text` 修复 portal 内令牌失效）+ **快捷设置菜单精简**（存量 `layouts/SidebarSettingsPanel.tsx`：`QUICK_SETTINGS_VISIBLE` 统一开关暂时隐藏 头像管理 / 功能演示 / GitHub / 关于 QwenPaw / 外观中的桌面模式，四要素留痕，改 true 即恢复）+ 新增 `ViewToggle.test.tsx` 2 例。门禁：专项 6 文件 34 通过 2 跳过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-10-30 | 第二十二轮：**下拉对齐修复 + 主题色板对齐 CPD + 标题滚动修正**——①视图下拉分组列表 / 标题 / 选项行升 4 类权重覆盖 antd 运行时 `margin: 0 8px` / `padding 5px 12px`（选项被多缩进 8px、标题多 2px）；②`styles/tokens.css` 中性色板对齐 CPD 新版（canvas #F5F5F5｜content #FFF｜text #171717/#404040/#737373｜overlay 115,115,115·α｜暗色 #0E0E11/#18181B），品牌与状态色不动；③会话标题滚动：overflow 判定纳入悬浮压缩宽度、动画改整行 hover 触发、测量 rAF 合并。门禁：专项 10 文件 56 通过 2 跳过 · eslint 0 · tsc ✓ | ZzNo1 |
| 2026-10-30 | 第二十三轮：**品牌区还原 + 折叠钮归位 TopBar + 设置面板双卡片（含积分）**——①侧栏顶部恢复 Logo + 版本号（`cpd/assets/brand-logo.png`，去白底转透明 + 裁边，24px 高；折叠态隐藏）；②移除智能体行右侧折叠钮，顶栏 TopBar 承担收起/展开，保留其既有 `qwenpaw:sidebar-collapsed-changed` 监听并补注释；③快捷设置面板改双卡片（积分余额卡 + 菜单卡），新增 `cpd/api/pointsBalance.ts`（BASE=`http://open-assistant-hub-gateway.paasoa.cmbchina.cn`，userId 暂写死 80010344）与 `cpd/components/PointsBalanceCard`：每次展开请求一次、刷新再请求、失败兜底 0；同时把面板暖色硬编码对齐 `--app-*`、删除 dark-mode 分支。门禁：专项 7 文件 38 通过 2 跳过 · eslint 0 · tsc ✓ | ZzNo1 |
| 2026-10-31 | 第二十四轮：布局与面板尺寸微调——`sidebarMain` padding `0 8px`（去掉顶部 8px 留白）；`mainContentLayout` margin `0 8px 8px 0`、height `calc(100% - 8px)`（四要素留痕）；品牌 Logo 24→**36px**（行高 44）、版本号改为**行末右对齐**；设置面板宽 240→**232**、容器 padding 8→**6**、卡片 padding 6→**4**、卡片与二级浮层圆角统一 **8px**；积分卡改为「标签一行 + 余额与刷新钮同行」。门禁：8 文件 53 通过 2 跳过 · eslint 0 · tsc ✓ | ZzNo1 |
| 2026-11-01 | 第二十五轮（收口）：`.sbBrand` padding 0 / height 40 / margin-bottom 2；TopBar `.tbBtn` 宽 32→**30px**；积分卡标题前加 `Sparkle` 图标（16px，与菜单图标同左缘同色），查询态用**骨架条**替代「—」。侧边栏与顶部区域重构到此收口。门禁：12 文件 73 通过 2 跳过 · eslint 0 · tsc ✓ | ZzNo1 |
| 2026-11-01 | 第二十六轮（最终收口）：积分卡 `pointsValueRow` 两端对齐 + 标题字号 12→**13px**（与菜单项一致）；余额数字改为可跳转 `<a>`（`POINTS_DETAIL_URL` 暂留空，填值后经 `openExternalLink` 新标签打开）；设置页 `.stsBack` 去掉 margin-top 8px、设置内容卡 `.content` margin 改 `0 8px 8px 0`。门禁：11 文件 65 通过 · eslint 0 · tsc ✓ | ZzNo1 |
| 2026-11-02 | 第二十七轮：**会话分区折叠**（新增 `SectionHeader`，箭头在标题文字后、标题区整体可点；置顶/会话/工作目录三区可折叠，仅内存态、刷新恢复展开；折叠只隐藏分区内行，标题/统计数/视图切换钮保留；`flatRows` 层过滤，数据层零改动；未来协作项目分区加 `SidebarSectionKey` 即复用）+ **版本号右留白 6px**（`.sbBrandVersion` padding-right）+ 补齐壳体测试 `refreshSessions` mock。门禁：专项 6 文件 34 通过 + cpd 全量 16 文件 98 通过 · eslint 0 · tsc ✓ · prettier ✓；待用户手动验证折叠交互 | ZzNo1 |
| 2026-11-03 | 第二十八轮：**折叠切视图统一展开 + 分组行悬浮底色**——①`ChatSessionList` 在 `viewMode` 变化时清空 `collapsedSections`（`useRef` 跳过首次挂载），列表/目录视图互切后三区恢复展开；②`.sbGroupHead` 加 `--sb-fill-hover` 悬浮底色 + 8px 圆角，与会话行/项目标题行一致（行高 32 = 4+26+2）。新增「切换视图后三区统一展开」用例。门禁：cpd 16 文件 99 通过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-03 | 第二十九轮：**分区行内边距微调 + 知识库/项目入口**——①`--sb-group-head-pad` 4/4/2/10 → **3/4/3/10**（上下对称，总高仍 32，悬浮底色块不变形）；②导航白名单扩为「定时任务 / 技能 / 知识库 / 项目」，新增 `core.knowledge-base`（order 15）与 `core.projects`（order 16）菜单项、`/knowledge-base` 与 `/projects` 路由，页面为占位（`cpd/components/PlaceholderPage`），后续插件接管只替换页面模块。测试同步：路由清单 + 侧栏白名单 + 占位组件冒烟。门禁：cpd 17 文件 100 通过 · registry 通过 · eslint 0 error · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-05 | 第三十轮：**验证反馈优化（4 项）**——①项目行过长目录名与会话行统一循环滚动（`ProjectRow` marquee 三层结构，复用 `useTitleMarquee`，无错峰延迟）；②会话列表滚动条贴右缘 + 常驻留白（`.sbScroll` 右 padding 归零，`.sbVirtualList` 以 `scrollbar-gutter: stable` + 2px padding 常驻 **8px 留白**——无滚动条时即 8px 间距、滚动条在留白内滑出、显隐零布局位移；用户确认与 resizer 热区重叠取舍：滚动条纯指示器）；③默认工作目录组补齐悬浮新建钮（`handleNewInProject(path\|null)` null 分支清 pending + 广播，与菜单「新建任务」/ Picker「不指定工作目录」同语义，WorkingDirectoryPicker 零改动；统计数让位加 `:has` 守卫；C2 测试改写双钮断言）；④性能三连击：会话 3s 轮询引用稳定化（新 util `cpd/utils/sessionListSignature.ts` + 单测）+ `pendingApprovals` 6s 轮询内容守卫 + marquee 双阈值迟滞（防宽度过渡期副本抖动）+ 滚动启动 200ms 错峰 + `overscanCount` 10→6。门禁：cpd 19 文件 129 通过 · eslint 0 · tsc ✓ · prettier ✓；R30 手动验证清单已列入 §4 | ZzNo1 |
| 2026-11-05 | 第三十一轮：**底栏通知钮补通知红点**——用户反馈未读/待审批仅图标替换（Bell→BellDot）肉眼不可感知。通知钮右上角叠加 8px 语义错误色圆点（`--app-error` 双主题令牌）+ 2px 侧栏底色描边环（`--sb-bg`），按钮补 `position: relative`；红点装饰性（`aria-hidden` + `pointer-events:none`），静态表达不恢复已裁决移除的摇动动效；测试覆盖无未读/有未读/仅待审批三态。门禁：cpd 19 文件 130 通过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-05 | 第三十二轮：**顶栏 / 侧栏排版重构（4 项）**——①品牌区上移顶栏：`CPD_Logo.jpg`/`ClawPartner.jpg` 派生透明 PNG（去白底+反白混合+裁边，原 JPG 保留），TopBar 左区 = Logo 24px + 系统名称 18px + 版本号（11px/500/三级色），高 32px；新增 `cpd/hooks/useAppVersion`（模块级缓存单飞）；侧栏 `.sbBrand` 与旧 `brand-logo.png` 删除。②收起/搜索入口内迁：收起钮入底栏（顺序 **通知→设置→收起**，`PanelLeftClose/Open`），折叠态仅展开钮竖排于头像上方（foot 高度自适应）；搜索钮入分区标题行（视图切换钮前方，槽位常驻 + 悬浮显形零位移），`SessionSearch` 迁至独立组件目录；TopBar 移除 `actionsDisabled` 与设置页判断（MainLayout 接线清理留痕）。③导航图标：定时任务 `alarm-clock-check`/技能 `sparkles`/知识库 `book-open-text`/项目 `users`（SidebarNav 消费端覆盖，registry 不动）。④行尾对齐：三处动作图标中心线统一距右缘 20px。门禁：cpd 19 文件 135 通过 · eslint 0 · tsc ✓ · prettier ✓；R32 手动验证清单已列入 §4 | ZzNo1 |
| 2026-11-05 | 第三十三轮：**验收微调（4 项）**——①TopBar 品牌：Logo 28px / 名称 22px / 左内边距展开 13px、折叠 11px（重新监听折叠事件，仅视觉对齐）/ 版本号 12px 且与名称字标基线对齐（baseline 容器）；②项目行统计数右 padding 4→7px，数字中心对齐 20px 图标线；③收起钮图标回退固定 `PanelLeft`（撤销上一轮的 Close/Open 切换，用户裁决）；④搜索浮层定位根因修复：`var(--tb-h)` 在侧栏作用域缺失导致 top 失效贴顶 → 显式 `--ss-top: 72px`。导航图标"未生效"经代码+测试确认为 dev server 模块缓存（重启 `npm run dev` 即生效）。门禁：cpd 20 文件 147 通过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-05 | 第三十四轮：**品牌微调 + 一键全部收展**——①TopBar：名称 22→20px，名称+版本容器高度锁定 20px，与 Logo（28px）中线严格重合（此前偏高），版本号基线与字标底缘保持同线；②新增 dir 视图「一键展开/收起全部项目」：悬浮「工作目录」标题行时在搜索钮前方渲染双态按钮（全展开 → `Minimize2` 收起全部；存在折叠 → `Maximize2` 展开全部），点击直接提交折叠集合并持久化，不做逐组动画；与搜索钮共用槽位常驻 + 悬浮显形；i18n 新增 `expandAllProjects` / `collapseAllProjects`。门禁：cpd 19 文件 138 通过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-07 | 第三十五轮：**设置中心补入口 + 隐藏项**——①聊天侧栏维持白名单（用户裁决）；②`files`/`agent-stats`/`checkpoints` 入智能体配置组（随 selectedAgent），`sessions` 入全局设置组（全局 `/chats`）；③新增 `HIDDEN_SETTINGS_IDS` 隐藏机制（当前隐藏语音转写，直达路径回落 general）；④通用设置页侧边栏配置模块整节注释下线，3 个依赖测试 skip。门禁：SettingsCenter + cpd 28 文件 187 通过 / 3 skip · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-09 | 第三十六轮：**菜单调整二期**——①文件→工作区（聊天侧栏白名单第 3 位，layout-grid 图标，显示名走 `cpd.sidebar.workspace`），设置中心移除该页；②模型菜单接口开关（`featureFlags`：`GET /models/ui-enable` + `useModelsMenuEnabled` 失败默认展示）；③扩展页默认 Skills 并隐藏分段切换器；④扩展配置分组开关 `SHOW_EXTENSION_SETTINGS_GROUP=false` 隐藏；扩展分组相关 2 例测试 skip。门禁：cpd 20 文件 144 通过 · SettingsCenter/Market 12 文件 60 通过 5 skip · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-09 | 第三十七轮：**窗口三键对接 Electron**——新增 `desktopWindowControls` 适配层（复用 `QwenPawDesktopBridge`，方法与原生选目录同桥），TopBar 三键由占位日志改为调用桥；无桥/抛错降级；桥契约扩展三个可选方法；新增 4 例测试（TopBar 有桥/无桥 + 工具层 3 例）。门禁：cpd 21 文件 148 通过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-09 | 第三十八轮：**顶栏拖拽**——TopBar 声明 `-webkit-app-region: drag`，窗口三键区 `no-drag`；纯 CSS 方案，无 IPC；Electron 壳需无边框窗口。门禁：cpd 21 文件 148 通过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-10 | 第三十九轮：**webview 手动拖拽**——桥新增 `startWindowDrag/endWindowDrag` 可选能力；TopBar 在手动模式下 mousedown 上报屏幕坐标、mouseup/blur 结束、双击自实现最大化，并切 `no-drag` 防事件被吞；壳侧 IPC + cursor 轮询 + WM_LBUTTONUP 兜底。门禁：cpd 21 文件 150 通过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-11 | 第四十轮：**视图默认 + 纵向节奏**——默认视图改目录（无存储时 dir，旧键显式 date/none 保留 list）；智能体选择器 margin-top 4 / 新建任务上下 2px。性能优化诊断归档 `pal_sdd/feat_sidebar_perf/perf-plan.md`（暂不实施）。门禁：cpd 22 文件 154 通过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-11 | 第四十一轮：**通知钮状态联动**——图标固定 Bell（仅红点）；收件箱已读/删除派发 `qwenpaw:inbox-read`，侧栏即时重拉未读（全部已读先清零），新增并发守卫；测试覆盖图标断言、事件后红点消失、事件派发 detail。门禁：cpd + Inbox 31 文件 309 通过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-11 | 第四十二轮：**分区标题吸附**——标题行移出虚拟列表固定展示（告别"随会话滚走"），标题与导航区间距 8px、右缘同留 8px（与滚动条留白同缘）；虚拟列表仅承载数据行，滚动索引同步调整。门禁：cpd 22 文件 155 通过 · Inbox 9 文件 154 通过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-11 | 第四十三轮：**分区标题行内边距**——`--sb-group-head-pad` 3px 7px 3px 10px → **3px 10px**（左右对称、总高 32 不变，内容与行基元 10px 同缘）；同步标注图标中心线基线的偏移。**⚠️ 已被 R47 回调为 `3px 7px 3px 10px`**。门禁：cpd 22 文件 155 通过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-12 | 第四十四轮：**通知红点双向联动**——补齐「新未读点亮」：收件箱未读增长派发 `qwenpaw:inbox-unread`，侧栏即时重拉；侧栏新增 focus / visibilitychange 校正，避免后台节流导致红点滞后。门禁：cpd + Inbox 31 文件 313 通过 · eslint 0 · tsc ✓ · prettier ✓ | ZzNo1 |
| 2026-11-13 | 第四十五轮：**会话行 failed/canceled 状态拆分并降级**——①`error` 布尔拆为 `failed`（红圈叉不变）/ `canceled`（圈斜杠 + 深灰 --sb-text-secondary）两个独立 prop，i18n 新增 `sessionCanceled`（zh/en）；②两种状态降级出互斥槽位：渲染位置移至标题后（与 unseen 同位），悬浮时 more 菜单照常可达——行尾独占仅剩待审批/待确认与运行中；③`hasStatus` 挂载收窄为 `pendingKind`；数据链路零改动（后端 `last_turn_outcome` 本就区分三值）。新增拆分用例（图标 + more 可达）与待审批行 more 不可达回归断言。门禁：ChatSidebar 专项 6 文件 49 通过 · eslint 0 · tsc ✓ · prettier ✓；待重启后端手动验证报错/中断点亮 | ZzNo1 |
| 2026-11-13 | 第四十六轮：**分区标题吸顶重构**——R42 固定区方案导致「置顶任务标题与置顶数据被视图标题隔开」（数据割裂，用户反馈），按 WorkBuddy 参考重做：①标题行回归虚拟列表（删 `headerRows`/`flatRows` 与 `.sbSectionHead`），分组顺序恢复「置顶标题→置顶数据→视图标题→视图数据」；②吸顶改由 `.sbStickyHead` 浮层接管（react-window 行绝对定位，CSS sticky 无效）：`onScroll` + 行高前缀和二分定位，真实标题滚出顶部后浮层出现、被下一个标题压顶时向上位移，被覆盖的真实标题 `aria-hidden`；③吸顶状态仅在索引/位移变化时更新（分区内滚动零重渲染）；④新增 `cpd/utils/sidebarStickyHeader.ts` 纯函数 + 6 例单测，`HEADER_ROW_HEIGHT` 恢复并与 CSS 双同步；⑤顶部 8px 间距改由 `.sbListBody` margin-top 承担。门禁：ChatSidebar + utils 11 文件 90 通过 · eslint 0 · tsc ✓ · prettier ✓；待手动验证吸顶/压顶/分组顺序 | ZzNo1 |
| 2026-11-13 | 第四十七轮：**吸顶底色色差修复 + 标题内边距回调**——①吸顶条与菜单底色色差根因：`.sbStickyHead` 的 `z-index: 2` 与 MainLayout `.ambientLight`（品牌色环境光层，z-index 2、DOM 在侧栏前）同级且在后，浮层叠到环境光之上成裸色（截图实测吸附条 `#f5f5f5`、列表区 `#f1f1f5`）→ `z-index: 2 → 1`，环境光继续覆盖浮层，底色恒一致（仍高于列表行 z-auto）；②`--sb-group-head-pad` `3px 10px` → **`3px 7px 3px 10px`**（右 10→7px，行高 32 不变），图标中心线回到 R32 对齐基线几何。纯样式改动。门禁：prettier ✓ · ChatSidebar 专项回归通过；待手动验证 | ZzNo1 |
| 2026-11-16 | 第四十八轮：**终态标识互斥修复**——用户验证反馈：取消的会话重新发消息进入运行中后取消图标仍与 Loader 同屏（R45 降级后图标脱离 generating 分支）；且 failed/canceled/unseen 可叠加。修复：新增 `resolveTerminalStatus` 纯函数收敛终态标识——运行中一律不展示（仅 Loader、more 不可达）；非运行中按 failed > canceled > completed 只展示一种、与 more 共存；渲染由三处独立条件合并为单值三选一。新增 2 例回归测试。门禁：ChatSessionList 26/26 · eslint 0 · tsc ✓ · prettier ✓；待手动验证 | ZzNo1 |
| 2026-11-16 | 第四十九轮：**状态流转全链路审计 + 七态单一状态机**——状态源 6 路已逐项核对（generating 双口径带 idle carry-over 清理 / last_turn_outcome 透传 / unseen attention 对比 / pendingBySession root 上浮 / archived 列表过滤 / editing 行内覆盖），根因是渲染层三处条件链各自演化。修复：`resolveRowStatus` 七态状态机（approval > confirm > running > failed > canceled > completed > normal），槽位 / 槽外终态 / hasStatus 全部同源派生；待审批与终态并存时警示优先（补 R48 遗留边界）；新增 7 行全状态矩阵测试。门禁：ChatSessionList 27/27 · eslint 0 · tsc ✓ · prettier ✓；待手动验证矩阵 | ZzNo1 |
| 2026-11-18 | 第五十轮：**待审批匹配修复 + 跨 agent 隔离**——①根因：审批键是运行时 `session_id`，侧栏只按 `realId`（chat UUID）/`rootSessionId` 匹配，控制台会话两套 ID 永不相等 → 切走会话后仍显示「运行中」；匹配链补 `session.sessionId`（realId → sessionId → rootSessionId）；②`/console/push-messages` 返回全部 agent 的审批（全局单例，不按 X-Agent-Id 过滤），侧栏建图未按 agent 裁剪 → 与聊天页 `isApprovalInCurrentScope` 口径不一致，补 `owner_agent_id || agent_id === selectedAgent` 过滤（未就绪时不裁剪）。新增 2 例测试（真实双 ID + owner 优先级、跨 agent 不污染）。门禁：ChatSessionList 29/29 · eslint 0 · tsc ✓ · prettier ✓；待手动验证切会话/切 agent | ZzNo1 |
| 2026-11-25 | 第五十一轮：**取消态图标移除**——`resolveRowStatus` 六态收口，canceled 落位 normal 并压制 unseen（防绿勾补位）；删 CircleSlash 渲染 / .sbSessionCanceled / sessionCanceled i18n；测试断言重写。门禁：cpd 23 文件 172 通过 · eslint 0 · tsc ✓ · prettier（本轮文件）✓ | ZzNo1 |
| 2026-12-01 | 第五十二轮：**置顶空组保留**——dir 分组建组来源改为含置顶会话（组存在性="有关联会话"），组内只渲染未置顶、计数 0 时显示「暂无任务」占位，保住「在此新建」入口；零会话目录仍不出现。门禁：cpd 23 文件 174 通过 · eslint 0 · tsc ✓ · prettier（本轮文件）✓ | ZzNo1 |
| 2026-11-11 | **R40 分支级独立检视**：4 个独立检视上下文 + 机器门禁；tsc ✓ / eslint ✓；QP env 补装 pytest-asyncio 后实测 87 passed / 1 failed（`on_finished` 三参签名 vs 测试两参，待 B1）；产出问题全集 58 条（review_sidebar_refactor.md）与修复执行手册 B1–B10（fix-plan.md，含进度表与新会话开场白模板）；规约专项：12 处 WorkBuddy 署名、15 个 i18n key 缺 cpd. 前缀、R-V3 未报备、39 核心文件无审批登记；P2 债 15 条候选。**修复等用户通知后按手册批次执行** | ZzNo1 |
