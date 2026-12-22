# 独立检视记录 · sidebar_refactor 分支

- **检视人**：4 个独立检视上下文（后端 / 侧边栏组件 / 目录选择器 / 核心接线），均未参与编码
- **检视时间**：2026-11-11 11:00–11:20
- **检视范围**：分支 `zl_222_origin` 相对 `origin/main`（merge-base `5c56644a6`）的 13 个提交
- **规模**：888 文件 / +57324 −921；其中 762 文件、43451 行为 `a6453f62c docs(cpd)` 提交的设计资产，非检视对象
- **实际检视**：81 个逻辑文件（ts/tsx/py/less/css，排除测试与 `cpd/design/`）+ 35 个测试文件
- **提供的材料**：`git diff origin/main...HEAD`、改动文件清单、4 份团队规范（未提供作者方案说明）
- **未检视**：工作区未提交改动（`.gitignore`、`tauri.conf.json`、`cli/*.py` 等 19 项）、`cpd/design/**` 设计资产、`locales/*.json` 文案内容

## 客观门禁

| 检查 | 命令 | 结果 |
|---|---|---|
| TypeScript | `npx tsc -b --noEmit` | 通过，无错误 |
| ESLint | `npx eslint src/cpd --max-warnings=0` | 通过，无告警 |
| Python 单测 | `pytest tests/unit/app/test_task_tracker.py` | **未能执行**：本机无 pytest 环境（无 `.venv`） |

> 类型与 lint 干净，说明问题不在语法层，而在**运行时行为与契约一致性**上——这正是下面清单的重点。

## 总体判断

主路径（会话三态目录、agent 切换竞态防护、虚拟滚动、拖拽直改 DOM）设计有取舍、有注释，质量高于一般业务代码。**但当前状态不建议直接合并**：有 1 处会打红 CI 的后端契约破坏，2 处会让侧栏新增的目录/异常态**永不刷新**的比较函数遗漏，以及 3 处写操作失败后 UI 卡在坏状态。

---

## A. 必修（严重，7 条）

| # | 位置 | 发现 | 为什么是问题 | 改法 |
|---|---|---|---|---|
| A1 | `src/qwenpaw/app/task_tracker.py:337` + `tests/unit/app/test_task_tracker.py:139` | `on_finished` 由 2 参改为 3 参（新增 `outcome`），测试回调仍是 `(run_key, finished_at)` | 调用时抛 `TypeError`，被 338 行 `except Exception` 吞掉 → `completions` 恒为空 → `test_attach_or_start_reports_completion_before_becoming_idle` 必然失败。同构问题见 `tests/unit/app/routers/test_console_chat_task.py:97` 的 fake | 两处测试回调补第三参；补一条断言 `outcome` 取值的用例。**不要**用 `except TypeError` 做兼容回退 |
| A2 | `console/src/pages/Chat/sessionApi/index.ts:1428-1446` | `isSessionListEqual` 未比较本次新增的 `projectDir / projectDirSource / projectDirLabel / lastTurnOutcome` | 仅目录变化时判定「无变化」，返回上一次的旧数组；下轮仍判等 → 侧栏目录分组永久停在旧值，不是闪一下 | 比较条件补齐 4 个字段，字段清单与 `cpd/utils/sessionListSignature.ts:34-41` 对齐 |
| A3 | `console/src/layouts/useSidebarSessionListData.ts:33-44` | `sessionsEqual` 同样未比较上述 4 个字段 | 3s 轮询判等后不 `setSessions / syncSessionsGlobal`，cpd 侧栏直读 store 的目录视图与失败徽标都不刷新 | 同上；更彻底的做法是核心复用 `buildSessionListSignature`，避免两处字段清单各自漂移 |
| A4 | `console/src/layouts/useSidebarSessionListData.ts:287` → `SessionRow.tsx:150` | `await chatApi.deleteChat(backendId)` 无 try/catch，菜单里 `onDelete()` 也无 catch | 删除失败 → unhandled rejection；无提示、列表不刷新、行还在，用户以为「点了没用」 | `handleDelete` 内包 try/catch，失败 `message.error`；`SessionRow` 的 `handleMenuClick` 用 `void onDelete().catch(...)` 兜底 |
| A5 | `console/src/layouts/useSidebarSessionListData.ts:350-355` | `await chatApi.updateChat` 无捕获，且 `setEditingSessionId(null)` 写在 await 之后 | 重命名失败 → 输入框永久停留编辑态，该行无法再操作，且无提示 | 改 `try/catch/finally`，`finally` 里无条件清编辑态；catch 给失败提示 |
| A6 | `console/src/cpd/components/ChatSidebar/AgentSelectorRow.tsx:186-187`（置顶同构 `:213-214`） | `finally { await refreshAgents(); setTogglingAgentId(null); }` 顺序颠倒 | `refreshAgents` 抛错时清理语句不执行 → `togglingAgentId` 恒非空 → 该 agent 之后所有启停永久禁用；调用点 `void handleToggleAgent(...)` 无人接拒绝 | 顺序改为先 `setTogglingAgentId(null)`，再 `void refreshAgents().catch(() => {})` |
| A7 | `console/src/api/modules/projectDirectory.ts:107-132` + `WorkingDirectoryPicker/index.tsx:239` | `uploadZip` 用裸 `fetch`，无 `signal`、无超时；配合 `message.loading(..., 0)`（永不自动关闭） | 上传卡住/断网时 Promise 不 settle → loading 遮罩与 `isImporting` 永久为 true，新建/导入按钮从此不可用，只能刷新页面 | `uploadZip` 接受 `signal`；`importLocalDirectory` 内建 `AbortController` + 超时定时器，`finally` 里关闭 loading；超时给明确文案 |

## B. 应修（一般，按模块）

### B1 后端 `src/qwenpaw/app/`

| # | 位置 | 发现 | 改法 |
|---|---|---|---|
| B1.1 | `chats/api.py:344-345` | `except Exception: agent_dir, agent_dirs = None, []` 无日志。配置损坏时全部会话静默退化成 `workspace_fallback`，侧栏把几百个会话并进默认组，零线索 | `logger.warning("agent config load failed agent_id=%s", ..., exc_info=True)` |
| B1.2 | `chats/api.py:365-368` | 单条 meta 解析失败 `pass`，定位不到哪个 chat | 至少 `logger.warning(..., spec.id, exc_info=True)` |
| B1.3 | `task_tracker.py:311-322` | `failed` 仅在异常逃出 `stream_fn` 时置位；而 console 主链路 `channels/console/channel.py:555` 把异常转成错误事件后**正常返回** | 新字段在「模型报错/限流」这类最常见失败上会落成 `completed`，侧栏显示「完成」——信号在最需要时是错的。建议在消费循环里判定流内是否产出 error 事件 |
| B1.4 | `chats/api.py:390`（注释）、`:353-360` | 注释称「纯路径计算无磁盘 IO」，实际每个会话都 `resolve()` + `stat()`，且对同一 workspace 重复 stat | 无 override 的会话共用一次解析结果；结果按 `(agent_id, meta 签名)` 加 TTL 缓存；注释改成事实描述 |
| B1.5 | `chats/api.py:335-337` | 逐条 `await tracker.get_status()`，每条取一次 `asyncio.Lock` | 加 `get_statuses(ids)`，一把锁内遍历返回 |
| B1.6 | `chats/api.py:291` | `GET /chats` 批量下发服务端绝对路径，且 `user_id` 过滤可选（默认返回全部会话） | 明确权限边界：只对有权会话返回，或列表只给 label、绝对路径留给 detail |
| B1.7 | `models.py:209` / `manager.py:411` | `outcome` 是裸 `str` | 改 `Literal["completed","failed","canceled"]`，避免拼写错误静默失效 |
| B1.8 | `routers/project_directory.py:459` | create/import/upload 新增 `activate`，同文件 `clone` 仍无条件 `_save_project_dir` | 同一 router 出现两套语义；给 `CloneProjectRequest` 补同名开关，或在 docstring 声明 clone 不在豁免范围 |

### B2 会话数据与输入链路

| # | 位置 | 发现 | 改法 |
|---|---|---|---|
| B2.1 | `pages/Chat/index.tsx:3733-3735` | 新增 `clear: true`：`beforeSubmit` 一过就清空输入框；请求失败只回滚乐观消息，不回填草稿 | 失败分支用 `pendingDirectInputRef.current.original` 回填，或退回「请求被接受后再 clear」 |
| B2.2 | `pages/Chat/sessionApi/index.ts:1864` | 新建会话时同步读 `sessionStorage.getItem`，在 try 之外。storage 被禁用/受限 WebView 抛 `SecurityError` → **新建会话整体失败** | 包 try/catch，异常时视为无 pending |
| B2.3 | `pages/Chat/sessionApi/index.ts:1870` | `optimisticSessionDirs` 只增不减，用户显式改回默认目录后会被旧 pending 再覆盖 | 用户显式清空/切换时 `delete` 该条；加 TTL |
| B2.4 | `stores/sessionListStore.ts:102` | `publishSessionsToStore` 把 `sessionApi` 内部数组引用直接塞进 store | 传 `[...sessions]`；注释写明与 `syncFromLibrary` 的优先级 |
| B2.5 | `layouts/SidebarSettingsPanel.tsx:452-571` | 为侧栏改版重排核心面板 243 行；该面板唯一活跃消费方是 cpd 的 `SidebarFoot` | 在 cpd 新建面板组件，核心回退（见 D2） |

### B3 侧边栏组件 `cpd/components/ChatSidebar/`

| # | 位置 | 发现 | 改法 |
|---|---|---|---|
| B3.1 | `ChatSessionList.tsx:398-426` | `lastNonEmptyRef` 跨 agent 共享，切 agent 时不清空 | 切 agent 时清空快照并重置 `emptyConfirmed` |
| B3.2 | `index.tsx:257-272` | 挂载时主动预取，无 `isActiveOwner` 守卫，与列表首拉、空窗补拉重复 | 删除该预取（列表已自拉且带 owner 守卫） |
| B3.3 | `ChatSessionList.tsx:411-418` | 列表空时 250ms 后无条件补拉 | 仅在「刚发生 agent 切换」时补拉（比较 previousAgent ref） |
| B3.4 | `ChatSessionList.tsx:727-751` | 所有项目共用一个 `projectAnimTimerRef` | 140ms 内先后折叠 A、B 时，A 的 `commitProjectCollapsed` 永不执行 → 视觉收起但状态仍是展开。改 `Map<string, timer>` |
| B3.5 | `ChatSessionList.tsx:836-887` | `rowData` 里带 `editValue`，每敲一个字符换引用 | 全可视行（约 26 行）重渲染。编辑草稿移出 itemData，由命中行自持 |
| B3.6 | `ChatSessionList.tsx:360-367、399` | 渲染期写 ref（`stableSessionsRef`、`lastNonEmptyRef`） | 渲染函数应纯；改 `useSyncExternalStore` 或挪到 effect |
| B3.7 | `ChatSessionList.tsx:673-687、703-718` | 在 `setCollapsedProjects` 的 updater 内写 localStorage | updater 必须纯，StrictMode 会写两次盘。挪到 updater 外或 effect |
| B3.8 | `ChatSessionList.tsx:924-927` | 列表拉取失败只落「暂无会话」空态 | 用户会误判数据被清空。加 error 态与重试按钮 |
| B3.9 | `index.tsx:209-254` | 轮询 `catch {}` 全吞；标签页隐藏时仍 6s 一次 | catch 打一条带端点与原因的日志；回调开头判 `document.visibilityState` |
| B3.10 | `index.tsx:376-408` | 拖拽只在 `pointerup` 清理，无 `pointercancel`、无卸载清理 | 抽 `useSidebarResize`，补 `pointercancel` 与 effect cleanup |
| B3.11 | `index.tsx:132-133` | `useSidebarStore()` / `useAgentStore()` 整体订阅 | agent store 任一字段变化都重渲染整个侧栏。改选择器订阅 + `React.memo` |
| B3.12 | `ChatSessionList.tsx:128-249、929-943` | 虚拟行以 index 作身份，`FlatRow.key` 未用于 React key | 列表每 3s 可能重排，行内 state（`menuOpen`/`infoOpen`）与已打开菜单会挂到别的会话。改 `key={row.key}` |
| B3.13 | `AgentSelectorRow.tsx:246-269、366-371` | `role="menu"`/`menuitemradio` 但条目不可聚焦、无方向键、无 Esc | 键盘用户无法选择任何 agent。补 roving focus + Escape，或改用 antd Dropdown |
| B3.14 | `AgentSelectorRow.tsx:162-170、191-216` | 置顶/启用乐观更新失败只提示不回滚 | catch 里显式回滚，不要依赖 finally 的 refresh |
| B3.15 | `hooks/useTitleMarquee.ts:63-110` | observer 只在 `[name]` 变化时建立；行进入编辑态时被观察节点被卸载重建 | observer 盯着已卸载节点 → 新节点永不测量，溢出判定失真。editing 入依赖，或改 callback ref |
| B3.16 | `SessionRow.tsx:222-233` | 重命名 Enter 提交无 IME 判断，不支持 Esc | 中文用户选词回车会提交半截名字。加 `event.nativeEvent.isComposing` 判断 + Esc 取消 |
| B3.17 | `SessionRow.tsx:201-221`；`ProjectRow.tsx:41-55` | `role="button"` 的 div 内嵌真实 `<button>` 与 `<Input>` | 嵌套交互控件对读屏非法；行容器改普通 div，标题区抽成真 button |

### B4 目录选择器与上传

| # | 位置 | 发现 | 改法 |
|---|---|---|---|
| B4.1 | `utils/folderImport.ts:65-77` | `prepareFolderImport` / `buildFolderZip` 对文件数、单文件、总大小、深度均无上限；JSZip 在主线程压缩，`File` 全驻内存 | 选到含 `vendor`/`target`/大二进制（`node_modules` 只过滤固定名单）的目录会卡死或 OOM。加 `MAX_IMPORT_FILES` / `MAX_IMPORT_BYTES`，超限提示改用桌面端 |
| B4.2 | `utils/folderImport.ts:21-25` | `shouldSkipFolderPath` 对**每一段**路径做黑名单匹配，包含用户选中的顶层目录名 | 选名为 `build`/`dist`/`venv`/`.cache` 的目录时全部文件被过滤，返回 null → 提示「空文件夹」，其实文件都在。过滤时跳过 `segments[0]` |
| B4.3 | `WorkingDirectoryPicker/index.tsx:232-245` | 导入前只用打开面板时的 `directories` 快照查重；后端 `upload-zip` 用 `mkdir(exist_ok=True)` + `extractall` | 列表过期时同名目录被合并覆盖，产出混合项目且不可回滚。导入前先 refresh；后端 `exists()` 时返 409 或临时目录 + 原子 rename |
| B4.4 | `WorkingDirectoryPicker/index.tsx:214-219` | 原生选择返回的任意绝对路径直接写入 pending，不校验存在/是否目录 | 后端要等首条消息才 `is_dir()` 校验，失败只 `logger.warning` 丢弃 → UI 显示该目录、对话实际跑在默认目录 | 写入前先调 `browseDirs(path)` 或轻量 stat 接口确认 |
| B4.5 | `utils/localDirectoryPicker.ts:29-87` | 浏览器兜底 Promise 无兜底 settle：`focus` 只监听一次，`cancel` 并非所有内核都派发；1500ms 兜底会把大目录 change 晚到误判为取消 | Promise 永不 settle → 外层 `isImporting` 永久 true；误判 → 用户选了目录却什么都不发生。加总超时 + 超时时仍检查 `input.files` |
| B4.6 | `WorkingDirectoryPicker/index.tsx:20、75-83` | `PENDING_CHANGED_EVENT` 为全局 window 事件，payload 不含 agent/session | 任一选择器改选，所有挂载中的选择器都重跑 `refreshCurrent`（N 份串行请求）。事件 detail 带 `{agentId, sessionId, chatId}` 后比对 scope |
| B4.7 | `pages/SettingsCenter/SettingsSidebar/index.tsx:60-90` | 拖拽只处理 `pointerup`，无 `pointercancel`/`lostpointercapture`/卸载清理 | 触摸被系统中断时 `isDragging` 类残留、宽度不落盘、监听常驻。补收尾函数与 cleanup |
| B4.8 | `components/SessionSearch/index.tsx:221-251` | 搜索结果整表渲染，每行渲染期调 `formatDate`（内部 `dayjs()`） | 上千条时每次按键重建上千 DOM + 上千次日期解析。接虚拟化或 `slice(0,200)`；结果按 `updatedAt` 建 Map 缓存 |

### B5 日志与开发残留

| # | 位置 | 发现 | 改法 |
|---|---|---|---|
| B5.1 | `utils/desktopWindowControls.ts:37` | 无桥时每次点击窗口三键执行 `console.log` | 删除；需要保留降为 `console.debug` 并在入口判一次环境 |
| B5.2 | `components/PointsBalanceCard/index.tsx:46-48` | 失败分支完全静默，不区分 401/超时/跨域 | 打一条只含状态码与错误名的 warn；401 单独走「未登录」文案 |
| B5.3 | 多处 `catch {}` | 侧栏、搜索、设置侧栏的失败零记录 | 至少一条带端点与原因的 `console.warn`（不含会话内容与路径） |

## C. 建议（可选）

| # | 位置 | 发现 |
|---|---|---|
| C1 | `ChatSessionList.tsx:407、416、737-748` | 1200/250/140/220 等毫秒值写在调用点；`GROUP_HEADER_HEIGHT` 注释写 36 而常量是 32 |
| C2 | `ChatSessionList.tsx:48-49、454-471、523-553` | `SHOW_SESSION_SEARCH=false` 恒假，但 `searchQuery`/`filteredSessions`/搜索结果 JSX 约 70 行全保留，每轮白算两次全量 filter |
| C3 | `index.tsx:30-33`、`localDirectoryPicker.ts:5-8`、`useWorkingDirectories.ts:21-24` | `directoryName` 同一实现复制三份 |
| C4 | `useWorkingDirectories.ts:26-31` | `pathKey` 强制 `toLowerCase()`，大小写敏感平台会把两个目录合并 |
| C5 | `SessionSearch/index.tsx:143-156` | 空结果时 `Math.min(length-1, index+1)` 会把 `activeIndex` 置为 −1，靠 `undefined` 偶然兜住 |
| C6 | `SessionSearch/index.tsx:46-59` | 打开即拉列表，与 store 3s 轮询重复；失败静默 |
| C7 | `TopBar/index.tsx:61、73-85` | 渲染期读全局桥；拖拽只监听 `mouseup`/`blur`，卸载不 `endWindowDrag` |
| C8 | `PointsBalanceCard/index.tsx:34-52` | 卸载只置 `aliveRef`，不 abort 在途请求 |
| C9 | `api/pointsBalance.ts:70-72` | 非 2xx 统一抛同一 Error，不区分状态码 |
| C10 | `SettingsCenter/index.tsx:480` | `matchingItems`/`visibleGroups` 每次渲染重建，未 memo |
| C11 | `SettingsCenter/GeneralSettings.tsx:543-545` | 整段 `<section>` 与 import 注释保留，违反「注释掉的旧代码删掉」 |
| C12 | `features/project-directory/SessionProjectDirectory.tsx:274` | 跨模块 DOM 事件名裸字符串（生产者 `ChatSessionList.tsx:785`），改名即静默失效 |
| C13 | `MainLayout/index.tsx:92` | 路由表无 `*` 兜底（存量）；新增占位页无开关/权限 |
| C14 | `pages/KnowledgeBase/index.tsx:13`、`pages/Projects/index.tsx:13` | `defaultTitle` 硬编码中文；ja/ru/id/pt-BR/vi 缺 `nav.*` 与 `cpd` 命名空间（CI 不拦） |

## D. 流程与合规

| # | 事项 | 结论 |
|---|---|---|
| D1 | **核心目录改动** | 39 个非测试文件落在 `src/qwenpaw/` 与 `console/src/`（`cpd/` 以外）。按 `cpd-extension-over-core-edit` 走第 4 路，需审批人（杨严兵/焦笑/杨洋）任一人同意 + `acceptance_` 登记。当前 `pal_sdd/` 下无该特性目录，**未见审批记录** |
| D2 | **可用 cpd 扩展替代的核心改动** | 9 处：`builtinMenu.ts:159` 与 `builtinRoutes.tsx:178`（已有 `window.QwenPaw.menu.add` / `route.add` 插槽）、`api/modules/featureFlags.ts`（纯新增文件）、`pages/SettingsCenter/useSettingsFeatureFlags.ts`（纯新增）、`SidebarSettingsPanel.tsx`（唯一消费方是 cpd `SidebarFoot`）、`KnowledgeBase/index.tsx` 与 `Projects/index.tsx`（占位页可走 route.add）、`SettingsAgentSelector.tsx`（已有 `agentSelectorSlot`）、`SessionProjectDirectory.tsx`（监听逻辑可落 cpd） |
| D3 | **四要素留痕署名** | 12 处写成 `[WorkBuddy|...]` 而非 git 账号名 `ZzNo1`：`App.tsx:106`、`builtinMenu.ts:159`、`builtinRoutes.tsx:178`、`SidebarSettingsPanel.tsx:78/404/461/509/532`、`themePresets.ts:10`、`sessionApi/index.ts:342/392/1802`、`SessionProjectDirectory.tsx:264`（另有 `layouts/index.module.less:1499`、`layouts/index.module.test.ts:44/50/52` 同问题） |
| D4 | **缺四要素注释的核心改动** | `api/types/chat.ts:32-39`、`stores/sessionListStore.ts:94-103`、`useSidebarSessionListData.ts:70-77`、`api/modules/featureFlags.ts:1-21`、`useSettingsFeatureFlags.ts:1-31`、`KnowledgeBase/index.tsx:1-16`、`Projects/index.tsx:1-16`、`MarketplaceHeader/index.tsx:19-24`、`Chat/index.tsx:3733-3735` |
| D5 | **四份文档** | `pal_sdd/feat_sidebar_refactor/` 此前不存在，`prd_`/`design_`/`test_`/`acceptance_` 均缺。已有 `docs/design/sidebar-refactor/{PLAN-V2,HANDOVER,ITERATIONS}.md` 可作 design 素材，但不满足「特性资产」要求 |

## E. 修复优先级

1. **先修 A1**（CI 必红），否则后续验证都跑不动。
2. **A2/A3** 是本次「目录分组 + 失败态」功能的命门，不修则新功能在真实场景里等于没生效。
3. **A4/A5/A6** 三处写操作失败会留下不可恢复的 UI 坏状态，用户只能刷新，优先于所有性能优化。
4. **A7 + B4.1** 是「浏览器导入」链路的两颗雷（卡死 / OOM），若该链路默认可见需优先处理。
5. **B1.1–B1.3** 决定线上问题能否定位；**D1/D3** 决定这次 PR 能否合入。
6. 其余 B 类按模块顺手处理，C 类可登记遗留。

## F. 复检要求

修完 A 类后至少补跑：
- `pytest tests/unit/app/test_task_tracker.py tests/unit/app/routers/test_console_chat_task.py`
- `npx tsc -b --noEmit`、`npx eslint src/cpd --max-warnings=0`
- 前端针对性用例：会话列表在**仅 `projectDir` 变化**时能刷新（A2/A3 的回归锁）；删除/重命名接口 500 时 UI 能退出坏状态（A4/A5）；`refreshAgents` 抛错后仍可再次启停（A6）。

---

## G. 2026-11-11 复检更新（QP 环境 + vibe-coding-guide v1.4 专项）

### G.1 后端实测（QP conda 环境）

> 首跑 23 failed 为环境假象：QP 缺 `pytest-asyncio`（pytest 从用户级 site-packages 加载），补装后重跑。

命令：`E:/Users/17109/miniforge3/envs/QP/python.exe -m pytest`（5 个分支相关测试文件）
结果：**87 passed, 1 failed**（20s）

- **A1 实锤**：唯一失败即 `test_attach_or_start_reports_completion_before_becoming_idle`，原文 `TypeError: on_finished() takes 2 positional arguments but 3 were given`，被 `task_tracker.py:339` except 吞掉。
- **A1 影响范围修正**：`test_console_chat_task.py` 的 5 个用例实测**全部通过**（其 fake 恰与 3 参签名兼容），A1 实际只影响 1 个用例，非初判的 6 个。

### G.2 vibe-coding-guide v1.4 规约专项检查

| 条款 | 结论 | 证据 |
|---|---|---|
| §4.2 署名（git 账号名，禁工具名） | ❌ **12 处 `WorkBuddy`**（另 3 处样式/测试），规约明文「review 直接打回」 | `App.tsx:106`、`builtinMenu.ts:159`、`builtinRoutes.tsx:178`、`SidebarSettingsPanel.tsx:78/404/461/509/532`、`themePresets.ts:10`、`sessionApi/index.ts:342/392/1802`、`SessionProjectDirectory.tsx:264` |
| §4.1 四要素缺失 | ❌ 9 处核心改动无注释 | 见 D4 清单 |
| §2.5 接线白名单 | ⚠️ 39 个核心文件被改；`SidebarSettingsPanel`（243 行）、`SettingsCenter/index`（230 行）远超「接线」范畴 | R-V3 大改报备亦未见记录 |
| R-DEP2（存量禁 import cpd，白名单除外） | 基本合规：7 处存量 import 中 6 处属白名单挂载类；1 处为 SVG 资产引用（`SessionThinking.tsx:22`），仅静态资源，记 P3 | grep 全量扫描 |
| R-V4（i18n key `cpd.` 前缀） | ❌ 新增 71 key 中 **15 个无前缀**：`nav.knowledgeBase`、`nav.projects`、`os.minimize`、`os.zoom`、`settingsCenter.descriptions.agentStats/checkpoints/sessions`、`common.restore` 等 | git 两版 JSON 差集解析 |
| R-C6（i18n 只改 zh/en） | ✅ 通过——**修正初版 C14**：v1.4 规约明确「其余语言文件不要求维护」，ja/ru 等缺失不算违规；C14 降级为 P3（硬编码中文兜底文案仍建议处理） | 规约 §5 R-C6 |
| N-2（>300 行组件应拆） | ❌ 7 个组件超线（952/497/423/356/324/222/192） | 行数统计 |
| R-C8（await 必须有错误分支） | ❌ A4/A5/A6 及 B 类多处违反 | 见 A/B 清单 |
| R-S2/S3（分 commit、任务号） | ⚠️ `773e0d9de feat(workspace)` 混合 18 个 cpd 文件与 12+ 核心文件；13 个 commit 全部无任务号；3 个 commit scope 含空格（`sidebar topbar`） | git log |
| R-S5（分支命名 feat/cpd-*） | ⚠️ 当前 `zl_222_origin` | git branch |

### G.3 产物索引

- 规约 §7.4 格式正式报告：`console/src/cpd/docs/reviews/20261111-zl_222_origin.md`
- 修复顺序表（B1–B10 批次）：`pal_sdd/feat_sidebar_refactor/fix-plan.md`
- P2 技术债 15 条候选（TD-20261111-ZzNo1-NN）：登记台账待用户确认

