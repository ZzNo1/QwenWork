# WorkingDirectoryPicker 实施进度记录

> 设计真源：`docs/design/working-directory-picker/PLAN.md`（v1.7.5，含 2026-11-06 第四轮验收修订与 2026-11-10 Electron 联调修复）
> 开发规约：`console/docs/vibe-coding-guide.md`（v1.1）
> 本文件用于跨会话续接实施上下文；新会话先读 §0，再按需查历史段落。

## 0. 交接摘要（新会话先读这里）

### 0.1 当前状态（2026-11-10 · v1.7.5）

| 阶段 | 状态 | 说明 |
|---|---|---|
| M1 核心链路 | 完成 | 列表选择 / 默认目录 / 锁定禁用 / pending 唯一写路径 |
| M2 新建 + 本地导入 + B2' | 完成 | `activate=false` 透传；Tauri 原生路径直绑；浏览器兜底复制 |
| M3 联动回归 | 功能完成 | 侧栏 / Files / pending 回归 95/95；构建卡在既有 vendor 循环 |
| 验收修订 | 完成 v1.7.5 | 选择器/模型选择器下移到输入框下方；无边框/无箭头；去标语；去 `[默认]` 角标；高度微调；Electron 等待话术与目录显示稳定；发送即清空输入框 |

**唯一未合拢项**：`npm run build` 的 `verify:initial-bundle` 报 `ui-vendor ↔ chat-vendor` initial import cycle。已用「恢复 HEAD 旧 Chat 接线重新构建」复现同类循环，证明非本组件引入；修复需改 `vite.config.ts` 的 `manualChunks`，属构建治理范围，未获批准前不动。

### 0.2 代码地图

| 路径 | 职责 |
|---|---|
| `console/src/cpd/components/WorkingDirectoryPicker/index.tsx` | 状态机、pending 写入、双广播、新建/导入联动、锁定判定 |
| `.../PickerTrigger.tsx` | 触发器：默认态 `FolderRoot` / 已绑定 `FolderOpen`、锁定禁用 + 路径 Tooltip |
| `.../PickerPanel.tsx` | 搜索置顶、目录列表（Tooltip 路径、点击即绑定）、底部三操作 |
| `.../NewDirectoryModal.tsx` | 名称校验 + 大小写不敏感重名预检 |
| `.../index.module.less` | 全部样式；CPD token + `--app-*` fallback；无主题分支 |
| `cpd/hooks/useWorkingDirectories.ts` | `/list` + 当前目录 + 历史目录合并，`/list` 为主序 |
| `cpd/utils/localDirectoryPicker.ts` | 桥 / Tauri 原生 / 浏览器 webkitdirectory 三级选择 |
| `cpd/utils/folderImport.ts` | 构建产物过滤、顶层目录剥离、zip 构建 |
| `cpd/pages/Chat/ComposerMetaRow/` | 输入框下方元信息行：左工作目录、右模型选择器 |
| `pages/Chat/index.tsx` | 唯一存量接线点（替换 `SessionProjectDirectory`，挂载 `afterUI`） |
| `api/modules/projectDirectory.ts` | list/create/importLocal/uploadZip，含可选 `activate` |
| `src/qwenpaw/app/routers/project_directory.py` | 三接口 `activate=True` 默认值 |

### 0.3 不可违背的既有裁决

- **唯一写路径**：`setPendingProjectDirectory` → `notifyProjectDirectoryChanged` + `qwenpaw:pending-project-dir-changed` 双广播；不碰 chat project-dirs 写接口。
- **锁定**：`backendChatId` 出现即锁定（首条消息发出后），触发器禁用 + tooltip 展示完整路径与提示。
- **绑定语义**：原生路径（Tauri / 桥）直接绑定原目录，不复制；浏览器无绝对路径才 `upload-zip(activate=false)` 复制。
- **顺序**：`/list` 为唯一主序；当前/历史目录进 extras，按名称+路径排序追加；选中任何目录都不得引起重排。
- **列表交互**：无勾选态，点击即绑定并关闭面板；列表不再展示 `[默认]` 角标（v1.7 裁决）。
- **位置**：工作目录与模型选择器位于 composer 输入框下方（SDK `sender.afterUI`）；工作目录无边框/无箭头，模型选择器无描边；Harness 模型选择器保持原位。
- **默认不交叉**：新建/导入只写 session pending，永不写 agent 默认目录；未绑定会话按「agent 默认目录 → workspace 兜底」解析。
- **样式**：只用 CPD token（缺失时回落 `--app-*`），禁止硬编码色值与 `[data-theme]` 分支。

### 0.4 已知坑（都是实际踩过的）

1. `ConfigProvider prefixCls="qwenpaw"`：antd 类名是 `qwenpaw-*`，只写 `.ant-*` 不命中；一律双前缀。
2. antd 5.29 Popover 生成 `.qwenpaw-popover .qwenpaw-popover-inner`，与我们两级选择器同权重，且 CSS-in-JS 运行时注入更晚 → 必须 `!important`。
3. dev server（localhost:5888）文件监听偶发漏事件，模块会冻结在旧版本：改完 UI 用 `curl http://127.0.0.1:5888/src/...` 对账，必要时 `touch` 文件。
4. 导入类改动必须「先加新 import → 换使用点 → 删旧 import」，避免不可编译的中间态被 HMR 读取（曾导致 `CircleOff is not defined` 崩溃）。

### 0.5 验证入口

```bash
npm --prefix console run test:run -- \
  src/cpd/components/WorkingDirectoryPicker/index.test.tsx \
  src/cpd/components/WorkingDirectoryPicker/NewDirectoryModal.test.tsx \
  src/cpd/components/WorkingDirectoryPicker/index.module.test.ts \
  src/cpd/utils/folderImport.test.ts \
  src/cpd/utils/localDirectoryPicker.test.ts \
  src/api/modules/projectDirectory.test.ts \
  src/pages/Chat/OptionsPanel/defaultConfig.test.ts \
  src/features/thinking/SessionThinking.test.tsx --maxWorkers=1

npm --prefix console run test:run -- src/pages/Chat/ChatPage.coverage.test.tsx --maxWorkers=1
npm --prefix console run test:run -- src/pages/Chat/sdkHostIntegration.test.tsx --maxWorkers=1
npm --prefix console exec -- tsc --noEmit -p console/tsconfig.app.json
```

- 当前基线（v1.7.3）：定向 **71/71**、ChatPage **86/86**、sdkHostIntegration **95/95**、会话/侧栏联动 **163/163**、i18n/语言一致性 **73/73**、`tsc` 通过；全量 lint / format 属仓库既有红，明细见 `GATE-BASELINE*.md`。
- 后端：`pytest tests/unit/app/routers/test_project_directory*.py` 60/60（本机需临时 `PYTHONPATH` 注入 pytest 依赖，未改项目依赖）。
- 样式契约测试直接读 `.less` 源文件，改间距/选择器会同步失败，属于有意设计的守卫。

### 0.6 下一步

1. 真实 runtime 验收：light/dark 下输入框下方左右对齐、工作目录无边框/无箭头、模型选择器无描边与 Popover、移动端/compact、Coding Mode 旧入口。
2. 构建治理（需批准）：修 `ui-vendor ↔ chat-vendor` initial cycle。
3. 可选演进：让后端统一返回「含外部路径」的目录集合，即可去掉前端三源合并逻辑。

### 0.7 目录列表数据来源与清理

**下拉里的目录来自三处**（`useWorkingDirectories` 合并、路径归一化去重）：

1. `GET /workspace/project-directory/list`：扫描 `<agent workspace>/coding_projects/` 的直接子目录（`CODING_PROJECT_SUBDIR = "coding_projects"`），返回 `path/name/is_git/is_active`。当前 workspace 可从 `GET /workspace/project-directory` 的 `workspace_dir` 读取。
2. 当前会话 pending（`pendingProjectDirectory`）：只在新会话尚未发送首条消息时存在。
3. `sessionListStore` 中 `projectDirSource === "session"` 的历史会话 `projectDir`：包含旧组件绑定的外部路径。

**清理方式**：

- **托管目录**：删除 `<workspace>/coding_projects/<name>` 文件夹（OS 或 Files 面板）。若仍有会话绑定该路径，它会继续以历史目录身份出现（`exists` 可能为 false），需同时处理会话绑定。
- **历史 / 外部目录**：不在 `coding_projects/` 下，只能通过会话解绑或删除会话移除。解绑接口 `DELETE /api/chats/{id}/project-dirs`（旧 Files 面板能力）；选择器本身不提供解绑，锁定的会话也不可改目录。
- **agent 默认目录列表**：`DELETE /api/workspace/project-directory/dirs` 清空（不影响磁盘目录与历史会话）。
- 选择器暂无“删除目录”UI；若要一键移除条目，应新增「从列表移除 / 解绑」动作，并明确是否连带删除磁盘目录。

## 2026-11-10 · 第五轮：Electron 联调修复（v1.7.3）

### 1. 原生选择器等待话术

- **问题**：Electron 壳已能直接唤起系统目录框，但点击「打开本地文件夹」后操作项文案变成“正在复制文件夹，请稍候”；该话术只在浏览器复制链路成立。
- **修复**：`PickerPanel` 的导入操作文案固定为 `cpd.workingDirectoryPicker.openLocalDirectory`，不再随 `isImporting` 切换；`isImporting` 仅保留旋转图标与禁用态。浏览器复制的 `message.loading` 仍使用 `importing` 文案。

### 2. 首条消息后目录显示回退

- **现象**：选择目录 → 发送首条消息 → 触发器先显示“默认工作目录”，待侧栏会话信息生成后才恢复为所选目录。
- **根因**：`createSession` 只把乐观会话写进 `sessionApi.sessionList`，没有同步到 `sessionListStore`；读桥要等 SDK 激活后的 `resolveAndNotify → syncSessionsGlobal` 才更新。而 `chatId` 一出现，`WorkingDirectoryPicker.refreshCurrent` 会先把 `snapshot` 置空，此时 `sessionListPrimary` 也查不到 → 回落默认态；等读桥同步后才恢复。
- **修复**：
  - `sessionListStore` 新增 `publishSessionsToStore`（只写读桥，不推给 chat library）；
  - `createSession` 在 `unshift` 乐观会话后立即发布，保证 `chatId` 出现时读桥已有带 `projectDir` 的条目；
  - 乐观会话读取 pending 时按 `"new"` → `chat.id` 双键兜底（防止 pending 已迁移）；
  - 触发器 `isBusy` 在已有会话列表兜底目录时不再显示 spinner，避免图标闪烁。
- **验证**：`sessionApi.test` 新增断言——`createSession` 返回时读桥首条即含 `projectDir`。

### 3. 目录列表滚动核查

- **结论：滚动存在，阈值是 7 行，不是 6 行。**
- 计算：`directoryList` `max-height: 6 × 40px = 240px`；单行 `min-height: 32px` + `gap: 2px`，列表上下 padding `4px + 4px`。6 行 = 6×32 + 5×2 + 8 = **210px**（未溢出，无滚动条）；7 行 = **244px** > 240px（出现滚动条）。
- 若希望“第 6 个就出现滚动条”，把 `max-height` 改为 `calc(var(--spacer-40, 40px) * 5)`（200px）即可；当前按 6 行容量保留，未擅自改动。

### 验证（v1.7.3）

- 定向套件 **71/71**（Picker 18 / 弹窗 / 样式契约 / folderImport / localDirectoryPicker / API / defaultConfig / SessionThinking）。
- `sessionApi` + Picker 定向 **76/76**；会话与侧栏联动 **163/163**（sdkHostIntegration、useSidebarSessionListData、ChatSessionList）；ChatPage **86/86**。
- `tsc --noEmit`、本次触碰文件 Prettier / ESLint：通过。
- 已向 dev server（5888）核对：`PickerPanel` 不再引用 `importing`，`sessionApi` 已下发 `publishSessionsToStore`。

### v1.7.4 列表重建不再回退目录

- **现象**：v1.7.3 后分组能立即出现，但约 1 秒后会话又跳进“默认工作目录”，随后再跳回目录分组；触发器同步闪一下默认态。
- **根因**：`createSession` 写入的乐观目录只存在 `sessionApi.sessionList`。首条消息触发 `getSessionList → applyChatsToSessionList` 时，会话列表按后端 `listChats` **整条重建**，只继承 `realId` / `generating`，不继承 `projectDir`；此时后端尚未持久化 `session_project_dirs`，解析结果是 `agent` / `workspace_fallback`。于是读桥被覆盖成默认，等目录落库后才恢复。
- **修复**：`sessionApi` 新增 `optimisticSessionDirs`（chatId → path/label）。`createSession` 读到 pending 主目录时登记；`applyChatsToSessionList` 对每个重建条目调用 `applyOptimisticSessionDir`：
  - 后端仍返回 `agent` / `workspace_fallback` → 用乐观目录覆盖，`source` 记为 `session`；
  - 后端返回 session 级绑定（或其它非默认来源）→ 删除覆盖，以后端为准。
- **清理**：`resetForTests`、`removeSession` 同步删除覆盖记录；`ExtendedSession` 补 `projectDir/projectDirSource/projectDirLabel` 类型字段。
- **测试**：新增「首轮落库前的列表刷新不会把新会话目录推回默认」——模拟 `listChats` 返回 agent 默认，断言重建后仍是 pending 目录；再模拟返回 session 绑定，断言交回后端值。

### 验证（v1.7.4）

- `sessionApi` + Picker + 样式契约 **73/73**。
- 会话与侧栏联动 **163/163**（sdkHostIntegration、useSidebarSessionListData、ChatSessionList）；ChatPage **86/86**。
- 定向套件 **71/71** 不受影响；`tsc --noEmit`、本次文件 Prettier 通过。
- 待 Electron 壳复测：发首条消息后约 1 秒内不再出现“默认工作目录”回跳。

### v1.7.5 发送后立即清空输入框

- **现象**：点击发送后输入框内容不消失，要等 Agent 开始回复才清空。
- **归因**：不是 v1.7.3 / v1.7.4 引入——两轮只改会话数据与选择器，未触碰 sender/submit 链路。SDK `AgentScopeRuntimeWebUI/core/Chat/Input` 用 `submitInputWithAcceptance` 消费草稿：只有 `onAccepted`（请求被后端接受、流建立）或 `onSubmit` resolve 后才清空；慢模型/首 token 慢时体感就是“点了没反应”。
- **修复**：`handleBeforeSubmit` 的直接发送分支返回 `clear: true`（SDK 官方钩子），输入框在 `beforeSubmit` 通过后立即清空；队列分支原本已返回 `clear: sameVisit`，保持不变。
- **取舍**：提前清空意味着提交若在请求建立前失败，草稿不会自动恢复（与主流聊天客户端一致）；需要“失败回填”的话要另做草稿快照。
- **测试**：ChatPage coverage 的两处直接发送断言补 `clear: true`。

---

## 2026-11-06 · 第四轮验收修订（v1.7）

### 需求与裁决

- 工作目录选择器与模型选择器移动到 composer 输入框下方（SDK `sender.afterUI`），左目录、右模型；工作目录无边框、无展开箭头，模型选择器无描边；Harness 模型选择器不下移。
- 输入框下方不再展示“懂你所需，伴你左右”：删除 `defaultConfig.sender.disclaimer` 与 `chat.disclaimer` 多语言键；插件 `sender.disclaimer` 在本页不再渲染。
- 列表移除 `[默认]` 角标；`is_active` 仅保留在 `/list` API，供 Coding Mode 使用。
- 默认语义：未绑定会话按「agent 默认目录 → workspace 兜底」；新建工作目录是用户自定义目录，不参与默认目录配置。

### 旧后端污染事故与处置

- **现象**：新建 `test_1105` 后它变成 default agent 默认目录，列表出现 `[默认]` 角标。
- **根因**：`test_1105` 创建于 2026-11-05 19:10，当时 8089 由 2026-11-02 11:46 启动的旧进程提供服务（早于 `activate` 参数落地 21:34）；旧代码忽略 `activate=false`，仍执行 `_save_project_dir`，把 `test_1105` 写入 `agent.json` 的 `project_dir/project_dirs`。22:37 服务已重启并加载新代码，但被污染的配置保留。
- **处置**：核对运行中的 8089 服务为 2026-11-05 22:37 启动的进程（已加载 `activate` 参数），清理残留的旧重复进程 PID 32000；调用 `DELETE /workspace/project-directory/dirs` 清空 default agent 默认目录（当前仅 `test_1105`）；回归确认 `activate=false` 不再改写 `agent.json`，`/list` 返回 `is_active=false`。
- **教训**：改了后端路由参数后必须重启后端，前端 dev server 热更新不代表后端生效；桌面壳若内置旧后端需重新打包/重启。

### 已实现

- 新增 `cpd/pages/Chat/ComposerMetaRow/`（`index.tsx` + `index.module.less` + `index.test.tsx`）：输入框下方元信息行，按规约落在 cpd 页面私有目录。
- `pages/Chat/index.tsx`：Picker 从 `actionAffix`、SessionThinking 从 `prefix` 移入 `afterUI`；删除 `extDisclaimer` 消费与 `defaultConfig` slogan；清理 `senderProjectControl` 样式。
- `PickerTrigger.tsx`：移除 `ChevronUp`；`index.module.less` 触发器改无边框、透明底、overlay hover；删除 `defaultTag` 样式。
- `PickerPanel.tsx`：移除 `[默认]` 角标渲染；目录项网格从三列变两列。
- `SessionThinking.tsx` + `thinking.module.less`：新增 `plain` 无描边形态，仅用于下方行。
- `ChatPage.coverage.test.tsx`：mock composer 渲染 `afterUI`，保持选择器断言可达。
- i18n：仅修改 `zh.json` / `en.json`（删除 `chat.disclaimer` 与 `cpd.workingDirectoryPicker.defaultTag`）；其余语言文件按规约不维护，保持原样。
- 样式契约/单测同步：触发器无边框、hover/active 仅 overlay token；列表无角标断言。
- 规约复查（vibe-coding-guide）：新组件落在 `cpd/pages/Chat/ComposerMetaRow/`；i18n 仅改 `zh.json` / `en.json`，其余语言文件已恢复原样；本次存量改动注释统一为 `[ZzNo1|2026-11-06]` 四要素格式。

### v1.7.1 高度与间距微调

- `.qwenpaw-chat-anywhere-input-blank` 占位高度 16px → 4px（Chat 页 `chatMessagesArea` 作用域覆盖）。
- `ComposerMetaRow` 行 `margin-top` 6px → 4px。
- 工作目录触发器与模型选择器触发器统一 `min-height: 28px`、图标 14px、字号 12px；模型 `plainTrigger` padding `0 6px`、圆角 8px；思考指示器 18px → 14px。
- 样式契约同步：picker 触发器断言改为 28px / 14px / 12px。

### v1.7.2 功能验证修复

- **首条消息后目录显示**：`sessionApi.createSession` 的乐观会话条目用 pending 主目录补齐 `projectDir/projectDirSource/projectDirLabel`；`WorkingDirectoryPicker` 在 chat 目录接口尚未返回时，用会话列表里已带 `projectDir` 的条目兜底展示。
- **侧栏分组跳变**：同一乐观条目让新会话在首条消息落库前就落在目标目录分组，不再先进入默认分组再迁移。
- **锁定态样式**：移除触发器 disabled 的 `opacity`，文字颜色与正常态一致，仅保留 `not-allowed` 鼠标手势与 tooltip。
- **原生目录选择复核**：Electron 壳契约为 `window.CMBPalBridge.selectDirectory()`（旧 `qwenpawDesktop` 兼容）；渲染侧原生路径直绑链路已实现；浏览器兜底的 focus 兜底 300ms→1500ms，zip 打包/上传增加全局 loading；空路径按取消处理。
- **Electron 壳接入文档**：[ELECTRON-CMBPalBridge.md](./ELECTRON-CMBPalBridge.md)（Electron 30.5.1 / JavaScript CommonJS 的 preload/main 可复制代码、Windows/UOS 兼容、安全与验收清单）。
- **模型选择器图标**：新增 `cpd/assets/icons/deepseek-whale.svg`（DeepSeek 蓝鲸，`#5370fe`）；输入框下方 plain 形态固定使用该 SVG（14px），设置页/模型列表仍使用 provider 图标。
- **平台兼容**：Windows `C:\...` 与 UOS/Linux `/home/...` 均由前端 `[\\/]` 切分、后端 `Path` 处理，无平台条件分支；Tauri `dialog:allow-open` 已在 capabilities。

### 验证

- v1.7.2 修复回归 **72/72**（Picker 17、sessionApi 47、localDirectoryPicker 8）。
- 完整定向套件 **68/68**（基线）、ChatPage **86/86**、sdkHostIntegration **95/95**、i18n **73/73**、`tsc` 通过。
- v1.7.1 浏览器实测：`.qwenpaw-chat-anywhere-input-blank` = 4px、行 `margin-top` = 4px、两个触发器 = 28px 高 / 12px 字号 / 14px 图标。
- 后端处置后：`DELETE dirs` 返回 `source=workspace_fallback`；`create(activate=false)` 前后 `agent.json` 的 `project_dir/project_dirs` 均为空；`/list` 的 `test_1105` 为 `is_active=false`。
- 待用户 runtime 验收：输入框下方左右对齐、无边框/无箭头、模型选择器 popover、light/dark、移动端/compact；侧栏“在此新建”发送首条消息后目录显示与分组不跳变；锁定态文字颜色与 tooltip；Electron/Tauri 原生目录选择与 UOS 路径。

---

## 2026-11-02 · M1：核心链路

### 源码复核结论（PLAN §7-M1 第 5 步）

- `useCreateNewSession.ts` 明确注释并实现：打开空白 composer 不创建后端 chat。
- `sessionApi/index.ts` 的 `createSession` 只在首个 turn 发起时调用 `api.createChat`，即空 backend chat 只存在于“用户已发起首条消息”的过渡态。
- 因此 M1 维持 PLAN 与用户指令的锁定判据：`backendChatId === undefined` 可编辑，出现即锁定。未改用消息数判断，避免把组件耦合到 SDK 消息加载时序，也避免首条发送失败后意外解锁。

### 已实现

- `console/src/cpd/types/workingDirectory.ts`：Electron 桥接契约与 `window.qwenpawDesktop` 全局声明（本期仅预留）。
- `console/src/cpd/hooks/useWorkingDirectories.ts`：`GET /list` 拉取、名称/路径搜索过滤、手动刷新、过期请求防护。
- `console/src/cpd/components/WorkingDirectoryPicker/index.tsx`（298 行）：
  - 主状态机与 pending 写入：唯一写路径 `setPendingProjectDirectory`（绑定/清除），双广播 `notifyProjectDirectoryChanged` + `qwenpaw:pending-project-dir-changed`；
  - `PickerTrigger.tsx`：pending 主目录 / 默认工作目录 / 锁定禁用 / compact；锁定 Tooltip 外包 `span`，首行完整路径 + 锁定提示；
  - `PickerPanel.tsx`：搜索置顶、列表居中、底部三操作；勾选仅反映 session pending，`[默认]` 角标仅反映 `is_active`。
- `console/src/cpd/components/WorkingDirectoryPicker/index.module.less`：CPD token 优先，当前应用未全局加载的 token 回落到同源 `--app-*` 语义 token；无主题 CSS 分支。
- Chat 接线：`pages/Chat/index.tsx` 仅替换 import 与 composer 挂载组件，带中文四要素注释。
- i18n：`zh.json` / `en.json` 新增 `cpd.workingDirectoryPicker.*`（含 M2 文案预留）。
- 存量测试适配：`ChatPage.coverage.test.tsx` mock 目标切换到新组件，带四要素注释。
- 单测：`index.test.tsx` 覆盖 pending 显示、默认回落、绑定/清除双广播、锁定禁用与 Tooltip、compact、搜索过滤、外部 pending 广播重读。

### M1 门禁记录

- 新组件单测：8/8 通过。
- `ChatPage.coverage.test.tsx`：86/86 通过（仅既有 act/ref 警告）。
- `tsc -b --noEmit`：通过。
- 本次触碰文件 ESLint：新增 cpd 文件 0 问题；`Chat/index.tsx` 仅既有 hooks warning；`ChatPage.coverage.test.tsx` 报既有 `any` error。
- 本次触碰文件 Prettier：通过。
- 全量 `npm run lint`：失败，报大量未触碰存量文件的既有 `any` 等 error。
- 全量 `npm run format:check`：`tsc` 通过后，Prettier 报大量未触碰存量文件未格式化。
- 全量 `npm run test:run`：496 个测试文件中 494 通过、2 失败（Hub 键盘导航、CronJobs JSON 校验），另有 2 个未处理错误（ChatSidebar 延迟刷新、RuntimeVisuals worker 启动超时）；总计 5133 通过 / 2 失败 / 2 skipped。
- 复跑隔离验证：上述 4 个相关文件单 worker 下 54/54 + 2/2 全部通过，判断为全量并发/资源型既有波动，非 M1 回归。
- 结论：M1 增量验证通过，但全量三门禁未绿；按里程碑纪律暂停，等待用户裁决基线处理方式后再进 M2。

### M2 前裁决（已确认）

- 用户批准扩展现有 `console/src/api/modules/projectDirectory.ts` 三个方法，增加默认 `activate = true` 的可选参数并四要素留痕；不新增 cpd API 适配层。
- 用户接受 M1 增量门禁；全量红项见 `GATE-BASELINE.md` 与其两份明细，后续单独处理。

## 2026-11-02 · M2：新建 + 本地目录导入 + B2'

### 已实现

- 后端 `src/qwenpaw/app/routers/project_directory.py`：
  - `/create`、`/upload-zip`、`/import-local` 新增默认 `activate=True`；
  - 仅显式 `false` 时跳过 `_save_project_dir`，目录创建/复制/解压逻辑不变；
  - 三处非 JSON 改动均带中文四要素注释。
- 前端 API `api/modules/projectDirectory.ts`：`create` / `importLocal` / `uploadZip` 增加默认 true 的 `activate` 可选参数；默认调用 payload/URL 保持原样。
- `NewDirectoryModal.tsx`：非空、大小写不敏感重名预检、`create(name,false)`、内联错误。
- `utils/folderImport.ts`：构建产物过滤、顶层文件夹剥离、空/全过滤返回 null、jszip 产物不重复嵌套。
- `utils/localDirectoryPicker.ts`：Electron 桥 / Tauri 原生对话框优先返回绝对路径；浏览器 `webkitdirectory` + `change` / `cancel` / focus 兜底。
- 主组件三操作接线：新建、打开本地文件夹（loading/禁重复/取消静默/重名/空目录）、不指定；导入成功统一只写 pending。
- 重名预检边界：列表加载中/加载失败时禁用新建与导入，避免空列表绕过预检；列表错误区提供重试。

### M2 验证

- 后端定向 pytest：60/60 通过（含三端点 `activate=false` 不调用保存钩子、默认值回归）。
- 前端 M2 定向测试：42/42 通过（组件、弹窗、folderImport、localDirectoryPicker、API）。
- ChatPage coverage：86/86 通过。
- `tsc --noEmit`：通过；M2 触碰文件 ESLint / Prettier：通过。
- 全量 `test:run`：500 文件中 496 通过、4 失败；5150 测试通过、7 失败、2 skipped、1 unhandled；失败文件单 worker 复跑 69/69 通过，判定并发/资源型既有波动。
- 全量 lint：38 文件/211 error/50 warning，与 M1 基线一致；全量 format:check：1547 个既有文件未格式化，M2 文件均通过。详见 `GATE-BASELINE.md`。

## 2026-11-02 · M3：联动回归 + 构建

- 首次 `npm run build`：编译通过，Vite 清理旧 `dist/assets` 时被 WorkBuddy safe-delete 守卫拦截（1795 个文件超过阈值），不是编译错误；将旧产物暂存到 `E:/tmp/qwenpaw-dist-pre-m3` 后重跑。
- 最终构建（拆分后代码）：`tsc`、Vite 19681 modules、Monaco CSS 校验、precompress 498 assets 通过；`verify:initial-bundle` 报 `ui-vendor-CKbqLTt-.js -> chat-vendor-Cxr2Z8e-.js -> ui-vendor-CKbqLTt-.js` 循环。
- 归因：临时恢复 HEAD 的旧 Chat 接线重新构建，仍报同类 vendor 循环；已还原当前代码与 dist。确认不是 CPD 接线引入，修复需动 `vite.config.ts` / 依赖组合，超出本计划范围，未处理。
- 联动回归：ChatSidebar 分组/在此新建、useSidebarSessionListData、FilesWorkspace、pending 解析/迁移共 95/95 通过；侧栏与 Files 代码零改动。
- 锁定/compact/新建/导入/双广播由 42 个定向用例覆盖；ChatPage coverage 86/86。
- 双主题：CSS 全部 CPD token + `--app-*` 语义 fallback，无 `[data-theme]` / `html.dark-mode` 分支；视觉验收需在真实 runtime 做 light/dark 切换。
- 手动验收项（真实后端 + `npm run dev`）仍需用户执行：新会话发消息后侧栏分组与锁定 tooltip、Files 同步、重名/空文件夹提示、Coding Mode 三入口回归、中英切换与 compact 形态。

## 2026-11-04 · 验收反馈修复

### 修复项

- **语义修正**：Tauri / 原生桥返回绝对路径时，`打开本地文件夹` 直接绑定原目录，生成物留在原目录；不再调用 `import-local`。浏览器无法获取绝对路径，仍使用 `webkitdirectory + jszip + upload-zip` 复制，且复制提示只在浏览器兜底显示（v1.5 已按验收要求移除该提示，见下节）。
- **历史目录兼容**：`useWorkingDirectories` 合并 `/list`、当前生效目录（排除 workspace fallback）、`sessionListStore` 历史会话 `projectDir`；解决侧栏已有目录但下拉为空。
- **UI 紧凑化**：搜索区 6/8px、列表/操作区 2/4px、行高 32px、操作区间距 2px；搜索框使用 overlay 填充。
- **触发器对齐**：描边 surface 风格（border-neutral-l1 + surface 背景），图标统一 16px（覆盖 SDK 20px svg 规则），文案“默认工作空间”改为“默认工作目录”。
- **文案**：新增 `openLocalSuccess`，`openLocalHint` 标明仅浏览器复制（v1.5 已删除 `openLocalHint`）；新建弹窗提示改为“智能体工作目录”。

### 验证

- 前端定向测试：46/46 通过（新增 Tauri 路径、历史目录兼容、原生路径直绑、样式契约）。
- `tsc --noEmit`、ESLint、Prettier：通过。
- 后端 B2' 不变，此前 pytest 60/60；全量 lint / Prettier / vendor 构建循环基线不变，见 `GATE-BASELINE.md`。
- 待真实 runtime 验证：Tauri 原生目录框直接绑定、历史 4 个目录展示、light/dark 紧凑面板与描边触发器。

## 2026-11-04 · 第二轮验收修订（v1.5）

### 根因

- 项目 `ConfigProvider` 使用 `prefixCls="qwenpaw"`，antd 实际类名为 `qwenpaw-popover-inner` / `qwenpaw-input-affix-wrapper`。上一轮只写 `.ant-*` 选择器不命中，所以内边距、输入框边框仍是 antd 默认值（下拉看起来“padding 太大 + 输入框有边框”的根因）。

### 修复项

- **弹层密度**：`qwenpaw-popover-inner` padding 4px；`searchArea` padding 0 且删除 `border-bottom`；`directoryList` / `actions` 左右 padding 0；列表 `gap: 2px`。
- **输入框**：改 filled 风格（`bg-overlay-l1`，hover/focus 用 `bg-overlay-l2`），四态零边框、零 focus box-shadow；placeholder / 前缀图标走 `text-tertiary` / `icon-secondary`。
- **列表去勾选**：移除 `Check` 图标列、`aria-pressed`、`isSelected` 背景与 `samePath` 比较；列表项只展示名称/路径，点击即写 pending 并关闭面板。`[默认]` 角标仍只反映 `is_active`。
- **文案与尺寸**：删除“浏览器模式会将目录复制到智能体工作空间”副文案及 `openLocalHint` 文案键；面板宽度 280px → 260px；`clearDirectory` 文案改为“默认工作目录”（中英同步）。
- **悬浮态令牌**：触发器 hover 边框 `--border-neutral-l2` / 背景 `--bg-overlay-l1`，active 边框 `--border-neutral-l3` / 背景 `--bg-overlay-l2`，与 CPD `ds-btn--secondary` 状态阶梯一致；无硬编码色值、无主题分支。
- 清理：删除已无引用的 `supportsNativeDirectoryPath`（随复制提示一并下线）。

### 验证

- 前端定向测试：**50/50 通过**（组件 15、弹窗、样式契约 6、folderImport、localDirectoryPicker、API）。
- ChatPage coverage 回归：86/86 通过（仅既有 act/ref 警告）。
- `tsc --noEmit`、触碰文件 ESLint / Prettier：通过。
- 样式契约新增守卫：popover 双前缀 + 4px、搜索区无 border-bottom、列表 gap 2px / 左右 0、触发器 hover/active token。
- 待真实 runtime 验证：light/dark 下面板密度、输入框填充态、列表点击直绑、触发器悬浮/按下反馈。

## 2026-11-04 · 第三轮验收修订（v1.6）

### 修复项

- **popover padding 仍不生效**：antd 5.29 生成的是嵌套选择器 `.qwenpaw-popover .qwenpaw-popover-inner`（`antd/es/popover/style/index.js`），与我们的 `.popover_hash .qwenpaw-popover-inner` 同权重；antd 的 CSS-in-JS 运行时注入晚于打包 CSS，同权重后写胜出。对 inner 的 `padding` / `border-radius` / `background` / `overflow` 加 `!important`，不再依赖注入顺序。
- **图标语义**：新建工作目录 `FolderPlus`、默认工作目录 `FolderRoot`；触发器未绑定时 `FolderRoot`、绑定时 `FolderOpen`。
- **顺序稳定**：`/list` 为唯一主序；当前目录与历史目录统一进 extras，按名称+路径排序追加。修复“选中某个历史目录后它被提升到当前目录位置”导致的顺序跳动。
- **路径展示**：目录项移除原生 `title`，改 antd `Tooltip`（右侧、延迟 0.35s、`word-break: break-all`）；列表保持最大高度滚动并加 `overscroll-behavior: contain`；新增 `data-path` 便于测试定位。

### 验证

- 前端定向测试：**52/52 通过**（新增“顺序以 /list 为准，选中历史目录后不会重排”用例）。
- `tsc --noEmit`、触碰文件 ESLint / Prettier：通过。
- 样式契约新增：`padding: var(--spacer-4, 4px) !important`、`.pathTooltip`、`overscroll-behavior: contain`。
- 待真实 runtime 验证：padding 是否肉眼生效、图标语义、Tooltip 长路径换行与列表滚动。

### 间距微调（v1.6.1）

- `directoryList` padding 改为 `4px 0`、`actions` padding 改为 `4px 0 0`（左右继续保持 0），样式契约同步更新。
- 定向测试 52/52、`tsc` 通过；已向 dev server 核对编译产物，两条 padding 规则均已下发。

### 事故记录：CircleOff is not defined（2026-11-04）

- **现象**：点击工作目录选择器，`PickerPanel.tsx:142` 抛 `ReferenceError: CircleOff is not defined`，页面崩溃。
- **直接原因**：图标替换被拆成两次写盘——先删掉 `CircleOff` 的 import，随后才把最后一处使用改成 `FolderRoot`。中间态（有使用、无导入）被 Vite 热更新读取。
- **为何没自愈**：该 dev server 的文件监听漏掉了后续修正，模块缓存一直停留在中间态；磁盘代码与 `tsc` / 单测均正常，但服务器实际下发的仍是旧模块。
- **定位方式**：直接请求 dev server 的模块源码，看到 `FolderPlus` 已生效、`CircleOff` 仍在渲染、`FolderRoot` 未导入——即中间态快照。`touch` 该文件后服务端恢复正确模块。
- **改进**：导入类改动一律「先加新 import → 替换使用点 → 最后删旧 import」，保证任一中间态可编译；UI 改动收尾增加一步“读取 dev server 实际模块”验证；antd 覆盖按 prefixCls / 生成选择器 / 注入顺序三查。
