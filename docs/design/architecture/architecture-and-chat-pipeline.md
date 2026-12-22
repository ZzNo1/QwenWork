# QwenPaw 整体架构与 Agent 聊天链路

> 本文只基于仓库源码与一次本地 SQLite 只读核验，不修改任何代码。文中路径均相对仓库根；行号为写作时快照。
>
> 阅读顺序建议：先看「结论先行」与 §1、§2；需要追踪请求生命周期看 §3；需要理解上下文压缩看 §4；需要查历史数据看 §5；重构影响集中在 §6。
>
> 标记约定：**【事实】**＝代码/实际数据可直接确认；**【推断】**＝基于代码结构做出的解释或工程判断，非运行时可观测事实。

## 结论先行

1. **【事实】** 后端是 FastAPI 单体服务，入口为 `qwenpaw app` → `uvicorn` 加载 `src/qwenpaw/app/_app.py:app`（`src/qwenpaw/cli/app_cmd.py:172-173`）。服务内部按 Agent 划分独立 `Workspace`，每个 Agent 拥有自己的配置、会话、频道、记忆、插件和任务跟踪器。
2. **【事实】** 一次聊天请求的主链是：`POST /api/console/chat` → `TaskTracker` 后台生产 → `ConsoleChannel.stream_one` → `Workspace.stream_query` → `Runtime.run` 八阶段 → `AgentBuilder` 每请求组装 `QwenPawAgent` → AgentScope ReAct 循环 → `Envelope` 转 SSE。HTTP Console、CLI/TUI（ACP）与 IM 频道最终都汇入同一个 `Runtime`。
3. **【事实】** 会话元数据是 `chats.json`，会话快照是 `sessions/<channel>/<user>_<session>.json`，全量可召回历史是每 Agent workspace 下的 `history.db`（SQLite，Scroll 策略默认）。三者职责不同，不是同一份数据的三种副本。
4. **【事实】** 执行模式不是模型自主选择：Default、Coding、Goal、Mission、Custom Loop、插件 Mode、第三方 Harness 都由配置或斜杠命令确定性触发；模型只在一次 ReAct 循环内决定“继续调工具还是产出最终文本”。
5. **【事实】** 没有独立的一等公民“反思层”。等价机制是 stop gate 体系：定性 rubric、完成信号 rubric、doom-loop、Mission `prd.json` 校验、Goal 状态 rubric；反思结果通过注入 user 角色续跑消息回流到下一轮。
6. **【事实】** 上下文压缩默认走 Scroll：`history.db` 写穿 + 逐出索引（EvictionIndex）+ 工具结果折叠；阈值默认 `0.8`，尾部保留默认 `0.1`。`native` 策略回落到 AgentScope 摘要压缩。
7. **【事实】** 工具注册由 `@tool_descriptor` 自动收集，执行前统一包成 `PolicyGuardedTool`；工具调用生命周期由 `ToolCoordinator` 管理，权限/审批由 governance + ApprovalService 管理，沙箱按平台选择后端。
8. **【事实】** 本次仓库内正在进行的重构是 **console 表现层重构**（CPD 侧栏/顶栏/设置侧栏/工作目录选择器/主题令牌），没有改动 Agent 运行时、SSE 协议、工具系统、会话存储。详见 §6。

## 0. 范围与核验方式

- 代码事实：逐文件阅读 `src/qwenpaw/`、`console/src/` 中与启动、运行时、聊天、上下文、工具、存储相关的实现。
- 数据事实：用 Python 标准库 `sqlite3` 以只读 URI 打开 `E:\AI\github\QwenPaw\.qwenpaw-local\workspaces\default\history.db`，读取 `sqlite_master`、`PRAGMA table_info`、行数与样本行；**未写入任何数据**。
- 不包含：环境部署差异、未提交工作区的逐文件 diff、具体聊天内容。本文不记录时效性快照。

### 0.1 注释与实现不一致（长期有效）

| 位置 | 注释说法 | 实际实现 |
|---|---|---|
| `src/qwenpaw/app/chats/models.py:99-103` | `ChatSpec` “Stored in Redis and can be persisted in JSON file” | 实际只有 JSON 仓储 `src/qwenpaw/app/chats/repo/json_repo.py:19`，仓库内没有 Redis 实现 |
| `src/qwenpaw/runtime/runtime.py:38-40` | “One `Runtime` instance per `Workspace`” | `src/qwenpaw/app/workspace/workspace.py:456-459` **每请求新建** `Runtime(workspace=..., app_services=...)` |
| `src/qwenpaw/agents/context/scroll/manager.py:84-85` | “One instance per agent” | `src/qwenpaw/runtime/builder.py:1097-1110` 每次 `AgentBuilder.build` 都通过 `build_scroll_components` 新建 manager 与 `HistoryStore` |
| `src/qwenpaw/runtime/builder.py:1077-1080` | “Returns `None` for the native strategy (the default)” | `src/qwenpaw/config/config.py:1318-1324` 的 `LightContextConfig.strategy` 默认值是 `"scroll"` |

## 1. 项目整体架构设计

### 1.1 顶层目录职责

| 目录 | 职责 | 模块边界 |
|---|---|---|
| `src/qwenpaw/` | Python 后端主包：FastAPI、Agent 运行时、工具、Provider、频道、插件、CLI | 唯一后端实现；console 只能通过 `/api` 访问 |
| `console/` | React + Vite Web 控制台；`console/src-tauri/` 为桌面壳 | 只依赖 HTTP/SSE 与前端插件 SDK；不允许被后端 import |
| `packages/qwenpawmail-mcp/` | 独立邮件 MCP Server 包 | 与主包解耦，有独立 `pyproject.toml` |
| `plugins/` | 仓库内插件源码/示例（apps、bundle、channel、hub、memory、tool、middleware-demo） | **不是运行时加载目录**；内置插件由 `seed_builtin_hub_plugins` 播种到 `WORKING_DIR/plugins` |
| `website/` | 产品站/文档站（Vite + Tailwind + shadcn） | 独立构建，与 console 无代码依赖 |
| `deploy/` | Dockerfile、entrypoint、supervisord 模板 | 容器部署 |
| `docs/design/` | 重构设计与交接文档（chat-refactor、sidebar-refactor、topbar-refactor、settings-sidebar、working-directory-picker、refactor2、CPD Design） | 设计真源，非运行时代码 |
| `openspec/` | OpenSpec 规格驱动脚手架（`config.yaml`；`changes/` 为空） | 当前无进行中的规格变更 |
| `tests/` | 后端 pytest：unit/integration/contract/e2e | 会写工作目录，需隔离运行 |
| `e2e/` | Playwright + pytest 的 UI 端到端测试 | 依赖后端服务 |
| `scripts/` | 开发/打包脚本 | 本地开发 |
| `design.md`、`design-refactor.md` | 根级 UI 设计语言/设计系统文档 | 与当前 CPD 实现存在口径冲突，见 §6.1 |

### 1.2 后端启动与多 Agent Workspace

**启动链**【事实】：

`qwenpaw app` → `src/qwenpaw/cli/app_cmd.py:172-173` → `uvicorn` → `src/qwenpaw/app/_app.py:817-841` 创建 FastAPI 应用 → `lifespan`（`src/qwenpaw/app/_app.py:216-315`）完成：

1. 迁移与默认 Agent 保证：`migrate_legacy_workspace_to_default_agent`、`ensure_default_agent_exists`、`ensure_qa_agent_exists`；
2. `ProviderManager` / `LocalModelManager` 单例初始化；
3. `AppServiceManager` + `WorkspaceRegistry`（`WorkspaceRegistry` 本身是 `MultiAgentManager`）；
4. 插件两阶段加载：先 `channel/memory/hub`，启动 Agent 后再加载其余插件；
5. 注册插件 Provider、控制命令、startup hooks；
6. 启动频道、Cron、审批等服务。

**路由**【事实】：主路由统一挂 `/api`（`src/qwenpaw/app/routers/__init__.py:42-78`），另有 `/api/agents/{agentId}/...` 的 Agent 作用域路由；最后挂 console SPA 静态资源与 catch-all（`src/qwenpaw/app/_app.py:1015-1066`）。

**多 Agent**【事实】：

- `Workspace` 是一个 Agent 的完整运行容器（`src/qwenpaw/app/workspace/workspace.py:138-181`）：`SafeJSONSession`、`ChatManager`、`ChannelManager`、`CronManager`、`MemoryManager`、`DriverManager`、`TaskTracker`、`PluginRegistry`。
- 服务通过 `ServiceManager + ServiceDescriptor` 按 priority 启动：session → memory/driver/chat → channel → cron（`src/qwenpaw/app/workspace/workspace.py:518-600`）。
- Agent 懒加载：`MultiAgentManager.get_agent(agent_id)` 首次请求时创建并启动 Workspace（`src/qwenpaw/app/multi_agent_manager.py:168-280`）。
- 请求到 Agent 的解析优先级：显式参数 → `request.state.agent_id` → `X-Agent-Id` 请求头 → 根配置 `agents.active_agent`（`src/qwenpaw/app/agent_context.py:54-138`）。

**频道统一入口**【事实】：`ChannelManager.from_config(process=ws.stream_query, ...)` 把 `Workspace.stream_query` 注入所有频道（`src/qwenpaw/app/workspace/service_factories.py:220-225`）；Console、DingTalk、Feishu 等频道的消息最终都走同一 Runtime。

### 1.3 单次请求的 Agent 运行时（概要）

`Workspace.stream_query`（`src/qwenpaw/app/workspace/workspace.py:414-460`）是唯一桥：

- `backend == "qwenpaw"` → 每请求新建 `Runtime(workspace, app_services)`，执行 `Runtime.run(request)`；
- `backend != "qwenpaw"` → `HarnessRuntime.stream(...)`（Codex/Qoder 等外部 Agent 运行时），完全绕过 QwenPaw 的 ReAct、压缩、门控。

`Runtime.run`（`src/qwenpaw/runtime/runtime.py:52-228`）做八阶段编排：PRE_DISPATCH → 斜杠命令 → POST_DISPATCH → PRE_AGENT_BUILD → 固定 build → POST_AGENT_BUILD → PRE_EXECUTE → 固定 execute → POST_RESPONSE → finalize。逐阶段输入/输出/异常见 §3。

`AgentBuilder.build`（`src/qwenpaw/runtime/builder.py:321-583`）**每请求**构建 `QwenPawAgent`：加载 Agent 配置、模型、工具、技能、系统提示、中间件、Governor、Scroll 上下文管理器；若 `ctx.session_state` 存在则 `agent.load_state_dict`（`src/qwenpaw/runtime/builder.py:570-572`）。

### 1.4 模型与 Provider 抽象

- `ProviderManager` 单例管理内置/自定义/插件 Provider；配置落 `SECRET_DIR/providers/{builtin,custom,plugin}`（`src/qwenpaw/providers/provider_manager.py:99-170`，`SECRET_DIR` 定义见 `src/qwenpaw/constant.py:106-107`）。
- `Provider`（`src/qwenpaw/providers/provider.py`）负责模型列表、模型信息、上下文窗口、鉴权与 ChatModel 实例化；各厂商在 `src/qwenpaw/providers/{dashscope,openai,anthropic,gemini,ollama,...}_provider.py` 与 `src/qwenpaw/providers/services/*`。
- `create_model_and_formatter`（`src/qwenpaw/agents/model_factory.py:2262-2385`）按 Agent 配置或 `model_slot_override` 选择模型，并包上：
  - `TokenRecordingModelWrapper`（token 统计）；
  - `RetryChatModel`（重试/限流退避）；
  - `FallbackChatModel`（多模型降级链，`src/qwenpaw/agents/model_factory.py:2215-2231`）；
  - formatter（OpenAI/Anthropic/Gemini 等）。
- 会话级模型/思考偏好：请求前的 `session_model` / `session_thinking` 由 `_persist_pending_model_settings` 写入 `ChatSpec.meta`，后续从会话读取（`src/qwenpaw/app/routers/console.py:138-179`）。

### 1.5 工具系统

- **注册与发现**：内置工具函数用 `@tool_descriptor` 装饰，在 `src/qwenpaw/agents/tools/__init__.py:39-70` 导入时自动收集；`ToolDescriptor` 声明 `requires_modes/skills/features/sandbox`、治理与 UI 元数据（`src/qwenpaw/runtime/tool_registry.py:55-87`）。
- **过滤与包装**：`QwenPawLocalWorkspace.list_tools` 按 Agent 配置、subagent 白名单、mode/skill/feature 过滤，再统一包成 `PolicyGuardedTool`（`src/qwenpaw/app/workspace/local_workspace.py:66-127`）。
- **权限**：`PolicyGuardedTool.check_permissions` 调 Governor 的 `assert_policy/audit`，产生 ALLOW / ASK / DENY / SANDBOX_FALLBACK（`src/qwenpaw/governance/tool_adapter.py:108-390`）。
- **审批**：ASK 路径创建 `PendingApproval` 并阻塞 Future，Console 轮询 `/console/push-messages` 获取待审批，`/api/approval/{approve,deny}` 决议（`src/qwenpaw/runtime/tool_guard.py:320-410`、`src/qwenpaw/app/approvals/service.py`）。
- **生命周期**：`ToolCoordinatorMiddleware.on_acting` 把每个工具调用交给 `ToolCoordinator.execute`，统一处理流式输出、deadline、取消、后台 offload、结果回传（`src/qwenpaw/tool_calls/_middleware.py:96-155`、`src/qwenpaw/tool_calls/_coordinator.py:54-150`）。
- **沙箱**：按平台选择 macOS Seatbelt / Linux bubblewrap / Landlock / Windows AppContainer / 无隔离（`src/qwenpaw/sandbox/config.py:9-73`）。

### 1.6 存储层

| 数据 | 介质 | 路径 | 写入时机 |
|---|---|---|---|
| 会话列表/元数据 | JSON 单文件 | `<agent_workspace>/chats.json` | `ChatManager` CRUD、首条消息自动注册、标记完成/归档 |
| 会话快照 | 每会话 JSON | `<agent_workspace>/sessions/<channel>/<user>_<session>.json` | `POST_RESPONSE` 的 `SessionSaveHook`；取消/失败路径的 `_try_save_on_cancel` |
| 全量历史 | SQLite | `<agent_workspace>/history.db` | Scroll 的 `on_save` 写穿；启动时 `scroll/sync.py` 导入旧 session 文件 |
| 工具完整产物 | 文件 | `<agent_workspace>/tool_results/<uuid>.txt` | 工具输出超过裁剪阈值时 offload |
| 记忆 | 目录/向量/文件 | `<agent_workspace>/memory/` | 记忆中间件与后台整理 |
| Agent 配置 | JSON | `<agent_workspace>/agent.json` | 配置保存；按指纹缓存 |
| 根配置 | JSON | `WORKING_DIR/config.json` | 设置/Agent 注册 |
| Provider 密钥 | JSON | `WORKING_DIR.secret/providers/` | Provider 保存 |
| 定时任务 | JSON | `<agent_workspace>/jobs.json` | `CronManager` |
| Token 用量 | JSON | `WORKING_DIR/token_usage.json` | 用量记录 |

`ChatSpec`（`src/qwenpaw/app/chats/models.py:99-177`）关键字段：`id`（Chat UUID，也是 TaskTracker 的 `run_key`）、`session_id`（运行时会话键）、`user_id`、`channel`、`source(chat/cron/subagent)`、`meta`、`status`、`parent_session_id/root_session_id`。

### 1.7 插件机制

- 运行时只扫描 `WORKING_DIR/plugins`，每个插件是含 `plugin.json` 的目录（`src/qwenpaw/plugins/loader.py:272-311`）。
- `PluginManifest` 类型：`tool / provider / hook / command / channel / hub / memory / frontend / app(PawApp) / general`（`src/qwenpaw/plugins/architecture.py:12-50`）。
- `PluginApi` 注册能力：Memory backend、Market provider、Provider、startup/shutdown/uninstall hook、workspace-created hook、HTTP router、control command、middleware、channel、tool、slash command、mode、runtime hook、agent stop handler、prompt section、skill provider（`src/qwenpaw/plugins/api.py:314-1392`）。
- 前端插件：`/api/plugins` 返回 `frontend_entry`，console 通过 `usePluginLoader` 拉取 JS、Blob URL `import()` 执行，宿主 SDK 暴露插槽/路由/工具卡能力（`console/src/plugins/usePluginLoader.ts:40-70`）。

### 1.8 关键配置与数据目录

- `WORKING_DIR` 优先级：`QWENPAW_WORKING_DIR` → 旧 `~/.copaw`（若存在）→ 默认 `~/.qwenpaw`（`src/qwenpaw/constant.py:82-95`）。
- 每个 Agent 的 `workspace_dir` 来自 `config.json` 的 `agents.profiles[agent_id].workspace_dir`，默认 `WORKING_DIR/workspaces/default`（`src/qwenpaw/config/config.py:2449-2468`）。
- 密钥目录为 `WORKING_DIR + ".secret"`，例如 `.qwenpaw-local.secret`。
- 配置加载：Pydantic 模型 + `load_config()` 全局缓存；`load_agent_config(agent_id)` 按 `agent.json` 指纹缓存并深拷贝（`src/qwenpaw/config/config.py:3533-3590`）。
- 没有 DI 框架；依赖通过构造函数显式传递（`ServiceDescriptor`、`AgentBuilder`、`Workspace`）。

### 1.9 console 前端结构

| 维度 | 实现 |
|---|---|
| 框架 | React 18 + Vite + TypeScript；Ant Design 5 + `antd-style` + Less Modules（`console/package.json`） |
| 路由 | `react-router-dom`；`console/src/App.tsx:499-534` 挂 `ConfigProvider` / `ThemeProvider` / `BrowserRouter`；`MainLayout` 用插件 registry 动态路由 |
| 状态 | **Zustand**（`console/src/stores/*`）+ React Context（Theme/Approval/HubMode/FontSize/DesktopUpdate） |
| 通信 | `fetch` + `Authorization: Bearer` + `X-Agent-Id`（`console/src/api/authHeaders.ts:1-25`） |
| 聊天流 | `POST /api/console/chat`，`text/event-stream`；由 `@agentscope-ai/chat` 的 `AgentScopeRuntimeWebUI` 消费，QwenPaw 提供 `customFetch` / `reconnect` / `responseParser` |
| 聊天适配 | `console/src/pages/Chat/sessionApi/index.ts`：会话列表、创建、历史拉取、缓存、reconnect |
| 新 UI 隔离区 | `console/src/cpd/`：组件、页面、hooks、stores、设计资产；存量代码禁止 import（接线白名单除外） |

## 2. Agent 聊天对话完整功能逻辑

### 2.0 端到端调用链【事实】

```text
前端 send
  → POST /api/console/chat                       src/qwenpaw/app/routers/console.py:430
  → ChatManager.get_or_create_chat               src/qwenpaw/app/chats/manager.py:144
  → TaskTracker.attach_or_start                  src/qwenpaw/app/task_tracker.py:262
      → 后台 producer: ConsoleChannel.stream_one  src/qwenpaw/app/channels/console/channel.py:368
          → BaseChannel._process (= Workspace.stream_query)
              → Runtime.run                      src/qwenpaw/runtime/runtime.py:52
                  → SessionLoadHook              src/qwenpaw/hooks/session/session_hook.py:42
                  → AgentBuilder.build           src/qwenpaw/runtime/builder.py:321
                  → AgentExecutor.run            src/qwenpaw/runtime/executor.py:37
                      → QwenPawAgent.reply_stream (AgentScope Agent)
                      → Envelope.translate_event  src/qwenpaw/runtime/envelope.py:196
                  → SessionSaveHook              src/qwenpaw/hooks/session/session_hook.py:93
  → SSE data: {...}                              src/qwenpaw/app/routers/console.py:526
```

### 2.1 对话发起

- **新会话**：前端 `sessionApi.createSession` 生成运行时 ID 并 `POST /api/chats` 创建 `ChatSpec`（`console/src/pages/Chat/sessionApi/index.ts:1771-1822`）；后端 `create_chat` 只生成 UUID 并落 `chats.json`（`src/qwenpaw/app/chats/api.py:393-425`）。
- **消息入口**：
  - Web 主路径：`POST /api/console/chat`（SSE；`reconnect=true` 附着运行中的流）；
  - 后台任务：`POST /api/console/chat/task`，返回 `task_id`；
  - CLI/TUI：`qwenpaw` / `qwenpaw tui` 通过 ACP（stdio JSON-RPC）驱动 `qwenpaw acp`，不经过 HTTP（`src/qwenpaw/cli/tui/launch.py:9-11`、`src/qwenpaw/agents/acp/server.py:2-10`）；
  - IM 频道：DingTalk/Feishu/QQ/Telegram 等消费后调用同一个 `BaseChannel._process`；
  - Agent 主动发消息：`POST /api/messages/send`，不是用户对话入口。
- **参数进入 Agent**：
  1. `_extract_session_and_payload` 把请求体转成 `native_payload`：`channel_id`、`sender_id`、`content_parts`、`message_metadata`、`meta{session_id,user_id,request_context}`、可选 `model_slot_override`（`src/qwenpaw/app/routers/console.py:274-342`）。
  2. `ConsoleChannel.stream_one` 调 `build_agent_request_from_native` 组装 `AgentRequest`。
  3. `Runtime._normalize` 补齐 `session_id/user_id`；`_build_context` 用 `_request_input_to_msgs` 转成 AgentScope `Msg`（`src/qwenpaw/runtime/message_convert.py:73-110`）。
  4. `request_context` 被 `ContextVarsSetupHook`、`AgentBuilder._build_request_context`、`PolicyGuardedTool` 消费（审批等级、项目目录、subagent 白名单、model override 等）。
  5. 首轮消息携带的 `session_project_dirs` 会先持久化到 `ChatSpec.meta.runtime_context.project_dirs`，后续从 chat meta 解析（`src/qwenpaw/app/routers/console.py:182-271`）。

### 2.2 对话存储

- **会话元数据**：`ChatSpec` / `ChatsFile`，JSON 单文件；实际结构为 `{version, chats, groups}`。
- **会话快照**：`agent.state_dict()` → `{"state": AgentState, "scroll": {...}, "mode_state": {...}}`，由 `SafeJSONSession` 写入 `sessions/<channel>/<user>_<session>.json`（文件名清洗规则见 `src/qwenpaw/app/chats/session.py:42-51`；channel 子目录见 `:54-76`）。
- **历史正文**：`AgentState.context` 是 AgentScope `Msg` 列表；Scroll 另有 `history.db` 保存完整轮次与 `seq`。

**读写时机**【事实】：

| 时机 | 动作 |
|---|---|
| 新消息到达 | `ConsoleChannel.stream_one` 先 `touch_chat_by_session` 刷新 `updated_at` |
| 消息进入上下文 | `QwenPawAgent._save_to_context` 追加到 `AgentState`，Scroll 的 `on_save` 写穿 `history.db` |
| 一轮结束 | `SessionSaveHook` 保存 session JSON，并写 `mode_state`、turn 终态 |
| 取消/异常 | `Runtime._try_save_on_cancel` 注入部分输出、补齐悬空工具调用后 `asyncio.shield` 保存 |
| 运行结束 | `TaskTracker` 回调 `ChatManager.mark_chat_finished`，更新 `last_finished_at`、`last_turn_outcome` |
| 历史重载 | `SessionLoadHook` 在 `PRE_AGENT_BUILD` 读取 JSON 到 `ctx.session_state`；`AgentBuilder` 调 `agent.load_state_dict` |
| 前端加载 | `sessionApi.getSession` → `GET /api/chats/{id}` → `convertMessages` 分组为卡片（`src/qwenpaw/app/chats/api.py:880-972`） |

**格式兼容**：`load_state_dict` 同时支持 2.0 `{"state": AgentState}` 与 1.x `{"memory": ...}`（`src/qwenpaw/agents/react_agent.py:397-452`）。

### 2.3 执行模式与“自主选择”

- **【事实】** 没有模型自主切换模式的机制。模式由配置、斜杠命令、会话状态决定；模型只在单次 ReAct 循环内决定继续调工具或产出文本。
- “计划执行”不是独立运行时模式：只有 Mission 的 PRD→执行阶段，以及 `make_plan` 这类提示词 Skill。

| 模式 | 触发入口 | 判定依据 | 运行时效果 |
|---|---|---|---|
| Default ReAct | 默认 | `DefaultMode.is_active` 恒 True（`src/qwenpaw/modes/default/mode.py:36-129`） | 安装 iteration/doom_loop/rubric 门控链 |
| Coding | Agent 配置 `coding_mode.enabled`，UI/API 切换 | `CodingMode.is_active` 读配置（`src/qwenpaw/modes/coding/__init__.py:25-45`） | 编码工具、项目目录 hook、Inline Diff 等 |
| Goal | `/goal` 斜杠命令 | `GoalMode.active_session()`（`src/qwenpaw/modes/goal/goal_mode.py:265-267`） | Goal 工具、GoalStatusRubric、目标完成判定 |
| Mission | `/mission` 斜杠命令 | `MissionGate` 活跃或持久化 `mode_state.mission.active`（`src/qwenpaw/modes/mission/__init__.py:140-144`） | PRD 生成→执行→逐 story 校验；MissionGate 读 `prd.json` |
| Custom Loop | 自定义 `/命令` | `LoopModeActivationStore` 按 session 记录（`src/qwenpaw/modes/custom_loop/mode.py:45-123`） | 用户配置的 gate 管线（`src/qwenpaw/loop/catalog.py:203-275`） |
| 插件 Mode | 插件 `register_mode` | 插件自定义 `is_active` | 插件自定义命令/工具/hook/prompt |
| 第三方 Harness | Agent 配置 `backend != qwenpaw` | `Workspace.stream_query` 分支 | 交给 Codex/Qoder 等外部运行时；QwenPaw 的 gate/压缩不生效 |
| 子代理 | 工具 `spawn_subagent` / `chat_with_agent` | 模型决定调用工具 | 新会话或目标 Agent；可 fork 状态 + git worktree（`src/qwenpaw/agents/tools/agent_management.py:1214-1280`） |

**切换入口**【事实】：Console 的 `LoopModeSelector` 不调用模式 API，而是把 `/命令` 前缀拼到消息文本（`console/src/stores/loopStore.ts:122-174`）；后端在 `Runtime.run` 固定步骤调用 `slash_command_registry.dispatch(text, ctx)`，命令 handler 激活 mode（`src/qwenpaw/runtime/runtime.py:75-91`）。Coding Mode 例外，走 `/api/coding-mode` 配置开关。

### 2.4 反思 / 自检等价机制

- **【事实】** 代码中没有名为 `reflect` / `reflection` 的运行时组件；**没有独立反思层**。
- 实际存在的等价机制：

| 机制 | 位置 | 触发条件 | 结果回流 |
|---|---|---|---|
| `QualitativeRubricGate` | `src/qwenpaw/loop/gates/rubric.py:161-236` | 纯文本、无工具调用；每轮最多 `max_evaluations` 次 | `INTERRUPT_AND_CONTINUE`，把 rubric 文本作为 user 消息追加，外层 ReAct 继续 |
| `CompletionRubricGate` | `src/qwenpaw/loop/gates/completion.py:25-118` | 纯文本响应；要求模型只输出 `COMPLETED` | 记录候选答案；未通过则注入评估提示；达到上限后终止并保留最后候选 |
| `DoomLoopGate` | `src/qwenpaw/loop/gates/doom_loop.py` | 滑动窗口内重复工具调用 | 阶段 1 `modify_prompt` 警告换策略；阶段 2 `stop` |
| `MissionGate` | `src/qwenpaw/modes/mission/gates.py:43-166` | Mission 执行阶段每轮结束 | 读 `prd.json`；全部 story 通过则终止，否则注入剩余 story 摘要 |
| `GoalStatusRubric` | `src/qwenpaw/loop/gates/rubric.py:86-118` | Goal 模式 | 检查 `session.active`；未完成则继续 |

- **触发与回流**：stop handler 在 `QwenPawAgent._reasoning` 每次迭代结束调用（`src/qwenpaw/agents/react_agent.py:1137-1179`）；工具调用轮的结果先挂起（`_gate_pending_stop` / `_gate_pending_continue`），下一轮开头消费（`src/qwenpaw/loop/gates/runner.py:156-226`）。`INTERRUPT_AND_CONTINUE` 会向 `agent.state.context` 追加带 `LOOP_CONTINUATION_MESSAGE_TAG` 的 user 消息，因此反思结果真实进入后续上下文。

### 2.5 上下文压缩（概要）

- 策略选择：`LightContextConfig.strategy` 默认 **`scroll`**，可选 `native`（`src/qwenpaw/config/config.py:1313-1350`）。
- 触发：`compact_threshold_ratio` 默认 **0.8**，`reserve_threshold_ratio` 默认 **0.1**；映射到 AgentScope `ContextConfig.trigger_ratio/reserve_ratio`（`src/qwenpaw/runtime/builder.py:1022-1068`）。
- Scroll 的完整机制、schema、触发数学、EvictionIndex、召回与边界情况见 **§4**；native 对照也在 §4.8。

### 2.6 工具调用

- **并行/串行**【事实】：由 AgentScope `Agent._batch_tool_calls` 按 `is_concurrency_safe` 分 batch（QP 环境 `agentscope 2.0.10`）。QwenPaw 的 `PolicyGuardedTool` 继承 `FunctionTool`，默认 `is_concurrency_safe=True`，且 QwenPaw 未覆盖该标志 → 同轮多个内置工具默认可并发执行。
- **每个调用独立受管**：`ToolCoordinator.execute` 为每个 `tool_call` 创建 entry、后台 task、流队列、deadline、取消、offload（`src/qwenpaw/tool_calls/_coordinator.py:103-150`）。
- **超时**：默认超时 + 每 Agent/每工具覆盖；deadline 到达可按配置 offload 到后台并返回提示；审批等待有独立超时。
- **失败**：工具异常转为 `ToolResponse` / 错误块回填上下文，由模型下一轮看到。
- **权限/沙箱**：`approval_level` 会话级覆盖 > Agent 配置；`OFF` 跳过“询问用户”但仍保留沙箱；`ASK` 创建待审批并阻塞；Governor 缺失时 fail-closed 拒绝所有工具；`requires_sandbox` 工具无沙箱时默认拒绝（`src/qwenpaw/governance/tool_adapter.py:281-390`）。
- **结果回填**：`TOOL_RESULT_*` 事件由 Envelope 转成 `plugin_call_output` 消息，同时写回 `AgentState.context`；前端工具卡可订阅 `/api/tool-calls/{session_id}/{tool_call_id}/stream`（`src/qwenpaw/app/routers/tool_calls.py:280-302`）。

### 2.7 流式输出与前端渲染

**SSE 事件**【事实】：

| `object` | `type` / `status` | 含义 |
|---|---|---|
| `response` | `created` / `in_progress` / `completed` / `failed` / `cancelled` | 一次运行的整体响应；每个对象带 `sequence_number` |
| `message` | `message` / `reasoning` / `plugin_call` / `plugin_call_output` / `heartbeat` | 助手文本、思考、工具调用、工具结果、心跳 |
| `content` | `text` / `data` / `image` / `audio` / `video` / `file`，`delta=true/false` | 流式增量或最终块；`index` 标识块序号 |
| 自定义 | `turn_usage` | 每轮 token 用量与上下文占比（`src/qwenpaw/app/channels/console/channel.py:435-454`） |
| 自定义 | `rate_limited` | 限流错误 + 免费模型备选 |
| 自定义 | `replay_end` | reconnect 回放结束标记（`src/qwenpaw/app/task_tracker.py:33-36`） |
| 错误 | `{"error": "..."}` | 生产任务异常兜底 |

枚举定义见 `src/qwenpaw/schemas.py:30-58`；Envelope 翻译见 `src/qwenpaw/runtime/envelope.py:196-520`；最终响应/取消见 `:833-890`。

**消息状态机**【事实】：

- `TEXT_BLOCK_START/DELTA/END` → 累积文本块，`END` 发最终 `delta=false` 块；
- `THINKING_BLOCK_*` → 独立 `reasoning` 消息，并在新思考块开始时先封口上一段文本；
- `TOOL_CALL_*` → `plugin_call` 消息 + `FunctionCall` DataContent；
- `TOOL_RESULT_*` → `plugin_call_output` 消息 + `FunctionCallOutput`；
- `REPLY_END` → 补 `finished_at`；
- `finalize` → 补发未封口块、输出最终 `response`；取消状态置 `cancelled`。

前端：`@agentscope-ai/chat` 消费对象；`responseParser` 过滤 `turn_usage`/`rate_limited`、把 `replay_end` 映射为 heartbeat、处理模型 fallback 与 `clear_history`（`console/src/pages/Chat/index.tsx:4298-4338`）。显示模式由 `console/src/pages/Chat/messageDisplay.ts:11-24` 根据 `response.status` 决定。

**断线重连**【事实】：

- 前端 `reconnect` 发送 `{reconnect: true, session_id, user_id, channel}`（`console/src/pages/Chat/index.tsx:4374-4419`）。
- 后端 `TaskTracker.attach` 把已缓冲 SSE + `replay_end` 塞入新队列；无运行则返回空 SSE，前端回落历史（`src/qwenpaw/app/routers/console.py:465-472`）。
- `wrapReplayFastForward` 把回放段合并成一次渲染（`console/src/pages/Chat/replayFastForward.ts:24-60`）。

### 2.8 异常、取消与恢复

**用户取消**【事实】：

```text
前端 cancel → chatApi.stopChat(chat_id)
→ POST /api/console/chat/stop?chat_id=...
→ tool_coordinator.cancel_running_for_session(session_id, reason=user)
→ task_tracker.request_stop(chat_id, reason="user") → task.cancel("user")
→ Runtime 捕获 CancelledError
→ ON_ERROR hooks
→ _try_save_on_cancel：注入部分文本/思考 + 补齐悬空 ToolResult + shield 保存
→ envelope.cancel_envelope() 输出 cancelled response
→ TaskTracker producer outcome="canceled" → mark_chat_finished
```

（`src/qwenpaw/app/routers/console.py:550-618`、`src/qwenpaw/runtime/runtime.py:147-176`、`src/qwenpaw/app/task_tracker.py:317-337`）

取消原因枚举：`user / timeout / agent / shutdown`，写入悬空工具结果提示（`src/qwenpaw/tool_calls/_context.py:13-43`）。

**错误中断**【事实】：

- `ConfigurationException` → `error_envelope(message, error_code)`，例如 `MODEL_NOT_CONFIGURED`；
- 其他异常 → 保存可保存状态 → `ON_ERROR` → `error_envelope`，最终 `response.status=failed`；
- TaskTracker producer 异常 → 追加 `{"error": "internal server error"}`，`outcome="failed"`；
- 前端按 `failed` 渲染错误卡，并把 `qwenpaw_turn_state` 写入用户消息 metadata，刷新后仍可见终态。

**会话恢复**【事实】：

- 重启后 `TaskTracker` 是内存态，运行中任务消失；`GET /chats/{id}/status` 返回 `idle`；`reconnect` 空流 → 前端回落 `GET /chats/{id}`；
- `SessionLoadHook` 重新加载 session JSON；Scroll 额外恢复 `scroll` 去重/驱逐索引状态；
- Harness 后端若 session JSON 无 `agent.state.context`，`get_chat` 调 `harness_runtime.hydrate_session(...)` 尝试恢复（`src/qwenpaw/app/chats/api.py:925-947`）。

### 2.9 当前代码中不存在 / 未实现的机制【事实】

| 项 | 状态 |
|---|---|
| 独立“反思/批判”LLM 层 | **不存在**；只有 stop gate 与 Mission 校验 |
| 模型自主选择执行模式 | **不存在**；模式由配置/斜杠命令决定 |
| 独立“计划执行”运行时模式 | **不存在**；Mission 阶段 + `make_plan` 技能近似 |
| WebSocket 聊天 | **不存在**；聊天只用 HTTP+SSE |
| Redis 会话存储 | **不存在**；实际为 JSON 文件 + SQLite |
| 第三方 Harness 的 QwenPaw 压缩/门控 | **不生效**；`backend != qwenpaw` 直接走外部运行时 |
| `openspec` 进行中变更 | **无**；`changes/` 为空 |

## 3. Runtime 八阶段详解

### 3.0 时序总览【事实】

```text
Runtime.run(request)
  normalize(request)                  runtime.py:_normalize
  build_context(request)              runtime.py:_build_context
  Envelope(session_id)

  [PRE_DISPATCH] hooks                ContextVars/Cron 等
  [fixed] slash_command_registry.dispatch(text, ctx)
  [POST_DISPATCH] hooks              仅当命令未命中
  [PRE_AGENT_BUILD] hooks            SessionLoad / MissionLoad / CodingProjectDir
  [fixed] AgentBuilder.build(ctx)    -> ctx.agent
  _start_modes(ctx)                  mode.on_turn_start
  [POST_AGENT_BUILD] hooks           AgentContextVars
  [PRE_EXECUTE] hooks                Media / Bootstrap / SkillEnv
  _apply_context_injections(ctx)
  [fixed] emit_response_created + AgentExecutor.run(input_msgs)
  [POST_RESPONSE] hooks              MissionSave / CronRestore / SessionSave
  envelope.finalize()
  finally:
    agent.close()
    [FINALLY] hooks

异常路径（顺序按异常类型不同）:
  CancelledError / KeyboardInterrupt:
    [ON_ERROR] hooks -> _try_save_on_cancel -> cancel_envelope -> raise
  其他 BaseException / hook 异常:
    _try_save_on_cancel -> [ON_ERROR] hooks -> error_envelope -> raise
  ConfigurationException:
    error_envelope -> raise（不走 ON_ERROR，也不 save）
  finally（所有路径）:
    agent.close() -> [FINALLY] hooks
```

阶段枚举固定为 8 个：`PRE_DISPATCH`、`POST_DISPATCH`、`PRE_AGENT_BUILD`、`POST_AGENT_BUILD`、`PRE_EXECUTE`、`POST_RESPONSE`、`ON_ERROR`、`FINALLY`（`src/qwenpaw/runtime/phases.py:28-39`）。斜杠命令分发与 `AgentBuilder.build`、`AgentExecutor.run` 是**固定步骤**，不是 hook（`src/qwenpaw/runtime/phases.py:15-20`）。

> 下表把固定步骤与 8 个 hook 阶段放在同一条时序里；编号是**时序位置**，不是 `Phase` 枚举编号。`ON_ERROR` 只在异常/取消路径出现，正常路径不经过它。

### 3.1 阶段表

| # | 阶段 | 触发时机 | 输入 | 输出 / 副作用 | 关键实现 | 失败路径 |
|---|---|---|---|---|---|---|
| 1 | PRE_DISPATCH | `normalize` + `build_context` 之后、斜杠命令之前 | `HookContext(request, session_id, agent_id, input_msgs)` | 写入 ContextVars（session/agent/user/channel/approval route/project dirs）、Cron 上下文、动态注入；返回 `CONTINUE/SHORT_CIRCUIT/SKIP_AGENT` | `ContextVarsSetupHook`（`src/qwenpaw/hooks/request_setup/contextvars_hook.py:47-208`，priority 10）、`CronContextHook`（priority 5） | hook 抛异常 → 运行时异常路径（ON_ERROR + FINALLY）；SHORT_CIRCUIT → 立即发 payload 并 `return`；SKIP_AGENT → 跳过两个固定步骤 |
| 2 | 固定：斜杠命令 | PRE_DISPATCH 之后 | 最后一条 user 文本 + `ctx` | 命中命令返回 `Msg`；否则 `None` | `src/qwenpaw/runtime/runtime.py:75-91`、`slash_command_registry.dispatch` | handler 抛异常 → 异常路径；命中命令 → `envelope.from_msg` 并 `skip_agent=True` |
| 3 | POST_DISPATCH | 仅当没有命中斜杠命令 | `ctx` | 返回 action；**当前无内置 hook**，是插件扩展点 | `src/qwenpaw/runtime/runtime.py:84-91` | 异常 → 异常路径；SHORT_CIRCUIT → 继续到 POST_RESPONSE + finalize |
| 4 | PRE_AGENT_BUILD | 即将构建 Agent 前 | `ctx`（`session_state` 初始为空） | `ctx.session_state`、`ctx.mode_state`；返回 action | `SessionLoadHook`（priority 10，`src/qwenpaw/hooks/session/session_hook.py:42-90`）、Mission/Coding hook | SessionLoad 自己吞掉读取异常；其他 hook 抛异常 → 异常路径；SHORT_CIRCUIT → 跳过 build |
| 5 | 固定：build | PRE_AGENT_BUILD 之后 | `ctx` | `ctx.agent`（`QwenPawAgent`）、`ctx.agent_config` | `AgentBuilder.build`（`src/qwenpaw/runtime/builder.py:321-583`） | `ConfigurationException` → `error_envelope`（无 ON_ERROR、无 save）；其他异常 → ON_ERROR + save + error envelope |
| 6 | POST_AGENT_BUILD | Agent 构建成功后 | `ctx`（含 `ctx.agent`） | 写入 toolkit/state ContextVars；**返回值被忽略** | `AgentContextVarsSetupHook`（`src/qwenpaw/hooks/request_setup/agent_context_hook.py:26-45`，priority 10） | hook 抛异常 → 异常路径；SHORT_CIRCUIT/SKIP_AGENT 在该阶段不被处理 |
| 7 | PRE_EXECUTE | Agent 已构建、执行前 | `ctx`、`input_msgs` | 处理媒体/文件块、注入 BOOTSTRAP.md 指导、压入 Skill 环境变量、启动 Langfuse trace；返回 action | `MediaProcessHook`（priority 5）、`BootstrapHook`（20）、`SkillEnvHook`（40）、`LangfuseTraceHook`（12），见 `src/qwenpaw/hooks/` | 单个 hook 内部可能吞错（如 media/bootstrap）；未吞的异常 → 异常路径；SHORT_CIRCUIT → 跳过执行但继续 POST_RESPONSE + finalize |
| 8 | POST_RESPONSE | 执行完成、finalize 之前 | `ctx`（含 `ctx.agent`） | Mission 持久化、Cron 记忆恢复、Session 保存；**返回值被忽略** | `MissionStateSaveHook`（priority 30）、`CronMemoryRestoreHook`（80）、`SessionSaveHook`（90），`src/qwenpaw/hooks/session/session_hook.py:93-128` | SessionSave 自己吞掉保存异常；其他 hook 抛异常 → ON_ERROR + save + error envelope；finalize 被跳过 |
| 9 | ON_ERROR | 捕获 `CancelledError` / `KeyboardInterrupt` / 其他异常时 | `ctx.error` | 归一化错误文案/错误码、写 query error dump、取消待审批 | `ErrorNormalizeHook`（priority 10）、`CancelCleanupHook`（20），`src/qwenpaw/hooks/error/error_hook.py` | ON_ERROR hook 抛异常会向上传播；取消路径中若任务被再次 cancel，ON_ERROR 可能被跳过 |
| 10 | FINALLY | 任何路径退出时 | `ctx` | 关闭 Agent（Governor、history store、tool 文件清理）、清理 Skill env、Mail F1、Langfuse | `SkillEnvCleanupHook`、`MailF1CleanupHook`、`LangfuseTraceCleanupHook`；`agent.close()` 先于 FINALLY hooks（`src/qwenpaw/runtime/runtime.py:214-228`） | FINALLY hook 抛异常会向上传播，可能掩盖之前的异常 |

### 3.2 逐阶段说明

#### 3.2.1 PRE_DISPATCH

- **做什么**：在命令分发前把所有“与 Agent 实例无关”的请求级 ContextVar 准备好。典型是 `session_id`、`agent_id`、`root_session_id`、`user_id`、`channel`、`approval_route`、当前项目目录、shell 超时/可执行文件、最近工具结果的 preview 上限。
- **为什么必须在 dispatch 前**：斜杠命令 handler 可能读取 session/项目目录/审批信息；如果等到 build 后才设置，命令路径就拿不到这些值。`AgentContextVarsSetupHook` 的注释明确解释了为什么 toolkit/state 只能放在 POST_AGENT_BUILD（`src/qwenpaw/hooks/request_setup/agent_context_hook.py:9-13`）。
- **输出**：`HookResult`；`SHORT_CIRCUIT` 时 Runtime 直接 `envelope.from_msg(payload)` 并 `return`，因此**不会执行 POST_RESPONSE**，但 `finally` 仍执行。
- **失败**：hook 异常由 `HookRegistry.run` 原样抛出（`src/qwenpaw/runtime/hooks.py:293-312`），进入 Runtime 的异常分支。

#### 3.2.2 固定步骤：斜杠命令

- **输入**：`_get_last_user_text(ctx.input_msgs)`。
- **输出**：命中返回 `Msg`，Runtime 用 `envelope.from_msg` 生成完整消息/响应事件，并 `skip_agent=True`；未命中则进入 POST_DISPATCH。
- **意义**：命令是“请求级短路”，不是 Agent 能力；它必须先于 Agent 构建，避免为一个 `/clear` 付出模型和工具初始化成本。

#### 3.2.3 POST_DISPATCH

- **做什么**：命令未命中时的插件扩展点；内置 hook 为空。
- **为什么存在**：给插件一个“命令已确认不是控制命令、但 Agent 尚未构建”的插入点；可短路或跳过 Agent。

#### 3.2.4 PRE_AGENT_BUILD

- **做什么**：加载会话状态与模式状态，准备 `AgentBuilder` 的输入。
- **关键顺序**：`SessionLoadHook` priority 10；Mission 的 `MissionStateLoadHook` 声明 `after=("session_load",)`、priority 30（`src/qwenpaw/modes/mission/hooks.py:19-25`）。这保证 Mission 读取的是已加载的 session state。
- **为什么在 build 前**：`AgentBuilder` 构建出 Agent 后立即执行 `agent.load_state_dict(ctx.session_state)`（`src/qwenpaw/runtime/builder.py:570-572`）；如果 load 放在 build 后，builder 就没有状态可注入。
- **失败**：SessionLoad 捕获 KeyError/异常并返回空结果（schema 不匹配时跳过）；其他 hook 抛异常走运行时异常路径。

#### 3.2.5 固定步骤：AgentBuilder.build

- **做什么**：加载 Agent 配置、Provider 模型、工具、技能、系统提示、中间件、Governor、Scroll 组件，构造 `QwenPawAgent`。
- **输出**：`ctx.agent` 与 `ctx.agent_config`（builder 在 `:350-351` 设置 `ctx.agent_config`）。
- **失败**：无可用模型抛 `ConfigurationException`（`src/qwenpaw/runtime/builder.py:353-366`）；Runtime 对 `ConfigurationException` 只发 `error_envelope`，**不调用 ON_ERROR、不做 cancel-save**（`src/qwenpaw/runtime/runtime.py:177-189`）。

#### 3.2.6 POST_AGENT_BUILD

- **做什么**：`AgentContextVarsSetupHook` 把 `agent.toolkit` / `agent.state` 写入 ContextVar，供 `run_tool_batch` 等工具内部嵌套调用解析当前 toolkit/state。
- **为什么不能提前**：`ctx.agent` 不存在；这是该 hook 放在 POST_AGENT_BUILD 的唯一原因。
- **注意**：Runtime 忽略该阶段的 `HookResult`，所以在这里返回 SHORT_CIRCUIT/SKIP_AGENT 不会生效。

#### 3.2.7 PRE_EXECUTE

- **做什么**：执行前的输入侧处理。
  - `MediaProcessHook`：下载/归一化上传的文件与媒体块，改写为本地 `file://` 引用（`src/qwenpaw/hooks/request_setup/media_hook.py`）。
  - `BootstrapHook`：若 workspace 有 `BOOTSTRAP.md` 且未完成，把指导 prepend 到首条 user 消息（`src/qwenpaw/hooks/bootstrap/bootstrap_hook.py`）。
  - `SkillEnvHook`：压入 Skill 声明的环境变量，FINALLY 由 `SkillEnvCleanupHook` 弹出（`src/qwenpaw/hooks/skill_env/skill_env_hook.py`）。
  - `LangfuseTraceHook`：启动 trace。
- **为什么在 build 后**：这些处理需要 workspace 配置、频道语言、Skill 解析结果；而它们只改输入，不依赖 Agent 实例。
- **失败**：单 hook 可自行吞错；未吞的异常走运行时异常路径；SHORT_CIRCUIT 会跳过执行，但仍进入 POST_RESPONSE/finalize。

#### 3.2.8 固定步骤：执行

- Runtime 先 `emit_response_created()`（`created` + `in_progress` 两条 response 事件），再 `AgentExecutor.run(ctx.input_msgs)`。
- `AgentExecutor` 驱动 `agent.reply_stream()`，用 `_iter_with_heartbeat` 在空闲期发 `heartbeat`；每个 AgentScope 事件交给 `Envelope.translate_event`（`src/qwenpaw/runtime/executor.py:37-60`）。
- `REPLY_END` 时回填 `finished_at`（`src/qwenpaw/runtime/executor.py:62-113`）。

#### 3.2.9 POST_RESPONSE

- **做什么**：执行完成后的持久化与收尾写回。
  - `MissionStateSaveHook` priority 30：把 Mission 状态写入 `ctx.mode_state`；
  - `CronMemoryRestoreHook` priority 80：恢复 Cron 记忆隔离；
  - `SessionSaveHook` priority 90：`agent.state_dict()` + `ctx.mode_state` → `SafeJSONSession.save_session_state`。
- **为什么在 finalize 前**：先落盘再发最终 `response.completed`，客户端看到完成时状态已经持久化；即使客户端在 finalize 阶段断开，也不会丢这一轮。
- **为什么 Mission 在 SessionSave 前**：SessionSave 会把 `ctx.mode_state` 一并写入；Mission 必须先刷新它，否则保存的是旧状态。
- **失败**：SessionSave 吞掉异常；其他 hook 抛异常会走 ON_ERROR，finalize 不执行。

#### 3.2.10 ON_ERROR / FINALLY

- **ON_ERROR**：只在异常/取消路径执行。`ErrorNormalizeHook` 把 Provider 异常转成用户可读文案并写 `ctx.extras["_error_text/_error_code"]`；`CancelCleanupHook` 取消该 root session 的待审批。`ConfigurationException` 不走 ON_ERROR。
- **FINALLY**：无论正常、短路、取消、错误都执行。Runtime 先 `agent.close()`（Governor stop、history retention purge、history store close、tool 文件清理），再跑 FINALLY hooks，保证审计日志/策略在插件清理前已经 flush（`src/qwenpaw/runtime/runtime.py:214-228`）。
- **顺序原因**：`agent.close()` 必须在 FINALLY hooks 前，因为 Governor 的审计 flush 与 history 连接释放需要在插件观察上下文之前完成。

### 3.3 异常与终结矩阵

| 路径 | ON_ERROR | cancel/save | 最终 envelope | FINALLY |
|---|---|---|---|---|
| 正常完成 | 否 | 否（POST_RESPONSE 已保存） | `finalize` → completed | 是 |
| PRE_DISPATCH SHORT_CIRCUIT | 否 | 否 | `from_msg` payload 后立即 return | 是 |
| 其他阶段 SHORT_CIRCUIT | 否 | 否 | 继续 POST_RESPONSE → `finalize` | 是 |
| SKIP_AGENT | 否 | 否 | `finalize`（可能为空响应） | 是 |
| `GeneratorExit`（消费者关闭流） | 否 | 是（`_try_save_on_cancel`） | 不再 yield | 是 |
| `CancelledError` / `KeyboardInterrupt` | 是（可能因再次 cancel 被跳过） | 是 | `cancel_envelope` → cancelled | 是 |
| `ConfigurationException` | **否** | **否** | `error_envelope` → failed | 是 |
| 其他 `BaseException` / hook 异常 | 是 | 是 | `error_envelope` → failed | 是 |
| FINALLY hook 抛异常 | — | — | 异常向上传播，可能掩盖原异常 | 已进入 |

### 3.4 为什么这样划分

1. **命令层 vs Agent 层**：斜杠命令必须在 Agent 构建前处理，否则每个 `/clear` 都要初始化模型/工具；因此 PRE_DISPATCH 放在最前，并承担命令 handler 需要的 ContextVar。
2. **状态加载 vs 状态保存**：SessionLoad 必须在 build 前（builder 要注入 `session_state`）；SessionSave 必须在 execute 后（`state_dict()` 需要完整 AgentState），且在 finalize 前（保证“完成事件”之前已落盘）。
3. **Agent 无关 vs Agent 相关 ContextVar**：session/project/approval 在 PRE_DISPATCH 设置；toolkit/state 只能在 POST_AGENT_BUILD 设置。这不是风格问题，而是 `ctx.agent` 生命周期决定的硬约束。
4. **输入处理 vs 执行**：Media/Bootstrap/SkillEnv 只改 `input_msgs`/环境，放在 PRE_EXECUTE，位于 build 后、模型调用前，既能使用 Agent 配置，又能在真正花钱之前短路。
5. **错误归一 vs 资源清理**：ON_ERROR 处理“如何告诉用户/如何取消审批”；FINALLY 处理“无论如何都要释放资源”。两者混在一起会导致正常路径也跑错误逻辑，或异常路径漏清理。

## 4. Scroll 上下文压缩策略

### 4.1 `history.db` 真实 schema【事实 + 实际读取验证】

`HistoryStore._init_schema` 创建表与索引（`src/qwenpaw/agents/context/scroll/history.py:638-702`）：

```sql
CREATE TABLE IF NOT EXISTS conversation_history (
    seq          INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id   TEXT NOT NULL,
    agent_id     TEXT,
    kind         TEXT NOT NULL,
    role         TEXT,
    name         TEXT,
    content      TEXT,
    tool_call_id TEXT,
    tool_input   TEXT,
    tool_state   TEXT,
    headline     TEXT,
    blocks       TEXT,
    metadata     TEXT,
    created_at   TEXT,
    dedup_key    TEXT
);

CREATE INDEX ch_session   ON conversation_history(session_id);
CREATE INDEX ch_agent     ON conversation_history(agent_id);
CREATE INDEX ch_kind      ON conversation_history(kind);
CREATE INDEX ch_created_at ON conversation_history(created_at);
CREATE UNIQUE INDEX ux_dedup ON conversation_history(session_id, dedup_key);

CREATE VIRTUAL TABLE conversation_history_fts
USING fts5(content, content='conversation_history',
           content_rowid='seq', tokenize='porter unicode61');
```

字段含义：

| 字段 | 含义 |
|---|---|
| `seq` | 全局自增行号（**跨 session 全局递增**，不是每会话独立） |
| `session_id` | 运行时会话键；Console 新会话通常是 `Date.now()-random`，Cron 是 `cron:<job>`，IM 是 `channel:user` |
| `agent_id` | 哪个 Agent 写入 |
| `kind` | `model_turn`（assistant 的非结果块）/ `context_msg`（user 等非 assistant 消息）/ `tool_result`（每个 ToolResultBlock 一行） |
| `role` | 源消息角色（user/assistant/system）；AS 2.0 中 `tool_result` 行通常是 `assistant` |
| `name` | 工具名（tool_call/tool_result） |
| `content` | 扁平化文本，供 FTS 与快速预览 |
| `tool_call_id` | 关联 tool_call 与 tool_result |
| `tool_input` | 工具参数 JSON |
| `tool_state` | 工具结果状态（如 `success` / `error` / `interrupted`） |
| `headline` | 该轮顶部 `⟦ … ⟧` 索引行（若有） |
| `blocks` | 精确块 JSON，用于重建 wire-format Msg |
| `metadata` | 协议元数据子集（消息 tag、tool-call extras） |
| `created_at` | 源消息时间；缺失时写库时间 |
| `dedup_key` | 幂等键：普通消息用 `msg.id`，工具结果用 `tool_call_id`（无 id 时 `{msg.id}#anonN`） |

**本机实际读取**（只读 URI，未写入）：`user_version=1`、`journal_mode=wal`、18 行、3 个 session；`context_msg=7`、`model_turn=6`、`tool_result=5`。schema 与代码完全一致，且存在 `history.db-wal` / `history.db-shm` 伴生文件。

### 4.2 一轮对话如何落库：seq / turn / message 粒度【事实】

- **没有 `turn_id` 列**。数据库不是“一轮一行”，而是“一个 Msg 一行或两行”：
  - 一条 user Msg → 1 行 `context_msg`；
  - 一条 assistant Msg → 1 行 `model_turn`（包含 text/thinking/tool_call 块）+ 每个 `tool_result` 块 1 行 `tool_result`。
- 因此“轮次”是运行时概念：`_active_turn_tail` 以最近一条真实 user 消息为锚，把它之后的所有 assistant/tool Msg 视为活动轮；压缩时活动轮整体保留（`src/qwenpaw/agents/context/scroll/manager.py:1918-1928`）。
- 实际样本印证：某会话 session JSON 的 `agent.state.context` 有 4 条 Msg，而 `history.db` 同一 `session_id` 有 5 行——多出的一行就是 assistant Msg 内的一个 `tool_result`。
- `seq` 是全局水位，压缩时用 `seq_lo..seq_hi` 表示被逐出的范围，`recall_history(op="expand")` 按该范围取回原文。

### 4.3 写穿时机与去重【事实】

- 入口：`QwenPawAgent._save_to_context` 在基础追加后调用 `self._context_manager.on_save(self, block_list)`（`src/qwenpaw/agents/react_agent.py:358-380`）。
- Agent 使用 `_defer_context_save` 把写盘推迟到流边界：`_reply` 在每次向外 yield 事件后 `_flush_context_save`，流关闭时也 flush（`src/qwenpaw/agents/react_agent.py:1329-1366`）。因此写穿是“事件边界批量”，不是每条 delta 同步写 SQLite。
- `_persist_new` 的规则（`src/qwenpaw/agents/context/scroll/manager.py:1801-1898`）：
  - 遍历 `agent.state.context` 的全部 live Msg；
  - `model_turn` / `context_msg` 首次用 `dedup_key=msg.id` 追加；assistant Msg 原地增长时（新增 tool_call 块或 headline）用 `update_entry` 刷新同一个 `seq`；
  - `tool_result` 用 `dedup_key=tool_call_id` 追加；没有 id 时用 `{msg.id}#anonN`；
  - `_persisted_ids` / `_persisted_tcids` 记录已写集合，避免重复；
  - `_seq_by_id` 记录 `msg.id -> (first_seq,last_seq)`，供逐出按范围恢复。
- **幂等**：`INSERT ... ON CONFLICT(session_id, dedup_key) DO NOTHING`；冲突时返回已有 `seq`（`src/qwenpaw/agents/context/scroll/history.py:773-818`）。所以 resume 重新持久化恢复窗口不会产生重复行。
- **checkpoint**：`ScrollContextManager.to_dict()` 把已持久化 id、seq 映射、leaf、index、continuation summary 写入 session JSON 的 `agent.scroll`；`load_state` 恢复后，`_persist_new` 不会把恢复窗口再写一遍（`src/qwenpaw/agents/context/scroll/manager.py:2181-2257`）。
- **启动导入**：`scroll/sync.py` 扫描 `sessions/` 里的旧 session JSON，用与 live 路径相同的 `msg_to_entries`/`dedup_key` 导入 `history.db`；非破坏性、幂等，只写 DB 与 `.synced.json` 清单（`src/qwenpaw/agents/context/scroll/sync.py:1-27`）。

### 4.4 触发条件：0.8 / 0.1 / context_size 如何参与

- `agent.model.context_size` 是模型上下文窗口。
- `trigger = cfg.trigger_ratio * context_size`，默认 `0.8 * context_size`。
- `should_compress(tokens, trigger)` 使用 **严格大于**：`tokens > trigger` 才压缩；正好等于阈值保持 live（`src/qwenpaw/agents/context/scroll/manager.py:166-174`）。
- 输出预留：`output_reserve = min(4096, max(1, int(context_size * 0.05)))`；`effective_hard_limit = context_size - output_reserve`（`src/qwenpaw/agents/context/scroll/manager.py:480-485`）。
- 尾部保留：`requested_reserve = cfg.reserve_ratio * context_size`（默认 0.1），再取：
  `minimum_recent = min(10_000, context_size * 0.1)`；
  `reserve = min(40_000, max(requested_reserve, minimum_recent))`（`src/qwenpaw/agents/context/scroll/manager.py:576-582`）。
  即：小模型至少留约 10% 且不超过 10k，大模型最多留 40k；不是简单的“固定 10%”。
- 调用时机：AgentScope 在每个 reasoning 步骤前调用 `compress_context()`（QP 环境 `agentscope/agent/_agent.py:1184-1185`）；QwenPaw 覆写后先清洗 tool message，再分派给 Scroll 或 native（`src/qwenpaw/agents/react_agent.py:290-356`）。

**手动 `/compact`**（`src/qwenpaw/agents/command_handler.py:342-460`）：

- 克隆当前 `ContextConfig`，只把 `trigger_ratio` 改成 `1e-6`，`reserve_ratio` 保持原值；
- 因此即使未到 0.8 也会立即尝试压缩，但若上下文本来就小于 `reserve`，没有可逐出内容，回复会显示“nothing to compact”；
- 支持可选指令（`/compact <hint>`），作为 `HintBlock` 传给摘要更新；
- 压缩后回复会报告 `evicted/pre_folded/live_folded/active_folded` 数量、EvictionIndex 摘要与 Continuation Summary。

### 4.5 压缩的完整步骤【事实】

`ScrollContextManager.compress`（`src/qwenpaw/agents/context/scroll/manager.py:435-750`）：

1. **持久化优先**：先把当前 live window 全量写穿。若写失败（SQLite/OSError），记录 degraded durability，**不逐出**；如果此时 token 已超过 `effective_hard_limit`，抛 `ContextWindowUnfitError`，否则直接返回（`manager.py:509-528`）。
2. **计数与触发检查**：用 AgentScope 的 `prepare_model_input` + `_count_model_input_tokens` 得到 `tokens`；`tokens <= trigger` 直接返回。
3. **自动预折叠（仅自动压缩）**：把已完成轮次的工具结果批量替换为恢复指针；活动轮与最近 5 个结果保持原文；纯文本 ≤200 字符不值得折叠；内联媒体需要已持久化且已被成功请求读取。若折叠后已降到 trigger 以下，**不逐出**，直接返回（`manager.py:543-574`）。
4. **配对安全切分**：计算 `reserve`，调用 AgentScope `split_for_compression` 得到 `to_compress / to_reserve`；修复边界 Msg 的复制碎片，确保 tail 是完整 live Msg；把活动轮整体追加到 tail；`_repair_dangling_user_boundary` 修复边界；`_remove_unpaired_tool_messages` 移除孤立 tool_result（`manager.py:576-628`）。
5. **可选 dialog 归档**：若 offloader 启用，把 middle 追加到 `dialog/<date>.jsonl`；失败不影响压缩（`manager.py:630-636`）。
6. **更新 Continuation Summary**：用有界输入调用模型生成摘要，60s 超时；失败保留上一份有效摘要并标记 `summary_update_failed`；摘要只是状态缓存，不替代原文（`manager.py:638-646`、`1340-1362`）。
7. **索引逐出**：`_index_evicted(middle)` 生成一个新的 Tier 0 block，`_rebuild_context(agent, tail)` 把上下文重建为 `[索引占位消息] + tail`；随后裁剪 bookkeeping（`manager.py:648-653`、`2026-2066`、`2141-2166`）。
8. **压力下继续折叠**（按顺序）：
   - `_fold_tool_results_under_pressure`：折叠已完成轮次的可恢复工具结果，直到达到 `pressure_threshold = max(trigger, reserve)`；
   - `_batch_fold_seen_active_thinking`：省略已被成功请求读取过的活动轮 ThinkingBlock（**请求时过滤**，live Msg 与 DB 原文不变）；
   - `_batch_fold_seen_active_results`：折叠已被成功请求读取过的活动轮工具结果，当前请求/未读结果/最近 5 个结果保持原文。
9. **硬上限检查**：若最终 `tokens > effective_hard_limit`，抛 `ContextWindowUnfitError(tokens, hard_limit)`；若仍高于 `pressure_threshold`，只记一次警告，不抛错（`manager.py:732-750`）。

### 4.6 EvictionIndex（Tier 0 块）结构【事实】

- 索引是“栈式分层”的：`Tier 0` 在最底层、保存最新逐出块，每个 block 列出完整 leaf；`Tier k` 保存被压缩到端点的高级历史（`src/qwenpaw/agents/context/scroll/eviction_index.py:1-23`）。
- 每个 `Block` 有 `seq_lo/seq_hi`（覆盖整段被逐出的 seq）和 `lines`；`Line` 有 `seq_lo/seq_hi/head/tail`。单个 turn 的 `lo==hi`；被折叠的子 block 用整个 span 表示。
- `add_eviction(leaves, seq_lo, seq_hi)` 每次压缩追加一个 Tier 0 block；`leaves` 是带 `headline` 的 model turn；没有 headline 时生成一行 `(no milestone)`，但仍可用 seq 范围召回（`eviction_index.py:158-186`）。
- `_TIER_CAP = 10`：某层达到 10 个 block 时，保留最新 1 个，把最旧 9 个折叠成 1 个 block 上移一层，级联（`eviction_index.py:188-208`）。因此最近历史细节在 Tier 0，旧历史被压缩成端点。
- 序列化到 session JSON 的 `agent.scroll.index`：
  `{session_id, agent_id, tiers: [[{seq_lo, seq_hi, lines: [[lo,hi,head,tail]]}]]}`（`eviction_index.py:212-255`）。
- 渲染：`_rebuild_context` 生成一个 `UserMsg(name="memory", metadata={tag: SCROLL_MEMORY_MESSAGE_TAG})` 占位消息，内容包含索引、Continuation Summary、`ARCHIVED INDEX` 边界与 `CURRENT LIVE TURN` 提示；`agent.state.context = [placeholder] + tail`（`manager.py:2026-2066`）。
- 索引细节预算：`max(512, min(16_000, context_size * 0.05))` 字符；超出时先缩短 headline，再把 block 折叠成端点行，最后整个目录变成一个可召回的全局 seq span（`eviction_index.py:259-282`）。

### 4.7 工具结果折叠、`tool_results/` offload 与 recall_history

- **折叠指针**：`_replace_tool_result_with_pointer` 把 block 的 output 替换为一段文本：
  `[scroll folded] old tool result content cleared; recover with recall_history(op="recall_tool", tool_call_id='...')`（`manager.py:1582-1588`、`185-200`）。
- **原始结果在哪**：
  - `history.db` 的 `tool_result` 行保存 `content` 扁平文本 + `blocks` 精确块 + `metadata`；
  - 若输出超过裁剪阈值，`ToolResultPruningMiddleware` 会先把完整文本保存到 `<workspace>/tool_results/<uuid>.txt`，再把预览 + 截断提示写回 block；`metadata` 里带 `file_path`/`file_size_bytes`/`total_lines` 等（`src/qwenpaw/agents/middlewares.py:721-806`、`src/qwenpaw/agents/tools/utils.py:134-285`、`src/qwenpaw/agents/offloader.py:105-139`）。
- **`recall_history` 的 op**（`src/qwenpaw/agents/context/scroll/recall_tool.py:271-336`）：
  - `expand(lo,hi)`：按 seq 范围取回逐出轮次，显式分页，返回 cursor；
  - `search(query,k,kind,all_agents,session_id,agent_id,created_on/from/to)`：对 `conversation_history_fts` 做全文检索，返回命中行及其“user-bounded 完整轮”；
  - `recall_tool(tool_call_id)`：取回该工具调用及结果；若原输出被截断，会报告保存的完整输出文件路径；
  - `days_between(start,end)`：日期差，不参与分页。
- **`recall_history_python`**：沙箱内 REPL，可直接 `ms.sql_query` 在 seq 上做精确查询；只有在 Governor 可用且沙箱可用，或显式允许 unsandboxed 时才注册（`src/qwenpaw/runtime/builder.py:1112-1160`、`src/qwenpaw/agents/context/__init__.py:46-55`）。
- **保留期**：`scroll_config.history_retention_days` 默认 30 天（`src/qwenpaw/config/config.py:1259-1268`），在启动同步与每次 `QwenPawAgent.close()` 时清理旧行（`src/qwenpaw/agents/react_agent.py:496-520`）。`tool_results` 文件的保留期由 `tool_result_pruning_config.offload_retention_days` 默认 30 天控制（`src/qwenpaw/config/config.py:1179-1189`）。

### 4.8 与 `native`（AgentScope 摘要压缩）的差异

| 维度 | Scroll | native |
|---|---|---|
| 默认策略 | `LightContextConfig.strategy` 默认 `"scroll"` | 需显式设 `"native"` |
| 状态载体 | `history.db` + `agent.scroll`（索引/映射/摘要） | `AgentState.summary` |
| 原始历史 | 逐出后仍保留在 DB，可按 seq 召回 | 旧消息被摘要替换，原文不在上下文中 |
| 上下文重建 | `[索引占位消息] + 最近尾部 + 活动轮` | `[system, 上一份 summary, 最近尾部]` |
| 压缩成本 | 可能一次摘要模型调用（60s 超时，失败保留旧摘要） | 一次结构化摘要模型调用 |
| 工具结果 | 可折叠为指针并召回；完整输出可 offload | 随摘要一起被压缩，无逐条召回 |
| Provider 超限恢复 | `recover_from_context_overflow` 强制一次压缩并重建输入 | `_context_manager=None` 时不做恢复，直接抛给上层 |
| 召回工具 | `recall_history` / `recall_history_python` | 无 |
| Session JSON | `agent.scroll` 保存映射与索引 | `agent.state.summary` |

`native` 的摘要实现位于 QP 环境 `agentscope/agent/_agent.py:327-462`：按 `trigger_ratio` 判断，按 `reserve_ratio` 切分，把待压缩消息 + 系统提示 + 上一份 summary 交给模型生成结构化摘要。

### 4.9 边界情况

- **持久化失败不驱逐**：`compress` 第一步失败时，若未超硬上限直接返回；否则抛 `ContextWindowUnfitError`，避免把未落盘的中段从上下文删掉（`manager.py:509-528`）。
- **超硬上限**：最终 token 仍大于 `effective_hard_limit` 时抛 `ContextWindowUnfitError`，调用方/模型层可据此报错；不会静默截断。
- **取消路径补齐 tool_call**：`Runtime._inject_partial_response` 注入部分文本/思考，并为每个没有结果的 `ToolCallBlock` 追加 `ToolResultBlock(state=INTERRUPTED)`（`src/qwenpaw/runtime/runtime.py:360-524`）。
- **孤立 tool_result 清洗**：每次 `compress_context` 前，`_sanitize_tool_messages` 删除没有匹配 tool_call 的 tool_result，避免 Provider 400（`src/qwenpaw/agents/react_agent.py:303-320`）。
- **切分边界碎片**：AgentScope 按 block 粒度切分时可能在两半放入同 id 的复制 Msg；Scroll 用 `_restore_full_tail_messages` 还原 tail 完整消息，`_repair_dangling_user_boundary` 修复边界（`manager.py:596-620`）。
- **Provider 超限一次性恢复**：`call_with_overflow_recovery` 只在未输出有效内容时重试一次；已经输出过的流不会回放（`src/qwenpaw/agents/context/overflow_recovery.py:19-55`）。
- **SQLite 锁/损坏**：连接使用 `busy_timeout`、`BEGIN IMMEDIATE` + 抖动重试；打开时做完整性检查，不可读文件会被隔离并重建（`src/qwenpaw/agents/context/scroll/history.py:95-150`、`327-430`）。
- **取消/关闭时 store 已关闭**：`_persist_guarded` 检测 `history.closed` 后跳过写，避免 teardown 竞态（`manager.py:336-347`）。

## 5. 如何查看 SQLite 存储的全量历史

### 5.1 DB 文件位置

| 场景 | 路径 |
|---|---|
| 默认安装 | `%USERPROFILE%\.qwenpaw\workspaces\<agent_id>\history.db` |
| 旧版兼容 | 若 `~/.copaw` 存在，`WORKING_DIR` 可能仍是 `~/.copaw`（`src/qwenpaw/constant.py:82-95`） |
| 本仓库开发 | `E:\AI\github\QwenPaw\.qwenpaw-local\workspaces\<agent_id>\history.db`（由 `scripts/dev-up.sh` 把 `QWENPAW_WORKING_DIR` 指到 `.qwenpaw-local`） |
| 自定义 | `running.light_context_config.scroll_config.db_filename`，相对 workspace 或绝对路径；解析规则见 `src/qwenpaw/config/history_path.py:22-34` |

多 Agent 时逐个查看 `workspaces\*\history.db`；`agent_id` 来自 `config.json` 的 `agents.profiles`。

### 5.2 表与记录对应关系

- `conversation_history`：一行一个持久事件。`context_msg` ≈ 一条 user/系统消息；`model_turn` ≈ 一条 assistant 消息（可能含多个 tool_call）；`tool_result` ≈ 一个工具结果块。
- `conversation_history_fts`：FTS5 外部内容索引，`rowid = seq`；只索引 `content`，且 `recall_history`/`recall_history_python` 自身的行被排除（`src/qwenpaw/agents/context/scroll/history.py:54-65`、`812-817`）。
- `sqlite_sequence`：AUTOINCREMENT 水位；`seq` 全局递增，跨会话不重置。
- `user_version=1`：schema 版本；打开时会自动补齐缺失列（`history.py:616-632`）。

### 5.3 `sqlite3` CLI（Windows PowerShell）

先确认是否安装了 CLI：

```powershell
Get-Command sqlite3 -ErrorAction SilentlyContinue
```

定位 DB：

```powershell
# 默认安装
$db = Join-Path $env:USERPROFILE ".qwenpaw\workspaces\default\history.db"

# 本仓库开发工作区
$db = "E:\AI\github\QwenPaw\.qwenpaw-local\workspaces\default\history.db"

Test-Path $db
```

列出所有 Agent 的 DB：

```powershell
Get-ChildItem "$env:USERPROFILE\.qwenpaw\workspaces" -Directory |
  ForEach-Object { Join-Path $_.FullName "history.db" } |
  Where-Object { Test-Path $_ }
```

表/结构：

```powershell
sqlite3 $db ".tables"
sqlite3 $db ".schema conversation_history"
```

查看会话与行数：

```powershell
sqlite3 -header -column $db "SELECT session_id, COUNT(*) AS rows, MIN(seq) AS first_seq, MAX(seq) AS last_seq, MAX(created_at) AS last_at FROM conversation_history GROUP BY session_id ORDER BY last_seq DESC;"
```

查看某会话最近 30 行：

```powershell
sqlite3 -header -column $db "SELECT seq, kind, role, name, substr(replace(content, char(10), ' '), 1, 100) AS preview, created_at FROM conversation_history WHERE session_id = '<session_id>' ORDER BY seq DESC LIMIT 30;"
```

查看“最近 5 轮”的完整行（以 user 消息为轮边界）：

```powershell
sqlite3 -header -column $db "WITH recent AS (SELECT seq FROM conversation_history WHERE session_id = '<session_id>' AND kind = 'context_msg' AND role = 'user' ORDER BY seq DESC LIMIT 5) SELECT * FROM conversation_history WHERE session_id = '<session_id>' AND seq >= (SELECT MIN(seq) FROM recent) ORDER BY seq;"
```

按 seq 排序导出 CSV：

```powershell
sqlite3 -header -csv $db "SELECT * FROM conversation_history WHERE session_id = '<session_id>' ORDER BY seq;" |
  Set-Content -Encoding utf8 "$env:TEMP\qwenpaw-session.csv"
```

统计轮次与工具调用：

```powershell
sqlite3 -header -column $db "SELECT kind, COUNT(*) AS n FROM conversation_history GROUP BY kind ORDER BY n DESC;"
sqlite3 -header -column $db "SELECT name, COUNT(*) AS calls FROM conversation_history WHERE kind = 'tool_result' GROUP BY name ORDER BY calls DESC;"
```

全文检索（FTS5）：

```powershell
sqlite3 -header -column $db "SELECT rowid AS seq, substr(content, 1, 120) AS preview FROM conversation_history_fts WHERE conversation_history_fts MATCH '<keyword>' LIMIT 10;"
```

### 5.4 Python 标准库只读查询

在仓库任意目录执行（Windows PowerShell）：

```python
import os
import sqlite3
from pathlib import Path

db = Path(os.environ["USERPROFILE"]) / ".qwenpaw" / "workspaces" / "default" / "history.db"
# 开发工作区改为：
# db = Path(r"E:\AI\github\QwenPaw\.qwenpaw-local\workspaces\default\history.db")
assert db.exists(), db

uri = db.resolve().as_uri() + "?mode=ro"
con = sqlite3.connect(uri, uri=True, timeout=5)
con.row_factory = sqlite3.Row
con.execute("PRAGMA query_only=ON")
con.execute("PRAGMA busy_timeout=3000")

print("user_version:", con.execute("PRAGMA user_version").fetchone()[0])
for row in con.execute(
    "SELECT session_id, COUNT(*) AS rows, MIN(seq), MAX(seq) "
    "FROM conversation_history GROUP BY session_id ORDER BY MAX(seq) DESC"
):
    print(dict(row))

for row in con.execute(
    "SELECT seq, kind, role, name, substr(content, 1, 80) AS preview, created_at "
    "FROM conversation_history ORDER BY seq DESC LIMIT 20"
):
    print(dict(row))

con.close()
```

注意：

- `mode=ro` 是只读连接；`PRAGMA query_only=ON` 再兜底，防止误写。
- **不要**在应用运行时使用 `immutable=1`：WAL 中可能还有未 checkpoint 的最新行，`immutable` 会忽略它们。
- 若遇到 `database is locked`，增大 `timeout`/`busy_timeout`，不要用写连接强行打开。
- 需要备份时用 `sqlite3 $db ".backup 'C:\tmp\history-backup.db'"`，或停服后复制 `history.db` + `history.db-wal` + `history.db-shm` 三件套。

### 5.5 与 `chats.json` / `sessions/*.json` 的关系

| 数据 | 位置 | 内容 |
|---|---|---|
| 会话列表/元数据 | `<workspace>/chats.json` | `id`、`name`、`session_id`、`user_id`、`channel`、`source`、`meta`、`status`、`last_finished_at`、`group_id`；**不含消息正文** |
| 会话快照 | `<workspace>/sessions/<channel>/<user>_<session>.json` | `agent.state`（当前 live `AgentState.context`、`summary` 等）、`agent.scroll`（seq 映射、索引、摘要）、`mode_state` |
| 全量历史 | `<workspace>/history.db` | 所有已写穿事件（含被逐出轮次与工具结果），受 `history_retention_days` 限制 |

- **两者都有**：当前 live window 的 Msg 同时存在于 session JSON 和 `history.db`，通过 `msg.id`/`dedup_key` 关联。
- **只在 SQLite**：被 Scroll 逐出上下文的轮次、完整工具结果行、跨会话 FTS 索引；session JSON 只保留 live tail 与索引映射。
- **只在 chats.json**：会话名称、分组、置顶、归档、`last_finished_at` 等 UI 元数据。
- **只在 `tool_results/`**：超过裁剪阈值的完整工具输出文件；DB 行只保留预览与 `file_path` 指针。
- **压缩后的原文**：仍在 `history.db`，可 `recall_history(op="expand")` 取回；但超过 `history_retention_days`（默认 30 天）会在启动同步或 `agent.close()` 时被清理，且 `tool_results` 文件也按 `offload_retention_days` 清理。

### 5.6 常见坑

1. **`~` 不会在 `sqlite3` CLI 内展开**：PowerShell 字符串里的 `~` 是字面量；用 `$env:USERPROFILE` 或绝对路径。
2. **多 Agent 多目录**：不要只查 `workspaces\default`；遍历 `workspaces\*`，或从 `config.json` 的 `agents.profiles` 取路径。
3. **WAL 伴生文件**：应用运行时 `history.db-wal` 可能包含最新行；只复制 `.db` 会丢数据。停服后 WAL 通常 checkpoint 为 0，但仍建议三件套一起备份。
4. **`seq` 是全局的**：不能假设每个会话从 1 开始；按 `session_id + seq` 组合定位。
5. **`tool_result` 的 `role` 不是 `tool`**：AS 2.0 中它在 assistant Msg 内，`role='assistant'`；请用 `kind='tool_result'` 过滤。
6. **压缩后不是“没了”**：DB 里仍有原文；看到 session JSON 只有 4 条 Msg 而 DB 有 5+ 行是正常的。
7. **FTS 可能不可用**：极简 SQLite 构建可能没有 FTS5，`conversation_history_fts` 不存在；此时 `recall_history` 退化为 LIKE 扫描（`history.py:704-745`）。
8. **不要直接改库**：应用运行时会持有 WAL 连接；直接写入可能触发锁或破坏 checkpoint。只读查询为主。
9. **`tool_results/` 可能不存在**：只有出现过超阈值工具输出才会创建；空目录不是异常。

### 5.7 本机实际核验记录

- 对象：`.qwenpaw-local/workspaces/default/history.db`，只读 URI。
- 结果：`user_version=1`、`journal_mode=wal`、18 行、3 个 session；`context_msg=7`、`model_turn=6`、`tool_result=5`；存在 `history.db-wal` / `history.db-shm`。
- schema 与 `HistoryStore._init_schema` 完全一致；未在本文复制任何聊天内容。
- 交叉验证：同一会话的 session JSON 有 4 条 live `Msg`，DB 同一 `session_id` 有 5 行，差值来自 assistant Msg 内的一个 `tool_result`——与 §4.2 的“一个 Msg 可拆成多行”一致。

## 6. 附录：重构影响核心结论

### 6.1 文档口径：三套设计规范并存【事实 + 推断】

| 文档 | 主张 | 与代码现状的关系 |
|---|---|---|
| `design.md:20-38` | QwenPaw Design Language：品牌橙 `#FF7F16`，`--app-*` 令牌，`html.dark-mode` | 代码仍有 `--app-*` 桥接，但默认 accent 已改为紫色 |
| `design-refactor.md:1-70` | “v2 唯一视觉基准”：品牌紫 `#624AFF`，AntD 5 + Tailwind v4 | 与 CPD 实际令牌不完全一致；已被 CPD 设计资产取代 |
| `docs/design/refactor2/HANDOVER.md:12-50` + `docs/design/CPD Design/` | 以 **TraeWork 设计系统为骨架**，主题色来自 QwenPaw PDF；品牌 `#4B3FE3`，运行态 `#624AFF` | **当前实际执行口径**：`console/src/styles/tokens.css:88-96` 的 `--app-accent` 为 `#4b3fe3` |

**【推断】** 根目录两份文档是早期设计稿，当前重构已转向 `docs/design/* + console/src/cpd/design`；继续把它们当“唯一基准”会误导后续开发。

### 6.2 重构模块与影响

| 模块 | 改动点 | 影响的既有功能 | 主要风险 |
|---|---|---|---|
| 设计资产/主题令牌 | `console/src/cpd/design/`；`styles/tokens.css` 默认 accent；`App.tsx` AntD 兜底 | 全站视觉、AntD、聊天 SDK 内部样式、深色模式、预设主题 | 深色规范缺失；硬编码品牌色；对比度；预设主题覆盖 |
| ChatSidebar | `cpd/components/ChatSidebar/*`；MainLayout 挂载；后端 `ChatSummary` 只读字段 | 会话列表、置顶/归档、搜索、项目分组、智能体切换、导航、折叠/拖宽 | 用户分组入口移除（D11）；虚拟列表行高；DnD 只能手测；终态字段新链路 |
| TopBar | `cpd/components/TopBar/*` + `SessionSearch`；MainLayout 顶部替换 | 全站布局高度、设置页操作禁用、侧栏折叠联动、会话搜索、窗口三键占位 | 桌面壳未接线；折叠事件双写；搜索依赖 session store；高度差影响锚点 |
| SettingsSidebar | `cpd/pages/SettingsCenter/SettingsSidebar/*`；SettingsCenter 内联 aside 替换 | 设置导航、移动端导航、扩展设置分组、智能体选择器 | 桌面搜索回退；DOM/a11y 测试契约；扩展分组依赖运行时插件注册 |
| WorkingDirectoryPicker（未提交） | `cpd/components/WorkingDirectoryPicker/*`；Chat composer 槽位；`projectDirectoryApi` 与后端 `activate` 参数 | 新会话目录绑定、侧栏目录分组、Files 工作区、Coding Mode 默认目录轮换 | 锁定判据依赖 `backendChatId`；重名目录静默复用；大目录导入；M3 未完成 |
| 本地开发环境 | `DEFAULT_API_PORT`、console 默认端口、Vite 5888、Tauri devUrl、`dev-up` 脚本 | 本地开发、CLI 默认端口、桌面调试 | 若整体提交会改变所有用户默认端口；commit 计划明确这批仅本地用 |

### 6.3 对聊天链路的影响对照

| 链路环节 | 是否受影响 | 说明 |
|---|---|---|
| 对话发起（HTTP/CLI/IM） | **否** | `POST /console/chat`、请求体、`X-Agent-Id`、TaskTracker 均未改 |
| 会话创建/标题 | **否** | `ChatManager`、`title_generator` 未改 |
| 对话存储 | **否（读侧新增字段）** | `chats.json`/session JSON 写入未改；`ChatSummary` 新增只读计算字段 |
| 执行模式选择 | **否** | `Runtime`、`modes`、`loop` 未改 |
| 反思/门控 | **否** | `loop/gates`、`react_agent` 未改 |
| 上下文压缩 | **否** | `agents/context/*`、`light_context_config` 未改 |
| 工具注册/调用/审批/沙箱 | **否** | `tool_registry`、`governance`、`tool_calls` 未改 |
| SSE 协议/前端渲染 | **否（样式层有影响）** | Envelope、ConsoleChannel 未改；主题/CSS 可能改变视觉 |
| 取消/恢复 | **否** | stop API、Runtime cancel-save、TaskTracker replay 未改 |
| 输入区工作目录 | **是** | 挂载组件从 `SessionProjectDirectory` 换成 `WorkingDirectoryPicker` |
| 全局布局/导航 | **是** | Sidebar/TopBar/SettingsSidebar 替换旧组件与 MainLayout 结构 |

**结论**：本次重构是 **console 表现层重构**，聊天功能逻辑本身未被改造；风险集中在 UI 交互、导航、主题、工作目录绑定。

### 6.4 隔离建议

1. **保持 cpd 隔离区 + 单点接线**：新组件放 `console/src/cpd/`，存量只改 `MainLayout`/`ChatPage` 挂载行；旧组件源码保留，回切只需恢复接线。
2. **不引入全站开关框架**：没有 feature flag 体系时，为一个 UI 重构新增配置层属于过度设计；若需灰度，用编译期常量或 `localStorage` 单点开关包住挂载即可。
3. **工作目录适配层**：组件只写 pending；后端只加 `activate` 可选参数且默认 `true`；持久化复用首条消息注入链路，不新增 `PUT/DELETE` 调用。
4. **主题令牌单一出口**：颜色只从 `tokens.css` / CPD token 取；深色集中在 `html.dark-mode`；组件内禁止 hex；升级 `@agentscope-ai/chat` 前后跑 `ChatPage` / `sdkHostIntegration` / `ChatPage.coverage`。
5. **后端只做只读扩展**：会话列表新增字段保持 optional、按请求计算，不写 `chats.json`；不修改 `Runtime`/`Envelope`/`ToolCoordinator`。
6. **回归门禁**：console 侧 `eslint src/cpd` + `tsc -b --noEmit` + `prettier(cpd)` + 全量 `vitest`；后端相关 pytest；手工验证 DnD、拖宽、折叠、主题切换、锁定态、大目录导入。

## 7. 关键文件索引

| 主题 | 文件 |
|---|---|
| 启动/路由 | `src/qwenpaw/app/_app.py`、`src/qwenpaw/app/routers/__init__.py`、`src/qwenpaw/cli/app_cmd.py` |
| 多 Agent/Workspace | `src/qwenpaw/app/multi_agent_manager.py`、`src/qwenpaw/app/workspace/workspace.py`、`src/qwenpaw/app/workspace/service_factories.py` |
| 运行时 | `src/qwenpaw/runtime/runtime.py`、`builder.py`、`executor.py`、`envelope.py`、`hooks.py`、`phases.py` |
| 聊天入口/SSE | `src/qwenpaw/app/routers/console.py`、`src/qwenpaw/app/channels/console/channel.py`、`src/qwenpaw/app/channels/base.py`、`src/qwenpaw/app/task_tracker.py` |
| 会话存储 | `src/qwenpaw/app/chats/models.py`、`manager.py`、`session.py`、`api.py`、`src/qwenpaw/hooks/session/session_hook.py` |
| 模式/门控 | `src/qwenpaw/modes/`、`src/qwenpaw/loop/gates/`、`src/qwenpaw/loop/catalog.py` |
| 上下文压缩 | `src/qwenpaw/agents/context/`、`src/qwenpaw/agents/context/scroll/`、`src/qwenpaw/config/config.py` |
| 工具/治理/沙箱 | `src/qwenpaw/runtime/tool_registry.py`、`src/qwenpaw/governance/tool_adapter.py`、`src/qwenpaw/tool_calls/`、`src/qwenpaw/sandbox/config.py` |
| 插件 | `src/qwenpaw/plugins/loader.py`、`architecture.py`、`api.py` |
| 前端聊天 | `console/src/pages/Chat/index.tsx`、`sessionApi/index.ts`、`messageDisplay.ts`、`replayFastForward.ts` |
| 前端壳/路由 | `console/src/App.tsx`、`console/src/layouts/MainLayout/index.tsx`、`console/src/styles/tokens.css` |
