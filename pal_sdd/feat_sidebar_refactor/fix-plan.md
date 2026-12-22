# 修复执行手册 · zl_222_origin（sidebar_refactor 分支）

> **文档定位**：本手册自包含，专供「新会话直接执行修复」使用——不需要阅读历史对话。
> **来源**：2026-11-11 分支级独立检视（4 个独立上下文 + 机器门禁 + QP 环境实测），问题全集见同目录 `review_sidebar_refactor.md`（58 条，A/B/C/D 编号），规约格式报告见 `console/src/cpd/docs/reviews/20261111-zl_222_origin.md`。
> **状态**：**全部待执行**。等用户明确通知后按批次开工；用户未通知的批次一律不动。
> **最后更新**：2026-11-11（初版）

---

## 0. 新会话必读（开工前 60 秒）

1. **背景**：分支 `zl_222_origin`（基线 `origin/main`，merge-base `5c56644a6`）实现了侧边栏/顶栏/工作目录选择器重构。检视发现 7 条严重、约 30 条一般问题。本手册把修复拆成 B1–B10 批次，**按序执行**。
2. **阅读顺序**：本手册 → 执行某批次遇到"为什么"层面的问题，查 `review_sidebar_refactor.md` 对应编号（如 B2.1 对应 A2）。
3. **执行节奏**：一次一个批次。完成后：跑该批次验证命令 → 更新 §3 进度表（改状态与日期）→ 向用户汇报结果 → **停下等确认**，用户说继续才进入下一批。
4. **git 红线**：用户亲自管理所有 git 操作，**AI 一律不 commit / 不 push / 不 rebase**。
5. **如果手册与现场代码不符**（行号漂移、代码已被改过）：停下问用户，不要自行猜测。

## 1. 环境与命令速查

| 项 | 值 | 备注 |
|---|---|---|
| 仓库根 | `E:/AI/github/QwenPaw` | |
| 后端 Python（QP conda） | `E:/Users/17109/miniforge3/envs/QP/python.exe -m pytest …` | pytest-asyncio 已于 2026-11-11 装入该 env；pytest 9.1.1 从用户级 site-packages 加载（属正常，勿加 `-s`，否则 No module named pytest） |
| 后端测试基线 | **87 passed, 1 failed**（失败即 B1 目标） | 5 个文件：test_task_tracker / test_console_chat_task / test_list_chats_project_dir / test_project_directory / test_project_directory_endpoints |
| 前端类型 | `cd console && npx tsc -b --noEmit` | 当前通过 |
| 前端 lint | `cd console && npx eslint src/cpd --max-warnings=0` | 当前通过 |
| 前端测试 | `cd console && npm run test:run` | 本轮未跑全量，B1–B3 完成后必跑 |
| 前端格式 | `cd console && npm run format:check` | |
| ⚠️ 改后端代码 | **需重启后端服务才生效**（PyCharm 里以 QP 环境启动的那个进程） | 跑 pytest 不受影响，但手动验证 UI 前先重启 |

## 2. 硬性红线（违反即返工）

1. **署名**：存量文件改动的四要素注释 `// [ZzNo1|YYYY-MM-DD] 原因：… 概述：…`——改动人**必须**写 git 账号名 `ZzNo1`，禁止任何应用/工具/产品名（vibe-coding-guide §4.2；分支历史已有 12 处 WorkBuddy 署名待改，见 B9.1——修复时**别再新增**违规）。
2. **落位**：新代码只进 `console/src/cpd/`（前端）/ `src/qwenpaw/cpd/`（后端）；存量文件只做白名单接线（路由注册、页面挂载、Provider 注入、i18n zh/en）+ 留痕。本手册的修复多数是对**已改动过的存量文件**做补救——继续动这些文件是既定事实，但每处都要留痕。
3. **审批**：若修复需要触碰**本手册清单之外**的核心文件，先停下走审批（杨严兵/焦笑/杨洋任一人）。
4. **最小侵入**：只修手册列的问题，不顺手重构、不重排格式、不"改进"无关代码。每批 diff 保持可读。
5. **禁止的修法**：B1 不得用 `except TypeError` 兼容旧签名（会吞掉回调内部的真实 TypeError）——正解是改测试回调。
6. **不删不改测试来"转绿"**：只能让实现正确，不能让测试闭嘴。

## 3. 进度跟踪表（每完成一批更新一行）

| 批次 | 内容 | 状态 | 完成日期 | 验证结果 | commit（用户填） |
|---|---|---|---|---|---|
| B1 | 测试签名对齐（CI 转绿） | ⬜ 待执行 | — | — | |
| B2 | 比较函数补新字段 | ⬜ 待执行 | — | — | |
| B3 | 写操作错误处理 | ⬜ 待执行 | — | — | |
| B4 | 导入链路排雷 | ⬜ 待执行 | — | — | |
| B5 | 后端可观测性 | ⬜ 待执行 | — | — | |
| B6 | 会话数据一致性 | ⬜ 待执行 | — | — | |
| B7 | 侧边栏交互与渲染 | ⬜ 待执行 | — | — | |
| B8 | 积分接口安全整改 | ⬜ 待执行（**需用户先决策口径**） | — | — | |
| B9 | 规约合规 | ⬜ 待执行 | — | — | |
| B10 | P2 带债登记台账 | ⬜ 待执行 | — | — | |

状态：⬜ 待执行 · 🔵 进行中 · ✅ 完成 · ⏸ 暂停（附原因）

## 4. 需用户决策项（开工前问清）

| # | 问题 | 影响 |
|---|---|---|
| 决1 | **B8 积分接口**：`cpd/api/pointsBalance.ts` 硬编码内网 `http://open-assistant-hub-gateway.paasoa.cmbchina.cn` + `userId="80010344"`。是内部网关既定用法，还是待整改缺陷？ | 决定 B8 是「后端代理 + 登录态」整改，还是仅登记带债 |
| 决2 | **B9.5 核心文件审批**：分支已动 39 个核心文件，其中 9 处有现成插槽可回退 cpd。走审批补登记，还是评估回退？ | 决定 B9.5 动作量 |
| 决3 | **B10 之外**：后续提交是否严格走 R-S2/R-S3（分 commit、带任务号）？ | 影响用户自己 commit 的组织方式 |

---

## 5. 批次执行卡片

### B1 · 测试签名对齐（P0，先做——CI 转绿是一切验证的前提）

**前置**：无。**规模**：小（2 处测试文件改动）。

| # | 位置 | 动作 |
|---|---|---|
| B1.1 | `tests/unit/app/test_task_tracker.py:139` | 回调补第三参：`async def on_finished(run_key, finished_at, outcome):`；`completions.append((run_key, finished_at, outcome))` |
| B1.2 | 同文件 `:149-152` 附近 | 断言补强：`assert completions[0][2] == "completed"`；另加新用例断言 producer 抛异常时 `outcome == "failed"`、`request_stop` 路径 `outcome == "canceled"`（三值锁契约） |

**验证**：
```bash
cd /e/AI/github/QwenPaw
E:/Users/17109/miniforge3/envs/QP/python.exe -m pytest tests/unit/app/test_task_tracker.py tests/unit/app/routers/test_console_chat_task.py -q
```
**完成标准**：全部通过（修前 87 passed + 1 failed，修后 failed 清零）；`task_tracker.py` 本体零改动。
**注意**：`test_console_chat_task.py` 实测已通过，**不要动它**。

### B2 · 比较函数补新字段（P0-P1，功能命门：目录分组/失败态刷新）

**前置**：无（建议 B1 之后，保证测试基线干净）。**规模**：小（2 处存量文件，各 +4 个比较条件）。

| # | 位置 | 动作 |
|---|---|---|
| B2.1 | `console/src/pages/Chat/sessionApi/index.ts:1428-1446`（`isSessionListEqual`） | 比较条件追加 `projectDir / projectDirSource / projectDirLabel / lastTurnOutcome` 四个字段；四要素留痕 |
| B2.2 | `console/src/layouts/useSidebarSessionListData.ts:33-44`（`sessionsEqual`） | 同样追加 4 字段；**字段口径以 `console/src/cpd/utils/sessionListSignature.ts:34-41` 为准**（对齐一处真源，避免两处漂移）；留痕 |

**验证**：
1. 新增 vitest 回归用例：mock 两次列表数据，**仅 `projectDir` 变化**，断言消费者拿到新引用（A2/A3 回归锁）。
2. `npx tsc -b --noEmit` + `npx eslint src/cpd --max-warnings=0` + `npm run test:run`。
3. 手动（用户）：改会话工作目录后，侧栏分组应在 3s 轮询内换组。
**完成标准**：新回归用例通过；全量 vitest 无回归。

### B3 · 写操作错误处理（P1，R-C8：UI 不再卡死）

**前置**：无。**规模**：小-中（3 处）。

| # | 位置 | 动作 |
|---|---|---|
| B3.1 | `console/src/layouts/useSidebarSessionListData.ts:282-305`（handleDelete） | 包 try/catch；catch 里 `message.error`（i18n key 用 `cpd.` 前缀，zh/en 同步）；另在 `SessionRow.tsx:150` 的 `handleMenuClick` 用 `void onDelete().catch(...)` 兜底防 unhandled rejection |
| B3.2 | 同文件 `:343-356`（handleEditSubmit） | 改 try/catch/**finally**：finally 无条件 `setEditingSessionId(null); setEditValue("")`（失败也要清编辑态，这是 A5 的核心）；catch 给失败提示 |
| B3.3 | `console/src/cpd/components/ChatSidebar/AgentSelectorRow.tsx:186-187`（置顶同构 `:213-214`） | finally 顺序反转：**先** `setTogglingAgentId(null)` / `setPinningAgentId(null)`，**再** `void refreshAgents().catch(() => {})`（原顺序在 refresh 抛错时会让按钮永久禁用） |

**验证**：mock `chatApi.deleteChat / updateChat / agentsApi` 返回 500，断言：删除有提示且列表不变；重命名能退出编辑态；启停按钮可再次点击。`npm run test:run`。
**完成标准**：三场景用例通过，无 unhandled rejection。

### B4 · 导入链路排雷（P1，浏览器导入的 4 颗雷）

**前置**：无。**规模**：中。

| # | 位置 | 动作 |
|---|---|---|
| B4.1 | `console/src/api/modules/projectDirectory.ts:107-132`（uploadZip）+ `console/src/cpd/components/WorkingDirectoryPicker/index.tsx:~239` | `uploadZip` 加 `signal?: AbortSignal` 参数透传给 fetch；`importLocalDirectory` 里建 `AbortController` + 超时定时器（命名常量，如 `UPLOAD_TIMEOUT_MS = 60_000`）；`finally` 里 `clearTimeout` + 关闭 `message.loading` 销毁函数；超时给明确文案（i18n） |
| B4.2 | `console/src/cpd/utils/folderImport.ts:65-77` | 加常量 `MAX_IMPORT_FILES` / `MAX_IMPORT_BYTES`；`prepareFolderImport` 超限时返回带原因的结果，UI 提示改用桌面端「打开本地目录」 |
| B4.3 | 同文件 `:21-25`（shouldSkipFolderPath） | 跳过顶层段：`segments.some((segment, index) => index > 0 && SKIPPED_SEGMENTS.has(...))`——用户选的目录名恰叫 `build`/`dist` 时不能全过滤；同步修正 `:4-16` 注释（与后端语义对齐说明） |
| B4.4 | `WorkingDirectoryPicker/index.tsx:~232-245` | 导入前先 `await refreshDirectories()` 拿最新列表再查重（消除快照过期的同名合并覆盖） |

**验证**：`folderImport.test.ts` 补用例（顶层名 build 不被过滤 / 超限拒绝）；picker 超时可用 fake timers 测 abort 传递。
**完成标准**：新增用例全过；手动冒烟一次浏览器小目录导入。

### B5 · 后端可观测性（P1）

**前置**：无（可与 B4 并行）。**规模**：小。**提醒：改完重启后端才生效（手动验证时）。**

| # | 位置 | 动作 |
|---|---|---|
| B5.1 | `src/qwenpaw/app/chats/api.py:344-345` | `except Exception:` 改为 `logger.warning("project_dir agent config load failed agent_id=%s", workspace.agent_id, exc_info=True)` 后再降级赋值 |
| B5.2 | 同文件 `:365-368` | `pass` 改 `logger.warning("project_dir resolve failed chat_id=%s", spec.id, exc_info=True)`（保留原注释：单条失败不阻断列表） |
| B5.3 | `src/qwenpaw/app/chats/models.py:209` + `src/qwenpaw/app/chats/manager.py:411` | `outcome` 裸 str 改 `Literal["completed", "failed", "canceled"]`；`last_turn_outcome` 同改 `Optional[Literal[...]]` |
| B5.4 | `src/qwenpaw/app/task_tracker.py:~311-322` | producer 消费循环判定流内是否产出过 error 事件（console 链路把异常转错误事件后正常返回，导致 `failed` 永不触发）→ 命中时 `outcome = "failed"`；**设计取舍写进注释** |

**验证**：
```bash
E:/Users/17109/miniforge3/envs/QP/python.exe -m pytest tests/unit/app/chats/test_list_chats_project_dir.py tests/unit/app/test_task_tracker.py -q
```
补用例：agent 配置损坏 → 列表不 500 + `caplog` 断言 warning 日志；B1.2 的 outcome 三值断言此时覆盖 B5.4。
**完成标准**：新用例过；Literal 改动不破坏既有 87 用例。

### B6 · 会话数据一致性（P1）

**前置**：建议 B2 之后（同一片文件）。**规模**：中。

| # | 位置 | 动作 |
|---|---|---|
| B6.1 | `console/src/pages/Chat/index.tsx:~3733-3735` | `clear: true` 的失败回填：请求失败分支用暂存原文回填输入框（防 `saveDraft` 把空草稿落盘） |
| B6.2 | `console/src/pages/Chat/sessionApi/index.ts:~1864` | `sessionStorage.getItem` 包 try/catch，异常视为无 pending（防 storage 被禁的 WebView 里新建会话整体失败） |
| B6.3 | 同文件 `:~1870`（optimisticSessionDirs） | 用户显式清空/切换目录时 `delete` 对应 pending；加 TTL（首轮确认或 N 分钟过期，二选一，取实现简单者） |
| B6.4 | `console/src/stores/sessionListStore.ts:102`（publishSessionsToStore） | 传 `[...sessions]` 快照而非内部数组引用；JSDoc 写明与 `syncFromLibrary` 的写入优先级 |
| B6.5 | `console/src/cpd/components/ChatSidebar/ChatSessionList.tsx:398-426` | `lastNonEmptyRef` 在 agent 切换时清空（`[selectedAgent]` effect 清快照与 `emptyConfirmed`） |

**验证**：`npm run test:run`；补 ChatSessionList 用例：切 agent 后空窗不显示旧 agent 会话。
**完成标准**：全量无回归 + 新用例过。

### B7 · 侧边栏交互与渲染（P1×6 + P2×2，按序执行）

| # | 位置 | 动作 | 级别 |
|---|---|---|---|
| B7.1 | `ChatSessionList.tsx:929-943` | 虚拟行 React key 改 `row.key`（index 作 key 会让菜单/信息卡状态挂错会话） | P1 |
| B7.2 | `SessionRow.tsx:222-233` | 重命名 Input 补 `onKeyDown`：`event.nativeEvent.isComposing` 时 return（IME 组合期回车不提交）；补 Esc 取消 | P1 |
| B7.3 | `ChatSessionList.tsx:727-751` | `projectAnimTimerRef` 单值改 `Map<string, number>`，按 key 清理（防 A 折叠提交被 B 的 clear 吞掉） | P1 |
| B7.4 | 同文件 `:673-718` | localStorage 持久化挪出 `setCollapsedProjects` 的 updater（updater 必须纯；StrictMode 双写盘） | P1 |
| B7.5 | `cpd/components/ChatSidebar/index.tsx:376-408` + `cpd/pages/SettingsCenter/SettingsSidebar/index.tsx:60-90` | 拖拽 resize 抽 `useSidebarResize`：补 `pointercancel` / `lostpointercapture` 收尾 + 卸载清理（`isDragging` 类移除、宽度落盘） | P1 |
| B7.6 | `ChatSessionList.tsx:924-927` | 列表拉取失败渲染错误态（区别于空态）+ 重试按钮调 `refreshSessions` | P1 |
| B7.7 | `AgentSelectorRow.tsx:246-269、366-371` | 浮层条目键盘可聚焦（roving focus）+ Esc 关闭；或评估换 antd Dropdown | P2 |
| B7.8 | `ChatSessionList.tsx:836-887` | `editValue` 草稿移出 `rowData` itemData（消除每键入全可视行重渲染） | P2 |

**验证**：`npm run test:run` + `npx eslint src/cpd --max-warnings=0`；手动：折叠两个项目、中文输入法重命名、隐藏标签页 30s 观察无轮询。
**完成标准**：B7.1–B7.6 必须全过；B7.7/B7.8 可登记 TD 延后。

### B8 · 积分接口安全整改（P0 安全，**先问用户口径，见 §4 决1**）

| # | 位置 | 动作 |
|---|---|---|
| B8.1 | `console/src/cpd/api/pointsBalance.ts:8-18、60-78` | 若决策为整改：网关地址移配置/env；`userId` 从登录上下文取（后端代理携带）；失败显示「—」而非 0；`PointsBalanceCard/index.tsx:46-48` catch 补 `console.warn`（只打状态码与错误名）。若决策为带债：仅登记 TD |

**验证**：`npm run test:run`（既有 `PointsBalanceCard` 测试 77 行需同步）。

### B9 · 规约合规（P1，PR 提交前必须完成）

| # | 事项 | 动作 |
|---|---|---|
| B9.1 | 12 处署名 `[WorkBuddy|...]` | 逐处改 `[ZzNo1|原日期]`，原因/概述**保持原注释内容**（只改署名）。清单：`App.tsx:106`、`layouts/registry/builtinMenu.ts:159`、`builtinRoutes.tsx:178`、`layouts/SidebarSettingsPanel.tsx:78/404/461/509/532`、`pages/SettingsCenter/themePresets.ts:10`、`pages/Chat/sessionApi/index.ts:342/392/1802`、`features/project-directory/SessionProjectDirectory.tsx:264`；另 `layouts/index.module.less:1499`、`layouts/index.module.test.ts:44/50/52`、`pages/SettingsCenter/index.module.less` 同问题一并改 |
| B9.2 | 9 处核心改动缺四要素注释 | 补齐（原因写本次功能，概述一句话）：`api/types/chat.ts:32-39`、`stores/sessionListStore.ts:94-103`、`layouts/useSidebarSessionListData.ts:70-77`、`api/modules/featureFlags.ts:1-21`、`pages/SettingsCenter/useSettingsFeatureFlags.ts:1-31`、`pages/KnowledgeBase/index.tsx:1-16`、`pages/Projects/index.tsx:1-16`、`pages/Market/components/MarketplaceHeader/index.tsx:19-24`、`pages/Chat/index.tsx:3733-3735` |
| B9.3 | 15 个 i18n key 无 `cpd.` 前缀 | 迁移到 `cpd.` 命名空间（zh/en 同步 + 全部引用点改 key）：`nav.knowledgeBase`、`nav.projects`、`os.minimize`、`os.zoom`、`settingsCenter.descriptions.agentStats/checkpoints/sessions`、`common.restore`、`agent.addSkillsToAgent`、`agentConfig.enhancedCodeCapability*`（3 个）、`models.llmDescription`、`tools.catalog.ast_search.*`（2 个）。**后 8 个先 `git log -S` 确认是否本分支引入**，非本分支引入的不动 |
| B9.4 | R-V3 大改报备 | `SidebarSettingsPanel.tsx`（+243）、`SettingsCenter/index.tsx`（+230）等 >50 行核心改动，在 `pal_sdd/feat_sidebar_refactor/acceptance_sidebar_refactor.md` 登记报备说明（补建该文件，格式见 sdd-four-docs 规则） |
| B9.5 | 核心改动审批（见 §4 决2） | 走 `cpd-extension-over-core-edit` 第 4 路：审批人（杨严兵/焦笑/杨洋任一）+ acceptance 登记（文件清单/理由/改动量/冲突预估/回归范围）；9 处可回退 cpd 清单见 review 报告 D2 |

**验证**：`grep -rn "WorkBuddy" console/src` → 0 条；`npm run test:run`（i18n key 迁移后跑全量，防引用漏改）。
**完成标准**：署名清零、注释补齐、i18n 迁移后全量绿、acceptance 文件落盘。

### B10 · P2 带债登记（不修代码，只登记）

在 `console/src/cpd/docs/tech-debt-ledger.md` 追加 15 条（编号 `TD-20261111-ZzNo1-01` ~ `15`，级别 P2，状态 OPEN）：

1. N-2 超 300 行组件 7 个：ChatSessionList(952) / ChatSidebar index(497) / AgentSelectorRow(423) / SessionRow(356) / WorkingDirectoryPicker(324) / AccountModal(222) / SidebarFoot(192)
2. `directoryName` 三处复制：WorkingDirectoryPicker/index.tsx:30 / localDirectoryPicker.ts:5 / useWorkingDirectories.ts:21
3. 恒假死代码 ~70 行：ChatSessionList.tsx:48-49、454-471、523-553（`SHOW_SESSION_SEARCH=false`）
4. 魔法数字：1200/250/140/220ms；`GROUP_HEADER_HEIGHT` 注释 36 vs 常量 32
5. 硬编码色值字面登记：品牌紫 #4b3fe3 等（CPD Design 缺 token，补 token 后替换）
6. 轮询无可见性判断：useSidebarSessionListData.ts:211、ChatSidebar/index.tsx:209
7. store 整体订阅：ChatSidebar/index.tsx:132-133
8. SessionSearch 无虚拟化 + 逐行 dayjs：SessionSearch/index.tsx:221-251
9. `useTitleMarquee` observer 盯已卸载节点：useTitleMarquee.ts:63-110
10. `pathKey` 强制小写（大小写敏感平台误合并）：useWorkingDirectories.ts:26-31
11. 渲染期写 ref：ChatSessionList.tsx:360-367、399
12. PENDING_CHANGED_EVENT 全局事件无 scope 过滤：WorkingDirectoryPicker/index.tsx:20、75-83
13. `SessionThinking` plain 形态 DeepSeek 鲸鱼图标与 provider 不符：SessionThinking.tsx:232
14. 路由无 `*` 兜底（存量）：MainLayout/index.tsx:92
15. i18n 兜底文案硬编码中文：KnowledgeBase / Projects PlaceholderPage

**完成标准**：台账新增 15 行 OPEN；该变更按规约独立 commit `docs(cpd): update tech-debt ledger (TD-20261111)`——**由用户执行**。

---

## 6. 全局复检（任一批完成后跑一遍基线）

```bash
# 后端（QP 环境）
E:/Users/17109/miniforge3/envs/QP/python.exe -m pytest tests/unit/app/test_task_tracker.py tests/unit/app/routers/test_console_chat_task.py tests/unit/app/chats/test_list_chats_project_dir.py tests/unit/app/routers/test_project_directory.py tests/unit/app/routers/test_project_directory_endpoints.py -q

# 前端（console 下）
npx tsc -b --noEmit && npx eslint src/cpd --max-warnings=0 && npm run test:run
```

B1–B3 全部完成后：按 vibe-coding-guide §7 走完整关卡（四命令 + `npm run build` + 规约符合性复检），并同步更新：
- 本手册 §3 进度表
- `docs/design/sidebar-refactor/HANDOVER.md` §2 进度表 + §5 变更历史（任务真源，每阶段必更）
- 本手册 §7 索引中涉及的新增测试文件

## 7. 文档索引

| 文档 | 用途 |
|---|---|
| 本手册（`pal_sdd/feat_sidebar_refactor/fix-plan.md`） | 执行入口，进度跟踪 |
| `pal_sdd/feat_sidebar_refactor/review_sidebar_refactor.md` | 问题全集 58 条（A/B/C/D 编号 + 五类必查结论 + 覆盖缺口 11 项） |
| `console/src/cpd/docs/reviews/20261111-zl_222_origin.md` | 规约 §7.4 格式正式检视报告（验证证据表 + P0-P3 + 技术债三数） |
| `console/src/cpd/docs/vibe-coding-guide.md` | 开发规约 v1.4（红线依据） |
| `docs/design/sidebar-refactor/HANDOVER.md` | 任务真源 / 跨会话交接（进度 R1–R39、决策 D1–D12） |

---

**给新会话的开场白模板**（用户直接复制）：

> 按 `pal_sdd/feat_sidebar_refactor/fix-plan.md` 执行批次 **B1**（先读手册 §0–§2，遵守红线；完成后跑该批次验证命令并更新 §3 进度表，然后停下汇报）。
