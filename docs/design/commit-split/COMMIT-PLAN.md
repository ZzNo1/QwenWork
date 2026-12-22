# 三模块改动拆分提交方案（v2 · 已按你的 3 项裁决修订）

> 生成日期：2026-11-02 | 基线：`v2.2.2` @ `5c56644a` | 工作区状态：**全部改动均未暂存**（`git diff --cached` 为空）。
> 依据文档：`docs/design/sidebar-refactor/HANDOVER.md`、`docs/design/settings-sidebar/HANDOVER.md`、`docs/design/topbar-refactor/HANDOVER.md`。
> 本文件只做划分，不执行任何提交。

## v2 相对 v1 的三处修订

| 你的裁决 | 对方案的影响 |
|---|---|
| 端口/dev-up 那批（原 C0）**不提交**，仅本地用 | 原 C0 整段移出提交序列，列入 §8「保持未提交」。三模块提交不再依赖它 |
| `console/src/cpd/design` 与 `console/docs/vibe-coding-guide.md` **要入库** | 新增 **D 提交**（762 文件 / 3.64MB）作为三模块的设计规约底座，落在 C1 之前 |
| 询问 C1 的来源 | §3 给出源码/文档证据：C1 全部产生于**侧栏重构任务线**的第 6 轮、第 22 轮与 P5 收口，不是「跟着顶栏或设置侧栏一起改」的 |

---

## 0. 结论速览

| 项 | 结论 |
|---|---|
| 能否拆三个独立功能提交 | **能**。三个新组件目录互不 import，边界干净 |
| 最大障碍 | **4 个存量文件被 2–3 个模块交叉修改**：`layouts/MainLayout/index.tsx`（3 模块）、`layouts/index.module.less`（顶栏+设置）、`layouts/index.module.test.ts`（侧栏 1 行 + 顶栏整体改写）、`locales/{zh,en}.json`（侧栏/顶栏分段） |
| 处理方式 | 这 4 个文件用「手工构造中间态 + 分段追加」逐提交推进，**不靠 `git add -p` 硬切**（MainLayout 的 JSX 是整块重写，hunk 切不开） |
| 提交总数 | **5 个**：D（设计规约资产）+ C1（全局视觉令牌）+ C2/C3/C4（三模块） |
| 中间态代价 | 手改 1 个文件（MainLayout）3 次 + 测试 1 行 + 两处 JSON 分段追加 |
| 当前工作区是否健康 | `npx tsc -b --noEmit` 通过；相关 17 个测试文件 110 用例全绿（2 skipped） |

---

## 1. 提交序列

顺序**必须**如下（依赖：`.gitignore` 先于 cpd 目录入库 → 设计资产先于代码 → 布局文件按 侧栏 → 顶栏 → 设置 递进 → 文案分段追加保持 JSON 合法）。

| # | 提交信息（建议） | 性质 | 规模 |
|---|---|---|---|
| **D** | `docs(console): add CPD design system reference and vibe-coding guide` | 设计规约底座 | 760 增 + 2 增 |
| **C1** | `chore(console): align default theme with CPD tokens (violet accent, neutral palette)` | 全局视觉令牌 | 9 改 |
| **C2** | `feat(console): replace legacy sidebar with cpd ChatSidebar` | **模块 1 · 侧栏** | 16 改（4 个只取部分）+ 31 增 |
| **C3** | `feat(console): add global topbar and retire legacy header` | **模块 2 · 顶栏** | 5 改（全为部分/混合） |
| **C4** | `feat(console): replace settings inline nav with cpd SettingsSidebar` | **模块 3 · 设置侧栏** | 8 改（2 个只取部分）+ 4 增 |

---

## 2. D · 设计规范与开发规约入库（新增）

三份 HANDOVER 都把 `cpd/design/CPD Design` 写成「样式唯一规范」、把 `vibe-coding-guide.md` 写成「开发前必读」。它们目前被 `.gitignore` 挡在版本库外，先入库再提交代码，后续 commit 才有可引用的规范基线。

**新增（整目录 / 整文件）**

```
console/src/cpd/design/                     # 760 文件 / 3.64MB
  ├─ CARD-SPEC.md                           # 卡片专项规范
  ├─ SIDEBAR-SPEC.md                        # 侧栏规格（SIDEBAR-SPEC v1.4）
  └─ CPD Design/                            # TraeWork 设计系统（671 svg + 29 html + 26 css + 5 md）
console/docs/vibe-coding-guide.md           # 开发规约 v1.1
console/src/cpd/README.md                   # cpd 隔离区目录约定（引用上述两份，归属同一提交）
```

**为什么单独一个提交**：762 个文件会彻底淹没任何功能 diff；而且这三份是「规约资产」，将来改规范与改功能应该分开追溯。

**⚠️ 必须用 `-f`**：`.gitignore` 当前有 `docs`（第 166 行）和 `console/src/cpd/design`（第 167 行）两条规则，会把这两个路径挡掉。

```bash
git add -f "console/src/cpd/design"
git add -f console/docs/vibe-coding-guide.md
git add console/src/cpd/README.md          # 这行不需要 -f
```

**更彻底的做法（推荐，仅本地改动、不提交）**：把 `.gitignore` 第 166 行的 `docs` 改成 `/docs/`（只忽略仓库根的 HANDOVER/方案目录，不再连坐 `console/docs`），并删掉第 167 行 `console/src/cpd/design`。改完以后新增的设计文件不会被静默忽略。注意 `.gitignore` 本身不提交，这个改动只影响你本地。

**已核实的入库前提**：设计目录内无 `node_modules` / `.DS_Store` / `*.zip` / `Thumbs.db`，无单文件 >200KB，767 个文件里最大的是图标 svg，适合直接入库。

**验证**：`git status --short | wc -l` 应显示 0 个未跟踪的设计文件残留；`git ls-files console/src/cpd/design | wc -l` 应为 760。

---

## 3. C1 · 全局视觉令牌对齐 CPD（关于来源的答复）

### 3.1 你的问题：这批改动是跟着哪个模块改的，还是单独改的？

**答案：既不是跟顶栏，也不是跟设置侧栏，而是产生于「侧栏重构」任务线的三个轮次。** 证据来自 `docs/design/sidebar-refactor/HANDOVER.md` §4 存档表与 §3 决策：

| 改动 | 出处 | 原文要点 |
|---|---|---|
| 品牌色橘→紫（`tokens.css` 亮/暗、`App.tsx` 兜底、`themePresets.ts`、`defaultConfig.ts`、`Chat/index.tsx`、`NotificationBell` 文字改白） | **P5 第六轮（2026-10-27）** | 「全局 `--app-accent` 换品牌紫 `#4b3fe3`（4 个默认定义点同步：tokens 亮暗 / App.tsx colorPrimary 兜底 / QwenPaw 预设 / Chat 默认主题）+ NotificationBell 徽标文字改白」 |
| 中性色板对齐 CPD 新版（Surfaces / Fills / Borders / Text / `--app-disabled-*`） | **第二十二轮（2026-10-30）** | 「`styles/tokens.css` 中性色板对齐 CPD 新版（canvas #F5F5F5｜content #FFF｜text #171717/#404040/#737373｜overlay 115,115,115·α｜暗色 #0E0E11/#18181B），品牌与状态色不动」 |
| 弹层圆角 16→8px（`workspace.css`） | **P5 收口期（2026-10-26）** | 留痕原文：「弹层容器统一 16px 圆角在侧栏紧凑下拉（视图切换等）上过大…用户裁决按设计规范统一为 8px」 |

也就是说：它的**动机**属于侧栏（D8 中性灰选中态 + S1 零橘色 + 侧栏紧凑下拉），但**影响面是全站**。顶栏与设置侧栏的 HANDOVER 里没有任何令牌改动记录，二者只是消费 `--app-*`。

### 3.2 因此仍建议单列一个提交

- **回滚语义**：`git revert` 侧栏提交时不该连带把全站配色改回橘色；反之调配色也不该动侧栏逻辑。
- **review 聚焦**：`tokens.css` 是 116 行成对改写（亮/暗两套色阶），塞进侧栏提交会淹没 4000+ 行组件逻辑。
- 若你更认同「任务归属即提交归属」，把它并进 C2 也可行，代价只是上面两点；**没有技术上的阻碍**（三模块对令牌只有消费依赖，无定义依赖）。

### 3.3 文件清单（9 个，整文件暂存）

```
console/src/styles/tokens.css                        # accent 橘→紫；中性阶梯对齐 CPD；新增 --app-disabled-*
console/src/styles/workspace.css                     # 弹层圆角 16px→8px（全局 popover/dropdown）
console/src/App.tsx                                  # colorPrimary 兜底 #FF7F16→#4B3FE3 / #6A6FFF
console/src/App.runtime.test.tsx                     # 断言同步
console/src/pages/SettingsCenter/themePresets.ts      # QwenPaw 预设 accent 家族
console/src/pages/Chat/OptionsPanel/defaultConfig.ts  # 聊天主题默认主色
console/src/pages/Chat/OptionsPanel/defaultConfig.test.ts
console/src/pages/Chat/index.tsx                     # 主色兜底
console/src/components/interaction/NotificationBell.module.less  # 徽标文字 #23180e→#fff（紫底对比）
```

**验证**：`cd console && npx vitest run src/App.runtime.test.tsx src/pages/Chat/OptionsPanel/defaultConfig.test.ts`

---

## 4. C2 · 模块 1：聊天侧边栏 ChatSidebar

### 4.1 新增（31 个）

```
console/src/cpd/api/.gitkeep
console/src/cpd/api/pointsBalance.ts
console/src/cpd/assets/brand-logo.png
console/src/cpd/constants/sidebarTokens.ts
console/src/cpd/hooks/useSidebarAuth.ts
console/src/cpd/hooks/useSidebarViewPreference.ts
console/src/cpd/hooks/useSidebarWidthPreference.ts
console/src/cpd/hooks/useTitleMarquee.ts
console/src/cpd/hooks/useTitleMarquee.test.tsx
console/src/cpd/stores/.gitkeep
console/src/cpd/types/.gitkeep
console/src/cpd/utils/.gitkeep
console/src/cpd/components/ChatSidebar/AccountModal.tsx
console/src/cpd/components/ChatSidebar/AgentSelectorRow.tsx
console/src/cpd/components/ChatSidebar/ChatSessionList.tsx
console/src/cpd/components/ChatSidebar/ChatSessionList.store.test.tsx
console/src/cpd/components/ChatSidebar/ChatSessionList.test.tsx
console/src/cpd/components/ChatSidebar/ProjectRow.tsx
console/src/cpd/components/ChatSidebar/SessionRow.tsx
console/src/cpd/components/ChatSidebar/SidebarFoot.tsx
console/src/cpd/components/ChatSidebar/SidebarFoot.test.tsx
console/src/cpd/components/ChatSidebar/SidebarNav.tsx
console/src/cpd/components/ChatSidebar/ViewToggle.tsx
console/src/cpd/components/ChatSidebar/ViewToggle.test.tsx
console/src/cpd/components/ChatSidebar/index.module.less
console/src/cpd/components/ChatSidebar/index.test.tsx
console/src/cpd/components/ChatSidebar/index.tsx
console/src/cpd/components/PointsBalanceCard/index.module.less
console/src/cpd/components/PointsBalanceCard/index.test.tsx
console/src/cpd/components/PointsBalanceCard/index.tsx
tests/unit/app/chats/test_list_chats_project_dir.py
```

> `console/src/cpd/README.md` 已移到 D 提交；`design/` 同理。C2 不要再用 `git add console/src/cpd` 这种整目录写法，用上面逐条路径或 `git add console/src/cpd/components console/src/cpd/hooks ...`。

### 4.2 整文件暂存（12 个存量）

```
console/src/api/types/chat.ts                                # ChatSpec + project_dir/source/label + last_turn_outcome
console/src/stores/sessionListStore.ts                       # ExtendedSession 同 4 字段
console/src/layouts/useSidebarSessionListData.ts             # ExtendedChatSession 同 4 字段
console/src/pages/Chat/sessionApi/index.ts                   # 字段透传 + 2 处存量 lint 清理
console/src/features/project-directory/SessionProjectDirectory.tsx  # 监听 pending 目录广播
console/src/layouts/SidebarSettingsPanel.tsx                 # QUICK_SETTINGS_VISIBLE + 双卡片 + 积分卡
console/src/layouts/SidebarSettingsPanel.test.tsx            # 断言改写 + it.runIf
console/src/layouts/sidebarSettingsPanel.module.less         # .panelCard 卡壳 + 令牌化
src/qwenpaw/app/chats/models.py                              # 新增 ChatSummary（4 字段）
src/qwenpaw/app/chats/api.py                                 # GET /chats response_model + to_thread 目录解析
src/qwenpaw/app/chats/manager.py                             # mark_chat_finished(outcome) 写 meta
src/qwenpaw/app/task_tracker.py                              # outcome 采集 + on_finished 三参
```

**为什么后端进 C2**：`project_dir_*` 是目录视图数据源、`last_turn_outcome` 是会话行异常态数据源，两者在 `GET /chats` 同一处改动；前端字段链在同提交闭合，拆开会出现「前端读空字段」的中间态。

### 4.3 部分暂存（4 个文件）

#### ① `console/src/layouts/MainLayout/index.tsx` —— 构造「侧栏已换、顶栏未换」中间态

HEAD → C2 只差 3 处（`Header` 继续渲染、无 `mainBody`、无 `TopBar`、`className={styles.mainContentLayout}` 不加条件类）：

```diff
-import Sidebar from "../Sidebar";
+// [WorkBuddy|2026-10-24] 原因：侧边栏重构（docs/design/sidebar-refactor/PLAN-V2.md P1） 概述：以 cpd 新组件 ChatSidebar 替换旧 Sidebar 挂载，旧组件保留至 P5 验收通过后删除
+import ChatSidebar from "@/cpd/components/ChatSidebar";
 import AmbientLight from "../AmbientLight";
 import Header from "../Header";
```
```diff
-        {!settingsCenterActive && (
-          <Sidebar selectedKey={selectedKey} hubMode={hubMode} />
-        )}
+        {/* [WorkBuddy|2026-10-24] 原因：侧边栏重构 P1 接线 概述：挂载点替换为新 ChatSidebar，props 契约不变 */}
+        {!settingsCenterActive && (
+          <ChatSidebar selectedKey={selectedKey} hubMode={hubMode} />
+        )}
```

> 这就是顶栏动手之前的真实历史形态（旧 Header 40px + 新侧栏）。`ChatSidebar` 的 props 契约与旧 `Sidebar` 一致（`selectedKey?: string` / `hubMode?: boolean`，源码 L63-65 已核对），不存在悬空引用。
> **已知局限**：C2 单独检出时折叠入口只存在于 TopBar（尚未合入）。若本地 `qwenpaw_sidebar_collapsed` 为 true，侧栏会以 48px rail 出现且无展开按钮 —— 验证前清掉该 localStorage key 即可，不影响最终 HEAD。

#### ② `console/src/layouts/index.module.test.ts` —— 只改 1 行

```diff
-    const sidebarIndex = mainLayoutSource.indexOf("<Sidebar");
+    // [WorkBuddy|2026-10-24] 原因：侧边栏重构 P1 挂载点切换 概述：断言目标由旧 <Sidebar 更新为 cpd 新组件 <ChatSidebar（PLAN-V2 D1 分支内直接替换）
+    const sidebarIndex = mainLayoutSource.indexOf("<ChatSidebar");
```

其余断言（`<Header`、`className={styles.mainContentLayout}`、`headerIndex > contentLayoutIndex`）在中间态仍然成立，**不要动**；C3 再整体改写该用例。

#### ③④ `console/src/locales/zh.json` / `en.json` —— 只追加 `cpd.sidebar` 段

C2 结束时文件尾部为（`cpd` 对象内**先只有 sidebar**，JSON 合法）：

```json
  "cpd": {
    "sidebar": { ...20 个 key，见工作区现状... }
  }
```

`cpd.topbar.*`、`os.minimize`、`os.zoom`、`common.restore` 全部留给 C3，切勿顺手带入。

### 4.4 验证

```bash
cd console && npx tsc -b --noEmit
npx vitest run src/cpd src/layouts/SidebarSettingsPanel.test.tsx src/layouts/index.module.test.ts
"E:/Users/17109/miniforge3/envs/QP/python.exe" -m pytest tests/unit/app/chats/test_list_chats_project_dir.py -q
```

---

## 5. C3 · 模块 2：全局顶栏 TopBar

### 5.1 新增（6 个）

```
console/src/cpd/components/TopBar/index.tsx
console/src/cpd/components/TopBar/index.module.less
console/src/cpd/components/TopBar/index.test.tsx
console/src/cpd/components/TopBar/SessionSearch.tsx
console/src/cpd/components/TopBar/SessionSearch.module.less
console/src/cpd/components/TopBar/SessionSearch.test.tsx
```

> 正文多一句：`ChatSidebar/index.tsx` 里的折叠事件监听（`qwenpaw:sidebar-collapsed-changed`）随 C2 一起入库 —— 新文件不切半，且在没有派发方之前它是空转的 no-op；C3 合入后才生效。

### 5.2 部分暂存（5 个）

#### ① `console/src/layouts/MainLayout/index.tsx` —— 在 C2 中间态上叠「顶栏 + mainBody」

```diff
-import Header from "../Header";
+// [ZzNo1|2026-10-29] 原因：顶部区域重构（docs/design/topbar-refactor/PLAN.md） 概述：挂载全局 TopBar 常驻顶栏，旧 Header 同步下线（源码保留不删）
+import TopBar from "@/cpd/components/TopBar";
```
```diff
+        {/* [ZzNo1|2026-10-29] 原因：顶部区域重构（PLAN §4.1 方案A） 概述：TopBar 横跨全宽常驻最顶，内容行下沉至 mainBody */}
+        {/* [ZzNo1|2026-10-30] 原因：设置页侧栏菜单显示时顶栏入口无对应目标 概述：向 TopBar 传入 actionsDisabled 禁用收起/搜索按钮 */}
+        <TopBar actionsDisabled={settingsCenterActive} />
+        <div className={styles.mainBody}>
+          ...侧栏挂载原样搬入...
+          <Layout className={styles.mainContentLayout}>   {/* ← 仍不加 settingsContentShell */}
+            <Content className="page-container">
+              ...内容原样...
+            </Content>
+          </Layout>
+        </div>
```

**关键差异**：C3 的 `<Layout>` 只写 `className={styles.mainContentLayout}`；`settingsCenterActive ? styles.settingsContentShell : ""` 与 SettingsCenter 接线一起留到 C4。

#### ② `console/src/layouts/index.module.less` —— 只取前 2 组改动

- `.mainLayout` `flex-direction: row → column`（含留痕注释）
- 新增 `.mainBody { display:flex; flex:1; min-width:0; min-height:0; }`
- `.mainContentLayout.mainContentLayout` → `margin: 0 8px 8px 0; height: calc(100% - 8px)`（贴顶棚，随 TopBar 才有意义）
- ❌ **不要**带 `.settingsContentShell` 规则（C4 用）

#### ③ `console/src/layouts/index.module.test.ts` —— 整文件（覆盖 C2 那一行）

两个用例按现状改写：`<Header showBrand={...} />` → `<TopBar`；侧栏位置用例改为 `TopBar → mainBody → ChatSidebar → mainContentLayout` 顺序，并新增 `.mainBody {` 断言。

#### ④⑤ `console/src/locales/zh.json` / `en.json` —— 追加剩余部分

在本已存在的 `cpd` 对象里补 `topbar` 段，并在文件他处补 3 个 key：

| key | 位置 | 归属说明 |
|---|---|---|
| `cpd.topbar.*`（8 个） | 文件尾 `cpd` 对象内 | TopBar / 搜索浮层文案 |
| `common.restore` | `common` 段 | 窗口三键，旧 locales 缺失（PLAN §4.6 勘误） |
| `os.minimize` / `os.zoom` | `os` 段 | 同上 |

### 5.3 验证

```bash
cd console && npx tsc -b --noEmit
npx vitest run src/cpd/components/TopBar src/layouts/index.module.test.ts
```

---

## 6. C4 · 模块 3：设置侧栏 SettingsSidebar

### 6.1 新增（4 个）

```
console/src/cpd/pages/SettingsCenter/SettingsSidebar/index.tsx
console/src/cpd/pages/SettingsCenter/SettingsSidebar/index.module.less
console/src/cpd/pages/SettingsCenter/SettingsSidebar/index.test.tsx
console/src/cpd/pages/SettingsCenter/SettingsSidebar/index.module.test.ts
```

### 6.2 整文件暂存（6 个）

```
console/src/pages/SettingsCenter/index.tsx                # 内联 aside → SettingsSidebar；图标 18→16
console/src/pages/SettingsCenter/index.module.less        # 删死类 + .body 列宽 auto + .content 卡几何 + 滚动条隐藏
console/src/pages/SettingsCenter/index.test.tsx           # 删桌面搜索断言 3 处 + 删 1 个用例
console/src/pages/SettingsCenter/index.module.test.ts     # 删 48vh 断言 + 删 2 个旧样式用例
console/src/pages/SettingsCenter/SettingsAgentSelector.tsx       # 选项精简为图标+名称
console/src/pages/SettingsCenter/SettingsAgentSelector.test.tsx  # backend 断言改「不可见」守卫
```

### 6.3 部分暂存（2 个）

#### ① `console/src/layouts/MainLayout/index.tsx` —— 恢复最终形态

只差一处：`<Layout className={styles.mainContentLayout}>` → 模板字符串条件类

```diff
+          {/* [ZzNo1|2026-10-28] 原因：设置侧栏 v1.2 手测反馈#1 概述：设置视图表面卡去边框线与外边距，圆角改由设置页内容卡承担 */}
+          <Layout
+            className={`${styles.mainContentLayout} ${
+              settingsCenterActive ? styles.settingsContentShell : ""
+            }`}
+          >
```

改完这一处，文件内容即等于当前工作区。

#### ② `console/src/layouts/index.module.less` —— 追加 `.settingsContentShell`

```less
.mainContentLayout.mainContentLayout.settingsContentShell {
  margin: 0;
  height: 100%;
  border: 0;
  border-radius: 0;
  background: transparent;
}
```

### 6.4 验证

```bash
cd console && npx tsc -b --noEmit
npx vitest run src/pages/SettingsCenter src/cpd/pages/SettingsCenter
```

---

## 7. 执行前建议的一处清理（非提交内容）

`console/src/layouts/MainLayout/index.tsx` 有 2 处编辑残留空行，是唯一一个非 CRLF 原因触发 prettier 告警的文件（用 `--end-of-line auto` 复跑，其他 3 个交叉文件只是 CRLF 存量现象）：

- `<Content` 与 `className="page-container"` 之间
- `path={r.path}` 与 `element={` 之间；顺带把 `<Content\n  className="page-container"\n>` 收成单行

改完 prettier 即通过（已实测）。**建议切提交前先改**，否则噪音会被带进 C3 的 diff，三版中间态也更难对照。

---

## 8. 保持未提交的改动（原 C0）

按你的裁决，这批「本地多检出发」改动不进版本库，留在工作区：

```
.gitignore
mise.toml                        (新增)
scripts/dev-up.sh                (新增)
scripts/dev-up.bat               (新增)
console/vite.config.ts           (devPort 5888 / proxy 8089)
console/src-tauri/tauri.conf.json (devUrl 5888)
console/src/api/config.ts        (8088→8089)
src/qwenpaw/constant.py          (DEFAULT_API_PORT)
src/qwenpaw/agents/tools/agent_management.py
src/qwenpaw/app/channels/voice/channel.py
src/qwenpaw/browser/control_link/chrome/ws_handler.py
src/qwenpaw/cli/*.py             (11 个：app_cmd / auto / cron_cmd / doctor_checks /
                                  doctor_fix_runner / http / hub_cmd / main /
                                  process_utils / shutdown_cmd / update_cmd)
```

**副作用提醒（不影响提交，但会影响你本地的 `git status`）**：这 22 个文件在 C1–C4 全部提交后会作为「未暂存改动」长期留在工作区。若你希望提交历史干净，可在模块提交完成后用 `git stash push -m "local dev ports"` 暂存它们；但因为 `.gitignore` 也在其中（未提交），stash 后 `console/src/cpd/design` 会重新变回「未忽略」，**别在 D 提交之前 stash**。

**另**：`console/prototype/`（`design-spec.md` + `design-system.html`）不属于三模块，本方案未纳入。若要入库，建议并进 D 提交或单独 `docs(console)` 提交。

---

## 9. 切分后的自检清单

1. 每个提交后 `git status` 应只剩下一阶段该有的未暂存文件，不出现「本提交外的新增文件被顺手带走」。
2. 每个提交后 `npx tsc -b --noEmit` 必须过。（C2 中间态依据：`ChatSidebar` props 与旧 `Sidebar` 相同、`Header` import 与挂载保留、无悬空引用；仍以实跑 tsc 为准。）
3. **C4 完成后 `git diff` 必须为空**（除 §8 那 22 个文件与 `console/prototype/`）—— 这是「拆分无损」的最终校验。
4. 三份 HANDOVER §2.4 记录的是「feat(cpd) + feat(console) 两提交」口径，本次是「一模块一提交」，提交后记得回填 §4 存档表的 commit 列。

---

## 10. 已确认事项

**C1 单列**（2026-11-02 14:38 用户裁决）：品牌紫 / 中性色板 / 弹层圆角作为独立提交，不并入 C2 侧栏提交。

至此本方案全部裁决闭环，可按 §2 → §3 → §4 → §5 → §6 顺序执行。

---

## 11. 五个提交的完整 MSG（可直接 `git commit -F -` 粘贴）

### D · 设计规约

```
docs(cpd): add CPD design reference and vibecoding guide

- console/src/cpd/design/：TraeWork 设计系统（CPD Design/）+ CARD-SPEC.md
  + SIDEBAR-SPEC.md，侧栏 / 顶栏 / 设置侧栏三个组件的样式唯一规范
- console/docs/vibe-coding-guide.md：cpd 隔离区开发规约 v1.1
- console/src/cpd/README.md：cpd 目录约定与归属三问

三者此前被 .gitignore 的 docs / console/src/cpd/design 规则排除，
本次以 git add -f 入库，作为后续组件提交的规范基线。

纯资产与文档，零代码改动。
```

### C1 · 全局视觉令牌

```
chore(console): align default theme with CPD color tokens

- 品牌色橘→紫：tokens.css 亮 #4b3fe3 / 暗 #6a6fff（暗色新增 hover #8894ff），
  App.tsx colorPrimary 兜底、QwenPaw 预设、Chat 默认主题三处同步；
  派生令牌经 color-mix 自动跟随，用户已保存的自定义主题优先级不变
- 中性色板对齐 CPD 新版：Surfaces / Fills / Borders / Text 四组重取值
  （亮 #F5F5F5 / #FFFFFF / #171717 系，暗 #0E0E11 / #18181B / #EDEDED 系），
  新增 --app-disabled-bg / border / text / opacity 四枚
- 弹层圆角 16px→8px（workspace.css，popover / dropdown 共用规则）
- NotificationBell 徽标文字 #23180e→#fff（紫底对比）

影响面：全站视觉（聊天 / 设置 / 侧栏 / 顶栏），组件消费方式零改动，无逻辑改动。
```

### C2 · 聊天侧边栏

```
feat(console): replace legacy sidebar with cpd ChatSidebar

- 新增 cpd/components/ChatSidebar：list / dir 双视图、拖拽调宽 230–300px、
  48px 折叠 rail、会话行五态（异常 / 待审批 / 运行中 / 置顶 / more）、
  AgentSelectorRow 自建下拉、SidebarFoot、AccountModal 迁移；
  配套 hooks（宽度与视图偏好、auth、标题滚动）与 sidebarTokens 常量
- 新增 PointsBalanceCard + api/pointsBalance；快捷设置面板改双卡片布局，
  头像管理 / 功能演示 / GitHub / 关于 / 桌面模式暂由 QUICK_SETTINGS_VISIBLE 隐藏
- 数据层：ChatSpec / ExtendedSession 增 project_dir、project_dir_source、
  project_dir_label、last_turn_outcome；sessionApi 透传 + 2 处存量 lint 清理
- 后端：ChatSummary 四字段（GET /chats 目录解析走 to_thread、每请求一次 agent
  配置）、mark_chat_finished(outcome) 写 chat.meta、task_tracker 采集
  completed / failed / canceled
- 接线：MainLayout 挂载点 <Sidebar> → <ChatSidebar>（props 契约不变），
  旧 Sidebar 源码保留不删；i18n 新增 cpd.sidebar.* 20 键

本提交只换侧栏：顶栏与设置侧栏仍为旧实现。折叠入口随顶栏提交一并合入，
ChatSidebar 侧的事件监听已就位，在此之前空转无害。
```

### C3 · 全局顶栏

```
feat(console): add global topbar and retire legacy header

- 新增 cpd/components/TopBar（32px 常驻，左区收起侧边栏 + 会话搜索，
  右区 Windows 三键占位）+ SessionSearch 贴顶浮层（当前智能体维度、
  标题 / 工作目录本地过滤、↑↓ / Enter / Esc、全屏遮罩 + body 滚动锁定）
- 布局：MainLayout 插 TopBar、内容行下沉 .mainBody，.mainLayout 改
  flex-direction: column；主内容卡去掉顶部 8px 外边距贴顶栏
  （margin 0 8px 8px 0 / height calc(100% - 8px)）
- 旧 Header 下线（Header.tsx / AppBrand.tsx 源码保留不删），
  顶栏 32px 相对原 40px 顶栏净减 8px
- 收起联动：写偏好 + 派发 qwenpaw:sidebar-collapsed-changed，ChatSidebar
  监听同步（不写偏好，避免双写）；设置页经 actionsDisabled 原生禁用两入口
- i18n：cpd.topbar.* 8 键 + 补 common.restore / os.minimize / os.zoom

窗口三键仅 UI 常驻、点击 console.log 占位，壳通信待 Electron 侧接入；
测试断言改为 TopBar → mainBody → ChatSidebar → mainContentLayout 纵向分层契约。
```

### C4 · 设置侧栏

```
feat(console): replace settings inline nav with cpd SettingsSidebar

- 新增 cpd/pages/SettingsCenter/SettingsSidebar：唯一滚动区 + 分组 h2 +
  导航行 + 右缘拖拽手柄 + 品牌紫拖拽指示线；宽度与 ChatSidebar 共享
  偏好 cpd.sidebar.width，i18n 零新增 key（复用 cpd.sidebar.resizeLabel 等）
- SettingsCenter：内联 aside（桌面搜索框、LayoutGroup / motion pill、
  搜索子项、空结果态）整段替换为 <SettingsSidebar/>，菜单数据仍由页面
  计算下发；插件图标 18px→16px 对齐 SIDEBAR-SPEC
- 样式：清理内联侧栏遗留死类，.body 列宽 280px→auto，内容卡几何对齐
  聊天页（8px 外边距 / 22px 圆角 / --app-surface / 滚动条隐藏保留滚动），
  移动端内容卡贴边
- SettingsAgentSelector 选项精简为 Bot 图标 + 名称（去状态点与 backend 小字）
- MainLayout 追加 settingsContentShell 条件类，layouts/index.module.less
  补对应覆盖规则（设置态去表面卡边框线与外边距）

桌面搜索框随内联侧栏移除（移动端 Select 搜索保留）；旧内联侧栏源码可从
基线 3c11e7ee 回切，步骤见 docs/design/settings-sidebar/HANDOVER.md §3。
```

