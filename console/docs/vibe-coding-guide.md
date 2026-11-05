# QwenPaw Console 前端 Vibe Coding 开发规约

> 版本：v1.2 | 生效日期：2026-11-05（v1.1 首版 2026-10-22）| 适用于 `console/` 下全部前端代码改动
>
> 受众：所有参与 Console 前端开发的工程师与 AI 编码代理（vibe coding 工具）
>
> 相关文档：`console/src/cpd/design/CPD Design/`（组件与页面样式唯一规范，见 §5 R-C5）、`console/src/cpd/design/CARD-SPEC.md`（卡片专项规范）、`console/eslint.config.js`（Lint 规则）、`console/package.json`（验证命令）

---

## 0. 一分钟速记（TL;DR）

做任何功能前，先记住六条军规：

1. **新文件只进 `src/cpd/`**：跨页面共用 → `cpd/components/`；页面私有 → `cpd/pages/`；hooks / store / 工具 / API / 类型各归其位（见 §2）。
2. **样式统一遵循 `cpd/design/CPD Design` 设计规约**：组件开发与页面开发的颜色、间距、圆角、字体等一律取 TraeWork token，禁止自造样式值（见 §5 R-C5）。
3. **存量文件只允许"接线"**：路由注册、页面挂载、Provider 注入、i18n 文案（仅改 zh / en 两个语言文件）四类白名单改动；其余一律不动（见 §2.5）。
4. **动存量必留痕**：改动行上方加中文四要素注释 `// [改动人|日期] 原因：… 概述：…`（见 §4）。
5. **完成 = 三门禁全绿**：`npm run lint` + `npm run format:check` + `npm run test:run` 全部通过才允许提交；禁止用 `any`、`@ts-ignore`、注释代码、临时开关 TS / ESLint 配置来"消除"报错（见 §6）。
6. **复用靠 import，不靠复制**：禁止把存量代码复制进 cpd 修改；i18n key 一律 `cpd.` 前缀命名空间（见 §8）。

将本规约注入 AI 编码工具时，直接使用附录 B 的模板。

---

## 1. 总则

### 1.1 三大目标

| 目标           | 含义                                     | 支撑机制                               |
| -------------- | ---------------------------------------- | -------------------------------------- |
| **最小侵入**   | 已有功能与代码不被新开发破坏             | cpd 隔离区 + 接线点白名单（§2）        |
| **全程可溯源** | 每一处存量改动可追到人、日期、原因、任务 | 四要素改动注释（§4）+ 提交规范（§7）   |
| **迭代不耦合** | 后续功能、版本之间互不纠缠，合并成本低   | 单向依赖 + 命名空间隔离 + 防复制（§8） |

### 1.2 核心模型

```
┌─────────────────────────────────────────────────┐
│ 存量代码区（src/components、src/pages、src/stores…）│
│          ↑ 仅接线点可触碰（须留痕）                │
├────────────── 接线点（白名单，§2.5）──────────────┤
│          ↓ 只读复用（import，禁止复制）             │
├─────────────────────────────────────────────────┤
│ cpd 隔离区（src/cpd）：全部新文件落位于此           │
└─────────────────────────────────────────────────┘
```

一句话：**新增收敛于 cpd，存量只接线并留痕，提交前门禁全绿。**

---

## 2. 目录规约：cpd 隔离区

### 2.1 基本规则

- **R-D1**：设计新功能或改造功能时产生的**所有新文件**，统一放在 `console/src/cpd/` 下，禁止散落到 `src/components`、`src/pages` 等存量目录。
- **R-D2**：`cpd/` 与存量目录的划分是"新 vs 旧"，不是"重要 vs 不重要"。存量目录的结构（`components` / `pages` / `features` / `hooks` / `stores`…）只作为 cpd 内部组织的**参照**，不作为新文件落位地。

### 2.2 cpd 完整骨架

```
console/src/cpd/
├── README.md          # 目录说明与索引（本骨架已创建）
├── design/            # 设计规约资产（样式唯一规范，非代码目录）
│   ├── CPD Design/    # TraeWork 设计系统：token / 组件契约 / 图标 / 预览
│   └── CARD-SPEC.md   # 卡片专项设计规范
├── components/        # 跨页面/跨模块共用组件
│   └── <Module>/      # 按功能模块划分，参照 src/components
├── pages/             # 页面私有组件
│   └── <Page>/        # 按页面路由或功能模块层次划分，对应 src/pages
├── hooks/             # 自定义 hooks（useXxx.ts）
├── stores/            # zustand store（xxxStore.ts）
├── utils/             # 纯工具函数
├── api/               # 后端接口封装
├── types/             # 共享类型定义
└── constants/         # 共享常量
```

各目录职责与命名细则见 §3；`design/` 是设计规约资产目录，不承载代码，不参与归属判定；样式文件（`*.module.less`）跟随所属组件，不设独立 styles 目录；i18n 文案不落 cpd（见 §2.5 白名单第 4 条）。

### 2.3 归属判定

新增一个文件时，按顺序自问：

1. 是 React 组件吗？
   - **被 ≥ 2 个页面/模块使用**（或明确规划为共用）→ `cpd/components/<Module>/`
   - **仅服务单一页面或功能模块** → `cpd/pages/<Page>/`，内部再按路由或功能子模块分层（对应 `src/pages` 的层次，如 `src/pages/Settings/Models` → `cpd/pages/Settings/Models`）
2. 是 hook → `cpd/hooks/`；是 store → `cpd/stores/`；是接口封装 → `cpd/api/`；是纯类型 → `cpd/types/`；是常量 → `cpd/constants/`；是纯函数 → `cpd/utils/`。
3. 仍然拿不准 → 放 `cpd/pages/<Page>/` 就近服务功能，待第二个使用方出现时**再上提**到 `cpd/components/`（上提属于 cpd 内部移动，无需留痕注释）。

`<Module>` / `<Page>` 内部组织参照 `src/components` 现状：简单组件为单目录（`Xxx/index.tsx` + `Xxx/index.module.less` + `Xxx/index.test.tsx`），复杂组件可含子组件子目录（参照 `src/components/Chat/ToolCards`）。

### 2.4 依赖方向（防耦合核心）

- **R-DEP1**：cpd 模块 **可以 import** 存量模块（只读复用：组件、hooks、utils、types 等）。
- **R-DEP2**：存量模块 **禁止 import** cpd 模块。唯一例外是 §2.5 接线点白名单。
- **R-DEP3**：cpd 内部依赖必须单向：`pages → components → hooks/stores/utils/api`；`types/`、`constants/` 可被任意层引用。禁止循环依赖（ESLint import 插件未配置时靠人工 + code review 把关）。
- **R-DEP4**：接线点数量最小化——一个功能 ideally 只产生 1-3 处存量改动（路由 + 挂载/菜单 + 文案）。超过 10 行的存量 diff 应先自查是否违反最小侵入原则。

依赖方向图：

```
cpd/pages ──→ cpd/components ──→ cpd/hooks / stores / utils / api
    │                │
    └──── import ────┴──→ 存量代码（只读复用）
                          ↑
              存量 → cpd 仅限接线点（白名单）
```

### 2.5 接线点白名单

允许触碰存量文件的四类场景（**必须**满足 §4 留痕要求，i18n 见豁免说明）：

| #   | 场景                         | 典型文件                                     | 说明                                                                                                                                                                                                      |
| --- | ---------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 路由注册                     | `src/layouts/registry/builtinRoutes.tsx`     | `lazyImportWithRetry` 懒加载 + 路由元信息，参照既有写法                                                                                                                                                   |
| 2   | 页面挂载 / 菜单项            | 页面容器、`src/layouts/` 下相关注册处        | 把 cpd 组件挂到既有页面槽位                                                                                                                                                                               |
| 3   | 全局 Provider / Context 注入 | `src/App.tsx`、`src/contexts/`               | 新增全局能力时，仅追加注入行                                                                                                                                                                              |
| 4   | i18n 文案                    | `src/locales/zh.json`、`src/locales/en.json` | **只改中文、英文两个语言文件**。**注释豁免**（JSON 语法不支持注释），溯源依赖 §7 提交规范；key 必须用 `cpd.` 前缀命名空间（如 `cpd.sessionExport.title`），保证文案在共享文件中天然聚块、可整体辨识与迁移 |

白名单之外的存量改动（修复存量 bug、重构等）不属于本规约禁止范围，但必须走 §4 完整留痕，且大改动需先报备（§8 R-C3）。

---

## 3. 命名规约

参照《阿里巴巴前端开发规约》与腾讯云前端规范的通行实践，并结合本项目现状对齐（存量目录即事实标准）：

| 对象                       | 规则                                               | 示例                                             | 项目现状依据                           |
| -------------------------- | -------------------------------------------------- | ------------------------------------------------ | -------------------------------------- |
| 目录（组件/页面/功能模块） | 大驼峰 PascalCase                                  | `cpd/components/SessionExport/`                  | `src/components/AgentSelector/`        |
| 组件文件                   | PascalCase；目录式组件用 `index.tsx`               | `SessionExport.tsx` 或 `SessionExport/index.tsx` | `ThemeToggleButton/index.tsx`          |
| 页面组件                   | PascalCase，推荐 `Page` 后缀                       | `SessionExportPage`                              | `builtinRoutes.tsx` 中 `ChatPage` 等   |
| 组件导出                   | `export default function PascalName()`             | `export default function ThemeToggleButton()`    | 全项目惯例，且为懒加载 `lazy()` 所必需 |
| hooks                      | `use` 前缀 + 小驼峰，文件同名                      | `useSessionExport.ts`                            | `src/hooks/useAutoSave.ts`             |
| zustand store              | 小驼峰 + `Store` 后缀，文件同名                    | `sessionExportStore.ts`                          | `src/stores/agentStore.ts`             |
| utils / api                | 小驼峰文件名                                       | `exportFormat.ts`                                | `src/utils/` 惯例                      |
| 类型 / 接口                | PascalCase，**不加** `I` 前缀；Props 用 `XxxProps` | `SessionExportOptions`、`SessionExportProps`     | 阿里规约（避免与类型系统混淆）         |
| 布尔变量与 props           | `is` / `has` / `should` / `can` 前缀               | `isVisible`、`hasFooter`                         | 阿里规约                               |
| 常量                       | UPPER_SNAKE_CASE                                   | `MAX_EXPORT_COUNT`                               | 通行惯例                               |
| 常量文件                   | `constants.ts` 或按域 `xxxConstants.ts`            | `exportConstants.ts`                             | `src/constants/`                       |
| 样式                       | `Xxx.module.less`（CSS Modules），类名 camelCase   | `SessionExport.module.less` 内 `.headerTitle`    | `InlineMarkdown.module.less`           |
| 测试                       | 与被测文件同名 + `.test.ts(x)`，同目录             | `SessionExport.test.tsx`                         | 全项目惯例                             |
| i18n key                   | 小驼峰点分层级，cpd 功能必须 `cpd.` 前缀           | `cpd.sessionExport.confirmTitle`                 | 参照 `theme.light` 层级风格            |
| 路由 key                   | `cpd.<key>` 命名空间                               | `cpd.sessionExport`                              | 对齐 `core.<key>` 惯例                 |

补充细则：

- **N-1**：文件名禁止空格、中文、拼音、缩写歧义（`Btn`→`Button`；`Mgr`→`Manager`）。
- **N-2**：一个目录式组件一个职责；超过 300 行的组件应拆分子组件。
- **N-3**：import 路径统一使用 `@/` 别名（tsconfig 已配置 `@/* → src/*`），如 `@/cpd/components/SessionExport`；cpd 内部相对层级 ≥ 2 时也用 `@/cpd/...`，避免 `../../../`。
- **N-4**：事件处理函数 `onXxx`（props 回调）/ `handleXxx`（内部函数）；渲染函数 `renderXxx`。

---

## 4. 改动注释规约（存量文件留痕）

### 4.1 触发条件

对 `src/cpd/` 之外**任何已有文件**的修改（含白名单接线点），都必须追加改动注释。cpd 内部新建文件无需此注释（文件本身就是新增，git 可溯源），但推荐在文件头写模块说明注释。

### 4.2 四要素格式（必须中文）

```
// [<改动人>|<YYYY-MM-DD>] 原因：<为什么改> 概述：<改了什么>
```

- 注释**必须使用中文**（改动人、原因、概述均为中文）。
- **改动人硬性约束（2026-11-05 用户裁决）**：改动人**必须使用 git 账号名**，**禁止使用应用 / 工具 / 产品名称**（如 WorkBuddy、Cursor、Copilot 等）。AI 辅助生成的改动同样以**执行人的 git 账号**署名——注释里出现应用名称一律视为不合格，code review 直接打回。
- 任务/需求编号不写入行内注释，统一由 §7 提交规范的 commit message 承载。

正例（`src/layouts/registry/builtinRoutes.tsx`）：

```tsx
// [张三|2026-10-22] 原因：接入会话导出功能页面 概述：新增 cpd/pages/SessionExport 懒加载与路由注册
const SessionExportPage = lazyImportWithRetry("@/cpd/pages/SessionExport");
```

反例（不合格）：

```tsx
// [CPD|张三|2026-10-22|需求#123] 原因：接入会话导出功能页面 概述：新增懒加载与路由注册
// 新增路由
// [zhangsan|2026-10-22] reason: add route summary: lazy import
const SessionExportPage = lazyImportWithRetry("@/cpd/pages/SessionExport");
```

> 反例问题：第一行带 `CPD` 标记与任务号（本规约 v1.1 起不再使用）；第二行缺改动人、日期、原因；第三行注释为英文——均无法满足中文溯源要求。

### 4.3 注释位置规则

- **行级/块级改动**：注释紧邻改动处**上方一行**；同一文件多处改动各自独立标注。
- **单文件单次改动 ≥ 20 行**（重构级）：除行级注释外，在文件头部追加变更记录块，按时间倒序累加：

```tsx
/**
 * builtinRoutes.ts — ...
 *
 * 变更记录：
 * - [张三|2026-10-22] 接入会话导出页面路由（+6 行）
 * - [李四|2026-11-05] 修复路由守卫顺序（+3 -2 行）
 */
```

### 4.4 边界情形

- **删除代码**：直接删除，禁止"注释掉保留"——死代码会误导后续 AI 生成上下文；溯源交给 git 历史与 §7 提交规范。
- **JSON / locales**：语法不支持注释，豁免行内注释（§2.5 第 4 条），靠 commit message 中任务号溯源，且 key 用 `cpd.` 前缀自聚类；文案只需修改 `zh.json` 与 `en.json` 两个文件。
- **纯格式化**（prettier 自动改动）：无需注释，但应独立成 commit，不与功能改动混合。

---

## 5. 编码规约（AI 高频出错点清单）

以下条款是 vibe coding 场景中 AI 最常违反、且直接导致 `tsc` / `lint` 门禁变红的规则：

- **R-C1 语言与类型**：TS 校验**严格遵循 console 前端现有配置**（`tsconfig.app.json`：`strict` + `noUnusedLocals` + `noUnusedParameters`；`eslint.config.js`：ts recommended）——禁止在开发期间以任何理由临时关闭、放宽、注释这些校验配置，事后再恢复；校验配置的任何变更都属于存量改动，需按 §4 留痕并经团队评审。禁止 `any`（eslint `no-explicit-any` 为 error）；确需宽类型用 `unknown` + 收窄。禁止 `@ts-ignore`；`@ts-expect-error` 仅在注明原因时允许。
- **R-C2 未使用变量即报错**：生成代码中的临时变量、未使用 import、未使用函数参数会被 `tsc -b` 直接判死。提交前自查 import 列表；占位参数用 `_` 前缀。
- **R-C3 组件形态**：函数组件 + hooks；禁止 class 组件；组件必须 PascalCase 命名（React Hooks lint 规则依赖此约定）；`export default function`（懒加载必需）。
- **R-C4 状态管理**：组件私有状态用 `useState`；跨组件状态新建 `cpd/stores/xxxStore.ts`（zustand，对齐存量 store 写法）；props 传递 ≤ 2 层，更深改用 store 或 children 组合。
- **R-C5 样式**：组件开发与页面开发的样式**统一遵循 `src/cpd/design/CPD Design`（TraeWork 设计系统）设计规约**——颜色、间距、圆角、字体、阴影等一律使用其 token（`design/CPD Design/colors_and_type.css` / `css.json`），禁止自造样式值或硬编码颜色；组件样式参照其组件契约（`components/*.json`）与预览页（`preview/`）；卡片类 UI 另须遵循 `design/CARD-SPEC.md` 专项规范。双主题通过根元素 `data-theme="dark"` 切换语义 token 实现，**禁止按主题在组件 CSS 里写分支**。实现上一律 CSS Modules（`Xxx.module.less`），类名 camelCase；禁止内联 `style`（动态计算值除外）；禁止新增全局样式（`.less` 非 module 文件）。
- **R-C6 国际化**：用户可见文案一律 `t()` + i18n key；新增 key **只需同步修改 `src/locales/` 下 `zh.json` 与 `en.json` 两个语言文件**（中文、英文），其余语言文件不要求维护；禁止硬编码中文/英文文案。
- **R-C7 依赖纪律**：优先复用已有依赖（antd 5、ahooks、dayjs、lucide-react、zustand、react-markdown 等）；新增 npm 依赖前必须评估必要性（体积、维护状态、license）并在任务中报备，禁止为单点功能引入大型库。
- **R-C8 错误处理**：所有 `await` 调用必须有错误分支（try/catch 或 `.catch`），错误以用户可感知方式反馈（antd message/notification），禁止静默吞异常。
- **R-C9 无障碍**：可交互元素保留 `focus-visible` 样式；纯图标按钮必须有 `title` 属性（WCAG AA 通行要求，原 design-spec §4.4 同源）。
- **R-C10 注释语言**：cpd 新文件的代码注释使用中文（团队溯源效率优先）；改动注释按 §4 中文四要素。

---

## 6. 验证规约（完成的定义，DoD）

### 6.1 提交前必跑命令（在 `console/` 目录下）

| 命令                   | 内容                                                     | 通过标准                       |
| ---------------------- | -------------------------------------------------------- | ------------------------------ |
| `npm run lint`         | ESLint 9（react-hooks / react-refresh / ts recommended） | 0 error（warning 尽量为 0）    |
| `npm run format:check` | `tsc -b --noEmit`（全量类型检查）+ `prettier --check .`  | 全部通过，无输出差异           |
| `npm run test:run`     | vitest 全量单测                                          | 不新增失败用例；新组件用例通过 |

涉及路由注册、构建配置、依赖变更时，追加：

| 命令            | 内容                                              |
| --------------- | ------------------------------------------------- |
| `npm run build` | `tsc -b && vite build` + monaco-css / bundle 校验 |

### 6.2 "完成"的硬定义

> **以上命令全部通过 + 功能自测通过（`npm run dev` 手动验证）= 完成。**
> 三门禁任何一项不通过，禁止宣称完成、禁止提交、禁止合入——否则他人拉取代码即 TS 标红、项目启动报错。

### 6.3 禁止的"绕门"行为

- 用 `as any` / `@ts-ignore` / 删除类型定义消除类型报错；
- 注释掉报错的测试用例或直接 `.skip`；
- 放宽 eslint 规则 / 修改 tsconfig 严格度——**包括"临时关闭 → 开发 → 完成后恢复"的开关式操作**（R-C1），任何时刻的配置绕行都会让门禁失真；
- "我本地是好的"式口头验证（本地环境差异不是门禁豁免理由）。

类型报错的正确处置：修类型、修实现；确属三方库类型缺陷，用最小范围 `@ts-expect-error // 原因: xxx` 并在 code review 中说明。

---

## 7. 提交规约

- **R-S1**：遵循 Conventional Commits（项目现状）：`feat` / `fix` / `refactor` / `docs` / `chore` / `test` + 英文 scope。
- **R-S2**：scope 约定——cpd 新增代码用 `feat(cpd): ...`；存量接线改动用 `feat(console): ...` / `fix(console): ...`；两者**分 commit 提交**，保证存量 diff 可单独 review。
- **R-S3**：commit message 必须携带任务号（如 `feat(cpd): add session export panel (需求#123)`），这是 JSON 等无法行内注释文件的唯一溯源通道。
- **R-S4**：一个 commit 一个功能点；禁止"顺手"混入无关存量改动。
- **R-S5**：功能分支命名 `feat/cpd-<功能名>`（如 `feat/cpd-session-export`）；合入前必须通过 §6 全部门禁且经人工 code review（AI 生成代码必须经人确认后合入）。

---

## 8. 防耦合与版本合并机制

- **R-V1 平行演进**：cpd 是独立演进区。跨版本合并时，cpd 整体作为新增代码对比迁移；**唯一冲突面收敛到接线点**（路由 / 挂载 / Provider / locales 的 `cpd.` 前缀块），逐处人工 review。
- **R-V2 禁止复制存量代码**：需要存量组件的行为时必须 `import` 复用；存量组件不满足需求时二选一——(a) 在 cpd 内做组合包装（包裹一层适配）；(b) 按 §4 报备后修改存量原件。复制会产生双份漂移，是耦合的最大来源。
- **R-V3 大改报备**：单次改动存量文件超过 50 行、或触碰 `src/components/` 公共组件，必须先在任务/评审中报备获批，再动手。
- **R-V4 命名空间隔离**：所有会进入共享文件的标识符必须带 `cpd` 标识——i18n key 前缀 `cpd.`、路由 key `cpd.<key>`、store 命名含功能域，保证合并时可机械识别整体归属。
- **R-V5 上提路径**：cpd 组件被 ≥ 2 页面使用即上提至 `cpd/components/`；某个 cpd 模块经多个版本验证稳定后，可由团队统一评审**晋升**进存量目录（此时它变为存量，后续改动走留痕规则）。

---

## 附录 A：开发自查清单（Checklist）

提交前逐项打勾：

- [ ] 新文件全部位于 `console/src/cpd/` 下，归属目录符合 §2.3 判定
- [ ] 目录 / 组件 / 文件命名符合 §3 表格（大驼峰 / useXxx / xxxStore / Xxx.module.less）
- [ ] 样式统一遵循 `cpd/design/CPD Design` 设计规约 token，无自造色值 / 间距 / 圆角（R-C5）
- [ ] 存量文件改动仅限 §2.5 白名单，且每处带 §4 中文四要素注释（locales 豁免，靠 commit 溯源）
- [ ] 四要素注释的**改动人使用 git 账号名**（如 `ZzNo1`），未出现任何应用 / 工具 / 产品名称
- [ ] 未复制任何存量代码（R-V2）；未引入未经报备的新依赖（R-C7）
- [ ] 用户可见文案全部走 i18n，`zh.json` 与 `en.json` 两个文件同步补齐，key 带 `cpd.` 前缀
- [ ] `npm run lint` 通过
- [ ] `npm run format:check` 通过
- [ ] `npm run test:run` 通过（新组件带 `.test.tsx`）
- [ ] commit 拆分符合 R-S2/R-S3，message 带任务号

## 附录 B：AI 编码工具注入模板（可直接粘贴）

将以下内容粘贴到 AI 工具的规则文件 / 系统提示（Cursor rules、CLAUDE.md、WorkBuddy 项目规约等）：

```
你是 QwenPaw Console（React 18 + Vite + TS strict + antd 5 + zustand）的前端开发者，严格遵守：
1. 所有新文件放 console/src/cpd/：跨页面共用组件→cpd/components/<Module>/；页面私有→cpd/pages/<Page>/（层次对应 src/pages）；hooks→cpd/hooks（useXxx.ts）；store→cpd/stores（xxxStore.ts）；接口→cpd/api；类型→cpd/types；常量→cpd/constants；工具→cpd/utils。
2. 命名：目录与组件大驼峰 PascalCase；组件 export default function PascalName()；样式 Xxx.module.less + camelCase 类名；测试同名 .test.tsx 同目录；import 用 @/ 别名。
3. 样式统一遵循 console/src/cpd/design/CPD Design（TraeWork 设计系统）：颜色/间距/圆角/字体一律用其 token，禁止硬编码色值与自造样式值；卡片类 UI 遵循 design/CARD-SPEC.md；深色主题靠根元素 data-theme="dark" 切换 token，禁止按主题写 CSS 分支。
4. 修改存量文件（cpd 之外）仅限接线白名单：路由注册(builtinRoutes.tsx)、页面挂载、Provider 注入、i18n 文案；i18n 只改 src/locales/zh.json 与 src/locales/en.json 两个文件，key 必须 cpd. 前缀；非 JSON 文件必须在改动行上方加中文注释：// [<改动人>|<日期>] 原因：<...> 概述：<...>；**改动人必须写 git 账号名（如 ZzNo1），禁止写应用 / 工具 / 产品名称（如 WorkBuddy）**。
5. 禁止：any、@ts-ignore、class 组件、内联 style、硬编码文案、新增全局样式、复制存量代码、注释掉代码保留。TS 校验严格遵循 console 现有配置（strict + noUnusedLocals + noUnusedParameters），禁止开发期间临时关闭/放宽配置再恢复。
6. 完成定义（缺一不可）：cd console && npm run lint && npm run format:check && npm run test:run 全部通过；涉及路由/构建再跑 npm run build。禁止用类型断言或放宽规则消除报错，必须修根因。
完整规约见 console/docs/vibe-coding-guide.md。
```

## 附录 C：示例——新增「会话导出」功能

**第 1 步：新文件落位（全部在 cpd，无需注释）**

```
console/src/cpd/
├── components/SessionExport/            # 跨页面共用（Chat 与 Files 都要用）
│   ├── index.tsx                        # export default function SessionExport
│   ├── index.module.less
│   └── index.test.tsx
├── pages/SessionExport/                 # 页面私有部分
│   └── SessionExportPage.tsx
├── hooks/useSessionExport.ts
├── stores/sessionExportStore.ts
├── api/sessionExportApi.ts
└── types/sessionExport.ts
```

> 组件样式（`index.module.less`）中的颜色 / 间距 / 圆角等取值一律来自 `design/CPD Design` 的 token，卡片布局遵循 `design/CARD-SPEC.md`。

**第 2 步：路由接线（存量文件，留痕）**

```tsx
// src/layouts/registry/builtinRoutes.tsx
// [张三|2026-10-22] 原因：接入会话导出页面 概述：新增懒加载与路由注册
const SessionExportPage = lazyImportWithRetry("@/cpd/pages/SessionExport");
```

**第 3 步：i18n 文案（存量 JSON，注释豁免，key 自聚类，只改中英两个文件）**

```jsonc
// src/locales/zh.json
{
  "cpd": {
    "sessionExport": {
      "title": "导出会话",
      "confirmTitle": "确认导出当前会话？"
    }
  }
}
```

```jsonc
// src/locales/en.json
{
  "cpd": {
    "sessionExport": {
      "title": "Export Session",
      "confirmTitle": "Export the current session?"
    }
  }
}
```

**第 4 步：门禁验证**

```bash
cd console
npm run lint && npm run format:check && npm run test:run
```

**第 5 步：分 commit 提交**

```
feat(cpd): add session export components and store (需求#123)
feat(console): wire session export route and locales (需求#123)
```

## 附录 D：相关文档索引

| 文档                                  | 内容                                                            |
| ------------------------------------- | --------------------------------------------------------------- |
| `console/src/cpd/design/CPD Design/`  | TraeWork 设计系统：样式 token / 组件契约 / 图标（样式唯一规范） |
| `console/src/cpd/design/CARD-SPEC.md` | 卡片专项设计规范（卡片类 UI 必读）                              |
| `console/eslint.config.js`            | Lint 实际生效规则                                               |
| `console/package.json`                | 验证命令 script 定义                                            |
| `docs/console-refactor-review.md`     | 存量前端架构评审背景                                            |
| `console/src/cpd/README.md`           | cpd 目录速查（指向本规约）                                      |

---

## 变更记录

| 版本 | 日期       | 变更                                                                                                                                                         | 作者                                     |
| ---- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| v1.0 | 2026-10-22 | 首版：cpd 隔离区、命名、留痕、门禁、提交、防耦合全量条款                                                                                                     | WorkBuddy（AI 辅助起草，待团队评审定稿） |
| v1.1 | 2026-10-22 | 样式统一遵循 cpd/design/CPD Design 规约；i18n 只改 zh/en 两个文件；改动注释改为中文四要素（去掉 CPD 标记与任务号）；R-C1 明确禁止临时开关 TS/ESLint 校验配置 | 按团队反馈修订                           |

| v1.2 | 2026-11-05 | §4.2 新增**改动人硬性约束**：必须使用 git 账号名（如 `ZzNo1`），禁止使用应用 / 工具 / 产品名称（AI 辅助改动同样以执行人 git 账号署名）；附录 A 自查清单与附录 B 注入模板同步 | 按用户裁决修订 |
