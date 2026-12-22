# QwenPaw 工作目录选择器重构方案（WorkingDirectoryPicker · PLAN v1.7.5 · 定稿）

> **性质**：**定稿版（实施依据）**。全部裁决已落定（v1.0 五项 + v1.1 三项子裁决 + Q-A-2 于 2026-11-02 确认方案 a）；v1.4–v1.7.5 为 2026-11-04 至 11-10 的验收反馈修订，详见 §10 与变更记录。
> **上位文档**：`console/docs/vibe-coding-guide.md`（v1.1，规约优先级最高）。
> **任务**：新组件替换 Chat 页 composer 区域的 `SessionProjectDirectory` 选择工作目录组件；新建工作目录 / 打开本地文件夹 / 不指定工作目录 / 已配置目录列表复用，形成闭环。
> **UI 参考**：WorkBuddy 空间选择器两图（2026-11-01 上传：搜索置顶 / 列表居中 / 操作沉底 / 当前项打勾 / 向上弹出 / 不做分支）；锁定态 tooltip 参考图（2026-11-02 上传：黑色 tooltip 首行当前目录完整路径 + "当前会话已锁定工作区，无法切换。如需使用其他工作区，请新建会话。"）；2026-11-04 验收参考图（紧凑间距 / 描边触发器 / 16px 图标）。
> **创建**：2026-11-01 · **修订**：v1.1（裁决 + 锁定语义 + 桥接设计 + B2' 评估）· v1.2（Q-B' 批准、Q-D-2 禁用+tooltip、路径获取能力澄清、查漏补缺）· v1.3 定稿（Q-A-2 确认方案 a，全部裁决闭环）· v1.4（2026-11-04 验收修订：原生路径直接绑定、历史目录兼容、紧凑描边样式、工作目录话术统一）· v1.5（弹层密度、去勾选、删复制提示、悬浮态 token 对齐）· v1.6（!important 修 padding、图标语义、列表顺序稳定、Tooltip 路径）· v1.6.1（列表 4px 0 / 操作区 4px 0 0 间距终稿）· v1.7（2026-11-06：选择器/模型选择器下移到输入框下方、去边框/去箭头/去标语/去默认角标，旧后端污染事故处置）· v1.7.1（高度与间距微调）· v1.7.2（功能验证修复：首条消息目录显示、侧栏分组、锁定态样式、原生目录选择复核）· v1.7.3（2026-11-10：Electron 等待话术固定、乐观会话即时发布读桥消除目录回退、列表滚动阈值核查）· v1.7.4（列表重建保留新会话目录覆盖层，消除约 1 秒后的默认态回跳）· v1.7.5（发送即清空输入框，修复“等 Agent 回复才清空”的体感）。

> **v1.4–v1.7.5 优先级说明**：§10 覆盖本文中与“浏览器复制 / 外部路径不入列表 / 当前项打勾 / 默认工作目录 / 操作图标 / composer 位置 / 默认角标”相关的旧表述（包括 §0.1 Q-A/Q-E、§1、§2.5、§4.1、§4.4）。旧段落保留为历史裁决记录，实施以 §10 为准。

---

## 0. 裁决记录

### 0.1 已落定裁决（全部为用户亲口裁决）

| # | 问题 | 裁决 | 方案化结果 |
|---|---|---|---|
| Q-A | 「打开本地文件夹」实现方式 | **必须使用系统原生选择器，硬性需求**；Electron 壳调用先预留，后续对接壳子项目时联调测试（2026-11-01） | 分层桥接（§3.3）：Electron 桥存在 → IPC 原生对话框 + 绝对路径 → `import-local(activate=false)`；桥不存在 → 浏览器兜底（Q-A-2）。**复制入 `coding_projects/` 落点不变**（与 Q-E 闭环） |
| Q-A-2 | 浏览器阶段兜底路线 | **方案 (a) 已确认**（2026-11-02） | `webkitdirectory`（弹系统原生文件夹选择对话框，无绝对路径但复制语义不需要）→ 前端过滤 + jszip → `upload-zip(activate=false)`，今天可用；后续 Electron 桥就绪自动切换 IPC + import-local 快速路径（§3.3） |
| Q-B | 「不指定工作目录」语义 | 跟当前未选目录逻辑一样即可（2026-11-01） | 复用现行回落链（agent 默认 → workspace 兜底），零改动 |
| Q-B' | 后端加参 | **批准**（2026-11-02） | B2'：`/create`、`/upload-zip`、`/import-local` 增 `activate: bool = True` 向后兼容参数，新组件传 false；影响评估与测试落点见 §5.2 |
| Q-C | 替换范围 | **C1：仅替换 Chat composer 使用点**（2026-11-01） | 旧组件保留服务 ProjectSelectModal / FilesNavigator；本期不删 |
| Q-D | 编辑时机与多选 | **仅未开启会话（无对话历史）可编辑；发起对话后不允许修改；禁多选**（2026-11-01） | 可编辑 ⇔ 无 `backendChatId`；**写路径唯一化：组件只写 pending**，不调 PUT/DELETE `/chats/{id}/project-dirs` |
| Q-D-2 | 锁定态交互 | **采用 (b)：触发器整体禁用 + tooltip 提示**（2026-11-02，参考其上传 tooltip 图） | 触发器禁用（目录名仍可见、降透明度），hover 弹 tooltip：首行当前生效目录**完整路径** + "当前会话已锁定工作目录，无法切换。如需使用其他工作目录，请新建会话。"（§4.3） |
| Q-E | 已配置列表数据源 | **E1：`GET /list` 扫描 `coding_projects/`**（2026-11-01） | 新建/导入/复用全落 `coding_projects/`，天然闭环；**外部任意路径目录不在列表内**（§2.5 边界说明） |

**用户补充约束**：不强制纯前端——允许改后端但须评估影响范围与改动点，开发时改动处留注释（§5.2 已评估，按中文四要素注释执行）。

### 0.2 遗留确认点

**无。全部裁决已于 2026-11-02 落定（Q-A-2 方案 a 为最后一项），本方案定稿进入实施阶段。**

---

## 1. 任务定义

**目标**：在 `console/src/cpd/components/` 下新建 `WorkingDirectoryPicker` 组件，替换 `pages/Chat/index.tsx` composer 区域（`actionAffix` 槽位）挂载的 `SessionProjectDirectory`（session scope 形态）：

1. **新建工作目录**：弹窗输入名称 → `coding_projects/` 下创建（`POST /create`，`activate=false`）→ 自动绑定当前会话（pending）。
2. **打开本地文件夹**：系统原生文件夹选择器（Electron 桥预留，当前按 Q-A-2 兜底）→ 目录复制入 `coding_projects/<最后一级文件夹名>/` → 自动绑定。
3. **不指定工作目录**：清除 pending，回落现行默认继承链，零改动复用。
4. **已配置工作目录列表**：`list()` 结果展示 + 名称/路径搜索过滤；新会话点击即绑定复用。

**编辑时机（Q-D）**：仅新会话（未发首条消息、无 `backendChatId`）可编辑；会话开启后触发器禁用 + tooltip 锁定提示（Q-D-2b）。

**范围边界**：不动 `FilesNavigator`、`ProjectSelectModal`；不动 ChatSidebar 分组逻辑（§6 论证零改动）；后端仅 B2' 加参（§5.2，已批准）。

---

## 2. 侦察结论（源码事实，2026-11-01/02 核验）

### 2.1 被替换组件与挂载点

- 旧组件：`console/src/features/project-directory/SessionProjectDirectory.tsx`（1377 行）。Chat 页仅用 session scope 分支；其余分支（agent scope、multiAgentDefault、inline、hideTrigger）服务另两处使用方。
- 挂载点：`pages/Chat/index.tsx` L4194-4207（`actionAffix` 内，`usesQwenPawBackend && !isSessionTransition` 条件下），props 仅 `scope` / `compact` / `className`。
- scope：`sessionScope = { kind: "session", agentId, sessionId: queueSessionId, chatId: backendChatId }`；`sessionId="new"` 为空白 composer 约定键；新会话 `chatId === undefined`。pending 写入键直接使用 `scope.sessionId`（新会话时即 "new"，与侧栏「在此新建」同键）。
- **锁定判据（Q-D 关键）**：后端 chat 由**首条消息**创建（`pendingProjectDirectory.ts` 头注释）⇒ `backendChatId` 存在 ⇔ 已有对话历史。M1 实施时以代码复核此假设（若存在空 chat 创建路径，则改用消息数判断）。

### 2.2 写入链路（Q-D 裁决后唯一化：仅 pending）

| 场景 | 链路 | 组件是否调用 |
|---|---|---|
| 新会话（无 chatId，**可编辑**） | `setPendingProjectDirectory(agentId, scope.sessionId, [{path,label}])`（sessionStorage）→ 首条消息经 `withPendingProjectDirectory` 注入 `request_context.session_project_dirs` → 后端创建 chat 并持久化；`migratePendingProjectDirectory` 迁移 "new" → 真实 sessionId | **是（唯一写路径）** |
| 已有会话（有 chatId，**锁定**） | `PUT/DELETE /chats/{id}/project-dirs` | **否**（Q-D 锁定，触发器禁用） |

「不指定工作目录」= `setPendingProjectDirectory(agentId, scope.sessionId, null)` 清除 pending → 回落现行默认继承链（§2.3）。

### 2.3 读取与回落链路（零改动复用）

- 生效目录解析：`loadSessionProjectDirs(agentId, sessionId, chatId)` —— chat 持久化列表 → pending → agent 默认（`getDirs`）→ workspace 兜底，唯一真相源。
- 「不指定」后的现行回落：无 pending、无 override → **agent 默认目录** → 未配置则 **workspace 兜底**。`source` = `agent` / `workspace_fallback`。
- 变更广播：写入/清除 pending 后①`notifyProjectDirectoryChanged(scope)`（Files/Chat 重读）②`qwenpaw:pending-project-dir-changed`（与侧栏「在此新建」、新建任务按钮的既有协议保持一致，选择器同时监听该事件重读）。

### 2.4 后端现成能力与副作用

| 接口 | 行为 | 副作用 | 本方案用法 |
|---|---|---|---|
| `POST /create` | `coding_projects/<name>/` 创建 + git init | 设为 agent 默认（B2' 可关）；**同名时 `mkdir(exist_ok=True)` 静默复用，不报错**（§4.4 重名预检） | 新建工作目录，`activate=false` |
| `POST /upload-zip` | zip 解压 + 自动 git init | 同上；**同名时 `exist_ok=True` + `extractall` 合并覆盖已存在目录**（§4.4 重名预检） | Q-A-2(a) 浏览器兜底，`activate=false` |
| `POST /import-local` | 服务器端按绝对路径复制（排除 node_modules 等、保留 .git） | 同上（B2' 可关） | Q-A Electron 阶段快速路径，`activate=false` |
| `GET /list` | 扫描 `coding_projects/` 直接子目录，返回 `{path,name,is_git,is_active}[]`；`is_active` = 该目录为 agent 默认目录 | 无 | 已配置列表数据源（E1） |

### 2.5 路径获取能力对比（Q-A-2 技术澄清，2026-11-02）

| 方式 | 选择器形态 | 能否拿绝对路径 | 绑定语义 | 说明 |
|---|---|---|---|---|
| `webkitdirectory`（浏览器） | **系统原生文件夹选择对话框**（Windows 资源管理器弹窗） | **否**（浏览器安全模型，仅文件内容 + `webkitRelativePath` 相对路径，首段即文件夹名） | 复制导入 | 复制语义**不需要**原路径：内容入 `coding_projects/`、名称取相对路径首段，闭环完整 |
| 旧组件目录浏览器（`GET /browse-dirs`） | **自绘树状浏览器**（非系统原生选择器） | **是**（后端在本机文件系统扫描，直接返回绝对路径） | **引用绑定原路径**（PUT project-dirs，不复制） | 旧组件「选择其他目录」即此路径（SessionProjectDirectory.tsx L299 调 `browseDirs`）；QwenPaw 后端本地部署，服务器 = 本机 |
| Electron `dialog.showOpenDialog`（未来） | 系统原生对话框 | **是** | 复制导入（本方案，import-local）或引用（不采用，为保 E1 闭环） | 桥契约 §3.3，壳联调后启用 |

**闭环边界（重要）**：旧组件经目录浏览器绑定的**外部任意路径目录**（如 `E:\AI\github\SomeProject`）不在 `coding_projects/` 下，**不会出现**在新组件「已配置工作目录列表」中；agent 默认列表（getDirs）中的外部路径同理。这些**历史绑定关系不受影响**（chat meta 仍在、侧栏分组正常），只是不作为可复用项展示。如需复用外部目录，Electron 阶段经 import-local 复制入托管空间即入列表。

### 2.6 ChatSidebar 分组数据源（§6 评估输入）

- dir 视图分组（`ChatSessionList.tsx` L398-440，D10 口径）：仅 `session.projectDirSource === "session" && projectDir` 的会话按 `projectDir` 分组，组名 = `label ?? basename(path)`；其余归「默认工作区」组。
- 会话字段来源：后端 `list_chats` 透传 `project_dir / project_dir_source / project_dir_label`（`sessionApi/index.ts` L378-380 消费）。

---

## 3. 目标架构

### 3.1 架构与数据流（写路径唯一化 + 分层桥接）

```mermaid
flowchart TB
    subgraph Chat["Chat 页（存量·接线点）"]
        Mount["actionAffix 槽位<br/>pages/Chat/index.tsx L4195"]
    end

    subgraph CPD["cpd 隔离区（全部新文件）"]
        Picker["WorkingDirectoryPicker<br/>trigger（编辑/禁用+tooltip）+ Popover"]
        Hook["useWorkingDirectories<br/>list() 加载 / 搜索过滤 / 刷新"]
        Bridge["localDirectoryPicker<br/>桥接抽象：Electron IPC | webkitdirectory"]
        NewDirModal["NewDirectoryModal<br/>新建名称弹窗（重名预检）"]
        ZipUtil["folderImport.ts<br/>zip 打包（Q-A-2a 兜底用）"]
    end

    subgraph Reuse["存量能力（只读复用 import）"]
        LoadDirs["loadSessionProjectDirs<br/>生效目录唯一真相源"]
        Pending["pendingProjectDirectory<br/>setPendingProjectDirectory（唯一写路径）"]
        ProjApi["projectDirectoryApi<br/>list / create / uploadZip / importLocal"]
        Events["notifyProjectDirectoryChanged<br/>+ pending 广播监听"]
    end

    subgraph Backend["后端（B2' 加参，已批准）"]
        ListEp["GET /list"]
        CreateEp["POST /create (activate=false)"]
        ZipEp["POST /upload-zip (activate=false)"]
        ImportEp["POST /import-local (activate=false)<br/>（Electron 阶段启用）"]
    end

    subgraph Future["Electron 壳（预留，后续联调）"]
        IPC["qwenpawDesktop.selectDirectory()<br/>dialog.showOpenDialog → 绝对路径"]
    end

    Mount -->|"scope/compact/className（留痕）"| Picker
    Picker --> Hook --> ListEp
    NewDirModal --> CreateEp
    Bridge -->|"桥在：绝对路径"| ImportEp
    Bridge -->|"桥不在：zip（Q-A-2a）"| ZipEp
    Bridge -.->|"契约预留"| IPC
    Picker --> LoadDirs
    Picker -->|唯一写| Pending
    Picker --> Events
    Pending -->|"首条消息注入（存量链路）"| Persist[("chat meta<br/>project_dirs 持久化")]
```

### 3.2 组件结构

```
console/src/cpd/components/WorkingDirectoryPicker/
├── index.tsx                      # 主组件：trigger（编辑/禁用+tooltip）+ Popover
├── NewDirectoryModal.tsx          # 新建工作目录弹窗（含重名预检）
├── index.module.less              # 仅 CPD Design token（R-C5），data-theme 双主题
└── index.test.tsx                 # vitest 单测
console/src/cpd/hooks/useWorkingDirectories.ts    # list() 拉取 / 搜索过滤 / 手动刷新
console/src/cpd/utils/localDirectoryPicker.ts     # 桥接抽象（§3.3 契约）
console/src/cpd/utils/folderImport.ts             # webkitdirectory + zip（Q-A-2a 浏览器兜底）
console/src/cpd/types/workingDirectory.ts         # 桥接接口 + Window 全局声明 + 共享类型
```

- 只支持 session scope、只写 pending ⇒ 旧组件 1377 行中本场景逻辑收敛后预计 **350 行以内**。
- 依赖方向合规：`components → hooks/utils → 存量（只读 import）`。

### 3.3 本地目录选择桥接契约（Q-A · Electron 预留）

```ts
/**
 * Electron 壳 preload（contextBridge）按此契约暴露；壳未接入时
 * window.qwenpawDesktop 不存在，自动走浏览器兜底。契约先行，
 * 后续对接壳项目时按此实现并联调（用户 2026-11-01 裁决）。
 * Window 全局声明随本接口置于 cpd/types/workingDirectory.ts。
 */
interface QwenPawDesktopBridge {
  /** 系统原生目录选择框；用户取消返回 { canceled: true } */
  selectDirectory(options?: { title?: string }): Promise<
    | { canceled: true }
    | { canceled: false; path: string }   // 绝对路径
  >;
}
```

运行时路由：

| 环境 | 检测 | 选择器 | 后续 | 终态 |
|---|---|---|---|---|
| Electron 壳（未来） | `window.qwenpawDesktop?.selectDirectory` 存在 | IPC 原生对话框（**绝对路径**） | `import-local(activate=false)` 服务器端直接复制（免 zip 往返） | `coding_projects/<basename>/` |
| 浏览器（现在，Q-A-2a） | 桥不存在 | `<input webkitdirectory>`（系统原生弹窗外观，无绝对路径） | 前端过滤 + jszip → `upload-zip(activate=false)` | `coding_projects/<文件夹名>/` |

两条路径终态一致（同一落点、同一绑定链路），切换纯内部实现替换。

---

## 4. 交互与 UI 设计（对齐参考图）

### 4.1 面板结构（Popover 向上弹出，锚定 composer 底部触发器）

```
┌──────────────────────────────────┐
│ 🔍 搜索名称或路径                   │  ← 搜索框（仅过滤列表区）
├──────────────────────────────────┤
│ ✓ 📁 QwenPaw                     │  ← 会话级绑定项：高亮 + Check
│   📁 WorkBuddy                   │
│   📁 QwenPal                     │  ← hover 中性灰（设计规范 overlay）
│   📁 260923          [默认]       │  ← is_active（agent 默认）角标
│   …（列表区，独立滚动）             │
├──────────────────────────────────┤
│ ＋  新建工作目录                    │  ← 操作区（分隔线下，三项固定）
│ 📂  打开本地文件夹                  │
│ ⌀   不指定工作目录                  │
└──────────────────────────────────┘
        ▲
  [📁 默认工作目录 ⌃]                ← 触发器：图标 + 当前名/状态 + 上箭头
```

对齐参考图：搜索置顶；列表居中；操作区沉底（分隔线隔开）；当前项高亮打勾；不做分支展示；面板宽约 280px，`placement="topLeft"`（antd Popover）。

**勾选与角标口径（防混淆）**：列表勾选态**只反映会话级绑定**（pending 写入的目录）；`[默认]` 角标 = `is_active`（agent 默认目录），与勾选互相独立——未绑定任何目录时**无勾选**，agent 默认项仅显示角标。

### 4.2 触发器（trigger）

| 状态 | 显示与行为 |
|---|---|
| 已绑定（pending 存在，source=session） | `FolderOpen` 图标 + primary 目录 basename + `⌃`，点击开面板 |
| 未绑定（含「不指定」后） | 图标 + **"默认工作目录"** 状态标签 + `⌃`（tooltip 展示实际回落路径），点击开面板 |
| **锁定会话（已有 chatId）** | 显示持久化绑定目录名（多目录时 primary 名），**整体禁用**（降透明度、不可点击）+ hover tooltip（§4.3） |
| compact / 移动端 | 仅图标（沿用挂载点 compact 传参）；锁定态同样禁用 + tooltip |

### 4.3 锁定语义（Q-D + Q-D-2b 落地）

- **可编辑** ⇔ `backendChatId === undefined` → 触发器可用，面板全功能。
- **锁定** ⇔ `backendChatId` 存在 → **触发器整体禁用 + Tooltip**：
  - tooltip 首行：当前生效目录**完整路径**（取自 `loadSessionProjectDirs` primary path）；
  - tooltip 提示文案：**"当前会话已锁定工作目录，无法切换。如需使用其他工作目录，请新建会话。"**（对齐用户 2026-11-02 参考图语义，"工作区"措辞统一为"工作目录"；i18n key `cpd.workingDirectoryPicker.lockedHint`）。
- **实现注意**：antd `Tooltip` 对 `disabled` 按钮不触发，需外层包 `<span>` 承载 hover（antd 官方惯例）。
- **写路径唯一化**：组件全程只调用 `setPendingProjectDirectory`（含清除）；不触碰 `PUT/DELETE /chats/{id}/project-dirs`。会话持久化由既有"首条消息注入 request_context"链路独立完成；挂载条件 `!isSessionTransition` 不变，锁定过渡随 chatId 解析自然发生。
- 锁定后已绑定目录的多目录管理仍走 Files 面板（旧组件，hideTrigger 形态），本期不动。

### 4.4 三操作交互细节（含重名/空目录边界）

- **新建工作目录**：antd Modal + Input → trim/非空校验 → **重名预检**：用已加载的 `list()` 结果检查同名，重名则提示"已存在同名工作目录，请更换名称或直接在列表中选择"并中止（**不创建、不静默复用**——后端 `mkdir(exist_ok=True)` 会静默成功复用旧目录）→ `create(name, activate=false)` → 成功：pending 绑定 + 列表刷新 + 关面板 + message 成功；失败：message 透传后端错误（名称合法性以 `_validate_directory_name` 为准）。弹窗提示创建落点（"将在智能体工作空间下创建"）。
- **打开本地文件夹**：`localDirectoryPicker.pick()`（§3.3 路由）→ 操作项 loading + 禁重复触发；**空文件夹/全被过滤**（files 为空）→ 提示"文件夹为空或未包含可导入文件"，中止；**重名预检**同新建（后端 `extractall` 会合并覆盖同名目录，必须前置拦截）→ 成功：pending 绑定 + 列表刷新 + 关面板；失败 message / 取消静默。操作项次行文案明示复制语义（"目录将复制到智能体工作空间"）。
- **不指定工作目录**：清 pending → 触发器显示"默认工作目录" → 关面板。回落链复用现状（§2.3），零改动。
- **列表项点击**：pending 写入该目录 + 双广播 + 关面板（即点即生效，无确认步骤）。

### 4.5 样式与 i18n（规约）

- 样式一律 `cpd/design/CPD Design` token（R-C5），双主题走根元素 `data-theme="dark"` 语义 token，禁主题 CSS 分支；组件契约参照 `components/menu.json` / `forms.json` / `dialog.json`。
- 文案全部 `t()`，key 前缀 `cpd.workingDirectoryPicker.*`，同步 `zh.json` / `en.json`。
- 可交互元素保留 `focus-visible`；纯图标按钮带 `title`（R-C9）。

---

## 5. 改动清单

### 5.1 前端存量改动（接线点，全部四要素留痕）

| # | 文件 | 改动 | 类型 | 行数预估 |
|---|---|---|---|---|
| 1 | `console/src/pages/Chat/index.tsx` | L160 import 与 L4195 挂载替换为 `WorkingDirectoryPicker`（props 同构） | 接线 §2.5-2 | ±4 行 |
| 2 | `console/src/locales/zh.json` / `en.json` | 新增 `cpd.workingDirectoryPicker.*` 文案块 | 接线 §2.5-4（注释豁免） | 各 ~24 key |
| 3 | `console/src/pages/Chat/ChatPage.coverage.test.tsx` 等 | mock 目标从旧组件适配为新组件 | 测试适配（报备） | 待实测 |

### 5.2 后端改动评估（B2' · `activate` 参数，**已批准 2026-11-02**）

**动机**：`/create`、`/upload-zip`、`/import-local` 现均自动把新目录设为 agent 默认（`_save_project_dir`）。若新组件沿用，每次新建/打开轮换 agent 默认 →「不指定工作目录」回落到的将总是"刚建的那个目录"，破坏用户裁定的"未选择 = 现行未选逻辑"。B2' 以默认参数保持现行为，新组件按需关闭副作用——与市面主流工作区选择器一致（列表追加，不动全局默认）。

| 项 | 内容 |
|---|---|
| 改动文件 | `src/qwenpaw/app/routers/project_directory.py`（**单文件**） |
| 改动点 | ① `CreateProjectRequest` 增 `activate: bool = True`；② `/upload-zip` 增 Query 参数 `activate: bool = True`；③ `ImportLocalRequest` 增 `activate: bool = True`；④ 三处 `_save_project_dir` 调用包 `if activate:` 条件；⑤ 各端点 docstring 补参数说明 |
| 规模 | 约 15–20 行（含注释）；注释按 console §4 中文四要素同标准执行（`# [改动人\|日期] 原因：… 概述：…`） |
| 兼容性 | 默认 `True` = 现行为；存量调用方（Coding Mode ProjectSelectModal 等）零改动零感知 |
| 新组件调用 | 三接口一律传 `activate=false`：目录入 `coding_projects/`（list 可见）+ 会话 pending 绑定，agent 默认不动 |
| 测试落点 | 单测扩展 `tests/unit/app/routers/test_project_directory.py` 与 `test_project_directory_endpoints.py`（必要时补 `tests/integration/test_project_directory_router.py`）：三端点 `activate=false` 时目录已创建且 `config.project_dirs` 不变；默认值回归（行为不变）；共 ~6 用例 |
| 影响面 | 服务层（`services/project_directory.py`）零改动；`_save_project_dir` 本体零改动；仅路由层参数透传 |
| 风险 | 低。唯一行为差异为按请求 opt-in；Coding Mode 三入口（新建/导入/zip）走默认值回归验证 |

### 5.3 提交拆分（R-S2/S3）

```
feat(cpd): add WorkingDirectoryPicker component and utils (需求#xxx)
feat(console): wire WorkingDirectoryPicker into Chat composer (需求#xxx)
feat(backend): add activate opt-out param to project directory endpoints (需求#xxx)
```

---

## 6. ChatSidebar 分组影响评估（结论：零改动，v1.2 复核仍成立）

1. dir 视图分组只消费后端持久化字段（`project_dir / project_dir_source / project_dir_label`），与哪个前端组件写入无关。
2. Q-D 唯一化后写入链路：新会话 pending → 首条消息 `request_context.session_project_dirs` → chat meta 持久化 → `list_chats` 返回 `source: "session"` → 按 `projectDir` 分组 ✔
3. 「不指定工作目录」→ 无 override → `source: agent / workspace_fallback` → 归「默认工作区」组（现有口径覆盖）✔
4. 组名 = `label ?? basename(path)`：新组件绑定统一 `label: null` → 组名 = 目录 basename；新建/导入目录位于 `coding_projects/<name>/` → basename = 用户命名/文件夹名，与侧栏「在此新建」（C2）行为一致 ✔
5. B2' 生效后 agent 默认不被轮换 → 默认工作区组语义稳定 ✔
6. 锁定语义：会话绑定在首条消息时一次定型，后续不可变 → 分组天然稳定 ✔
7. 侧栏「在此新建」与「新建任务」按钮的 pending 写/清链路不受影响（均为新会话场景）✔
8. 旧组件历史绑定的外部路径目录：分组照常（字段在 chat meta），仅不入新组件列表（§2.5 边界），**无需为此改分组** ✔

**结论：ChatSidebar / ChatSessionList / ProjectRow 零改动。**

---

## 7. 开发计划（里程碑制，每阶段收尾三门禁）

### M1：组件骨架 + 列表选择 + 不指定 + 锁定禁用态（核心链路）

1. `types/workingDirectory.ts`（桥接接口 + Window 声明）+ `useWorkingDirectories`（list 拉取/搜索过滤/刷新）
2. `WorkingDirectoryPicker`：trigger（`loadSessionProjectDirs` 解析当前态；锁定禁用 + Tooltip 包 span）+ Popover（搜索/列表/操作区）
3. pending 写链路（绑定/清除 + 双广播）+ `qwenpaw:pending-project-dir-changed` 监听
4. Chat 页接线替换（留痕）+ i18n（zh/en）
5. **验证假设**：chat 创建 ⇔ 首条消息（复核 backendChatId 解析链，确认无空 chat 场景；若有则锁定条件改消息数判断并回本节登记）
6. 单测：绑定/清除/锁定禁用与 tooltip/搜索过滤/广播/勾选与角标口径
7. `npm run lint && npm run format:check && npm run test:run`

**验收**：新会话选已配置目录 → 发首条消息 → 侧栏 dir 视图出现分组且**触发器禁用、tooltip 显示路径与锁定提示**；「不指定」→ 归默认工作区组、触发器显示"默认工作目录"。

### M2：新建工作目录 + 打开本地文件夹 + B2' 后端加参

1. 后端 B2'：三接口 `activate` 参数 + 注释 + pytest（含默认值回归）——先于前端联调完成
2. `NewDirectoryModal`（校验/**重名预检**/create/自动绑定/刷新/错误反馈）
3. `localDirectoryPicker.ts` 桥接抽象 + `folderImport.ts` 兜底实现（Q-A-2 裁决为 a 时）+ 「打开本地文件夹」接线（loading/空目录提示/重名预检/成功/失败/取消）
4. 单测：弹窗校验与重名预检、桥接检测路由、导入过滤规则与空目录、activate=false 调用参数
5. 三门禁（后端另跑 pytest）

**验收**：新建「demo」→ `coding_projects/demo/` 出现、agent 默认不变、会话绑定；重名输入被预检拦截；选本地文件夹 → 复制落地、名称 = 文件夹最后一级、自动绑定；空文件夹有提示；Coding Mode 三入口回归无变化。

### M3：联动回归 + 全量门禁

1. 联动回归：侧栏「在此新建」/「新建任务」联动、会话切换重读、Files 面板同步、首条消息发送后锁定过渡时序、compact/移动端形态、双主题
2. 存量测试适配 + `npm run build`
3. 手动验收清单逐项自测（§8）

---

## 8. 测试与验收清单

**单测**（`index.test.tsx` / `folderImport.test.ts` / 后端 pytest）：

- [ ] 触发器四态：pending 绑定 / 未绑定（默认工作目录标签）/ 锁定禁用 / compact
- [ ] 锁定：有 chatId → 触发器 disabled、tooltip 含当前完整路径 + 锁定提示文案、无任何写调用
- [ ] 列表选择：pending 写入 + 双广播、即点即生效
- [ ] 勾选与角标：勾选仅会话级绑定；agent 默认仅角标；未绑定无勾选
- [ ] 不指定：清 pending、触发器状态标签
- [ ] 搜索：名称/路径过滤、操作区不受影响、空结果提示
- [ ] 新建弹窗：空名拒绝、**重名预检拦截**、activate=false、成功绑定刷新、错误透传
- [ ] 桥接：桥存在走 IPC / 不存在走兜底（Q-A-2a）/ 取消静默
- [ ] 导入工具：目录过滤规则、文件夹名提取、**空文件夹/全过滤提示**、zip 产物
- [ ] 后端：三端点 activate=false 行为 + 默认值回归（落点见 §5.2）

**手动验收**（`npm run dev`）：

- [ ] 新会话：选目录 → 发消息 → 侧栏分组正确 → **触发器禁用 + tooltip 锁定提示** → Files 同步
- [ ] 新会话：新建/打开本地文件夹 → 列表即时刷新 → agent 默认未被轮换 → 再新建会话可直接复用
- [ ] 已有会话：触发器禁用，tooltip 显示当前目录完整路径与"请新建会话"提示
- [ ] 重名新建/导入被拦截并提示；空文件夹导入被拦截并提示
- [ ] 「不指定」→ 默认工作区组 + 触发器"默认工作目录" + 后续新会话默认继承不变
- [ ] Coding Mode（旧组件三入口）回归无变化
- [ ] 主题切换 light/dark；i18n 中英切换；compact 形态

---

## 9. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 桥接契约与壳项目实际实现不一致 | Electron 阶段联调返工 | 契约先行 §3.3，壳团队按契约实现；组件侧仅依赖抽象层，联调只改一处 |
| chatId ⇔ 首条消息假设不成立（存在空 chat） | 锁定误判 | M1 第 5 步代码复核；不成立则改消息数判断（小改，登记本节） |
| 新建/导入同名目录被静默复用或合并覆盖（后端 exist_ok/extractall 行为） | 旧目录内容被混入或用户误解 | **前端重名预检**（§4.4）：基于 list() 拦截并提示，不发起请求；后端不改行为（保持 Coding Mode 兼容） |
| 空文件夹/全过滤导入产生空 zip | 无意义空目录 | 前端空文件检测 + 提示（§4.4） |
| webkitdirectory 大文件夹 zip 上传耗时 | 体验阻塞 | loading + 禁用 + 文案提示；Electron 阶段 import-local 免 zip 天然缓解 |
| 存量多目录绑定会话的触发器信息展示 | 信息不完整 | 触发器显示 primary 名，tooltip 显示 primary 完整路径；多目录完整管理仍走 Files 面板 |
| ChatPage 存量测试 mock 旧组件 | 门禁红 | M1 接线时同步适配（留痕报备） |

---

## 10. 2026-11-04 验收修订（v1.4–v1.5，覆盖旧表述）

### 10.1 「打开本地文件夹」绑定语义

- **用户验收反馈**：选择本地哪个文件夹，就在该文件夹下工作，生成的文件与产物留在该文件夹内；此前的“复制到智能体工作空间”提示是需求理解偏差。
- **修订后的行为**：
  - **原生路径可用**（Tauri `@tauri-apps/plugin-dialog` 或未来的 `window.qwenpawDesktop` 桥）：返回绝对路径，直接写入 session pending，首条消息持久化后在该原目录工作；**不复制、不调用 `import-local`**。
  - **浏览器兜底**（webkitdirectory 无绝对路径）：仍使用 `jszip → upload-zip(activate=false)` 复制到 `coding_projects/`，这是浏览器安全模型的硬限制。v1.5 起不再在菜单里显示复制说明（见 §10.5）。
- 组件唯一写路径仍是 pending；不触碰 `PUT/DELETE /chats/{id}/project-dirs`。
- `import-local` 与 B2' 的 `activate` 参数保留，供旧入口 / 未来显式复制场景使用。

### 10.2 历史工作目录兼容

- **问题**：侧栏已有 4 个工作目录分组，但下拉开源 `GET /list` 只扫描 `coding_projects/`，旧会话绑定的外部路径不出现，显示“暂无已配置工作目录”。
- **修订**：下拉列表由前端合并三类来源并去重（大小写/路径分隔符归一化）：
  1. `GET /list` 的 `coding_projects/` 目录；
  2. 当前生效目录（`loadSessionProjectDirs`，排除 workspace fallback）；
  3. `sessionListStore` 中 `projectDirSource === "session"` 的历史会话目录（label 优先，否则 basename）。
- 历史外部目录只作为**可复用选择项**展示；不批量写回后端，不改变既有 chat meta / 侧栏分组。

### 10.3 UI 与话术

- 面板紧凑：容器内边距 4px，搜索区 0，列表 `4px 0`、操作区 `4px 0 0`（左右均为 0），列表项间距 2px，行高 32px；双主题继续使用语义 token，零主题 CSS 分支。
- 触发器从 filled 改为**描边表面风格**（surface 背景 + border-neutral-l1 边框），与 composer 其他 pill 一致；主图标统一 16px（用 CSS 覆盖 SDK 的 20px svg 规则）。
- 默认态文案由“默认工作空间”统一为**“默认工作目录”**；新建弹窗提示同步改为“智能体工作目录”。

### 10.4 验收用例补充

- 原生路径直接绑定：不调用 `import-local` / `upload-zip`，pending 为原路径。
- 浏览器文件夹：空目录、全过滤、重名复制仍拦截。
- 历史目录：`/list` 为空时，仍展示当前目录 + 侧栏历史 `projectDir`。
- 样式契约：描边触发器、16px 图标、无硬编码色值 / 主题分支。

### 10.5 第二轮验收修订（v1.5，2026-11-04）

1. **弹层密度与输入框**：`qwenpaw-popover-inner` 内边距 4px；`searchArea` 内边距 0 且去掉 `border-bottom`；搜索框改填充风格（`bg-overlay-l1`，零边框）；`directoryList` / `actions` 左右内边距 0；列表项间距 2px。
2. **列表去掉勾选**：列表项只做展示与“点击即绑定”，不再维护 `aria-pressed` / 选中态 / 勾选图标列；`[默认]` 角标仍表示 agent 默认目录，与点击行为无关。
3. **文案与尺寸**：删除“浏览器模式会将目录复制到智能体工作空间”副文案；面板宽度 280px → 260px；“不指定工作目录”统一为**“默认工作目录”**（与未绑定触发器同名）。
4. **悬浮态令牌**：触发器 hover 边框 `--border-neutral-l2`、背景 `--bg-overlay-l1`，active 边框 `--border-neutral-l3`、背景 `--bg-overlay-l2`，对齐 CPD 次级按钮状态阶梯；未新增硬编码色值。

> 根因备注：项目 `ConfigProvider` 使用 `prefixCls="qwenpaw"`，antd 真实类名为 `qwenpaw-popover-inner` / `qwenpaw-input-affix-wrapper`。此前只写 `.ant-*` 选择器不命中，内边距与输入框边框仍是 antd 默认值；v1.5 统一改为双前缀覆盖。

### 10.6 第三轮验收修订（v1.6，2026-11-04）

1. **弹层 padding 仍未生效的根因与修复**：antd 5.29 的 Popover 样式生成的是嵌套选择器 `.qwenpaw-popover .qwenpaw-popover-inner { padding: innerPadding }`（`antd/es/popover/style/index.js`）。它与我们的 `.popover_hash .qwenpaw-popover-inner` 同为两级选择器，而 antd 的 CSS-in-JS 在运行时注入、晚于打包 CSS，同权重下后写胜出。v1.6 对 inner 的 `padding` / `border-radius` / `background` / `overflow` 加 `!important`，不再依赖注入顺序。
2. **图标语义**：新建工作目录 `FolderPlus`；默认工作目录（清除绑定项）`FolderRoot`；触发器在未绑定（默认态）时显示 `FolderRoot`，已绑定显示 `FolderOpen`。
3. **列表顺序稳定**：`/list` 顺序为唯一主序；当前绑定目录与历史会话目录统一进 extras，按名称+路径排序后追加。此前 extras 按“当前目录 → 历史目录”插入，选中某个历史目录会让它从历史分组“提升”到当前目录位置，导致顺序跳动。
4. **路径展示与滚动**：目录项去掉原生 `title`，改用 antd `Tooltip`（`placement="right"`、`mouseEnterDelay=0.35`），tooltip 文本 `word-break: break-all` 以容纳长路径；列表保留 `max-height: 6 × 40px` + `overflow-y: auto`，并加 `overscroll-behavior: contain` 防止滚动穿透。目录项新增 `data-path` 供测试与定位使用。

### 10.7 第四轮验收修订（v1.7，2026-11-06）

1. **位置与形态**：工作目录选择器与模型选择器统一移动到 composer 输入框下方（SDK `sender.afterUI` 槽位），左侧工作目录、右侧模型选择器；工作目录触发器改为无边框纯图标 + 名称，移除展开箭头；模型选择器在该槽位使用无描边形态（`SessionThinking plain`）。Harness 模型选择器保持原位。
2. **标语下线**：输入框下方不再展示“懂你所需，伴你左右”，移除 `defaultConfig.sender.disclaimer`，并按规约仅在 `zh.json` / `en.json` 删除 `chat.disclaimer`（其余语言不维护）；插件 `sender.disclaimer` 在本页不再渲染（槽位改由元信息行占用）。
3. **默认语义与角标**：未绑定会话时仍按「agent 默认目录 → workspace 兜底」解析，默认标签固定为“默认工作目录”；新建/导入只写 session pending，不写 agent 默认。列表不再展示 `[默认]` 角标（`is_active` 仅保留在 API，供 Coding Mode 使用），避免把自定义目录误读为默认。
4. **事故与处置（2026-11-06）**：`test_1105` 创建时（11-05 19:10）8089 仍由 11-02 启动的旧进程服务，旧代码忽略 `activate=false` 并把 `test_1105` 写成 default agent 默认目录；22:37 服务重启后已含 `activate`，但污染配置保留。处置：清理旧重复进程；调用 `DELETE /workspace/project-directory/dirs` 清空该 agent 默认目录；回归确认 `activate=false` 不再改写 `agent.json`，`/list` 的 `is_active=false`。
5. **验收补充**：输入框下方左右控件对齐；工作目录无边框、无箭头、锁定态 tooltip 正常；模型选择器无描边、Popover 可展开；不新建/不打开时触发器显示“默认工作目录”；新建目录后不改变 agent 默认；移动端/compact 形态与 Files 紧凑态回归。

### 10.8 高度与间距微调（v1.7.1，2026-11-06）

1. SDK 在无 disclaimer 时渲染的 `.qwenpaw-chat-anywhere-input-blank` 占位由 16px 改为 4px；`ComposerMetaRow` 的 `margin-top` 由 6px 改为 4px。
2. 工作目录触发器与模型选择器触发器高度统一 28px、图标 14px、字号 12px。
3. 模型选择器 `plainTrigger` 内边距改为 `0 6px`、圆角改为 8px。

### 10.9 Electron / Tauri 原生目录选择复核（2026-11-06）

- **渲染侧链路已实现**：`pickLocalDirectory()` 优先调用 `window.CMBPalBridge.selectDirectory()`（旧桥名 `window.qwenpawDesktop` 兼容），返回绝对路径后直接写 session pending，不复制、不调 `import-local`；首条消息经 `request_context.session_project_dirs` 落库，Agent 原目录工作。Tauri 桌面端依次走 `@tauri-apps/plugin-dialog`（`dialog:allow-open` 已在 capabilities 中）；浏览器才走 `webkitdirectory + zip + upload-zip(activate=false)` 复制兜底。
- **列表呈现**：选中路径先作为当前 pending 条目进入选择器列表；首条消息落库后进入历史会话目录列表；未发送消息即切换会话则 pending 失效。`/list` 仍只扫描 `coding_projects/`，外部原生路径不会写入后端托管目录。
- **壳侧契约**：Electron preload 需通过 `contextBridge` 暴露 `CMBPalBridge.selectDirectory()`，返回 Windows 的 `C:\...` 或 UOS/Linux 的 `/home/...` 绝对路径；前端按 `[\\/]` 切分目录名、后端按 `Path` 处理，无平台条件分支。壳未接入时桥不存在，自动回落 Tauri / 浏览器。**Electron 30.5.1（JavaScript / CommonJS）可直接复制的 preload/main 代码见 [ELECTRON-CMBPalBridge.md](./ELECTRON-CMBPalBridge.md)。**
- **浏览器兜底修复**：`webkitdirectory` 回到页面后的 focus 兜底由 300ms 放宽到 1500ms，避免大目录 change 事件晚到被误判取消；zip 打包/上传期间增加全局 loading，失败仍透传后端错误。

### 10.10 功能验证修复（v1.7.2，2026-11-06）

1. **首条消息后目录显示不一致**：`createSession` 的乐观会话条目用 pending 主目录补齐 `projectDir/projectDirSource/projectDirLabel`；选择器在 chat 目录接口尚未返回时，用会话列表里已带 `projectDir` 的条目兜底展示，避免短暂显示“默认工作目录”。
2. **侧栏分组先默认后迁移**：同一乐观条目让新会话在首条消息落库前就落在目标目录分组，不再先进入默认分组再跳转。
3. **锁定态样式**：移除触发器的 disabled `opacity`，文字颜色与正常态一致，仅保留 `not-allowed` 鼠标手势与 tooltip。
4. **原生目录选择复核**：Electron/Tauri 原生路径直绑链路已在渲染侧实现；浏览器兜底修复 focus 误取消并增加上传 loading（见 §10.9）。
5. **模型选择器图标**：输入框下方模型选择器 plain 形态固定使用本地 DeepSeek 蓝鲸 SVG（14px），设置页与模型列表仍保留 provider 图标。

### 10.11 Electron 联调修复（v1.7.3，2026-11-10）

1. **原生选择等待话术**：Electron 壳可直接唤起系统目录框，操作项文案不再切到“正在复制文件夹，请稍候”，固定为“打开本地文件夹”；`isImporting` 只保留旋转图标与禁用态，浏览器复制的 loading toast 不受影响。
2. **首条消息后目录显示稳定**：`createSession` 的乐观会话原先只写 `sessionApi.sessionList`，要等 SDK 激活后 `syncSessionsGlobal` 才进读桥；`chatId` 出现瞬间 `snapshot` 被置空、读桥又查不到条目，于是短暂回落“默认工作目录”。修复为 `unshift` 后立即 `publishSessionsToStore`（只写读桥、不推 chat library），并让 pending 读取按 `"new"` → `chat.id` 双键兜底；触发器有会话列表兜底目录时不再显示 spinner。
3. **列表滚动阈值**：`max-height: 6 × 40px = 240px`，行高 32 + 间距 2 + 上下 padding 8；6 行 = 210px 不滚动，7 行 = 244px 出现滚动条。滚动能力已由 `overflow-y: auto` + `overscroll-behavior: contain` 保证；若产品希望 6 行即滚动，将 `max-height` 调为 `5 × 40px`（200px）即可。

### 10.12 列表重建保留新会话目录（v1.7.4，2026-11-10）

1. **问题**：v1.7.3 后分组可立即出现，但约 1 秒后会话跳进“默认工作目录”、触发器闪回默认，随后又恢复。
2. **根因**：`createSession` 的乐观目录只写进 `sessionApi.sessionList`。首条消息触发 `getSessionList → applyChatsToSessionList` 时，列表按后端 `listChats` 整条重建，只继承 `realId` / `generating`，不继承 `projectDir`；而首轮落库前后端解析出的是 `agent` / `workspace_fallback`，读桥因此被覆盖成默认，待目录持久化后再恢复。
3. **修复**：新增 `optimisticSessionDirs`（chatId → path/label）。`createSession` 读到 pending 主目录时登记；`applyChatsToSessionList` 重建每个条目时调用 `applyOptimisticSessionDir`：
   - 后端来源为 `agent` / `workspace_fallback` → 用乐观目录覆盖，`source` 记为 `session`；
   - 后端返回 session 级绑定或其它非默认来源 → 删除覆盖，以后端为准。
   覆盖记录在 `resetForTests` 与 `removeSession` 时清理。
4. **测试**：新增 `首轮落库前的列表刷新不会把新会话目录推回默认`，覆盖“后端先返回 agent 默认、后返回 session 绑定”两个阶段。

### 10.13 发送后立即清空输入框（v1.7.5，2026-11-10）

1. **问题**：点击发送后输入框内容保留，直到 Agent 开始回复才清空。
2. **归因**：与 v1.7.3 / v1.7.4 无关（两轮只改会话数据与选择器）。SDK `AgentScopeRuntimeWebUI/core/Chat/Input` 通过 `submitInputWithAcceptance` 消费草稿，默认只在 `onAccepted`（请求被接受、流建立）或 `onSubmit` resolve 后清空。
3. **修复**：`handleBeforeSubmit` 的直接发送分支返回 `clear: true`（SDK 支持的 `IAgentScopeRuntimeWebUISenderBeforeSubmitResult.clear`），输入框在 `beforeSubmit` 通过后立即清空；队列分支原本已 `clear: sameVisit`，保持不变。
4. **取舍**：提前清空后，若请求在建立前失败，草稿不会自动回填；需要回填时应另做草稿快照与恢复。

---

## 变更记录

| 版本 | 日期 | 变更 | 作者 |
|---|---|---|---|
| v1.0 | 2026-11-01 | 首版评审草案（侦察结论 + 架构 + 里程碑 + 5 项待裁决） | WorkBuddy |
| v1.1 | 2026-11-01 | 用户裁决落定；Q-D 写路径唯一化；UI 对齐 WorkBuddy 参考图；新增 B2' 后端评估与桥接契约 | WorkBuddy |
| v1.2 | 2026-11-02 | Q-B' 批准、Q-D-2 落定(b) 触发器禁用+tooltip（含 antd disabled 包 span 实现注意、tooltip 路径+锁定提示文案）；新增 §2.5 路径获取能力对比（webkitdirectory 无绝对路径但复制语义不需要 / 旧组件 browse-dirs 服务器端浏览=引用绑定 / Electron 原生对话框）；闭环边界说明（外部路径目录不入列表）；查漏补缺：新建/导入重名预检（后端 exist_ok 静默复用、extractall 合并覆盖）、空文件夹拦截、列表勾选仅会话级绑定与[默认]角标独立、B2' 测试落点明确到 tests/unit/app/routers 现有文件 | WorkBuddy |
| v1.3 | 2026-11-02 | **定稿**：Q-A-2 确认方案 (a)（webkitdirectory + zip 复制导入 + Electron 桥预留），全部裁决闭环、遗留确认点清零；清理"待确认/若裁决 b"表述与对应风险项；文档转为实施依据，配套 KICKOFF.md 执行话术 | WorkBuddy |
| v1.4 | 2026-11-04 | **验收修订**：原生路径（Tauri/桥）直接绑定原目录、生成物留在原目录；浏览器兜底才复制。下拉合并 `coding_projects`、当前生效目录与历史会话目录，兼容旧数据。触发器改描边表面、图标 16px、文案统一“默认工作目录”；面板紧凑化。新增 §10 覆盖旧表述 | WorkBuddy |
| v1.5 | 2026-11-04 | **第二轮验收修订**：弹层 padding 4px、搜索区 0 内边距并去下边框、输入框填充零边框、列表/操作区左右 0、列表项间距 2px；列表移除勾选与选中态，点击即绑定；删除浏览器复制副文案、面板 280→260px、“不指定工作目录”改“默认工作目录”；触发器 hover/active 对齐 CPD 次级按钮 token 阶梯。修正 `prefixCls="qwenpaw"` 导致 `.ant-*` 选择器不命中的根因 | WorkBuddy |
| v1.6 | 2026-11-04 | **第三轮验收修订**：popover inner 加 `!important` 破解与 antd 同权重的注入顺序竞争；新建/默认目录换 `FolderPlus`/`FolderRoot` 并按绑定态切换触发器图标；`/list` 为主序 + extras 名称排序，修复选中历史目录后顺序跳动；原生 `title` 改 Tooltip + 长路径换行 + 列表滚动 `overscroll-behavior` | WorkBuddy |
| v1.6.1 | 2026-11-04 | **间距终稿**：`directoryList` padding `4px 0`、`actions` padding `4px 0 0`（左右保持 0）；同步样式契约断言与 PROGRESS 交接摘要 | WorkBuddy |
| v1.7 | 2026-11-06 | **第四轮验收修订**：工作目录与模型选择器下移到输入框下方 `afterUI`，触发器无边框/无箭头、模型选择器去描边；删除 `chat.disclaimer` 标语（仅 zh/en）；列表去掉 `[默认]` 角标；记录旧后端进程忽略 `activate=false` 的污染事故与处置 | ZzNo1 |
| v1.7.1 | 2026-11-06 | **高度与间距微调**：input-blank 16→4px、行 margin-top 6→4px；两个触发器统一 28px 高、14px 图标、12px 字号；模型 `plainTrigger` padding `0 6px`、圆角 8px | ZzNo1 |
| v1.7.2 | 2026-11-06 | **功能验证修复**：乐观会话补齐 pending 目录、picker 用会话列表兜底、修复侧栏先默认后迁移分组、锁定态去 opacity、原生目录选择复核与浏览器兜底修复 | ZzNo1 |
| v1.7.3 | 2026-11-10 | **Electron 联调修复**：原生选择等待期文案固定为“打开本地文件夹”；乐观会话创建即发布到 `sessionListStore`（读桥），pending 双键兜底，消除首条消息后目录回退默认态；核查列表滚动阈值为 7 行 | ZzNo1 |
| v1.7.4 | 2026-11-10 | **列表重建保护**：新增 `optimisticSessionDirs` 覆盖层，`applyChatsToSessionList` 在后端返回 agent/workspace 默认时保留新会话目录，确认 session 绑定后交回后端值；修复约 1 秒后的分组/触发器回跳 | ZzNo1 |
| v1.7.5 | 2026-11-10 | **发送清空**：直接发送分支返回 `clear: true`，输入框在 `beforeSubmit` 通过后立即清空，不再等 Agent 首个响应；队列分支行为不变 | ZzNo1 |
