# QwenPaw 版本差异报告：v2.2.2.post1 → v2.3.0

> 采集范围：`origin`（agentscope-ai/QwenPaw），160 个提交，2905 个变更文件，+364935 / -117946
> 时间跨度：2026-10-16 ~ 2026-11-11
> 数据来源：`tools/version_diff/collect.py` 采集的结构化中间数据（`data/v2.2.2.post1__v2.3.0/`）
> 官方发布说明：`website/public/release-notes/v2.3.0.zh.md`

## 0. 一句话结论

这是一个**架构级版本**：频道从内置代码改为独立进程插件（92 个文件迁出）、批量能力插件化为可插拔运行时（OpenUI / OpenViking）；聊天页面本身没有独立的性能优化提交，改动集中在**草稿作用域修正、主题变量化、模型选择与审批接入决策模型**；真正带性能性质的后端改动只有 `#8482`（历史数据库连接复用）。

## 1. 版本概况

| 分类 | 提交数 |
|---|---|
| 修复 | 105 |
| 新特性 | 34 |
| 杂务 / 测试 | 14 |
| 重构 | 3 |
| 文档 | 2 |
| 性能优化 | 1 |

文件类型分布：生产代码为主，另有 628 个插件应用文件、大量单测与 1 个新增 lockfile（OpenUI 前端）。

## 2. 聊天页面（`console/src/pages/Chat/`）改了什么

该目录 73 个文件变更（生产代码 41 个），+8558 / -809。逐项对照：

### 2.1 草稿：从"全局一份"改为"按会话隔离"

- 相关提交：`ffce7b1d8` fix(console): scope chat input drafts to the conversation (#8362)
- 代码改动点：
  - `Chat/chatInputDraft.ts`（+280 / -13）：草稿持久化的键构造与 `useChatInputDraft` 收敛到该模块，草稿以会话为键存储。
  - `Chat/index.tsx`（74 个变更块，+350 / -306）：移除文件内联的 `parseDraft` / `serializeDraft` / `DraftState`，改从 `chatInputDraft.ts` 引入。
- 配套：`#8373` 桌面端多窗口共用后台服务时"服务重连保留未发送草稿"，依赖同一套草稿键设计。

### 2.2 主题：去掉组件内运行时判断，改 CSS 变量

- 代码改动点：
  - `Chat/components/BackgroundTaskPanel.tsx`、`Chat/components/MessageQueuePanel.tsx`
  - 移除 `useTheme()` 与 `isDark ? "rgba(...)" : "rgba(...)"` 三元分支，改为 `var(--app-border-subtle)` 等语义变量。
- 规模：Chat 目录内删除 5 处 `useTheme` 相关行，新增 76 行 CSS 变量引用。
- 性质：这是**可维护性/一致性改进**，不是性能优化。收益是主题切换不再依赖每个组件各自的条件计算；副作用是这些组件不再订阅 ThemeContext。

### 2.3 模型选择器：区分 chat / decision 模型

- 相关提交：`697aeb669` (#8205)、`40fe4ccfc` (#8240)
- 代码改动点：
  - `Chat/ModelSelector/modelSelectorModels.ts`：新增 `modelSlotLabel`，`buildEligibleProviders(providers, modelType)` 增加模型类型入参。
  - `Chat/ModelSelector/AgentModelSettings.tsx`（+166 / -64）：接入 `useAutoSave` 与 `useSettingsSearchRequest`，新增 `decisionProviders` 入参。
  - `Chat/ModelSelector/index.tsx`：`ActiveModelsInfo` 拆分出 `ModelType`。

### 2.4 审批：直接在审批菜单启用决策模型

- 相关提交：`20155e263` (#8556)、`7c757a8e8` (#8283)
- 代码改动点：`Chat/components/ApprovalLevelToggle.tsx`（+54 / -14）新增 `decisionModelConfigured` 状态与 `JEV` 选项；删除了原先按会话取审批级别的 `sessionLevel` 推导逻辑。

### 2.5 插件化回复：内联 UI 插件接入对话流

- 相关提交：`0bbec3e99` feat(chat): support inline UI plugins and scoped message submission (#8239)
- 代码改动点：`Chat/index.tsx` 新增 `bindChatSubmit`（来自 `plugins/hostSdk/chatSubmit.ts`）与 `enqueuePluginSubmission`（`Chat/pluginSubmission.ts`）；新增 `Chat/ModelSelector/AdvisorModelsPill.tsx` 配合 Advisor Mode。

### 2.6 其他修复

| 提交 | 改动 |
|---|---|
| `482332bbe` #8600 | 重开应用后重置的会话保持为空 |
| `275fd26ec` #8582 | 保留新任务的项目目录 |
| `fdf7e0243` #8375 | 删除会话后丢弃过期请求 |
| `a386ae822` #8545 | 设置搜索导航与索引修复 |
| `fd2af9b51` #8272 | 提交后清空输入框 |

### 2.7 性能结论（重要）

聊天页面**没有**独立的性能优化提交。该目录下无 `perf(...)` 类型提交，改动以正确性（草稿隔离、过期请求）、可维护性（主题变量、模块拆分）和功能接入（决策模型、插件）为主。若要找本版本真实的性能改动，在 3.1。

## 3. 值得关注的三处代码级改动

### 3.1 历史数据库连接复用（唯一 perf 提交）

- 提交：`505a5c6fa` perf(history): reuse workspace-owned SQLite connections (#8482)
- 改动 11 个文件，核心在 `src/qwenpaw/agents/context/scroll/history.py`（+97）、`src/qwenpaw/agents/context/__init__.py`（+54）、`src/qwenpaw/app/workspace/workspace.py`（+51），并新增 `src/qwenpaw/app/workspace/service_factories.py`（+31）。
- 做法：连接由 workspace 持有并复用，请求路径不再每次重新打开/检查数据库。
- 影响面：所有走历史检索、上下文压缩的会话；`recall_tool.py`、`repl.py`、`manager.py` 均改为取用共享连接。这是本版本对对话响应延迟最可能有实际收益的改动。

### 3.2 频道插件化（本版本最大重构）

- 提交：`0a62d6321` feat(channels): extract channels into plugins with subprocess isolation (#8187)
- 规模：`src/qwenpaw/app/channels/` 删除 92 个文件（-32653 行）；新增 `plugins/channel/` 下 12+ 个独立插件（dingtalk、feishu、qq、slack、discord、matrix、mattermost、mqtt、onebot、azure_bot、sip、imessage…）。
- 配套新增：`src/qwenpaw/channel_protocol/`（+7553 行，插件与主进程的协议层）、`src/qwenpaw/plugins/execution/`（+7307 行，子进程运行、framing、环境与诊断）。
- 行为变化：非 Console 官方频道改为插件管理，仅在启用时启动独立进程。

### 3.3 插件依赖治理

- 提交：`decec5e6f` 系列，`src/qwenpaw/plugins/dependency_upgrade.py`（新增 +2228 行）、`loader.py`（+4942 / -809）。
- 做法：依赖检查支持可选依赖组、识别受影响运行环境、升级失败可回滚。

## 4. 其他重点特性

| 特性 | PR | 代码落点 |
|---|---|---|
| Advisor Mode（顾问 + 执行模型协作） | #7569 | `src/qwenpaw/modes/advisor/`、`console/src/stores/loopStore.ts` |
| Python Code Mode（脚本内组合工具） | #8224 | `src/qwenpaw/modes/coding/`、`src/qwenpaw/sandbox/process.py` |
| Piccolo 本地决策模型（4B/9B/27B） | #8463 #8573 | `src/qwenpaw/local_models/`（`llamacpp.py`、`model_manager.py`） |
| ReMe 0.4.2.0（图片记忆、标签检索） | #8347 | `src/qwenpaw/agents/memory/reme_tags.py`、`console/src/utils/memoryTagYaml.ts` |
| QwenPaw 社区（浏览/评论/同步） | #7903 | `console/src/pages/CommunityFeedback/`（+4958）、`console/src/api/modules/community.ts` |
| OpenUI 回复内联表单 | #8239 #8248 | `plugins/bundle/qwenpaw-openui/` |
| OpenViking 记忆插件 | #7613 | `plugins/memory/openviking/` |
| ChatGPT 订阅账号登录 | #8437 | `src/qwenpaw/providers/oauth/chatgpt.py`、`app/routers/provider_oauth.py` |

## 5. 改动热点（仅生产代码）

| 排名 | 模块目录 | 文件数 | +行 | -行 |
|---|---|---|---|---|
| 1 | `src/qwenpaw/app/channels` | 70 | 8941 | 32653 |
| 2 | `src/qwenpaw/plugins` | 74 | 33892 | 1215 |
| 3 | `src/qwenpaw/providers/data` | 19 | 10503 | 732 |
| 4 | `src/qwenpaw/channel_protocol` | 25 | 7553 | 0 |
| 5 | `src/qwenpaw/plugins/execution` | 15 | 7307 | 0 |
| 6 | `console/src/pages/Market` | 21 | 6865 | 9 |
| 7 | `plugins/apps/qwenpaw-creator/backend` | 47 | 6527 | 243 |
| 8 | `console/src/pages/Settings` | 74 | 3636 | 1539 |
| 9 | `src/qwenpaw/app/routers` | 22 | 3822 | 1287 |
| 10 | `console/src/pages/CommunityFeedback` | 12 | 4958 | 0 |

前 5 名里 4 个属于频道插件化与其协议层——这印证了"架构级版本"的判断。

## 6. 影响面与回归建议

| 改动 | 影响面 | 风险 | 回归建议 |
|---|---|---|---|
| 频道插件化 | 所有非 Console 官方频道的启动路径、配置读取、消息收发 | 高：进程边界 + 协议层全新增 | 逐个频道验证登录、收发、重连、异常退出；重点看子进程拉起失败后的降级 |
| 历史连接复用 | 历史检索、上下文压缩、多智能体并发 | 中：共享连接引入并发与生命周期问题 | 并发多会话压测；验证工作区销毁后连接是否释放 |
| 草稿按会话隔离 | 对话页输入框、断线重连 | 中：键设计变更可能丢旧草稿 | 切换会话、刷新页面、断线重连三种路径各验一次 |
| 决策模型审批 | 工具审批流、安全策略 | 中：模型不可用时需回退人工 | 构造模型超时/不可用场景，确认回退到人工审批 |
| 插件依赖升级 | 插件安装/卸载/升级 | 中：回滚路径 | 测试升级中断与回滚，确认工具仍可用 |

## 7. 复现方式

```bash
# 列可用 tag 与远程分支
python tools/version_diff/collect.py --list

# 采集任意两个版本
python tools/version_diff/collect.py \
  --base v2.2.2.post1 --target v2.3.0 \
  --focus "console/src/pages/Chat/**" \
  --keyword chat

# 只看某块功能的改动（如记忆）
python tools/version_diff/collect.py \
  --base v2.3.0 --target v2.3.1-beta.2 \
  --focus "src/qwenpaw/agents/memory/**"
```

产物：`data/<base>__<target>/`（结构化数据 + 报告骨架），最终报告由分析环节写入本文件同级。
