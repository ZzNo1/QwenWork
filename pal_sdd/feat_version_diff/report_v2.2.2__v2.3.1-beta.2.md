# QwenPaw 版本差异报告：v2.2.2 → v2.3.1-beta.2

> 基线 `v2.2.2`（tag `5c56644a6`）→ 目标 `v2.3.1-beta.2`（tag `6eea07b32`）
> 284 个提交（不含 merge），4242 个变更文件，+619763 / -187325
> 采集：`tools/version_diff/collect.py`，2026-12-03

**关于发布说明的说明**：`v2.3.1-beta.2` 是预发布版，官方没有发布说明。因此本报告的
功能描述由两部分组成：区间内最近一份官方说明（`v2.3.0`，105 条功能）+ `v2.3.0`
之后 124 条提交的归纳。前者可信度高，后者是代码推断。

## 0. 一句话结论

这两个版本之间**跨越了一次大版本 + 两个 beta**，性质完全不同：

- `v2.2.2 → v2.3.0`：**架构级重构**，频道、MCP、第三方 agent、Whisper、本地模型全部插件化。
- `v2.3.0 → v2.3.1-beta.2`：**会话存储重写**，聊天历史从"整包读写"改为**追加写 + 分页 + Turn 分叉**，这是本轮对聊天体验影响最大的改动。

## 1. 版本概况

| 分类 | 提交数 |
|---|---|
| 修复 | 192 |
| 新特性 | 55 |
| 测试 / 杂务 | 24 |
| 文档 | 5 |
| 重构 | 4 |
| 性能优化 | 3 |
| CI/工程配置 | 1 |

修复占比 68%，说明这两个 beta 主要在收 `v2.3.0` 插件化带来的回归。

## 2. 阶段一：v2.2.2 → v2.3.0（官方说明覆盖）

### 2.1 架构：一切皆插件

| 变化 | 提交 | 代码落点 |
|---|---|---|
| 官方频道改插件 + 子进程隔离 | `0a62d6321` #8187 | `plugins/channel/`（12+ 插件）；`src/qwenpaw/app/channels/` 删除 92 个文件；新增 `channel_protocol/` 协议层、`plugins/execution/` 子进程运行时 |
| MCP 抽成插件 | `4179082b8` #8469 | 从核心移出，走插件注册 |
| 第三方 agent 抽成插件 | `ada39191f` #8426 | 同上 |
| 本地 Whisper 改 SDK 插件 | `8598e47e6` #8431 | 生命周期交给插件框架 |
| 本地模型管理抽成插件 | `b02e17b8c` #8499 | 原核心逻辑外迁 |

### 2.2 执行模式与模型

- **Advisor Mode**（#7569）：顾问模型 + 执行模型协作，落 `src/qwenpaw/modes/advisor/`。
- **Python Code Mode**（#8224）：脚本内组合工具、并发调用，落 `src/qwenpaw/modes/coding/`。
- **Piccolo 本地决策模型** 4B/9B/27B（#8463 #8573）：落 `src/qwenpaw/local_models/`。
- **TypeSafe/JEV 决策模型**（#8205 #8283 #8360）：工具审批改由独立决策模型判定，不确定时回退人工。
- **ChatGPT 订阅账号登录**（#8437）：落 `src/qwenpaw/providers/oauth/chatgpt.py`。

### 2.3 记忆

- ReMe 升级 0.4.2.0（#8347）：图片记忆、自动标签、按标签检索。
- OpenViking 记忆插件（#7613）：落 `plugins/memory/openviking/`。

## 3. 阶段二：v2.3.0 → v2.3.1-beta.2（提交归纳，124 条）

### 3.1 会话存储重写：本轮最重要的改动

- 提交：`903d64b10` feat(chat): add append-only session storage, paginated history and native Turn forks (#8532)
- 后端落点：
  - `src/qwenpaw/app/chats/event_store.py`（+292）— 追加写事件存储
  - `src/qwenpaw/app/chats/context_revisions.py`（+319）— 上下文版本
  - `src/qwenpaw/app/chats/api.py`（+1643）— 分页读取
  - `src/qwenpaw/agents/context/scroll/history.py`（+510）— 历史层适配
- 前端落点：
  - `console/src/api/modules/chat.ts`（+111）
  - `console/src/api/types/chat.ts`（+57）
  - `console/src/pages/Chat/RenderableCodeBlock/CodeRowWindow.tsx`（新增 +86）— 大代码块按行窗口渲染
- 影响：长会话不再整包加载；历史分页；支持从任意 Turn 分叉新会话。
- 相关修复：`0853f0cad` #8951、`3a9e77b93` #8953、`aa17ac916` #8901 连续修聊天导航、滚动与历史分页的稳定性。

### 3.2 聊天体验

| 提交 | 改动 |
|---|---|
| `ede1ba677` #8671 | 外部启动的会话运行可重连 |
| `f2726f760` #8631 | 标签页标题显示当前会话名与完成状态 |
| `59fef8821` #8609 | 回复内容可引用到后续草稿 |
| `5684e9e1d` #9000 | steer 消息里的附件预览修复 |
| `43802e0c6` #8983 | 引用操作改为鼠标释放后触发；行内公式换行修复 |
| `1976d29d2` #8739 | 终端面板关闭时禁止调整尺寸 |

### 3.3 插件体系继续深化

- **插件 CLI 命令与扩展点**（`1dda7e7bb` #8554）。
- **插件 SDK 1.2**（`e64fd38fb` #8764）：生命周期管理 + 开发者工具。
- **插件更新与版本守卫、官方市场发布**（`f73873c10` #8699）。
- **通过 Platform Web App 访问本地 QwenPaw**（`d383c615e` #8793）。

### 3.4 渠道

| 提交 | 改动 |
|---|---|
| `796798b22` #8857 | Telegram 按 forum topic 隔离 agent 会话 |
| `cd035e37f` #8409 | QQ C2C 流式消息 |
| `8a3516de3` #8694 | 小艺可选流式 + 传输加固 |
| `decec5e6f` #8946 | 飞书表格卡片保留代码块 |
| `5c3f4b749` #8913 | 飞书 JSON 提取防御非对象内容 |
| `661ffb84e` #8889 | Discord 在长度限制内保留代码块 |

### 3.5 桌面与平台

- Linux deb / AppImage 打包（`a74c0277d` #8444）。
- 平台扫码登录状态与手机访问优化（`c70d81770` #8999）。
- 修复 Windows 创建会话时 verbatim-path SQLite URI 500（`93e63cc5f` #8994）——**这条值得注意**，属于会让新会话直接建不出来的问题。
- 修复备份恢复期间 agent 启动导致的 Windows 文件锁竞争（`14e48d142` #8997）。
- 修复 ACP 在 Windows 下管道关闭导致的握手卡死（`d690c7f1c` #8984）。

### 3.6 技能与其他

- Office skills 同步 Anthropic 2026-07 更新（`cd73fcce2` #8479）。
- Creator 连发 2.0.5 → 2.0.8（#8654 #8886 #8985）。
- Whisper API 模型名可配置（`3e0df9010` #8052）。

## 4. 性能与重构专项

| 提交 | 类型 | 内容 |
|---|---|---|
| `505a5c6fa` #8482 | 性能 | 历史 SQLite 连接由 workspace 持有复用，11 个文件，核心在 `agents/context/scroll/history.py`。减少每次请求重复初始化连接 |
| `d0ad60f9d` #8761 | 性能 | 控制台首屏包体削减：新增 `console/src/hooks/useUiLocale.ts` 按需加载语言包，`App.tsx` 精简 53 行，新增 `scripts/initial-bundle.mjs` 做包体校验 |
| `ba429cfca` #8477 | 性能 | Skill 池安装改为就地重命名落盘，避免重复拷贝 |
| `4179082b8` #8469 | 重构 | MCP 抽成插件 |
| `150598dae` #8360 | 重构 | 安全模块改用 AgentScope Jev 分类器 |

三条性能优化里，只有 `#8482` 和 `#8761` 对用户可感知（响应延迟、首屏加载）。

## 5. 改动热点（仅生产代码）

| 排名 | 模块 | 文件数 | +行 | -行 |
|---|---|---|---|---|
| 1 | `src/qwenpaw/app/channels` | 89 | 8990 | 41158 |
| 2 | `src/qwenpaw/plugins` | 121 | 47514 | 1300 |
| 3 | `plugins/apps/qwenpaw-creator/backend` | 116 | 29346 | 1417 |
| 4 | `console/src/pages/Chat` | 94 | 11954 | 2291 |
| 5 | `src/qwenpaw/agents/skills` | 104 | 7970 | 5816 |
| 6 | `src/qwenpaw/app/chats` | 23 | 11347 | 96 |
| 7 | `src/qwenpaw/providers/data` | 19 | 10503 | 732 |
| 8 | `console/src/pages/Market` | 24 | 7919 | 9 |

聊天页排第 4，是前端改动最集中的地方（含测试共 153 个文件，其中生产代码 94 个）；
`src/qwenpaw/app/chats` 只有 23 个文件却加了 1.1 万行，正是会话存储重写。

## 6. 风险与回归建议

| 改动 | 风险 | 建议 |
|---|---|---|
| 会话存储改追加写 | 高：历史数据兼容、分页边界 | 用旧版本产生的长会话验证：能否读、能否分页、能否分叉；重点看 `event_store` 与旧 `history` 的兼容路径 |
| 频道插件化 + 子进程 | 高：进程边界、协议层全新增 | 逐个频道验证登录、收发、断连重拉；确认禁用插件后不残留进程 |
| 决策模型审批 | 中：模型不可用时的回退 | 构造超时/拒绝场景，确认落到人工审批 |
| 首屏包体优化 | 中：语言包按需加载可能闪文案 | 切换语言、首屏渲染、离线场景各验一次 |
| Windows SQLite URI 修复 | 中：路径编码 | Windows 下用中文路径、长路径各建一次会话 |

## 7. 复现

```bash
python tools/version_diff/collect.py --base v2.2.2 --target v2.3.1-beta.2
```

注意：本地同时存在分支 `v2.2.2` 与 tag `v2.2.2`，脚本按 `tag → 本地引用 → origin 分支`
的顺序解析，实际用的是 tag（`5c56644a6`）。
