# QwenPaw Console — refactor2 重构原型 HANDOVER

> **用途**：本文件是 refactor2 原型的交接文档。新会话先读完本文件再动手。
> **交付位置**：`E:\AI\github\QwenPaw\docs\design\refactor2\`
> **资源版本号**：`?v=20261019b`（每次改动共享资源必须递增；此前为 `?v=20261019a`）
> **完成日期**：2026-10-19（三十二轮反馈修订；规范真源为 `TraeWorkDesign/`）
> **配套规范**：`SIDEBAR-SPEC.md`（侧栏，11 节）· `CARD-SPEC.md`（卡片，v1.5，10 节）· 二者均已并入 `TraeWorkDesign/design-system-overview.html` 第 08 / 09 章
> **无头验证**：`verify-sidebar.js`（208 断言）· `verify-card.js`（72 断言）

---

## 0. 一句话说明

以 **TraeWork Design System** 为骨架、**QwenPaw Design System.pdf** 为主题色唯一来源，
对 `docs/design/refactor-page/` 的五页排版做一次规范对齐重构，产出可交互 HTML 原型。

**`refactor-page/` 下任何文件均未改动**（时间戳仍为 2026-10-11，可核）。

---

## 1. 需求核心点（从 refactor-page 抽取的排版骨架）

refactor2 **只借结构与交互，不搬配色**（沿用 refactor-page HANDOVER §5.1 的血泪教训）：

| 层 | 从 refactor-page 继承的排版核心 |
|---|---|
| 外壳 | 窗口标题栏 + 侧边栏 = 左侧一体壳；右侧圆角页面卡浮在灰画布上 |
| 侧栏 | 主视图（新建对话 / 4 项导航 / 会话双粒度分组 / 底栏齿轮）与设置视图（3 组 19 项 + 返回应用）两套 |
| 页面骨架 | 面包屑 → 页面级标题 + 描述 + 右侧操作 → 内容区→ 吸底操作栏 |
| 页面内容 | chat：消息流 + 思维链 + 工具卡 + 五态任务行 + 审批卡 + 引用 + 输入框<br>cron：KPI + 筛选 + 列表/日历双视图 + 执行记录弹窗 + 分页<br>models：默认 LLM 条 + 搜索行 + 云端/本地双 Tab + 提供商卡片网格<br>agent-config：5 Tab + 分组表单卡 + 吸底操作栏<br>settings：8 个内容面板 + 通用回填卡 |

---

## 2. 规范裁决（本版的核心决策，已与用户逐项确认）

用户规则：**主题颜色以 PDF 为准，其余一律遵循 TraeWork，不引入任何第三方设计规约。**
两套规范在以下四处硬性互斥，裁决结果如下：

| # | 冲突点 | PDF 口径 | TraeWork 口径 | **refactor2 采用** |
|---|---|---|---|---|
| 1 | 圆角 | 四级 chip6 / control8 / **card10 / window14** | 三级 **card12** / control8 / tag4-6，明令 radius-16+ 不得用于常规组件 | **TraeWork** |
| 2 | 阴影 | 四级 hairline，页面卡 ring+投影浮起 | 「除非组件已定义否则避免投影」 | **TraeWork**（卡片/页面卡全无投影） |
| 3 | 选中态 | accent-soft 底 + 主色文字 | 「中性叠加，不要对通用选中使用品牌填充」 | **TraeWork** |
| 4 | 深色模式 | 给了完整Dark 色板 | `@light-only`，不加主题切换 | **TraeWork**（仅浅色） |
| 5 | 正文基准 | 13px（VS Code 口径） | body-base **14px/20px** | **TraeWork** |
| 6 | 品牌CTA | — | 每屏最多一个品牌 CTA | **TraeWork**（chat 发送按钮因此降级为中性） |

> PDF 的accent 主色 `#4B3FE3` 与 TraeWork 的 `--bg-brand` **恰好同值**，品牌色天然一致，无需覆盖。

---

## 3. 目录结构

```
docs/design/refactor2/
├── index.html原型索引（5 页入口 + 主题色卡 + 改动对照表）
├── pages/
│   ├── chat.html              会话 · 聊天
│   ├── cron-jobs.html         定时任务
│   ├── models.html            模型
│   ├── agent-config.html      运行配置
│   └── settings.html设置中心
└── assets/
    ├── tw-tokens.css          ★ 令牌出口唯一 + TraeWork .ds-* 组件类
    ├── shell.css              ★ 应用外壳（窗口栏 / 侧栏 / 页面卡 / 页头）
    ├── shell.js               ★ 外壳运行时（侧栏渲染 + 交互 + initShell）
    ├── icons.js               TraeWork 本地 SVG 内联图标模块（63 个）
    ├── chat.css               聊天页私有
    ├── cron.css               定时任务页私有
    ├── models.css             模型页私有
    └── agent-config.css       运行配置 / 设置页私有
```

标★ 的是共享层，改动会影响全部页面。

---

## 4. 令牌映射（主题色来自 PDF）

| 类别 | 变量 | 值 | 来源 |
|---|---|---|---|
| 品牌 | `--bg-brand` / hover / active | `#4B3FE3` / `#6A6FFF` / `#3F31C6` | PDF 01 |
| 品牌柔和 | `--bg-brand-soft` / softer / line | `#E9E8FC` / `#F4F3FE` / `#D5D2F7` | PDF 01 |
| 运行态 | `--cpd-run` / soft | `#624AFF` / `#EAE7FF` | PDF 01（跨色板恒定） |
| 语义 | success / warning / error / info | `#199A4D` / `#EF720D` / `#E3474C` / `#2F74FF` | PDF 01 |
| 语义底| *-surface-l1 | `#E4F4EA` / `#FCEFE1` / `#FBEBEC` / `#E8EFFD` | PDF 01（12% tint） |
| 表面 | canvas / page / panel | `#F1F2F3` / `#FAFAFB` / `#FFFFFF` | PDF 02 |
| 表面 | inset / field | `#F7F8F9` / `#F2F2F3` | PDF 02 |
| 叠加| overlay l1 / l2 / l3 | `#F4F5F6` / `#E7E9EB` / `rgba(115,115,115,.16)` | PDF 02 |
| 文字 | default / secondary / tertiary | `#1F2124` / `#626568` / `#9A9DA3` | PDF 02 |
| 描边 | l1 / l2 / l3 | `#ECEDEF` / `#E0E2E5` / `#C4C7CB` | PDF 02 |

---

## 5. TraeWork 纪律落地清单（逐条可核）

| 纪律 | 落地方式 |
|---|---|
| **三级圆角** | 卡/弹窗/页面卡 12 · 按钮/输入/菜单 8 · 标签/小控件 4 · 头像/状态点 999。无10/14/16档 |
| **1px 描边** | 全部恒为 1px，强弱只由 l1/l2/l3 alpha 区分。表格分隔线用 `inset box-shadow` 而非 border |
| **无投影** | 卡片、页面卡、聊天块全部 `box-shadow: none`；仅 dialog / menu / toast（浮层）保留契约自带投影 |
| **灰画布白内容** | 壳 `#F1F2F3` → 页面卡 `#FAFAFB` → 内容卡 `#FFFFFF`，三级明度递进，靠描边+明度分层 |
| **不嵌套容器** | 卡片内用分隔线与间距区分，绝不 `.ds-card` 套 `.ds-card` |
| **中性叠加选中** | 侧栏项/标签页/分页/菜单选中一律 `--bg-overlay-l2` + ink-1 文字；tab 下划线用 `--icon-default`（黑），非品牌色 |
| **品牌色稀缺** | 每屏仅一个品牌 CTA（页面操作区的主按钮）。chat 的发送按钮降级为中性 |
| **一页一标题** | 只有 `.page-title` 一个页面级标题，内部区域不加解释性标题 |
| **Stat/KPI 强制模式** | 图标 tile 居左（40px，`--radius-8` 锐 tile）+ 右对齐文字块（label/value/delta）+ delta 为状态胶囊 |
| **筛选栏强制模式** | `ds-filterbar`：紧凑单行、行内 `label+control`、控件最小 150px、操作 `margin-left:auto` 右对齐 |
| **表单标签一致** | 全系统统一行内左置（180px + 1fr 栅格），绝不在同页混用上方堆叠；短提示置于控件下方 |
| **开关纪律** | 拨动即生效、不配保存按钮；行内标签写清对立态（「已开启 · …」/「未开启 · …」） |
| **单选 vs 下拉** | >5 项用 select；2–5 个互斥需并列比较用 radio（工具执行级别 3 项用 radio） |
| **表格纪律** | 吸顶表头 + 行分隔线 + 行内状态标签 + **无斑马纹** + 表格下方**单处**分页 + 行数并入分页区 |
| **动效** | hover/focus 120ms · 状态切换 200ms · 布局展开 300ms；位移≤4px；尊重 `prefers-reduced-motion` |
| **无障碍** | 焦点环用主色 2px outline；纯图标按钮全部带 `aria-label`；装饰图标 `aria-hidden` |
| **图标** | 只用 TraeWork `assets/icons/*.svg`，保留原始几何与 viewBox，统一 `currentColor` 着色，尺寸仅 12/14/16/18/20/24 |
| **仅浅色** | 无 `data-theme` 切换、无 `prefers-color-scheme` 块 |

---

## 6. ⚠️ 实现踩坑（务必阅读）

### 6.1 CSS mask 引外部 SVG 在 `file://` 下被 CORS 全量拦截

最初按 TraeWork SKILL 建议用 `mask-image: url(...)` + `currentColor` 加载 `../../TraeWork Design/assets/icons/*.svg`，
**实测 80 个图标全部加载失败**，控制台刷满：

```
Access to image at 'file:///...TraeWork Design/assets/icons/plus.svg' from origin 'null'
has been blocked by CORS policy
```

**结论**：Chrome 下 `file://` 协议的 SVG 作为 CSS mask 会被当跨源资源拦截。

**修法**：改为**内联 SVG**（与 TraeWork `preview/component-*.html` 的实际做法一致）——
用脚本把所需 SVG 的路径提取进 `assets/icons.js`，`fill` 统一替换为 `currentColor`，
由 `ico(name, size, cls)` 生成完整 `<svg>` 标签。

- 静态 HTML 里的图标位置写作 `<span data-ico="key" data-size="16"></span>`，
  由 `shell.js` 的 `hydrateIcons()` 在 `initShell()` 内统一替换为真实 SVG。
- shell.js 动态模板直接调`ico()`。

### 6.2 `file://` 预览会缓存外部 js/css

三个共享资源引用统一带版本号，**每次改动必须递增**：

```html
<link rel="stylesheet" href="../assets/tw-tokens.css?v=20261013f" />
<link rel="stylesheet" href="../assets/shell.css?v=20261013f" />
<script src="../assets/icons.js?v=20261013f" defer></script>
<script src="../assets/shell.js?v=20261013f" defer></script>
```

`icons.js` 必须排在 `shell.js` **之前**（shell.js 依赖 `ico()`）。

### 6.3 齿轮菜单用 mousedown 而非 blur 关闭

`blur` 早于 `click`，回调里若重建 DOM 会吞掉第一次点击。
本版用 `document` 上的 `mousedown` + 只做 `pop.hidden = true`，不重建侧栏。

### 6.4 浮层必须有明确的定位上下文

`.gear-pop` 是 `position: absolute; bottom: 100%`（向上展开），
若父级 `.sidebar-foot` 缺 `position: relative`，定位会向上冒泡到视口，
`bottom:100%` 便等于「距视口底部 100%」→ 弹窗被推到屏幕外，
**DOM 上确实生成了，但用户完全看不到**，表现为「点击齿轮无反应」。

> 排查这类问题不要只看有无 DOM：先量 `getBoundingClientRect()`，
> 确认它是否真的落在视口内。已在校验基线中加入「齿轮菜单 inViewport」一项。

### 6.5 从 Electron asar 提取资源有 1 字节偏移误差

排查图标来源时解析了 WorkBuddy 的 `app.asar`：
header 结构为 `4B pickle + 4B headerSize + 4B pickle + 4B jsonSize`，文件内容从
`16 + headerSize` 起。按此取出的 SVG / PNG **首字节是垃圾值**（`0x82` / `;`），
导致 SVG 无法按 utf-8 解码、PIL 报 `cannot identify image file`。

**修法**：校验首字节，不是 `<`（SVG）或 `\x89PNG`（PNG）就丢弃 1 字节再解析。

> 注：本次最终未采用 WorkBuddy 的图标（彩色 logo 小尺寸不可读），但这个偏移坑
> 在需要查证第三方应用设计资源时会复现。

### 6.6 彩色填充 logo 不能当功能图标

WorkBuddy 顶栏 logo 是绿色渐变填充 + 白色吉祥物轮廓的**彩色 SVG**。
缩到 16/20px 后白色轮廓与背景融合，糊成一个绿圆点，完全不可辨；
且无法用 `currentColor` 着色，违反 TraeWork「功能性单色图标以 currentColor 蒙版着色」纪律。

**结论**：品牌 logo 与功能图标是两回事。功能图标（折叠、搜索等）一律用单色线性图标。

### 6.7 搜索态不能走整块重渲染

搜索输入时 `rerender()` 会丢焦点。本版只在清空时走 `rerender()`，
输入过程中仅更新列表区（`rerender(false)` 不重建窗口栏）。

---

## 7. 接口

```js
initShell(activeKey, opts)
```

| 参数 | 取值 | 说明 |
|---|---|---|
| `activeKey` | `'skills'` / `'cron'` / `'files'` / `'agents'` / `null` | 主侧栏选中项 |
| `opts.windowTitle` | 字符串 | 写入窗口标题栏 |
| `opts.view` | `'settings'` | 切到设置侧栏 |
| `opts.settingsSel` | 设置项 id | 设置侧栏选中项 |

五页实际调用：

| 页面 | 调用 |
|---|---|
| `chat.html` | `initShell('core.sessions', { windowTitle: '会话 · 重构 console 侧边栏导航结构' })` |
| `cron-jobs.html` | `initShell('core.cron-jobs', { windowTitle: '定时任务' })` |
| `models.html` | `initShell(null, { view:'settings', settingsSel:'models', windowTitle:'模型' })` |
| `agent-config.html` | `initShell(null, { view:'settings', settingsSel:'agent-config', windowTitle:'运行配置' })` |
| `settings.html` | `initShell(null, { view:'settings', windowTitle:'设置' })` |

设置页额外暴露 `window.onSettingsSelect(id)` 供侧栏切换内容面板。
`settings.html` 读取 `?sel=<id>` 定位选中项与内容面板（刷新后保持）。

### 7.1 设置项跳转规则

| 设置项是否有 `href` | 行为 |
|---|---|
| 有（`models` / `agent-config`） | 直接跳对应页面，如 `models.html` |
| 无（如 `security` / `token-usage`） | 跳 `settings.html?sel=<id>`，由该页读参数渲染内容面板 |
| 已在 `settings.html` 上 | 就地切换内容面板，不重载，并用 `history.replaceState` 同步地址栏 |

「返回应用」在业务页（chat / cron-jobs）就地切回主侧栏，其他情况跳 `chat.html`。

---

## 8. 验证方法与基线

### 8.1 无头脚本

```bash
cat > /tmp/v2.js <<'EOF'
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  pg.on('pageerror', e => console.log('PAGEERR:', e.message));
  pg.on('console', m => { if (m.type()==='error') console.log('ERR:', m.text()); });
  await pg.goto('file:///E:/AI/github/QwenPaw/docs/design/refactor2/pages/chat.html');
  await pg.waitForTimeout(700);
  await pg.screenshot({ path: 'E:/AI/github/QwenPaw/docs/design/refactor2/.shots/chat.png' });
  await b.close();
})();
EOF
NODE_PATH=C:/Users/17109/.workbuddy/binaries/node/workspace/node_modules \
  "C:/Users/17109/.workbuddy/binaries/node/versions/22.22.2-6/node.exe" /tmp/v2.js
```

- **必须**带 `NODE_PATH`
- `waitForTimeout(700)` 让defer 脚本执行完
- 验证完**清理** `.shots/` 与临时脚本（它们只是验证产物，不是交付物）

### 8.2 当前基线（六页全部应通过）

| 指标 | 期望 | 实测 |
|---|---|---|
| `sidebar` / `winbar` 底色 | `rgb(241, 242, 243)` | ✅ |
| `.main` 底色 /圆角 / 描边 | `rgb(250,250,251)` / `12px` / `1px rgb(224,226,229)` | ✅ |
| 圆角档位（跨全部组件） | 仅 0/2/4/6/8/10/12/999/50% | ✅ 无越界 |
| 描边宽度（跨全部容器） | 仅 `0px` 或 `1px` | ✅ 无 1.5–2px |
| 卡片/页面卡/指标条 box-shadow | `none` | ✅ |
| 选中态用色 | 无品牌紫（`rgb(75,63,227)`）作文字或底色 | ✅ |
| 正文字号 | `14px / 20px` | ✅ |
| 页面级标题数 | `1`（chat 为沉浸式对话，无页面标题） | ✅ |
| 品牌 CTA | 内容区 ≤ 1 | ✅ |
| 斑马纹 | `0` 行 | ✅ |
| 分页 | 表格下方单处 | ✅ |
| 指标概览条高度 | ≤ 80px | ✅ 73px |
| 目录视图 | 4 目录 / 12 会话，可展开收起 | ✅ |
| 设置项跳转 | 有 href 跳对应页；无 href 跳 `settings.html?sel=` | ✅ |
| 齿轮菜单 | 在视口内可见 | ✅ |
| 图标 | 全部渲染、无占位符残留 | ✅ 侧栏 svg：chat28 / cron28 / models19 / agent-config19 / settings19；全页 `span[data-ico]` = 0 |
| 横向溢出 | `false` | ✅ |
| console error / pageerror | `0` | ✅ |

### 8.3 交互回归（已全部通过）

- 设置侧栏切项 → 标题/描述/内容面板联动；有 href 跳对应页；无 href 带参进设置中心
- 齿轮菜单弹出（在视口内）→「设置中心」切设置侧栏视图
- 设置侧栏「返回应用」就地切回主侧栏
- cron 列表 ⇄ 日历视图切换（35 格）、执行记录弹窗开关、Esc 关闭
- agent-config 5 Tab 切换、单选切换、开关状态文字联动
- chat 思维链折叠、侧栏折叠（→ 72px）、会话搜索（打平为「搜索结果 · N」）
- **目录视图**：4 个目录可展开/收起，展开后显示缩进会话与层级引导线

---

## 9. 第一轮反馈修订（2026-10-12 18:00）

| # | 反馈 | 处理 | 根因 / 说明 |
|---|---|---|---|
| 1 | 顶部折叠/展开按钮样式不对 | `collapse`/`expand` 换成 `Collapse_filetree.svg` / `Expand_filetree.svg`（面板方框+左竖栏，与反馈图一致），仍是 TraeWork 本地图标 | 原 `arrow-collapse.svg` 是斜箭头形状，语义不符 |
| 1 | 删掉定时任务的描述 | 删除 `cron-jobs.html` 的 `.page-desc` | 内容与标题重复，且 TraeWork 要求一页仅一个页面级标题 |
| 2 | 目录视图无法展开会话 | 目录行改为可展开按钮，复用 `grid-template-rows:0fr/1fr` 折叠动画；会话缩进一档 + 左侧细引导线；`aria-expanded` 同步 | 原实现目录行只是静态 `div`，无点击行为 |
| 3 | 齿轮点击无反应 | **给 `.sidebar-foot` 加 `position: relative`** | **真bug**：`.gear-pop` 是 `position:absolute; bottom:100%`，父级无定位上下文 → 相对视口计算 → 弹窗被推到屏幕外 |
| 3 | 设置侧栏未与页面联动 | 有 `href` 的项跳对应页；无 `href` 的项跳 `settings.html?sel=<id>`；`settings.html` 读 URL 参数定位面板；「返回应用」在业务页就地切回主侧栏 | 原实现无 href 的项只弹 toast，从 chat 页点设置项进不去任何页面 |
| 4 | 指标卡体量过大、抢注意力 | 4 张独立大卡 → **单张概览卡 + 4 个紧凑指标项 + 项间1px 分隔线**；去掉 `margin-left:auto` 收紧内部空档 | 高度 100px → **73px**，tile 40→28px，value 24→20px |

> 附带修正：`SB_SESSIONS` 的目录归属字段统一为 `dirId`（曾误用 `dir` 导致目录计数全为 0）。

---

## 10. 第二轮反馈修订（2026-10-12 18:55）

| # | 反馈 | 处理 |
|---|---|---|
| 1 | 删除顶栏的定时任务话术文字 | 删除 `.winbar-page` 与 `.winbar-divider` 及 `WB_PAGE_TITLE` 变量；顶栏只剩折叠+搜索与右侧窗口控件 |
| 1 | 搜索图标移到折叠图标旁 | 搜索按钮/输入框移入 `.winbar-tools`，与折叠按钮同容器（间距 2px）；搜索展开时输入框**原位替换**按钮，不产生跳位 |
| 1 | 折叠图标用 lucide `panel-left` | 采用 TraeWork 本地等价资源 `ViewLeft_line.svg`（圆角矩形 + 左侧竖栏，panel-left 标准形），仍为单色 `currentColor` |

> **图标选型说明**：曾评估直接采用 WorkBuddy 应用的顶栏 logo，实测该 logo 为
> 绿色渐变填充 + 白色吉祥物轮廓的**彩色图形**，缩到 16/20px 后轮廓完全糊成绿点，
> 且无法用 `currentColor` 着色（违反 TraeWork「功能性单色图标用本地 SVG +
> currentColor 蒙版」纪律）。最终按用户裁决「以设计规范为准」，
> 改用 lucide `panel-left` 的本地等价资源。

### 顶栏结构（当前）

```
┌────────────────────────────────────────────────────────────┐
│ [panel-left] [🔍]              [−] [□] [×]│
└────────────────────────────────────────────────────────────┘
  ↑ 折叠开关    ↑ 搜索（同容器，原位互斥）        ↑ 窗口控件
```

---

## 11. 第三轮：TraeWork 规范升级（2026-10-12 19:45）

本轮以「Design2」为工作代号描述这批新约束；该目录现已更名为 **`TraeWorkDesign/`**
（原 `TraeWork Design/` 与 `TraeWork Design2/` 均已合并重命名）。
经 diff 逐文件比对，共 7 处约束变更，已全部对齐：

| # | 新版约束 | 本次处理 |
|---|---|---|
| 1 | `.ds-btn--brand` 变体**删除**，并入 `.ds-btn--primary` | 确认本项目未使用该变体；`buttons.json` 变体清单亦已移除 |
| 2 | `.ds-btn--primary` 由黑底 `bg-invert` 改为主色紫底 | 已确认为品牌紫；`[disabled]` 改用 `--bg-brand-disabled`（22% alpha）+ `--text-onbrand` |
| 3 | 主操作按钮是页面上**唯一常规使用品牌紫**的元素，数量保持克制 | **恢复 chat 页发送按钮为品牌紫**（详见下方决策反转） |
| 4 | `.ds-btn--link` 改用品牌紫文字，新增 `:active` | 已改：`color: --text-brand` + `:hover/active` 用 `--text-brand-hover/active` |
| 5 | `.ds-progress__bar` 统一主题色，`--brand` 变体冗余 | 已删除冗余的 `.ds-progress--brand` |
| 6 | 新增 token `--text-brand-active: #3F31C6` | 已补入令牌层 |
| 7 | 新增 **icon mode B** 契约（`--icon-url` currentColor 蒙版） | 已按契约补上 `.icon--mask` 规则；默认仍走内联 SVG（见下方决策） |

### 决策一：chat 页发送按钮恢复品牌紫（决策反转）

上一轮依据「每屏最多一个品牌 CTA」，我把 chat 页发送按钮降级成了中性控件。
新版把 primary **重定义**为品牌色主按钮，并明确「主操作按钮是页面上唯一常规使用
品牌紫的元素」——这意味着 primary 本身就**应该**是品牌紫，不需要额外的「品牌 CTA 配额」。

重新审视后：侧栏「新建对话」是跨页面常驻入口，发送按钮才是 chat 页的唯一主操作。
故**恢复**发送按钮为品牌紫主操作（`.ds-btn--primary` 同款语义）。

### 决策二：图标保持内联 SVG（不复用 mode B）

新版新增了 `--icon-url` 蒙版写法，但本项目**继续使用内联 SVG**，原因：

- 实测 Chrome 在 `file://` 下会以 CORS 拦截 CSS mask 加载外部 SVG（见 §6.1），
  而本原型的使用方式就是本地双击打开；
- 两种写法的**着色语义完全相同**（都是跟随父级 `color` token），
  内联 SVG 通过 `fill="currentColor"` 达成同样效果。

契约规则已按新版补入 `tw-tokens.css`，需要时可切换为蒙版写法，两种并存不冲突。

### 顺带修正：radio 契约类名

对照上游 `components.css` 发现 radio 的契约类名是 `.ds-radio__dot`（**圆形** dot +
中心 10px 实心点），我此前误写成 `.ds-radio__box`（方形 box + 对勾，实为 check 的形态）。
已改为 `.ds-radio__dot` 并同步 `chat.html` / `agent-config.html` 的 DOM。
`ds-check` 的对勾描边同步改用 `--text-onbrand`（上游写法）。

### 组件核对结论

`ds-switch` / `ds-check` / `ds-radio` 选中态使用品牌紫，属**上游组件契约本身的设计**
（已在 `TraeWorkDesign/components.css` 中核对），不属于「装饰性填充」等禁止项。
新规约禁止的四项（通用 hover 行、非激活边框、标签页下划线、装饰性填充）本项目均未使用。

---

## 12. 已知未实现 / 待定

| 项 | 状态 |
|---|---|
| 设置页 16 项的专属内容面板 | 统一落到generic 回填卡（已加提示条说明） |
| 侧栏「技能 / 文件 / 智能体管理」跳转 | 仅 toast 占位 |
| 齿轮菜单「偏好设置 / 快捷键 / 关于」 | 仅 toast 占位 |
| 日历视图事件详情 | 仅展示，无点击交互 |
| 移动端 / 响应式 | 未考虑，仅桌面 1440×900 验证 |
| 深色模式 | 本版按TraeWork 纪律不做 |
| refactor-page 中 `builtinMenu.ts:196` 的 `core.checkpoints` parentId 错误 | **本版未改任何业务代码**，问题仍存在 |

---

## 13. 相关文件速查

| 用途 | 路径 |
|---|---|
| 主题色真源 | `docs/design/QwenPaw Design System.pdf` |
| 其余规约真源 | `docs/design/TraeWorkDesign/SKILL.zh.md` + `colors_and_type.css` + `components.css` |
| TraeWork 组件契约 | `docs/design/TraeWorkDesign/components/index.json` |
| TraeWork 图标资源 | `docs/design/TraeWorkDesign/assets/icons/` |
| **需求基线（本版结构来源）** | `docs/design/refactor-page/HANDOVER.md` + `refactor-page/pages/*.html` |
| 原版（未改动） | `docs/design/refactor-page/` |

---

## 14. 工作流提醒

1. 先读本文件全文，尤其 §2 规范裁决与 §6 踩坑
2. 跑一遍 §8.1 脚本 + §8.2 基线，确认没被改坏
3. 判断本次是改共享层（`tw-tokens` / `shell.css` / `shell.js` / `icons.js`）还是页面私有层
4. 改完**递增资源版本号**（§6.2）
5. 无头验证 + 截图自检，清理 `.shots/` 与临时脚本
6. 在 `E:\AI\github\QwenPaw\.workbuddy\memory\2026-10-12.md` 追加记录（append-only）
7. **git 操作交给用户**，不要自行 commit

---

## 15. 第四轮反馈修订（2026-10-13）

用户以两张带红框批注的截图提出「侧栏视图切换图标语义不符」「指标概览项右侧空白过大」
等问题，并按 `docs/design/TraeWorkDesign/` 规范逐项修正。资源版本号
`?v=20261013b`。

| # | 反馈 | 处理 | 根因 / 说明 |
|---|---|---|---|
| A | 侧栏「会话/目录」视图切换图标语义不符 | 视图切换图标**随当前视图变化**：会话（时间）模式 = 列表图标 `barList`（`Bar-list.svg`），目录模式 = 打开文件夹图标 `folderOpen`（`explorer-folder-open.svg`） | 原 `dirToggle` 用的是 `arrow-up-down.svg`（上下双箭头），既不表达「视图切换」，也不表达「目录」，语义空转 |
| B | 目录行的箭头与展开语义重复、标题左缘不齐 | 目录行**去掉 chevron**，改由文件夹开合图标承载展开/收起（闭合 `folder` / 打开 `folderOpen`）；嵌套会话 `padding-left` 对齐为「图标 16 + gap 6」 | 同一动作出现两枚图标（箭头 + 文件夹）；且嵌套会话左缘原本未与目录名对齐 |
| C | cron 页指标概览项右侧留出明显空带 | `.stat-item__body` 恢复 `margin-left:auto` + `align-items:flex-end`，文字块右对齐贴齐项右缘 | 规范（`SKILL.md` §Stat）明令禁止「文字贴图标左锚」（右侧会留出大空带）；`space-between` 才是 stat 契约的横向构成 |
| D | 侧栏底栏随列表滚动漂移 | `.sidebar-main` 自身 `overflow:hidden`，新增 `.sb-scroll` 作为**唯一滚动区**（`flex:1; min-height:0`）；底栏恒固定 | 原先整个侧栏一起滚动，导航/底栏会随会话数量漂移 |
| E | 目录视图出现两个「目录」标题 | 删除目录分支内自带的 `sb-group-head`（`目录` + `folderAdd`），只保留顶部统一的分组头（由 A 承载视图切换） | 分组头在时间/目录两分支各自渲染一次，造成重复标题 |
| F | （自测发现）折叠目录时文件夹图标不切换 | `[data-sgroup]` 点击处理器内**就地替换**图标 svg（`folderOpen` ⇄ `folder`） | 目录折叠是「纯 CSS 折叠：只切 class 不重建 DOM」（见 §1 分组共用 `grid-template-rows:0fr/1fr`），模板里的图标互换不会执行 |

### 涉及文件

| 文件 | 改动 |
|---|---|
| `assets/icons.js` | 删除 `dirToggle`；新增 `folderOpen`（`explorer-folder-open.svg`）、`barList`（`Bar-list.svg`）、`back`（`arrow_left_large.svg`）。图标总数 61 → 63 |
| `assets/shell.js` | 目录分支去掉重复分组头 + 换 folder 图标（B/E）；分组头视图图标随模式变化（A）；新增 `.sb-scroll` 包裹（D）；视图切换/新建目录/图标就地点换事件绑定（A/F） |
| `assets/shell.css` | `.sidebar-main` 改为不滚动、新增 `.sb-scroll` 滚动区（D）；`.sb-session-head__label` / `.sb-head-btn` 样式（A）；目录行间距对齐（B） |
| `assets/cron.css` | `.stat-item__body` 恢复 `margin-left:auto` 右对齐（C） |
| 6 个 HTML 入口 | 资源版本号 `?v=20261012e` → `?v=20261013b` |

### 验证结论（无头 Chrome，`http://localhost:8899`）

- **A** 图标渲染 PASS：`.sidebar svg` = 42，`span[data-ico]` = 0（无未水合占位）；视图图标随模式在 `barList` / `folderOpen` 间切换
- **B/D** 结构 PASS：`.sidebar-main` `overflow-y:hidden` 且不可滚动；`.sb-scroll` `overflow-y:auto`。把 `.sidebar-main` 临时压到 360px 后 `.sb-scroll` `scrollHeight 392 > clientHeight 120`、`scrollTop` 达 272，而 `#sbNewChat` / `.sb-session-head` / `.sidebar-foot` 的 `top` 全程不变 → **只有会话列表滚动**
- **E** 对齐 PASS：目录名 `left=38` == 不含 pin 徽标的嵌套会话标题 `left=38`
- **F** PASS（截图目视）：折叠态为闭合文件夹、展开态为打开文件夹
- **C** PASS：4 个 `.stat-item__body` 的 right 均比 `.stat-item` right 小 12px（= `padding-right`），无右侧空带
- 回归 PASS：settings / agent-config / models 三页 `span[data-ico]` = 0、`.sb-scroll` 存在且 auto、`.sidebar-main` hidden、目录分支无遗留 chevron、`#sbBack` 滚动后 `top` 不变；index.html（启动器页）无侧边栏、无报错
- 六页 **零 console error / pageerror，无 404**；`node --check shell.js / icons.js` 语法通过

### 遗留项（本轮未改）

- 带 `pin` 徽标的会话行标题左缘为 60px，与目录名 38px 不齐 —— 属**既有 pin 徽标**（14px 图标 + 8px gap）的既定行为，非本轮引入，未动。

---

## 16. 第五轮反馈修订（2026-10-13）

用户以 1 张带红框批注的截图 + 3 条文字要求提出改动，资源版本号 `?v=20261013c`。

### 需求 1：侧栏列表模式的图标精简

| 反馈 | 处理 |
|---|---|
| 时间分组标题后面的「+」不需要 | **删除**时间分组头里的 `sb-group-head__actions`（`plus` 图标）；分组头只保留折叠 chevron + 标签。目录分组头的 `sb-dir-head` 本来就没有「+」，未动 |
| 执行完成的会话也显示终止图标 | `sessionRow` 的停止按钮改为**仅 `status === 'running'` 时渲染**；已完成会话只剩「更多」按钮。全侧栏因此只有 1 个 `[data-stop]`（运行的 s2） |

> 「+」原本是「在此分组新建会话」的占位入口，但时间分组头已有折叠语义，再放一个加号属于双动作混杂，故按反馈移除。
> 目录视图的「新建目录」（`folderAdd`）保留——它在**分组头**（`sb-session-head`）而非目录行内，语义唯一不重复。

### 需求 2：chat 页标题栏 + 提示语归位

| 反馈 | 处理 |
|---|---|
| 聊天框下方提示语应隐藏，只在 placeholder 中展示 | 删除 `.composer-hint`（`chat.html` DOM + `chat.css` 规则）；`Enter 发送 · Shift+Enter 换行` 并入 textarea placeholder |
| 聊天页顶部增加标题栏，模型选择排在标题栏一行、居右 | `.main` 内新增 `<header class="chat-head">`：左侧会话标题（`h1.chat-head__title`，单行省略），右侧 `.chat-head__actions` 放模型 pill；模型 pill 从 `.composer-bar` **移入**标题栏（不重复保留） |

标题栏用 `box-shadow: inset 0 -1px 0 0 var(--border-neutral-l1)` 做下分隔线（与 `.chat-composer` 的上分隔线同一手法，不引 border/投影）。

### 需求 3：侧栏「新建对话」上方增加智能体选择

- 新增 `SB_AGENTS`（QwenPaw 助手 / 代码助手 / 写作助手）与 `SB_STATE.activeAgent`。
- 在 `renderAppSidebar` 的 `.sidebar-main` 顶部（`.sb-new` 之前）渲染 `.sb-agent-wrap`：`agent` 图标 + 当前智能体名 + `chevronDown`，**中性样式**（不与品牌紫 CTA 争色）。
- 点击展开 `.ds-menu` 下拉（复用上游菜单契约），条目含智能体图标 + 名称，当前项右侧打 `check` 勾；选中即切换并重渲染。
- **折叠态**（72px rail）整块隐藏该选择器：否则下拉浮层宽度会越出 rail 被 `.sidebar` 的 `overflow:hidden` 裁切。

### 顺带的健壮性修正

原齿轮菜单的「点击外部关闭」在每个 `bindSidebarEvents` 递归注册 `document` mousedown 监听（每次重渲染 +1，旧监听引用已脱离 DOM 的节点）。本轮把齿轮与智能体两个浮层的关闭逻辑**合并为一个模块级 `document` mousedown 监听**（一次性绑定，按 id 现查节点），消除监听累积。

### 涉及文件

| 文件 | 改动 |
|---|---|
| `assets/shell.js` | 时间分组头去「+」；停止按钮改条件渲染；新增 `SB_AGENTS` / `activeAgent` 与智能体选择器渲染+交互；合并浮层外部点击关闭 |
| `assets/shell.css` | 新增 `.sb-agent*` / `.sb-agent-pop` / `.sb-agent-opt__*`；折叠态隐藏 `.sb-agent-wrap` |
| `pages/chat.html` | 新增 `.chat-head`（标题 + 模型 pill）；composer 移除模型 pill；删除 `.composer-hint`；placeholder 并入发送提示 |
| `assets/chat.css` | 新增 `.chat-head*`；删除 `.composer-hint*`；文件头注释同步 |
| 6 个 HTML 入口 | 资源版本号 `?v=20261013b` → `?v=20261013c` |

### 验证结论（无头 Chrome，`http://127.0.0.1:8899`）

- **需求 1** PASS：`.sb-group-head[data-sgroup]` = 5，其内 `.sb-group-head__actions` = 0、`svg` = 5（每头仅 1 个 chevron）；`.sb-session [data-stop]` = **1** 且属 s2（唯一 running），s1 无停止按钮
- **需求 2** PASS：`.chat-head` 存在且标题为「重构 console 侧边栏导航结构」；`.chat-head #modelPill` = 1、`.composer-bar #modelPill` = 0；模型 pill 右缘 = 标题栏右缘 − 32px（即 `--spacer-32` 内边距）；`.composer-hint` = 0，placeholder 含「Enter 发送」
- **需求 3** PASS：`#sbAgent` 存在且 `top` < `#sbNewChat` 的 `top`；点击后 `#sbAgentPop` 可见、含 3 个 `.ds-menu__item[data-agent]`；选中 `coder` 后 `#sbAgent .sb-agent__name` 变为「代码助手」
- 六页回归 PASS：`span[data-ico]` 全为 0、无横向溢出、无 console error / pageerror / 4xx-5xx；models / agent-config / settings 的 `.sb-scroll` = auto、`.sidebar-main` = hidden；index.html 无侧边栏
- cron.css 上轮改动保持：4 个 `.stat-item__body` 右缘距项右缘均 12px
- `node --check shell.js` 通过；截图目视确认侧栏选择器位置、时间分组头无「+」、标题栏布局

> 复测排除的两个假警报：① index.html 首测报「横向溢出」——换页直连复测 `scrollWidth == clientWidth`（无溢出），首测为加载中途取样；② models.html 报 `net::ERR_INVALID_HTTP_RESPONSE`（指向 agent-config.html）——直连复测无该请求、无任何 console error，点击「运行配置」跳转正常，系 `python -m http.server` 的连接复用偶发。

---

## 17. 第六轮反馈修订（2026-10-13）

用户反馈：**加了智能体选择器后，侧栏底部的「设置」按钮与用户信息区被挤出可视区**。
资源版本号 `?v=20261013f`。

### 根因：`.sidebar` 的高度从未被约束（本轮前就潜伏，被 agent 选择器加高触发）

`#sidebarMount` 是裸的 `<div>`（`display:block`），不是 flex 容器。
`.sidebar` 的 `flex: none` 因此**完全失效**——它既不被拉伸、也不被约束，
而是按内容 **撑高**（会话/目录多长就多高）。实测：

| 元素 | 高度 | bottom |
|---|---|---|
| `#sidebarMount` | 687px | 727 |
| `.sidebar` | **862px** | **902** ← 越出视口 175px |
| `.sidebar-foot` | 52px | **902** ← 被顶出可视区，且被 `.app { overflow:hidden }` 裁掉 |

`.sb-scroll` 之所以没滚动（`scrollHeight == clientHeight == 526`），也是因为
父级 `.sidebar-main` 已按内容撑到 810px，滚动区拿到的就是「内容自然高度」，
`overflow-y:auto` 无事可做。

> 这正是用户描述的「未撑满时设置按钮也还是在底部」的反面：**撑满时底栏被推走**。
> 会话/目录行数原本就够长，只是过去开发者视口更高、或未留意——加 agent 选择器
> （+36px）后越过临界点才显形。

### 修法（1 条规则）

```css
/* 侧栏挂载点：必须是 flex 容器，.sidebar 的高度才会被 .app-body 拉伸约束 */
#sidebarMount {
  display: flex;
  min-width: 0;
  min-height: 0;
}
```

`.app-body` 是 `display:flex`，`#sidebarMount` 作为其子项默认 `align-items:stretch`
拉满行高；`#sidebarMount` 自身再成为 flex 容器后，`.sidebar` 作为它的子项
被拉伸到同一高度，`overflow:hidden` 生效，`flex:1; min-height:0` 的 `.sb-scroll`
终于拿到「视口剩余高度」并正确滚动。

> 关键点：**flex 的高度约束只能逐层传递**。`#sidebarMount` 断了这一层，
> 后面所有 `.sidebar-main` / `.sb-scroll` 的 `flex`/`min-height:0` 都是空转。

### 验证结论（无头 Chrome，`http://127.0.0.1:8899`，版本 `?v=20261013f`）

- **高度约束恢复** PASS：`.sidebar` 高度 == `#sidebarMount` 高度；`#sidebarMount` computed `display: flex`
- **底栏贴底** PASS：`.sidebar-foot` 的 `bottom` == 视口高度（五页 chat / cron-jobs / models / agent-config / settings 全部成立）
- **列表真滚动 + 非滚动区不动** PASS：`scrollTop` 实测滚到 174.86（证明滚动真实发生），
  同时 `.sidebar-foot` / `#sbNewChat` / `.sb-session-head` 的 `top` **完全不变**
- **短列表底栏仍在底部** PASS：把 `.sb-scroll` 内容换成 32px 占位后，
  `.sidebar-foot` 的 `bottom` 仍 == 视口高度，且位于短列表**下方**（`footerIsBelowShortList` = true）
- 零 console error / pageerror、无横向溢出；截图目视确认 chat / settings 两页
  侧栏底部的「QwenPaw / 本地工作区」用户行均在底部可见

### 涉及文件

| 文件 | 改动 |
|---|---|
| `assets/shell.css` | 新增 `#sidebarMount { display:flex; min-width:0; min-height:0 }` |
| 6 个 HTML 入口 | 资源版本号 `?v=20261013c` → `?v=20261013f` |

---

## 18. 第七轮：字体统一 + 指标卡间隔（2026-10-13 15:44）

规范目录已合并重命名为 **`TraeWorkDesign/`**（原 `TraeWork Design/` 与
`TraeWork Design2/` 均已不存在）。规范内容本身与上一轮对齐的版本一致，无新增约束。
资源版本号 `?v=20261013f`。

### 18.1 根因：字体栈被自行加料，跨平台回退到不同字形

用户反馈「统一系统页面 font-family」。对比 `TraeWorkDesign/colors_and_type.css`
发现本项目的字体栈被自行扩充过：

| token | 规范 | 本项目（改前） | 问题 |
|---|---|---|---|
| `--font-family-default` | `"SF Pro Text", "PingFang SC", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` | 缺 `system-ui`；多 `Helvetica Neue` / `Arial` / `Microsoft YaHei` | 缺通用回退锚点 |
| `--font-family-heading` | `"SF Pro", "PingFang SC", system-ui, …` | 同上问题 | 同上 |
| `--font-family-metric` | `Inter, "SF Pro Text", "PingFang SC", system-ui, …` | 缺 `system-ui` | 同上 |
| `--font-family-mono` | `"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace` | `"SF Mono", "JetBrains Mono", "Cascadia Code", …` | **顺序相反**，且多列字体 |

`Helvetica Neue` / `Arial` / `Microsoft YaHei` 不在规范内，各平台命中情况不同，
导致同一页面内表格、卡片、侧栏的字形观感不一致 —— 即用户看到的「字体割裂」。

**修法**：四个字体栈**逐字对齐规范（含顺序）**，删掉所有规范未列出的字体，
保留 `system-ui` 作为跨平台回退锚点。同时补齐 `--font-family-base` /
`--font-family-heading-alias` / `--font-family-mono-alias` 三个别名。

### 18.2 指标卡：从「单卡分隔线」改回「4 张独立卡 + 16px 间隔」

用户反馈指标卡「看着很割裂」。根因是上一轮为压缩高度，把 4 个指标塞进**一张卡**
用 1px 细线分隔 —— 细线把每张卡切成两半，视觉上像被「切开」而非「分组」。

这同时违背了 TraeWork 的两处规则：

- Stat 复合模式的语义本就是「**一张卡 = 一个指标**」（tile 左 + 右对齐文字块 + delta 胶囊）
- 容器间距要求「相关卡片间至少 `--spacer-16`」，而分隔线方案是 0 间距

| 版本 | 形态 | 高度 | 问题 |
|---|---|---|---|
| v1 | 4 张独立大 KPI 卡 | ~100px | 数据量小、内部留白大、抢注意力 |
| v2 | 单卡 + 1px 分隔线 | 73px | **割裂**（本轮修复） |
| v3（本轮） | 4 张独立卡 + 16px gap | 77px | ✓ |

同时移除 `.stat-item__body` 的 `margin-left:auto` —— 它把文字块推到卡片最右，
与图标之间留出一道无意义空白带；改为紧跟图标排布，卡内留白由 padding 均匀控制。
实测卡内图标与文字空档从「大片」收窄到 **10px**。

### 18.3 验证结论

**字体统一**（扫描每页全部可见文本元素的 computed `font-family`）：

| 页面 | 字体族数 | 构成 |
|---|---|---|
| index | 3 | default / heading / mono |
| chat | 3 | default / metric / mono |
| cron-jobs | 4 | default / heading / metric / mono |
| models | 4 | default / heading / metric / mono |
| agent-config | 3 | default / heading / mono |
| settings | 2 | default / heading |

**全部字体族均来自规范的 4 个定义，无任何自定义字体混入**；
正文基线 `14px/20px`，全部页面一致。

**指标卡**：grid 布局、`gap: 16px`、4 张独立卡（各带 1px 描边 + radius-12 + 白底）、
卡高 77px、实际间距 16px、卡内图标文字空档 10px、无残留分隔线（`boxShadow: none`）。

**回归**：零 console error / pageerror；圆角仍仅 4/8/12/999；描边仅 0/1px；
卡片零投影；选中态零品牌紫；无横向溢出；refactor-page 零改动。

### 18.4 涉及文件

| 文件 | 改动 |
|---|---|
| `assets/tw-tokens.css` | 四个字体栈逐字对齐规范；补三个 font-family 别名；清理重复的 `.ico-*` 定义 |
| `assets/cron.css` | 指标卡改 4 张独立卡 + 16px gap；移除 `margin-left:auto` |
| `HANDOVER.md` | 规范路径统一为 `TraeWorkDesign/`；新增本轮记录 |
| 6 个 HTML 入口 | 资源版本号 `?v=20261013e` → `?v=20261013f` |

---

## 19. 第八轮：侧边栏规范重构（2026-10-13 18:40）

用户提出侧边栏规范约束并要求「先做一版看效果」。同时把约束**写回规范**，
在 `TraeWorkDesign/SKILL.zh.md` 新增「侧边栏纪律（Sidebar Discipline）」章节，
并在 `TraeWorkDesign/colors_and_type.css` 收录侧栏尺寸令牌。
**refactor-page 零改动。** 资源版本号 `?v=20261013k`。

### 19.1 用户约束 → 实现对照

| 约束 | 实现 | 实测 |
|---|---|---|
| 默认宽 240px，可拖拽 200–300px | `--layout-sidebar{240}` / min 200 / max 300 | 240px ✓ |
| 容器 padding `0 8px` | `.sidebar-main` | 8px ✓ |
| 新建对话与菜单项高 36px | `--nav-item-h: 36px` | 36px ✓ |
| 菜单项间距 2px | `.sb-nav { gap: var(--spacer-2) }` | 2px ✓ |
| 菜单项 padding `0 10px` | `--sb-item-pad-x: 10px` | 10px ✓ |
| 菜单项图标 16px | `--icon-size-16` | 16×16 ✓ |
| 菜单文字 14px | `--body-base` | 14px ✓ |
| 图文间距 10px | `gap: var(--spacer-10)` | 10px ✓ |
| 悬浮/选中高亮，圆角 8px | hover `--bg-overlay-l1` / 选中 `--bg-overlay-l2` + `--radius-8` | 8px ✓ |
| 会话项与菜单项图标同一条垂直线 | 统一 padding-x + 图标宽 + lead 占位 | **`iconXs = [18]` 单一取值** ✓ |
| 运行中不展示圆点，标题后加 loading | 移除 `.sb-pulse`，改 `.sb-spinner`（标题之后） | ✓ |
| 会话项/项目项高 32px | `--sb-item-h: 32px` | 32px ✓ |
| 列表视图去掉时间分组，保留置顶 | 平铺；置顶独立成「置顶任务」分区置顶 | ✓ |
| 项目标题字号/颜色与会话一致 | `.sb-dir` 复用 `--body-base`(14px) + `--text-default` | 14px ✓ |
| 项目标题即菜单项，可展开有高亮 | `.sb-dir` + `.is-open` 高亮 | ✓ |
| 底栏固定底部，高 40px，同样对齐 | `--sb-foot-h: 40px` + `flex:none` | 40px ✓ |

### 19.2 关键技术决策：chevron 必须绝对定位

项目标题需要展开箭头，若让它占据布局流，会把文件夹图标从 `x=18` 推到 `x=44`，
**直接破坏「一条垂直线」**。实测确认后改为 `position: absolute` + `left: var(--spacer-2)`，
主图标回到 18px。这条已写入规范并列入自查清单。

### 19.3 顺带修复：底栏固定 40px 后齿轮菜单被裁切

`.gear-pop` 原为 `.sidebar` 内的 `position:absolute` 浮层。底栏一旦固定 40px，
菜单高度（167px）必然溢出侧栏底部，被 `.sidebar { overflow:hidden }` 裁掉下半截。
实测 `popRect.bottom = 964 > viewport 900`。

**修法**：把浮层移出 `.sidebar`（挂到 `#sidebarMount`），改为 `position: fixed`
+ `positionGearPop(anchor, pop)` 显式定位，并做视口钳制（左右不越界、
上方不足则翻到下方）。实测修复后 `top 687 / bottom 854`，完全在视口内。

> 沉淀：**侧栏内浮层不能用 absolute + bottom:100%**——底栏高度一旦固定，
> 溢出就会被 overflow 裁切。这类问题只在特定尺寸下暴露，容易漏测。

### 19.4 规范的单一真源问题

侧栏尺寸令牌的**真源**应落在 `TraeWorkDesign/colors_and_type.css`，
但 refactor2 不 link 规范 css（会把整套 TraeWork token 重复引入）。
采用**镜像声明 + 出处注释**：规范侧定义一次，本项目同步声明并在每行注释标「← 规范」。
HANDOVER §19 作为同步清单。

### 19.5 规范新增内容（TraeWorkDesign/SKILL.zh.md）

新增「侧边栏纪律（Sidebar Discipline）」章节，含 7 个子节：
尺寸与布局 / 图文规格（含垂直线强制）/ 状态色（禁止品牌色）/
列表与分组 / 状态指示（loading 而非行首圆点）/ 底栏（浮层定位约束）/
折叠态（挂载点必须 display:flex）/ 发布前 7 条自查清单。

`colors_and_type.css` 同步收录：`--layout-sidebar{240}` `--layout-sidebar-min{200}`
`--layout-sidebar-max{300}` `--layout-sidebar-collapsed{72}`
`--nav-item-h{36}` `--sb-item-h{32}` `--sb-item-pad-x{10}` `--sb-foot-h{40}`。

### 19.6 验证结论

**侧栏专项**：高度 `{new:36, nav:36, session:32, foot:40}`、
`padding-left` 全部 10px、**`iconXs = [18]`（两种视图下均只有单一取值）**、
宽度令牌 `{def:240, min:200, max:300}`、分区标题为「列表视图 / 置顶任务 / 会话」
（时间分组已移除）。

**交互回归**：切换项目视图 → 4 个项目 ✓；点击项目 → 折叠 ✓；
侧栏折叠 → 72px ✓；齿轮菜单 → inViewport ✓。

**全量**：六页零 console error / pageerror；圆角仅 4/8/12/999；
描边仅 0/1px；卡片零投影；选中态零品牌紫；字体族 2–4 个（全部来自规范）；
无横向溢出；refactor-page 零改动。

---

## 20. 第九轮：侧栏五项修订 + 图标库统一为 lucide-react（2026-10-14）

用户提出 5 条侧栏修订，并就 3 处规范冲突给出裁决。资源版本号 `?v=20261014a`。
**refactor-page 仍为零改动。**

### 20.1 五条需求的落地

| # | 需求 | 处理 | 实测 |
|---|---|---|---|
| 1 | 侧边菜单栏背景色按规范调整 | `--bg-base-secondary` 由 PDF 的 `#F1F2F3` **改回规范真源 `#F5F5F5`** | `.sidebar`/`.winbar` 底色 `rgb(245,245,245)` ✓ |
| 2 | 底部区域 padding 调为 `0 8px 8px 8px` | `.sidebar-foot` 总高 40→**48px**（`--sb-foot-h`），下留白由容器 padding 承担，内部 `.sb-user` 仍 40px（新增 `--sb-foot-row-h`） | `padding: 0px 8px 8px`、高 `48px`、user 行 `40px`、底栏 bottom == 900 == 视口高 ✓ |
| 3 | 智能体选择区去掉 margin-top | 删除 `.sb-agent-wrap { margin-top }` | computed `margin-top: 0px` ✓ |
| 4 | 菜单项图标改用 lucide-react，风格统一 | 见 §20.2 | 侧栏 24 个图标**全部** `viewBox="0 0 24 24"`，TraeWork 实心图标残留 **0** ✓ |
| 5 | 视图切换与标题同行、只用图标；项目行去掉展开箭头 | 见 §20.3 | 列表视图标题行 `[BUTTON][SPAN:会话]`；项目视图 `[BUTTON][SPAN:项目][BUTTON]`；`.sb-dir__chev` = **0** ✓ |

### 20.2 需求 4：图标库统一为 lucide-react（规范裁决）

**背景冲突**：`TraeWorkDesign/SKILL.zh.md` 原「图标规范」要求「只用 `assets/icons/` 本地 SVG，
**不要添加外部图标库**」，而 `donots.md` D3.2 要求「stroke 线性 SVG、`stroke-width:1.5`」。
即原规范自相矛盾：它自己的 `assets/icons/` 是 **fill 实心**图标（`fill="currentColor"`、16×16），
恰好违反 D3.2 的线性描边要求。refactor2 §10–§11 曾两次为此破例（用户要 lucide `panel-left`，
落地为 TraeWork 本地等价 `ViewLeft_line.svg`）。

**用户裁决**：更换为 lucide-react 组件库，并**更新规范要求只能统一使用 lucide-react**。
理由充分——lucide 正是线性描边模型，一次性消除了「规范自相矛盾」与「两次破例」两个历史问题。

**规范侧同步**（本轮已改，非仅记录偏离）：

| 文件 | 改动 |
|---|---|
| `TraeWorkDesign/SKILL.zh.md`「图标规范」 | 整节重写：图标库唯一来源 = lucide-react；保留 24×24 viewBox 与原始 path；`fill="none"` + `stroke="currentColor"`；禁止第二图标库/图标字体/emoji/CDN；保留「内联而非 CSS mask」及 file:// CORS 理由 |
| `QwenPawDesign/donots.md` D3.2 | 改为「图标一律取自 lucide-react，保留 24×24 viewBox 与原始几何，线性描边，禁止第二图标库/手绘替代」 |
| `QwenPawDesign/donots.md` D3.4 | 「混用图标**来源**」→「混用图标**库**」，全站来源唯一 |

**实现方式**：新增 `.extract-lucide.js` 从
`console/node_modules/lucide-react/dist/esm/icons/<slug>.js` 解析 `__iconNode`，
提取原始 `path`/`rect`/`circle` 与属性，生成 `LUCIDE_PATHS`（56 个）注入 `icons.js`。
`ico()` 改为**优先取 lucide**（24×24 + stroke），未迁移项回落 TraeWork `ICON_PATHS`（16×16 + fill）。
迁移期结束后应删除 `ICON_PATHS` 回落分支。

> 保留**原始描边模型**是刻意的：TraeWork「保留 SVG 几何与描边模型、不要归一化描边」的纪律
> 依然成立，只是「原始」现在指 lucide 的原始描边（`stroke-width="2"`）。

### 20.3 需求 5：视图切换行重构

原结构：`.sb-view-head`（视图切换 + 「列表视图/项目视图」文字）在 `.sb-scroll` **之外**，
而「会话」标题在 `.sb-scroll` **之内** —— 两行分离，且视图说明与分区标题语义重复。

新结构：

- 视图切换改为 **20px 方形图标钮**，内联在分区标题行的**首位**，**不带任何说明文字**；
  图标随模式变化（列表 = `list`，项目 = `folder`），`aria-label`/`title` 说明去向。
- 分区标题改为区域实际名称：列表视图 = **「会话」**，项目视图 = **「项目」**（原「目录视图」）。
- 整个标题行移入 `.sb-scroll`，与所辖列表一同滚动。
- 「新建项目」钮（`folderAdd`）仅项目视图渲染，仍在标题行右侧。

### 20.4 顺带修复：去掉 chevron 后必须补上图标形态切换

项目行原本的展开箭头被移除后，开合状态**失去了唯一的形状载体**。
若只保留 `is-open` 底色，闭合/展开将只能靠颜色区分。

修法：渲染时按状态选图标（`folderOpen` 展开 / `folder` 闭合），并在点击时
**就地替换** `.sb-dir__ico` 的 SVG（折叠是纯 CSS 折叠，DOM 不重建，模板里的图标互换不会执行）。

> 这与 §15 第 F 项是**同一个坑**：当时 chevron 换成文件夹开合图标后也踩了「折叠时图标不切换」。
> 本轮该坑以另一种形式复现，说明「纯 CSS 折叠 + 状态图标」这个组合必须每次都验。

### 20.5 顺带修复：`.sb-new--primary` 的同色描边破坏垂直线

`--sb-foot-h` 之外的连带发现：`.sb-new--primary` 有一条 `border: 1px solid var(--bg-brand)`，
与背景同色、**视觉上不可见**，却使该行图标落在 `x=19` 而非其他行的 `x=18`。
移除该描边后，**`iconXs = [18]` 恢复为单一取值**（§19.2 的强制约束）。

> 再次印证 §19.2 的教训：视觉上看不见的边框同样会挤偏布局。
> 品牌底色按钮**不要**再补同色 border。

### 20.6 验证结论（无头 Chrome，`http://127.0.0.1:8899`，版本 `?v=20261014a`）

**需求 1–5 全部 PASS**，五页零 pageerror / 零 console error（已排除浏览器自动 `/favicon.ico` 404，
该请求与页面无关，原型未提供 favicon）、无 4xx/5xx、无横向溢出。

| 项 | 期望 | 实测 |
|---|---|---|
| `.sidebar` / `.winbar` 底色 | `rgb(245,245,245)` | ✅ |
| `.sidebar-foot` 高 / padding | `48px` / `0px 8px 8px` | ✅ |
| `.sb-user` 行高 | `40px` | ✅ |
| 底栏 bottom | == 视口高 900 | ✅ |
| `.sb-agent-wrap` margin-top | `0px` | ✅ |
| 图标（侧栏） | 全部 lucide 24×24，实心残留 0 | ✅ 24/24 |
| 分区标题（列表 / 项目） | `会话` / `项目` | ✅ |
| 视图切换按钮同行 | `[BUTTON][SPAN:会话]` | ✅ |
| `.sb-dir__chev` | `0` | ✅ |
| 项目行折叠 | `is-open` 关闭 + 文件夹图标就地替换 | ✅ |
| 行高 | new 36 / nav 36 / session 32 / dir 32 / foot 48 / user 40 | ✅ |
| `padding-left` | 全部 `10px` | ✅ |
| **`iconXs`** | **单一取值 `[18]`** | ✅ |
| `span[data-ico]` 未水合占位 | `0` | ✅ |
| 图标尺寸 | 全部 `16x16` | ✅ |

**回归**：cron-jobs / models / agent-config / settings 四页
`.sb-scroll` = `auto`、零报错；`node --check` 通过 shell.js / icons.js。

### 20.7 本轮偏离与遗留项

| 项 | 状态 |
|---|---|
| `donots.md` D2.5 写「侧边栏 280px（拖拽 240–360）」 | **与实际使用的 TraeWork 240px（200–300）冲突**。属 §2 裁决遗留（D2.5 整条来自 QwenPaw 定稿尺寸，未随 §19 侧栏规范更新）。本轮**未擅自改动**——需用户确认是「更新 D2.5 对齐 240px」还是「保留两套口径」 |
| `donots.md` D2.5 写「窗口标题栏 38px」 | 实际 `--layout-winbar: 40px`，同类冲突，同样待裁决 |
| `icons.js` 的 `ICON_PATHS` 回落分支 | 迁移期过渡用；页面内图标全部迁完后再删除 |
| chat 页 `ds-btn--primary`（审批 Continue） | 用户裁决「发送键保留紫、审批 Continue 降 secondary」，但**本轮未改**——属 chat 页内容层，不在本次 5 条侧栏需求范围内。chat 页仍有 2 处品牌紫主操作（`send-btn` + 审批 Continue），待后续处理 |

### 20.8 涉及文件

| 文件 | 改动 |
|---|---|
| `assets/icons.js` | 新增 `LUCIDE_PATHS`（56 个 lucide 图标几何）；`ico()` 改为优先 lucide；`ICON_SOURCE` 改为 lucide slug；文件头改写；行尾统一为 LF（原文件混用 CRLF/LF） |
| `assets/tw-tokens.css` | `--bg-base-secondary` → `#F5F5F5`（改回规范真源）；`--sb-foot-h` 40→48px；新增 `--sb-foot-row-h: 40px` |
| `assets/shell.css` | `.sidebar-foot` padding `0 8px 8px` + `align-items: flex-start`；`.sb-agent-wrap` 去 margin-top；`.sb-view-toggle` 改 20px 图标钮；删除 `.sb-dir__chev` 全部规则；折叠态隐藏 `.sb-view-toggle`；`.sb-new--primary` 去同色 border；两处头部注释同步 |
| `assets/shell.js` | 视图切换并入分区标题行（`viewToggleHtml`）；标题改「会话」/「项目」；删除 scroll 外的 `.sb-view-head`；项目行去 chevron + 按状态选 `folder`/`folderOpen`；折叠时**就地替换**文件夹图标 |
| `TraeWorkDesign/SKILL.zh.md` | 「图标规范」整节重写为 lucide-react；侧栏纪律更新底栏 48px、去 chevron 禁令、视图切换同行规则；自查清单 7→10 条 |
| `TraeWorkDesign/colors_and_type.css` | `--sb-foot-h` 40→48px；新增 `--sb-foot-row-h: 40px` |
| `QwenPawDesign/donots.md` | D3.2 / D3.4 改为 lucide-react 唯一来源；新增 D2.6（底栏 48px）/ D2.7（禁行首 chevron） |
| 6 个 HTML 入口 | 资源版本号 `?v=20261013k` → `?v=20261014a` |
| `.extract-lucide.js` / `.inject-lucide.js` | **验证产物，非交付物**，用后应清理（见 §14 工作流第 5 条） |

---

## 21. 第十轮：分区标题行改为分两侧布局（2026-10-14 12:05）

资源版本号 `?v=20261014b`（`20261014a` → `b`）。refactor-page 仍为零改动。

### 21.1 需求

「会话标题行的展示布局调整为：左侧展示文字标题，右侧展示视图切换按钮，分两侧布局。」

### 21.2 问题定位

§20.3 把视图切换从 `.sb-scroll` 外的独立行**并入**了分区标题行，但当时的 DOM 顺序是
`[切换钮][标题文字]` —— 按钮在**左**、文字在**右**，与「标题居左 / 按钮居右」相反。
两个元素同处一行但视觉上未分侧，标题被挤到中间，右侧留出一段无意义空白。

### 21.3 处理

DOM 顺序反转，并把所有图标钮收进统一的行末操作区：

```
改前： [切换钮] [会话]
改后： [会话 .........................] [切换钮]

项目视图：
改前： [切换钮] [项目] [新建项目]
改后： [项目 .........................] [新建项目] [切换钮]
```

| 文件 | 改动 |
|---|---|
| `assets/shell.js` | `viewToggleHtml` 缩进调整；两种视图的标题行 DOM 重排为「`.sb-group-head__label` 标题 + `.sb-group-head__actions` 钮组」；项目视图钮组顺序为「新建项目 → 视图切换」（切换钮最右，与列表视图位置一致） |
| `assets/shell.css` | 新增 `.sb-group-head__label { flex: 1; min-width: 0 }`；`.sb-group-head__actions` 补 `flex: none`（避免被 flex 压缩） |
| `TraeWorkDesign/SKILL.zh.md` | 「列表与分组」新增「标题行分两侧布局」条目 |
| `QwenPawDesign/donots.md` | 新增 D2.8「标题居左 + 操作钮居右，禁止把钮插到标题之前」 |
| 6 个 HTML 入口 | `?v=20261014a` → `?v=20261014b` |

> 复用而非新建类：`.sb-group-head__actions`（`margin-left: auto`）本就存在于
> `shell.css`（§15 用于分组头右对齐），只是 §20.3 重构后已无元素挂载。
> 本轮让操作区重新承担职责，避免再造一个同义类。

### 21.4 验证结论（无头 Chrome，`http://127.0.0.1:8899`，`?v=20261014b`）

| 项 | 期望 | 实测 |
|---|---|---|
| 列表视图标题 | `会话` | ✅ |
| 项目视图标题 | `项目` | ✅ |
| 标题左缘 | 贴行首（`head.left + 10px`） | ✅ 两视图均 `18`（head.left = 8） |
| 切换钮右缘 | 贴行末（`head.right − 10px`） | ✅ 两视图均 `222`（head.right = 232） |
| 切换钮在标题右侧 | `toggle.left > label.right` | ✅ 202 > 196 / 202 > 174 |
| 切换钮尺寸 | `20×20` | ✅ |
| 项目视图钮组 | 新建项目在切换钮左侧、同侧 | ✅ `add.right 200 < toggle.left 202` |
| 列表视图无新建项目钮 | 不渲染 | ✅ |
| `.sb-dir__chev` | `0` | ✅ |
| 折叠态（72px rail） | 标题与钮组均 `display: none` | ✅ |
| 零 pageerror / console error | 0 / 0 | ✅ |

> 验证脚本中「标题与按钮区间距 > 8px」一条判为 FAIL，实测 6px —— 该值等于
> `.sb-group-head` 自身的 `gap: var(--spacer-6)`，属**正确**表现：
> 标题 `flex: 1` 已撑满剩余空间，视觉间距由 flex 产生而非 gap。
> 是断言阈值定得不合理，非实现缺陷。

### 21.5 涉及文件

| 文件 | 改动 |
|---|---|
| `assets/shell.js` | 标题行 DOM 重排（标题在前、钮组在后） |
| `assets/shell.css` | 新增 `.sb-group-head__label`；`.sb-group-head__actions` 补 `flex: none` |
| `TraeWorkDesign/SKILL.zh.md` | 侧栏纪律新增「标题行分两侧布局」 |
| `QwenPawDesign/donots.md` | 新增 D2.8 |
| 6 个 HTML 入口 | 版本号 `20261014a` → `20261014b` |

---

## 22. 第十一轮：会话行五项修复（2026-10-14 14:30）

资源版本号 `?v=20261014c`（`20261014b` → `c`）。refactor-page 仍为零改动。

### 22.1 五条需求的落地与根因

| # | 需求 | 根因 | 处理 |
|---|---|---|---|
| 1 | 运行中 loading 未展示；应与操作菜单同位、按状态显隐；运行中不展示终止按钮 | **`.sb-spinner` 是个空 `<span>`，没有任何子节点** —— 有尺寸有动画，但里面没图标，所以转的是一个空盒子 | 注入 lucide `loader-circle`；移入 `.sb-session__actions`（与「更多」同一容器，按状态互斥）；**删除终止按钮**及其 `[data-stop]` 死代码 |
| 2 | 列表视图去掉行首空占位，与菜单项图标对齐 | `.sb-session__lead` 是 16×16 空占位，把标题推到 x=44 | 仅**项目视图**（nested）渲染占位；列表视图不渲染 → 标题落到 x=18，与菜单项图标同线 |
| 3 | 悬浮无高亮、无法选中 | **overlay 令牌是按旧画布预混合的实色**：`#F4F5F6` vs 新画布 `#F5F5F5` 仅差 `[1,0,1]`，等于没高亮。另选中态绑在静态字段 `s.selected` 上，不可点击切换 | overlay 改回规范 alpha；新增 `SB_STATE.activeSession` + `isSessionActive()`，点击即选中并保持 |
| 4 | `.main` 的 margin-left 设为 0 | — | `margin: 0 8px 8px 0`；同时去掉 `border-left`（左缘贴侧栏，留 1px 描边会显得是断裂的边） |
| 5 | 侧栏/顶栏背景色按规范 | **实测已是规范的 `#F5F5F5`**（第九轮已改，见 §20.1），浏览器量得 `rgb(245,245,245)` | 确认无需改动；`.main` 按用户裁决**保留 `#FAFAFB`** |

### 22.2 需求 1 的连带死代码清理

删除终止按钮后，`[data-stop]` 委托监听不再有匹配元素，成为死代码 —— 按
「不写无用代码」删除，并在原位留注释说明为何不再需要（避免后人以为漏删）。

### 22.3 需求 3 的根因值得单独记：预混合实色是错法

规范（`colors_and_type.css` L204-207与 overview 色板）把叠加层定义为
**alpha 叠加**：`rgba(115,115,115, .08/.12/.16/.20)`。
但本项目早期把 l1/l2 **按画布 `#F1F2F3` 预混合成了实色**：

| 令牌 | 旧值（预混合实色） | 新值（规范 alpha） |
|---|---|---|
| `--bg-overlay-l1` | `#F4F5F6` | `rgba(115,115,115,0.08)` |
| `--bg-overlay-l2` | `#E7E9EB` | `rgba(115,115,115,0.12)` |

换画布为 `#F5F5F5` 后，`#F4F5F6` 与画布差 **`[1,0,1]`** —— 悬浮高亮在物理上不可能可见。
**预混合实色把「底色」和「叠加层」耦合死了**：底色一改，叠加层静默失效，且不报任何错。

这条已写入 `SKILL.zh.md`「token 与色彩纪律」与 `donots.md` **D2.9**，
因为它是可复现的错法（任何人换画布都会再踩一次），不只是本轮的一次性 bug。

### 22.4 规范侧同步

| 文件 | 改动 |
|---|---|
| `TraeWorkDesign/SKILL.zh.md` | 「状态指示」重写：loading 在行尾操作区、与操作钮互斥、列表不提供终止钮、行首不放空占位；「列表与分组」新增悬浮+选中要求；「token 与色彩纪律」新增「叠加层必须用 alpha、禁止预混合实色」 |
| `QwenPawDesign/donots.md` | 新增 D2.9（禁预混合实色）/ D2.10（禁行首空占位）/ D4.6（列表须有悬浮+持久选中）/ D5.6（破坏性操作收进菜单）/ D5.7（状态图标不得渲染成空容器） |

### 22.5 验证结论（无头 Chrome，`http://127.0.0.1:8899`，`?v=20261014c`）

**五页零pageerror / 零 console error / 无 4xx-5xx / 无横向溢出**，全量断言 0 失败。

| 项 | 期望 | 实测 |
|---|---|---|
| loading 内含 SVG | true | ✅ lucide `viewBox="0 0 24 24"` |
| loading 图标尺寸 | `14×14` | ✅ |
| loading 旋转动画 | `sb-spin` | ✅ |
| loading 位置 | 在 `.sb-session__actions` 内 | ✅ |
| 运行中操作区 opacity | `1`（常驻可见） | ✅ |
| 终止按钮数 | `0` | ✅ |
| 非运行态 | 「更多」1 个、无 loading | ✅ |
| 列表视图空占位 | `0` | ✅ |
| 列表会话标题 x | `18` == 菜单图标 x `18` | ✅ chat / cron-jobs |
| 项目视图占位 | 保留（11 个 nested 行） | ✅ |
| hover 背景 | `rgba(115,115,115,0.08)` | ✅ 与常态 `rgba(0,0,0,0)` 明显不同 |
| 选中背景 | `rgba(115,115,115,0.12)` + `font-weight:500` | ✅ |
| 选中项数量 | 恒为 `1` | ✅ |
| 鼠标移开后选中 | 保持 | ✅ 切到项目视图仍保持 |
| `.main` margin-left | `0px`，左缘 == 侧栏右缘 | ✅ 五页 |
| 侧栏/顶栏底色 | `rgb(245,245,245)` | ✅ 五页 |
| `.main` 底色 | `rgb(250,250,251)`（保留） | ✅ 五页 |
| 底栏高 | `48px` | ✅ 五页 |
| 图标 | lucide 24×24，实心残留 0 | ✅ 五页 |

### 22.6 验证脚本自身修正（记录以免后人重犯）

初版断言把**设置侧栏的智能体行**误判为「列表视图残留空占位」。
实际该行（`SB_SETTINGS` 的 `agentSelector`）渲染的是**真实 `agent` 图标**，
且其文字 x=44 与设置菜单项文字 x=44 对齐，是**正确**的。
修正为按视图分支断言：主侧栏页比对「图标 x」，设置侧栏页比对「菜单项文字 x」。

### 22.7 涉及文件

| 文件 | 改动 |
|---|---|
| `assets/icons.js` | 新增 `loaderCircle`（lucide `loader-circle` 几何 + slug 溯源） |
| `assets/tw-tokens.css` | `--bg-overlay-l1/l2` 由预混合实色改回规范 alpha，附根因注释 |
| `assets/shell.css` | `.sb-session` 加 `cursor: pointer`；`__actions` 在 hover/选中/运行态常显；`.sb-spinner` 补图标容器与 `prefers-reduced-motion` 降级；`.main` 改 `margin-left: 0` + 去 `border-left` |
| `assets/shell.js` | `sessionRow` 重写：占位仅 nested、loading 入操作区、删终止钮；新增 `isSessionActive()`；`SB_STATE` 加 `activeSession`；点击行即选中；删除 `[data-stop]` 死代码 |
| `TraeWorkDesign/SKILL.zh.md` | 侧栏纪律三处更新（见 22.4） |
| `QwenPawDesign/donots.md` | 新增 D2.9 / D2.10 / D4.6 / D5.6 / D5.7 |
| 6 个 HTML 入口 | `?v=20261014b` → `?v=20261014c` |

---

## 23. 第十二轮：侧栏规格统一 + 专项设计规范（2026-10-14 15:40）

资源版本号 `?v=20261014d`（`20261014c` → `d`）。refactor-page 仍为零改动。

### 23.1 六条需求的落地

| # | 需求 | 处理 | 实测 |
|---|---|---|---|
| 1 | 侧栏/顶栏背景按规范调整 | `--bg-base-secondary` → **`#FBFAF9`**（用户指定暖白） | `rgb(251,250,249)` 五页 ✅ |
| 2 | 菜单项高 32px，与会话记录一致 | `--nav-item-h` 36→**32px**（新增时同步 TraeWork `colors_and_type.css`） | 新建/导航/智能体/会话/项目全部 `32px` ✅ |
| 3 | 置顶图标移到与 loading/more 同一位置，**pin 与 more 互斥**：hover 时 pin 隐藏、more 显示 | pin 移入 `.sb-session__actions`；三者（pin/loading/more）统一 14×14 互斥占位，**纯 CSS 显隐、不触发 JS 重渲染** | 常态 pin 贴行末 222；hover more 贴同一位置 222 ✅ |
| 4 | `.sb-nav` 的 `margin-bottom` 去掉 | 删除该声明 | computed `0px` ✅ |
| 5 | 菜单项/会话记录图文 gap 统一 **8px** | 抽出 `--sb-item-gap`；**`.sb-user` 原为独立 `gap: 10px` 未跟随，一并修正** | nav/session/dir/user 全部 `8px` ✅ |
| 6 | 项目展开不高亮；统计数加 `padding-right: 4px` | 删除 `.sb-dir.is-open` 底色；新增 `--sb-dir-count-pad-r: 4px` | 展开态 `rgba(0,0,0,0)`、hover 仍 `.08`、count `4px` ✅ |

### 23.2 需求 3 的实现选择：纯 CSS互斥

pin / loading / more 三者**始终都渲染在DOM 里**，互斥靠 CSS 完成：

```css
.sb-session__btn[data-more] { display: none; }
.sb-session:hover .sb-session__btn[data-more] { display: inline-flex; }
.sb-session__pin { display: inline-flex; }
.sb-session:hover .sb-session__pin { display: none; }
.sb-session[data-running] .sb-session__pin,
.sb-session[data-running] .sb-session__btn[data-more] { display: none; }
```

> **为什么不走 JS**：悬浮切换若走 `rerender()`，每次进出都会重建整个侧栏 DOM ——
> 既丢焦点、又会打断正在进行的过渡动画。CSS 互斥只改`display`，
> 且三者**尺寸统一为 14×14**，互斥切换时行尾**零位移**（满足「状态切换不改变布局几何」）。

### 23.3 需求 1 的已知代价（必须记录）

`#FBFAF9`(251,250,249) 与页面卡 `--surface-page #FAFAFB`(250,250,251)
**仅差 [1,0,2]** —— TraeWork「灰画布白内容」的明度层次基本消失，
页面卡目前只靠 1px 描边界定。

这属**对规范的有意偏离**（规范值为 `#F5F5F5`），已在三处登记：
- `SIDEBAR-SPEC.md` §2.1「已登记偏离」表（含恢复方案）
- `tw-tokens.css` §3.3 注释（三次取值沿革 + 恢复选项）
- `TraeWorkDesign/colors_and_type.css` 行内注释

恢复层次的二选一：画布回 `#F5F5F5`，或页面卡回 `--bg-base-default #FFFFFF`（后者更贴近规范原意）。

### 23.4 新增交付物：侧栏专项设计规范

**`docs/design/refactor2/SIDEBAR-SPEC.md`** —— 侧栏设计的**单一真源文档**，11 节：

| 节 | 内容 |
|---|---|
| §1 | **一页速查表**：40 项尺寸/圆角/间距/底色/字号/动效的精确取值 + 令牌名 |
| §2 | 结构示意图（ASCII）+ 已登记偏离表 |
| §3 | **逐元素规格**：标题栏/侧栏/主区/滚动区/行基元/分区标题/行尾槽位/智能体下拉/底栏/齿轮菜单 |
| §4 | 状态矩阵（6 类行 × 常态/悬浮/选中/展开）+ 为何项目展开不高亮 |
| §5 | 交互契约（9 项，含各条的踩坑约束） |
| §6 | 折叠态 72px 规格 |
| §7 | 图标规格 + 27 个功能→lucide slug 映射表 |
| §8 | 无障碍要求 |
| §9 | **发布前自查清单 22 条**（逐条可量测） |
| §10 | 实现位置速查 |
| §11 | 无头验证脚本用法 |

**`docs/design/refactor2/verify-sidebar.js`** —— 与 §9 自查清单一一对应的可执行断言，
**144 项断言，0 失败**，失败时以非 0 退出码结束（可直接接入 CI）。
覆盖五页静态断言 + chat 页交互断言（悬浮/选中持久/pin 互斥/运行中 loading/项目视图/折叠态）。

> 脚本内已过滤浏览器自动发起的 `/favicon.ico` 404（与页面无关，原型未提供 favicon）。

### 23.5 规范侧同步

| 文件 | 改动 |
|---|---|
| `TraeWorkDesign/colors_and_type.css` | `--bg-base-secondary` → `#FBFAF9`（附偏离说明）；`--nav-item-h` 36→32px；新增 `--sb-item-gap: 8px` / `--sb-group-gap: 2px` / `--sb-dir-count-pad-r: 4px` |
| `TraeWorkDesign/SKILL.zh.md` | 侧栏纪律的尺寸表与图文规格随之更新（见下轮记录） |
| `refactor2/assets/tw-tokens.css` | `--bg-base-secondary`、`--nav-item-h`、新增 `--sb-item-gap`/`--sb-group-gap`/`--sb-dir-count-pad-r` |
| `refactor2/assets/shell.css` | 行基元 gap 改 8px；`.sb-user` gap 修正 10→8；删 `.sb-nav` margin-bottom；删 `.sb-dir.is-open` 高亮；count 加 padding-right；行尾槽位 CSS 互斥；`.sb-agent` gap 8px；头部注释同步 |
| `refactor2/assets/shell.js` | `sessionRow` 加 `is-pinned` 类；pin 移入 `.sb-session__actions`；more 按钮常驻 DOM（由 CSS 控制显隐） |

### 23.6 验证结论（`verify-sidebar.js`，144 项断言 0 失败）

| 项 | 实测 |
|---|---|
| 所有行圆角 | 仅 `8px` 单一取值 ✅ |
| 所有行水平内边距 | 仅 `10px` 单一取值 ✅ |
| 所有行图文 gap | 仅 `8px` 单一取值 ✅ |
| 行高 | `32px`（底栏用户行 `40px`）✅ |
| 图标垂直线 | `[18]` 单一取值 ✅ |
| 列表会话标题 x | `[18]` 单一取值 ✅ |
| 项目内会话 x | `42`（= 10 + 16 占位 + 8 gap）✅ |
| pin / more 位置 | 均为行末 `222`（行右缘 232 − padding 10）✅ |
| 运行中 | loading 含 SVG、more 不出现、操作区 `opacity: 1` ✅ |
| 展开项目 | 背景 `rgba(0,0,0,0)`；hover `.08` ✅ |
| 底栏 | 高 `48px`、`padding 0 8px 8px`、用户行 `40px`、bottom == 视口高 ✅ |
| 折叠态 | `72px`、挂载点 `display:flex`、底栏仍贴底 ✅ |
| 五页 | 零 pageerror / 零 console error / 无 4xx-5xx / 无横向溢出 ✅ |

### 23.7 验证脚本自身修正

初版有两处断言写错（**非实现缺陷**）：

1. §9-1 行高断言只允许 `32px`，未放行底栏用户行的 `40px`（§3.5 明确如此）
2. §9-12 / §9-6 在**列表视图**下断言项目行属性，而 `.sb-dir` 只存在于**项目视图** →
   改为切到项目视图后再断言（并补充项目视图的高亮/缩进断言）

> 这已是连续第三次同类修正（见 §21、§22）。**教训固化**：
> 跨视图/跨页断言必须先确认目标元素在当前上下文存在，否则 `null` 会被误读成「属性为 0」。

### 23.8 涉及文件

| 文件 | 改动 |
|---|---|
| `SIDEBAR-SPEC.md` | **新建**：侧栏设计规范单一真源（11 节 / 速查表 / 逐元素规格 / 状态矩阵 / 22 条自查清单） |
| `verify-sidebar.js` | **新建**：144 项可执行断言，失败非 0 退出 |
| `assets/tw-tokens.css` | 底色、`--nav-item-h`、新增 3 个侧栏令牌 |
| `assets/shell.css` | gap 8px、`.sb-user` gap 修正、删 nav margin、删项目高亮、count padding、行尾槽位 CSS 互斥 |
| `assets/shell.js` | `is-pinned` 类、pin 移入操作区、more 常驻 DOM |
| `TraeWorkDesign/colors_and_type.css` | 底色 + 尺寸令牌同步 |
| 6 个 HTML 入口 | `?v=20261014c` → `?v=20261014d` |

---

## 24. 第十三轮：纯白壳体 + 分区统计数 + 视图下拉菜单（2026-10-14 16:55）

资源版本号 `?v=20261014e`（`20261014d` → `e`）。refactor-page 仍为零改动。

### 24.1 四条需求的落地

| # | 需求 | 处理 | 实测 |
|---|---|---|---|
| 1 | 侧栏/顶栏背景 `#FFFFFF`；页面卡左边框恢复 | `--bg-base-secondary` → **`#FFFFFF`**；删除 `.main { border-left: none }` | 侧栏/顶栏 `rgb(255,255,255)`；左边框 `1px solid rgb(224,226,229)` ✅ |
| 2 | 列表视图行间距 2px；项目视图不设间距；项目标题与分区标题统一用浅色 | `.sb-scroll--list` 给会话行加 `margin-bottom: 2px`（行距 34）；`.sb-scroll--dir` 不加；`.sb-dir__name` 与 `.sb-group-head` 统一 `--text-secondary` | 列表行距 `[34]`；项目视图 `margin-bottom: 0px`；项目标题/分区标题均 `rgb(98,101,104)` ✅ |
| 3 | 视图切换改按钮 + 下拉菜单；钮图标用 `list-filter` | 图标钮 → `.sb-view-btn`（lucide `list-filter`）+ `.sb-view-pop` 下拉；菜单项「图标+文字」，当前项打勾；新增 `positionViewPop()` 定位 | 菜单 2 项、3 个图标（2+1 勾）、浮层完整在视口内、`aria-expanded` 正确复位 ✅ |
| 4 | 分区标题去图标 + 追加统计数；无置顶时隐藏整区 | 删除标题前图钉；新增 `.sb-group-head__count`；统计数口径=置顶数/非置顶会话数/项目数；`pinned.length ? ... : ''` | 置顶任务 `1`、会话 `11`、项目 `4`；清空 pinned 后标题与内容均不渲染（`group-body = 0`）✅ |

### 24.2 需求 1 的连带影响：明度层次消失

侧栏改纯白后与页面卡 `#FAFAFB` 只差 `[5,5,4]`，且**两者都已是白系**——
「灰画布 → 白内容」的层次彻底消失。这不是 bug 而是用户明确选择的结果，
但它带来一条**硬约束**：

> **`.main` 的左边框现在是壳体与内容区的唯一分界，不可再去掉。**

上一轮为消除「贴边断裂感」而删掉 `border-left`，在本轮必须回滚。
已在 `SIDEBAR-SPEC.md` §2.1 明确记录，并把
「§9-15 页面卡左边框存在」写成可执行断言，防止后人再次误删。

### 24.3 需求 4 的统计数口径（易错点）

| 分区 | 统计数 | 曾经的易错处 |
|---|---|---|
| 置顶任务 | 置顶会话数 | — |
| 会话 | **非置顶**会话数（12−1=11） | 容易误写成会话总数 12，导致与置顶区重复计数 |
| 项目 | **项目数**（4） | 容易误写成会话总数 |
| 搜索结果 | 命中的会话数 | — |

会话统计数刻意**不含**置顶项 —— 因为置顶项已在独立分区展示，
若含置顶则同一批会话被计两次。

### 24.4 需求 3 的浮层挂载位置

`.sb-view-pop` 与 `gear-pop` **同样挂在 `.sidebar` 之外**（`#sidebarMount` 内），
用 `position: fixed` + `positionViewPop()` 显式定位。原因与 §19.3 相同：
`.sidebar` 有 `overflow: hidden`，浮层放内部会被裁切。
定位策略：右缘对齐按钮、向下展开、左右视口钳制、下方空间不足则翻到上方。

> 折叠态下整个 `.sb-group-head__actions` 隐藏，故钮与浮层一并消失。

### 24.5 死代码清理

- `.sb-view-toggle` 类被 `.sb-view-btn` 取代 → 折叠态规则里的引用一并删除
- `.sb-group-head__chev`（置顶图钉用）→ 随需求 4 删除图标，规则一并移除
- 「搜索结果 · N」改为「搜索结果」+ 独立统计数元素，与其他分区结构统一

### 24.6 规范与验证同步

| 文件 | 改动 |
|---|---|
| `SIDEBAR-SPEC.md` | v1.1：速查表增补（列表/项目行间距、三档文字色、统计数间距）；§2.1 偏离表重写（含底色沿革与左边框硬约束）；§3.4 增视图差异表；§3.6 重写（分区标题三件事 + 统计数口径表）；**新增 §3.8 视图切换按钮+下拉**（原 §3.9/3.10 顺延为 3.10/3.11）；§4.1 增文字三档层次表；§7 图标映射增 `list-filter`/`list`/`folder`/`check`；§9 清单 22 → **29 条** |
| `verify-sidebar.js` | 断言 144 → **180 项**，新增视图下拉（8 项）、分区统计数与结构（5 项）、无置顶空态（3 项）、项目视图文字色与间距（4 项）；全部按主侧栏页/设置侧栏页分支断言 |
| `assets/tw-tokens.css` | `--bg-base-secondary` → `#FFFFFF`（含四次取值沿革注释） |
| `assets/shell.css` | `.main` 恢复左边框；新增 `.sb-group-head__count`、`.sb-view-btn`、`.sb-view-pop`、`.sb-view-opt__check`、`sb-scroll--list` 行间距；分区标题色改 secondary；`.sb-dir__name` 改 secondary；删 `.sb-view-toggle`/`.sb-group-head__chev` 规则 |
| `assets/shell.js` | `viewBtnHtml` 替换 `viewToggleHtml`；`pinnedHtml` 去图标加统计数；两视图统计数；`.sb-scroll` 加视图修饰类；新增 `positionViewPop()` 与下拉菜单渲染/事件；外部点击关闭纳入视图浮层 |
| `assets/icons.js` | 新增 `listFilter`（lucide `list-filter` 几何 + slug 溯源） |
| `TraeWorkDesign/colors_and_type.css` | `--bg-base-secondary` → `#FFFFFF`（附层次消失说明） |
| 6 个 HTML 入口 | `?v=20261014d` → `?v=20261014e` |

### 24.7 验证结论（`verify-sidebar.js`，180 项断言 0 失败，exit 0）

| 项 | 实测 |
|---|---|
| 侧栏 / 顶栏背景 | `rgb(255,255,255)` ✅ |
| `.main` 左边框 | `1px solid`，存在 ✅ |
| 列表视图会话行距 | `[34]`（32+2）✅ |
| 项目视图会话行距 | `0px` ✅ |
| 项目标题 / 分区标题色 | 均 `rgb(98,101,104)` = `--text-secondary` ✅ |
| 分区标题结构 | `[标题][统计数][钮组]`，`leadingIcon` 全 `false` ✅ |
| 统计数 | 置顶 `1` / 会话 `11` / 项目 `4` ✅ |
| 无置顶空态 | 标题消失、`group-body = 0`、会话数变 `12` ✅ |
| 视图下拉 | 2 项、3 图标（2 项图标 + 1 勾）、在视口内、`aria-expanded` 复位 ✅ |
| 选中当前视图 | 不触发重渲染 ✅ |
| 折叠态 | 72px、标题/统计数/钮组全隐藏、底栏贴底 ✅ |
| 五页 | 零 pageerror / 零 console error / 无 4xx-5xx / 无横向溢出 ✅ |

### 24.8 验证脚本自身修正（第四次同类）

1. 分区标题断言最初对**五页一律执行**，但设置侧栏页没有 `.sb-group-head__label`
   → 改为按 `isApp` 分支（**与 §21/§22/§23 同源**：跨页断言须先确认元素存在）
2. 「无置顶时 `group-body = 0`」最初在**项目视图**下测，那里 group-body 属于项目区 → 先切回列表视图
3. 「标题前无图标」最初用 `h.querySelector('svg')`，把右侧钮组的 `list-filter` 也算进去
   → 改为只判首元素是否为 `<svg>`
4. 「菜单图标 4 个」最初误算，实际**仅当前项打勾**（2 项图标 + 1 勾 = 3）
5. 「折叠态隐藏分区标题」最初查 `.sb-group-head` 的 display，
   实际标题文字与统计数是子元素、已正确 `display: none`，空标题行本身保留属正常

### 24.9 遗留项（未擅自处理）

- chat 页审批卡 `Continue` 仍是 `.ds-btn--primary`，与发送键同为品牌紫（用户已裁决降secondary，待处理）
- `icons.js` 的 `ICON_PATHS`回落分支（页面内旧实心图标迁移完成后删除）
- `QwenPawDesign/donots.md` D2.5「侧边栏 280px / 窗口标题栏 38px」与实际 240px / 40px 冲突

---

## 25. 第十四轮：统计数 (x) + 项目行新建会话 + 悬浮滚动条（2026-10-14 17:40）

资源版本号 `?v=20261014f`（`20261014e` → `f`）。refactor-page 仍为零改动。

### 25.1 五条需求的落地

| # | 需求 | 处理 | 实测 |
|---|---|---|---|
| 1 | 统计数格式 `(x)`、色随标题；`.sb-group-head` padding `12px 4px 4px 10px` | 统计数模板加括号；`color: inherit`（继承标题色，不再另设）；分区标题 padding 右侧 4px | `(1)` / `(11)`；色均 `rgb(98,101,104)`；padding `12px 4px 4px 10px` ✅ |
| 2 | 项目图标色随标题色；项目分组统计数位改「新建会话」钮（悬浮显示，`message-circle-plus`）；项目视图分类标题行不展示新建项目钮 | `.sb-dir__ico` 改 `secondary`；新增 `.sb-dir__new`（绝对定位 `right:4px`）；删除 `#sbAddDir` 钮与监听 | 图标色 == 标题色；分类标题行 count 为 `null`、无新建项目钮；悬浮时 ⊕ 出现且 `right = 行右缘−4` ✅ |
| 3 | 滚动条仅悬浮显示、宽度调小 | `.sb-scroll` 加 `scrollbar-width: thin` + `scrollbar-color` hover 切换 + `::-webkit-scrollbar{width:6px}` | 未悬浮 thumb 透明、悬浮 `rgb(196,199,203)` ✅ |
| 4 | 新建对话图标改`message-circle-plus` | 新增 `messageCirclePlus` 图标；`sb-new__ico` 悬停动效由 `rotate(90deg)` 改`scale(1.08)` | 3 条 path ✅ |
| 5 | 去掉底栏 top 边框 | 删除 `.sidebar-foot` 的 `inset box-shadow` | `box-shadow: none`、`border-top: 0px` ✅ |

### 25.2 需求 2 的两处技术要点

**(a) 图标色被旧规则覆盖** —— 已有 `.sb-dir.is-open .sb-dir__ico { color: --text-default }`
（来自 §18「选中态加深」）优先级高于新加的 `.sb-dir__ico { color: --text-secondary }`，
实测展开态图标仍是 ink-1。解法：从那条规则里**摘掉** `.sb-dir.is-open` 选择器，
只保留 `.sb-nav__item.is-active`，并在注释里写明「项目图标不参与加深」——
展开态已由文件夹形态 + 底色高亮表达，图标色不应再变。

**(b) 新建会话钮必须绝对定位** —— 按钮若按文档流放在 `.sb-dir__count` 之后，
会额外右移「统计数宽度 + gap」，实测 `right` 从 228 变成 250，与统计数**不再同位**。
解法：`position: absolute; right: var(--sb-dir-count-pad-r)`，
与统计数的 `padding-right` 对齐；并在 hover 时给统计数 `visibility: hidden` 让位，避免叠字。

> 这是 §19.2「行首叠加元素必须绝对定位」纪律的**镜像应用**（这次是行尾）。

### 25.3 需求 4 的连带修正：悬停动效

`.sb-new__ico` 原挂 `transform: rotate(90deg)`（为对称的 `plus` 字形设计）。
换成 `message-circle-plus` 这种非对称字形后，旋转 90° 会破坏可读性，
故改为轻微 `scale(1.08)`——仍满足「hover 有反馈」，但不变形。

### 25.4 死代码清理

- `#sbAddDir` 按钮删除 → 其 `[data-new-in-dir]` 之外的 `#sbAddDir` 监听一并删除
- `folderAdd`（新建项目）图标在本项目已无引用 → `ICON_SOURCE` / `LUCIDE_PATHS` 保留但不再被调用
  （暂不删词典条目，避免影响其他页面潜在引用）

### 25.5 规范与验证同步

| 文件 | 改动 |
|---|---|
| `SIDEBAR-SPEC.md` | v1.2：速查表增补（分区标题 padding、滚动条规格）；§3.4 增滚动条表；**新增 §3.7b 项目行尾槽位**（统计数 ⇄ 新建会话钮）；§3.6 重写（`(x)` 格式 + `color: inherit` + 项目分区无统计数）；§3.10 底栏分隔线改为「无」；§7 图标映射 `plus`→`message-circle-plus`、删`folder-plus`；§9 清单 29 → **37 条** |
| `verify-sidebar.js` | 断言 180 → **207 项**；新增统计数 `(x)` 格式与色继承、标题 padding、新建对话图标 path 数、底栏无分隔线、项目图标色、悬浮新建会话钮（出现/同位/让位/不触发折叠）、滚动条 hover 显隐 |
| `assets/icons.js` | 新增 `messageCirclePlus`（lucide `message-circle-plus` 几何 + slug） |
| `assets/shell.css` | 分区标题 padding 改 `12px 4px 4px 10px`；统计数 `color: inherit`；删底栏 `box-shadow`；`.sb-dir__ico` 改 secondary 并从 `.sb-dir.is-open` 加深规则中摘除；新增 `.sb-dir__new`（绝对定位 + hover 让位）；`.sb-scroll` 滚动条 hover 化 + 6px；`sb-new__ico` 动效改 scale；折叠态补隐藏 `.sb-dir__new` |
| `assets/shell.js` | 统计数加括号；项目分区移除统计数与 `#sbAddDir`；项目行内新增 `.sb-dir__new`；`sb-new__ico` 换 `messageCirclePlus`；新增 `[data-new-in-dir]` 点击/键盘监听（带 `stopPropagation`）；删除 `#sbAddDir` 监听 |
| 6 个 HTML 入口 | `?v=20261014e` → `?v=20261014f` |

### 25.6 验证结论（`verify-sidebar.js`，207 项断言 0 失败，exit 0）

| 项 | 实测 |
|---|---|
| 统计数格式 | `(1)` / `(11)`；项目分区 `null` ✅ |
| 统计数色 | `rgb(98,101,104)` == 标题色 ✅ |
| 分区标题 padding | `12px 4px 4px 10px` ✅ |
| 新建对话图标 | `message-circle-plus`，3 path ✅ |
| 底栏 | `box-shadow: none`、`border-top: 0px` ✅ |
| 滚动条 | 6px；未悬浮 thumb 透明、悬浮 `rgb(196,199,203)` ✅ |
| 项目图标色 | == 项目标题色 `rgb(98,101,104)` ✅ |
| 项目分类标题行 | 无统计数、无「新建项目」钮 ✅ |
| 悬浮项目行 | ⊕ 出现、`right = 行右缘 − 4`、统计数 `visibility: hidden` ✅ |
| 点击 ⊕ | **不**触发行展开/收起 ✅ |
| 五页 | 零 pageerror / 零 console error / 无 4xx-5xx / 无横向溢出 ✅ |

### 25.7 验证脚本自身修正（第五次同类）

1. 「新建对话图标」最初对五页断言，但设置侧栏页没有 `.sb-new` → 加 `isApp` 分支
2. 「项目统计数=4」在本轮需求下已作废（项目分区不再有统计数）→ 删除该断言
3. 「会话统计数变 12」需改为 `(12)`
4. 滚动条「未悬浮」态受前序项目行 hover 残留影响 → 先把鼠标移出侧栏再取样
5. Chrome 把 `scrollbar-color: transparent` 归一化为 `rgba(0,0,0,0)` → 断言改判 thumb 色

### 25.8 遗留项（未擅自处理）

- chat 页审批卡 `Continue` 仍是 `.ds-btn--primary`，与发送键同为品牌紫（用户已裁决降 secondary）
- `icons.js` 的 `ICON_PATHS` 回落分支（页面内旧实心图标迁移完成后删除）
- `QwenPawDesign/donots.md` D2.5「侧边栏 280px / 窗口标题栏 38px」与实际 240px / 40px 冲突

---

## 26. 第十五轮：项目分区统计数补回 + 新建会话钮右缘 10px（2026-10-14 18:05）

资源版本号 `?v=20261014g`（`20261014f` → `g`）。refactor-page 仍为零改动。

### 26.1 两条需求的落地

| # | 需求 | 处理 | 实测 |
|---|---|---|---|
| 1 | 项目视图下项目分类标题后补项目总数统计数 | 在「项目」分类标题行加 `.sb-group-head__count`，口径 = `SB_DIRS.length` | `项目 (4)`✅ |
| 2 | `.sb-dir__new` 的 `right` 调整为 10px | `right: var(--spacer-10)`（原 `var(--sb-dir-count-pad-r)` = 4px） | 钮右缘 `222`，行右缘 `232`，差 **10px** ✅ |

### 26.2 需求 2 的一个易混点（已在规范写明）

「新建会话」钮的 `right: 10px` 与项目统计数的 `padding-right: 4px` **故意不同**：

- `4px` 是**统计数自身**的 padding，让数字不贴行末
- `10px` 是**按钮**作为操作元素遵循的行内通用水平内边距，与菜单项/会话项的 10px 对齐

视觉上按钮比数字更靠内一点，这是刻意的层次区分，不是漏改。
已在 `SIDEBAR-SPEC.md` §3.7b 用独立段落说明，防止后人「统一」回去。

### 26.3 一次编辑事故及其修复

用 Edit 工具改 `项目` 分类标题时，`old_string` 片段同时匹配到 `置顶任务` 与 `会话`
两处相同结构的标题行，导致工具把这两处也一并重排为多行缩进：

```html
<!-- 事故后（错误） -->
<span class="sb-group-head__label">
  置顶任务
  <span class="sb-group-head__count">(1)</span>
</span>
```

后果：统计数被嵌套进 label 里，分区标题的**直接子元素结构被破坏**——
`textContent` 变成 `"置顶任务\n (1)"`，且统计数失去了 `margin-left: auto` 的右对齐能力。

> **发现方式**：`verify-sidebar.js` 的「§9-1 置顶任务统计数 (1)」断言 FAIL，
> 实测 label 文本含换行与括号，一眼看出是 DOM 结构被打乱而非数值问题。
> **教训**：批量替换前必须确认 `old_string` 在文件中**唯一**；
> 出现多处相同结构时，改用带上下文的更大片段，或逐处单独替换。
> 已用 `grep -n 'sb-group-head__label">'` 复核四处标签结构，确认全部已恢复单行。

### 26.4 规范与验证同步

| 文件 | 改动 |
|---|---|
| `SIDEBAR-SPEC.md` | v1.3：§1 速查表增「项目行内新建会话钮右缘 10px」；§3.6 统计数口径表「项目」行改为 `(项目数)`；§3.7b 按钮 `right` 改 10px 并新增「为什么 10px ≠ 统计数 4px」说明段；§9 清单第10/13 条同步 |
| `verify-sidebar.js` | 断言数不变（**207 项**），改 2 条断言：项目统计数由 `null` 改 `(4)`；钮右缘由 `行右缘−4` 改 `行右缘−10` |
| `assets/shell.js` | 项目分类标题行补 `.sb-group-head__count`；注释同步（删除「不展示统计数」的旧描述） |
| `assets/shell.css` | `.sb-dir__new` 的 `right` 由 `--sb-dir-count-pad-r`(4px) 改 `--spacer-10`(10px) |
| 6 个 HTML 入口 | `?v=20261014f` → `?v=20261014g` |

### 26.5 验证结论（`verify-sidebar.js`，207 项断言 0 失败，exit 0）

| 项 | 实测 |
|---|---|
| 项目分类标题统计数 | `项目 (4)` ✅ |
| 新建会话钮右缘 | `222`，行右缘 `232`，差 `10px` ✅ |
| 统计数色随标题 | `rgb(98,101,104)` == 标题色 ✅ |
| 四处分区标题结构 | 均为单行 `<span class="sb-group-head__label">标题</span>` ✅ |
| 其余 203 项 | 全部通过（悬浮/选中/折叠/滚动条/下拉菜单等） ✅ |
| 五页 | 零 pageerror / 零 console error / 无 4xx-5xx / 无横向溢出 ✅ |

### 26.6 遗留项（未擅自处理）

- chat 页审批卡 `Continue` 仍是 `.ds-btn--primary`，与发送键同为品牌紫（用户已裁决降 secondary）
- `icons.js` 的 `ICON_PATHS` 回落分支（页面内旧实心图标迁移完成后删除）
- `QwenPawDesign/donots.md` D2.5「侧边栏 280px / 窗口标题栏 38px」与实际 240px / 40px 冲突

---

## 27. 第十六轮：统计数内联化 + 三个遗留项收尾（2026-10-14 18:30）

资源版本号 `?v=20261014h`（`20261014g` → `h`）。refactor-page 仍为零改动。

### 27.1 统计数改为内联（跟随标题后方）

用户澄清：**上一轮我把统计数「修复」回单行是错的** ——
统计数**本就应该嵌套在 `.sb-group-head__label` 内部**，
跟在标题文字后方、左对齐排布，而不是右对齐推到行末。

| 项 | 改动 |
|---|---|
| `shell.js` | 四处标题统一为 `<span class="sb-group-head__label">标题<span class="sb-group-head__count">(x)</span></span>`（单行书写） |
| `shell.css` | `.sb-group-head__count` 删除 `margin-left: auto` 与 `flex: none`，改 `margin-left: 4px` + `font-weight: inherit` |
| `shell.css` | 删除失效规则 `.sb-group-head__count + .sb-group-head__actions`（统计数已非actions 的相邻兄弟） |

> 渲染实测：`置顶任务 (1)` / `会话 (11)` / `项目 (4)` —— 统计数紧跟标题，左对齐。

### 27.2 三个遗留项的处理结果

| 遗留项 | 处理 | 依据 |
|---|---|---|
| **donots D2.5 尺寸冲突** | ✅ 已改 | 规范 `colors_and_type.css` 实为侧栏 **240px /拖拽 200–300 /折叠 72px**（D2.5 原写 280px / 240–360）；标题栏规范侧**无此令牌**，refactor2 自定 40px。已按实际值订正 |
| **chat 页审批 Continue 降 secondary** | ✅ 已改 | `ds-btn--primary` → `ds-btn--secondary`。实测：`allowBg = rgb(255,255,255)`、`allowColor = rgb(31,33,36)`；**全页 `.ds-btn--primary` 数量 = 0**（品牌紫不再出现第二次） |
| **icons.js `ICON_PATHS` 回落分支清理** | ⚠ **不能删，已改为「不可删」警示注释** | 见 27.3 |

### 27.3 ⚠ 自我更正：迁移并未完成，回落分支不能删

我前几轮把「删除 `ICON_PATHS` 回落分支」列为遗留项，**这个判断是错的**。
本轮实测（遍历 `ICON_PATHS` 全部 63 个键 + 五页运行态统计）：

| 维度 | 实测结果 |
|---|---|
| `ICON_PATHS` 旧键总数 | **63** |
| `shell.js` 中调用 `ico(<旧键>)` | **14 个**（collapse / search / close / chevronDown / more / settings / folder / agent / check / info / pin / star / slash / back / barList） |
| 页面 HTML 内联引用的旧键 | **42 处**，分布：cron-jobs / models / agent-config / settings / chat |
| 运行态 `viewBox="0 0 16 16"` 残留 | chat **2** / cron-jobs **5** / models **7** / agent-config 0 / settings 0 |
| lucide 已备好同名几何 | **52 / 63** |
| lucide 尚无对应条目的键 | **11 个**：`chevronRightSm` / `question` / `delete` / `stateDone` / `stateRunning` / `stateAlert` / `stateCancel` / `code` / `card` / `link` / `dirOpen` |

**结论**：删除回落分支会让上述 **56 处**（14 + 42）图标**全部渲染为空白**，
是明确的破坏性操作。已在 `icons.js` 该分支上方写入量化警示注释，
写明「暂不可删」+ 具体数字 + 删除条件。

**删除条件**（满足全部才可删）：
1. 五页运行态 `svg[viewBox="0 0 16 16"]` 数量 == 0；
2. `shell.js` 中 `ico(<旧键>)` 调用数 == 0；
3. 页面 HTML 内联旧键引用数 == 0；
4. 11 个无 lucide 替代的键已补齐几何或完成映射改名。

### 27.4 规范与验证同步

| 文件 | 改动 |
|---|---|
| `SIDEBAR-SPEC.md` | v1.4：§3.6 统计数行改为「嵌套在 label 内、左对齐、`margin-left: 4px`」；约束区新增代码示例 + **明确禁用 `margin-left: auto` 与兄弟节点写法**，并说明早期右对齐写法已废止；§9 清单第 9 条同步 |
| `verify-sidebar.js` | 断言 207 → **211 项**：新增 4 项——统计数必须是 label 后代（`countInline`）、label 全文 == 标题+统计数、统计数色继承、标题名改取 `firstChild` 文本节点（避开内联统计数） |
| `assets/shell.js` | 四处标题内联化（单行）；注释说明统计数左对齐意图 |
| `assets/shell.css` | 统计数去 `margin-left:auto`/`flex:none`，加 `margin-left:4px`+`font-weight:inherit`；删失效的兄弟选择器规则 |
| `assets/icons.js` | `ICON_PATHS` 回落分支加量化警示注释（暂不可删） |
| `pages/chat.html` | 审批 `Continue` 由 `ds-btn--primary` 改 `ds-btn--secondary` |
| `QwenPawDesign/donots.md` | D2.5 尺寸按规范真源订正；新增 **D2.18**（统计数必须内联左对齐，禁用 `margin-left:auto`） |
| `TraeWorkDesign/SKILL.zh.md` | 分区标题条目改为「内联统计数」，明确禁止右对齐写法 |
| 6 个 HTML 入口 | `?v=20261014g` → `?v=20261014h` |

### 27.5 验证结论（`verify-sidebar.js`，211 项断言 0 失败，exit 0）

| 项 | 实测 |
|---|---|
| 统计数内联 | `countInline = true`（是 label 后代，非兄弟）✅ |
| 统计数紧跟标题 | label 全文 == `置顶任务(1)` / `会话(11)` / `项目(4)` ✅ |
| 统计数色 | `rgb(98,101,104)` == 标题色 ✅ |
| 审批 Continue | `ds-btn--secondary`，白底 ink 字 ✅ |
| 全页品牌紫按钮 | `.ds-btn--primary` == **0** ✅ |
| 五页 | 零 pageerror / 零 console error / 无 4xx-5xx / 无横向溢出 ✅ |

### 27.6 仍未完成（需单独排期）

- **`ICON_PATHS` → lucide 全量迁移**（56 处调用/引用 + 11 个缺几何的键）——
  这是独立的中等体量任务，不适合在侧栏视觉微调轮次里顺手做
- **16x16 实心图标残留清零**（当前 chat 2 / cron-jobs 5 / models 7）

---

## 28. 第二十八轮：设置侧栏收尾 + 卡片体系与内容区版式（2026-10-15）

> 本轮**只改原型层**（`docs/design/refactor2/`）。
> `console/src/`（React 源码）**一行未动** —— 用户明确当前阶段为原型设计。

### 28.1 设置侧栏：移除智能体选择器

`renderSettingsSidebar()` 原在「智能体配置」组内渲染一行 `.sb-agent` 智能体下拉选择器。
用户要求去掉该选择，故：

- `SB_SETTINGS` 的「智能体配置」组删掉 `agentSelector: true` 标记
- 渲染分支 `${g.agentSelector ? ... : ''}` 整段移除
- 该组菜单项直接由 `.sb-nav` 容器承载，项间 2px 间距不变

> 与 React 源码 `SettingsCenter/index.tsx` 对齐 —— 那边本来就没有智能体选择器。
> 至此设置侧栏结构与源码完全同形（3 组 19 项，无总标题）。

### 28.2 设置内容区：改为运行配置页风格（880px）

原先设置页用的是自己的 `.page-inner--narrow` 但卡片/表单层级与运行配置页各写一套。
本轮统一为**同一套**：

- 内容宽固定 **880px**（`.page-inner--narrow`），与运行配置页、聊天页一致
- 新建 `assets/settings.css`，只补运行配置页没有的**模块分类层**：
  `.sec-head`（分类标题）/ `.sec-body`（卡片组）/ `.row-group`（紧凑行列表）
- 「通用」页拆为两个模块分类：**基础偏好**（语言/字号/工作目录）+ **通知与更新**（三个开关）
- 「侧边栏」页新增**快捷键**模块：应用快捷键卡（搜索框）+ 快捷键行列表（键位胶囊 + 编辑钮）
- 分组卡片继续复用 `.ds-card .cfg-group`，表单继续复用 `.ds-form` 行内左置栅格

**间距阶梯**（TraeWork「容器间距」）：

| 关系 | 间距 |
|---|---|
| 模块分类标题 ↔ 其下卡片 | `--spacer-12` |
| 同组卡片之间 | `--spacer-16` |
| 卡片 ↔ 下一模块分类标题 | `--spacer-32` |

> `.sec-head` **不带边框/填充/图标** —— 它是文字标识而非容器，
> 避免与卡内 `.cfg-group__head`（带 32px 图标 tile）混淆。

### 28.3 模型页：卡片由「全字段卡」改为 B 档简洁卡

原卡面把 `Endpoint` / `API Key` 平铺在卡里，卡面过高且信息密度失衡。
按用户决策改为**简洁卡 + 详情面板**（凭据收进二级层）：

| 位置 | 改前 | 改后 |
|---|---|---|
| 卡头 | 图标 + 名称 + 域名 + 角标 | 不变 |
| 卡面正文 | `pc-fields` 两行字段（Endpoint / API Key） | **一行描述**（12px / 恒 1 行截断） |
| 卡底 | 计数 + 2 按钮 | 不变，另加 inset 分隔线 |
| 凭据 | 平铺在卡面 | 收进 `.detail-panel`（点卡展开） |
| 网格列宽 | `minmax(320px,1fr)` | `minmax(280px,1fr)`（880px 下 3 列） |

交互：点卡 → 展开详情面板（`Enter`/`Space` 同效，卡有 `role=button` + `tabindex=0`）；
卡内按钮 `stopPropagation`，不连带触发整卡。

### 28.4 补齐缺失的 lucide `link` 几何

实测发现 `models.html` 与 `chat.html` 的 `data-ico="link"` **不在 `LUCIDE_PATHS` 中**，
落到 `ICON_PATHS` 的 TraeWork 实心图标（`viewBox="0 0 16 16"`），
违反 SIDEBAR-SPEC §7「图标唯一来源 lucide-react」。

已从 `lucide-react@0.562.0` 的 `dist/esm/icons/link.js` 提取原始 `__iconNode`
两条 path 补入 `LUCIDE_PATHS`，并在 `ICON_SOURCE` 登记溯源。
模型页 4 个卡面图标现均为 `viewBox="0 0 24 24"`。

### 28.5 新增交付物：卡片设计规范 CARD-SPEC.md

**`docs/design/refactor2/CARD-SPEC.md`** —— 卡片设计的单一真源文档，10 节：

| 节 | 内容 |
|---|---|
| §1 | 三档卡片速查表 + 一页量测速查表（30 项精确取值 + 令牌名） |
| §2 | **通用铁律 8 条** + 禁用清单 6 条 |
| §3 | 三层结构（页面 → 模块分类标题 → 卡片）+ 越级禁令 |
| §4 | **逐档规格**：A 大卡片（聚合）/ B 中卡片（实体）/ C 小卡片（紧凑）+ 详情面板 |
| §5 | 状态矩阵（6 态）+ 状态角标语义表 |
| §6 | 网格与响应（四档断点，列数不写死） |
| §7 | 无障碍（9 项） |
| §8 | **发布前自查清单 21 条**（逐条可量测） |
| §9–10 | 实现位置速查 + 与 SIDEBAR-SPEC 的分工边界 |

**选档判据**：只看一件事 —— **卡面要不要放下 3 行以上正文**。
不要就选 B（实体）或 C（紧凑）；要就选 A（聚合）。

**核心纪律**（与 SIDEBAR-SPEC 同一套价值观）：

- 三级圆角：卡片 12 > 卡内控件 8 > 标签 4–6，**卡片必须比内部按钮更圆**
- 零投影：层级只靠 1px 描边 + 表面明度差
- 零嵌套：卡内不得再放 `.ds-card`，改用分隔线 + 间距
- 悬浮只改描边（l3），**不加底色** —— 底色留给「选中」的语义
- 选中用中性叠加 `--bg-overlay-l2` + 字重 500，**零品牌紫**
- 凭据不进卡面，一律收进详情面板

### 28.6 本轮验收

| 项 | 结果 |
|---|---|
| `verify-sidebar.js` | **208 项断言全过**（侧栏零回归） |
| 模型页卡片实测 | 圆角 12px / 零投影 / 1px l2 描边 / 内边距 16px / 描述恒 1 行 / 同格等高 / 图标 tile 36×36 r8 / 卡内按钮 r8 / 零嵌套卡片 / 页面标题仅 1 个 / 内容宽 880px / 无横向溢出 |
| 交互 | 点卡开详情 ✅；卡内按钮不连带触发 ✅；`Enter`/`Space` 可触发 ✅ |
| 控制台 | 五页零 pageerror / 零 console error |

### 28.7 本轮改动文件清单

| 文件 | 动作 |
|---|---|
| `assets/shell.js` | 移除智能体选择器（`SB_SETTINGS` 标记 + 渲染分支） |
| `assets/settings.css` | **新建**：模块分类层 + 紧凑行列表 |
| `assets/models.css` | **重写**：B 档简洁卡 + 详情面板 |
| `assets/icons.js` | 补 `link` 的 lucide 几何 + `ICON_SOURCE` 登记 |
| `pages/settings.html` | 880px + 分类标题 + 快捷键模块 |
| `pages/models.html` | 简洁卡 + 详情面板 + 交互 |
| `CARD-SPEC.md` | **新建**：卡片设计规范 |
| `verify-sidebar.js` | 上一轮加的 `isApp` 门控（本轮无改） |

### 28.8 仍未完成

- **`ICON_PATHS` → lucide 全量迁移**（承 §27.6，本轮已顺手补 `link` 与 `code`，剩 16x16 实心残留待清）
- ~~CARD-SPEC 无头验证脚本~~ → **已于第 29 轮补齐 `verify-card.js`**

---

## 29. 第二十九轮：卡片规范量测化 + 并入 TraeWorkDesign（2026-10-15）

本轮完成用户消息 3 的第 5、6 点：把 CARD-SPEC 从「纸面约定」升级为「无头量测的实测值」，
并把 SIDEBAR-SPEC / CARD-SPEC 两份规范整合进 TraeWorkDesign 的概览文档。

### 29.1 新建可运行的卡片参考实现

| 文件 | 说明 |
|---|---|
| `assets/cards.css` | **新建**：A/B/C 三档 + 详情面板 + 状态变体的唯一实现出口 |
| `pages/card-spec.html` | **新建**：三档示例 + 状态矩阵（选中/禁用）+ 详情面板，可直接量测核对 |
| `verify-card.js` | **新建**：39 项无头断言，覆盖 CARD-SPEC §8 中带 ★ 的 30 条 |

**为什么必须先建实现再写规范**：CARD-SPEC v1.0 里 A/C 两档的数值是推导出来的，
无法验证。建了参考实现后，文档里每个数字都有 `getComputedStyle` 实测来源，
「规范」与「实现」不会漂移。

### 29.2 CARD-SPEC.md 升级为 v1.1（全文数值改为实测）

- 新增 **§0 怎么用这份规范**（你要做的事 → 看哪节）
- **§1.1 一页速查表**扩为「取值 + 令牌 + 实测」三列，覆盖表面/圆角/卡面尺寸/内边距/卡内间距/网格/图标/文字/颜色/动效 10 类
- **§4 逐档规格**每档补齐：卡宽卡高、内边距、图标 tile 尺寸与图标尺寸与位置、标题与描述字号行高颜色、
  卡内各级间距、圆角、阴影、悬浮与聚焦效果、网格定义 —— 全部带实测列
- **§4.5 新增三档速比表**（12 个维度横向对比，用于选档）
- **§5 状态矩阵**补 C 档悬浮特例与实测值
- **§6 网格**改为三档独立列定义 + 断点列数
- **§8 自查清单**从 21 条扩为 **40 条**（分 8 组），30 条标 ★ 可无头量测

### 29.3 实测关键值（1440×900，内容宽 880px）

| 档 | 卡宽×卡高 | 内边距 | tile | 标题 | 描述 | 网格 | 列间距 |
|---|---|---|---|---|---|---|---|
| A | 400×402 | 20/24 | 40×40 r8 · 图标 20 | 16px/600/24 | —（用列表） | `minmax(360px,1fr)` | 16px |
| B | 400×**156** | 16 | 36×36 r8 · 图标 18 | 13px/600/20 | 12px/18 恒 1 行 | `minmax(280px,1fr)` | 16px |
| C | 264×**72** | 12 | 28×28 r8 · 图标 14 | 13px/600/20 | 12px/18 恒 1 行 | `minmax(200px,1fr)` | **12px** |

同行等高实测：A 402=402 · B 156×3 · C 72×4。
详情面板：卡头 74px（`16px 20px`）、tile 32×32、表单区 `4px 20px 12px`、输入框 filled 无边框。

### 29.4 补齐缺失的 lucide `code` 几何

`card-spec.html` 的 A 档列表项用到 `data-ico="code"`，该键不在 `LUCIDE_PATHS`，
落到 `ICON_PATHS` 的 TraeWork 实心图标（`viewBox="0 0 16 16"`），违反 SIDEBAR-SPEC §7。
已从 `console/node_modules/lucide-react/dist/esm/icons/code.js` 提取两条 path 补入，
并在 `ICON_SOURCE` 登记。修复后卡片示例页 4 类图标全部为 `0 0 24 24`。

### 29.5 两份规范并入 TraeWorkDesign

`docs/design/TraeWorkDesign/design-system-overview.html` 由 7 节扩为 **10 节**（v1.1）：

| 节 | 内容 |
|---|---|
| **08 侧边栏规范 Sidebar** | 可交互侧栏骨架示例（悬浮/选中对比）+ 8 条成文规范摘要表 |
| **09 卡片规范 Card** | A/B/C 三档**真实渲染示例**（含选中/禁用态）+ 三档速比表 + 9 条规范摘要 |
| **10 QwenPaw Console 规范源文件** | 6 张直达卡片（参考实现页 / 两份规范全文 / 索引） |

新增配套样式（`.sb-*` `.card-a/b/c` `.mm` 量测标注 `.spec-src`）内联在本文件 `<style>` 内，
保持文件自包含、可离线预览。

**顺带修复的文件既有缺陷**：原 04/06/07 章的三处规则表写作 `<div class="rule-table"><tr>`，
`<tr>` 被浏览器丢弃导致三行文字连成一段。已统一改为 `<table class="rule-table">`，
并把 `.rule-table` 的 `border-collapse: collapse` 改为 `separate + border-spacing: 0`
（collapse 会让 `border-radius` 失效）。

### 29.6 本轮验收

| 项 | 结果 |
|---|---|
| `verify-card.js` | **39 项断言全过** |
| `verify-sidebar.js` | **208 项断言全过**（侧栏零回归） |
| 卡片示例页量测 | 40 项逐条核对通过；同行等高、描述恒 1 行、图标全 lucide、零嵌套、零投影 |
| 概览文档 | 10 节标题正确、8 张示例卡 + 6 行侧栏渲染正常、无横向溢出、console error 0 |
| 交互 | 选中态切换 ✅；`Enter` 触发 ✅；卡内按钮不改变整卡状态 ✅ |

### 29.7 本轮改动文件清单

| 文件 | 动作 |
|---|---|
| `assets/cards.css` | **新建**：三档卡片实现 |
| `assets/icons.js` | 补 `code` 的 lucide 几何 + `ICON_SOURCE` 登记 |
| `pages/card-spec.html` | **新建**：卡片规范示例页 |
| `CARD-SPEC.md` | 升级 v1.1：§0 新增、§1.1 三列化、§4 逐档量测表、§4.5 速比、§8 扩至 40 条 |
| `verify-card.js` | **新建**：39 项无头断言 |
| `index.html` | 新增「卡片规范」入口卡 + 「规范单一真源」表（规范 / 覆盖范围 / 可视化页 / 验证脚本） |
| `../TraeWorkDesign/design-system-overview.html` | 7 节 → 10 节；修 3 处 `div`→`table`；`.rule-table` 改 separate |
| `verify-sidebar.js` | 本轮无改（仅回归通过） |

### 29.8 仍未完成

- **`ICON_PATHS` → lucide 全量迁移**（承 §27.6 / §28.8，已补 `link`、`code`，其余 16×16 实心残留待清）
- **system.pdf 未重生成**：本轮走的是「概览文档新增章节」路线（用户给了二选一，此选项可点开、可跳转、能实时验证）；
  若还需要一份离线 PDF 归档，可后续用浏览器打印该概览页导出
- ~~**模型页 B+ 档变体**~~ → **已于第三十轮落地，见 §30.2**

---

## 30. 第三十轮：标题左缘修复 + B+ 档变体 + C 档加宽 + 悬浮投影

> 本轮 4 项反馈全部落地。资源版本 `?v=20261015a` → `?v=20261015b`。
> 验证：`verify-sidebar.js` 208 断言全过 · `verify-card.js` **39 → 47** 断言全过。

### 30.1 设置页标题错位：根因是 flex 交叉轴 auto margin

**现象**：用户反馈「设置页面的标题我没有改位置到居中，为什么擅自改动了」。
上一轮为对齐 SIDEBAR-SPEC 把 `.page-head--inset` 从全宽改成 `max-width + margin:0 auto`，
结果标题被推到 x=674，而下方内容区在 x=396，**错位 278px**。

**根因**：`.page` 是 `display:flex; flex-direction:column` 容器。
在 flex 列容器的**交叉轴**（水平方向）上使用 `auto` 外边距，
会**禁用默认的 `stretch` 定尺寸行为** —— 元素收缩到内容宽（实测 325px）再被 auto margin 居中。

```css
/* 错误：margin 居中 + 交叉轴 → 禁用 stretch */
.page-head--inset { max-width: calc(880px + 32px*2); margin: 0 auto; }

/* 正确：width:100% + max-width + align-self 居中 */
.page-head--inset {
  flex: none;
  width: 100%;
  max-width: 880px;      /* 与 .page-inner--narrow 同宽 */
  align-self: center;    /* 居中不靠 auto margin */
  padding: var(--spacer-32) var(--spacer-32) 0;
}
.page-head--inset-wide { max-width: 1360px; }   /* 定时任务页 */
```

**修复后实测**（三页标题左缘 = 内容区左缘）：

| 页面 | `.page-head--inset.x` | `.page-inner.x` | 标题 `.x` | 结论 |
|---|---|---|---|---|
| settings | 396 | 396 | 428（= 396 + 32 padding） | ✅ 对齐 |
| models | 396 | 396 | 428 | ✅ 对齐 |
| cron（wide） | 241 | 241 | 273（= 241 + 32） | ✅ 对齐 |

> **教训**：flex 布局里凡是要「限宽 + 居中」，一律用 `max-width + align-self`，
> 不要用 `margin: 0 auto`——后者在 flex 容器里会静默取消 stretch。

### 30.2 B+ 档变体（B 档描述下多一行灰色次要说明）

**为什么是变体而不是新档位**：B 档「描述恒 1 行」正是保证网格等高的机制。
为了塞第二行而把 `.card-b__desc` 改成 2 行，同网格里"有/无第二行"的卡就会高度参差。
所以 B+ 档**新增一个独立行** `.card-b__desc-sub`，卡高由内容自然撑开。

**实现三处**：
- `assets/cards.css`：`.card-b--plus`（当前为空占位，语义标记）+ `.card-b__desc-sub`
- `assets/models.css`：`.provider-card--plus` + `.pc-desc-sub`（模型页同源实现）
- `pages/card-spec.html`：B+ 档参考示例 2 张（独立 `.card-b-grid`，验证不与 B 档混排）
- `pages/models.html`：3 张云端提供商卡全部加 `--plus` + 次要说明（鉴权方式）

**量测值**（1440×900 / 880px 内容宽 / `getComputedStyle`）：

| 项 | 值 |
|---|---|
| B+ 卡宽 × 卡高 | 400 × **178**（B 档 156 + 4 间距 + 18 说明行） |
| `.card-b__desc-sub` | `12px / 18px / 400` · `rgb(154,157,163)` · `margin-top 4px` · 恒 1 行 |
| 可用宽度 | 卡宽 − 32px = **366px** |
| `.pc-desc-sub`（模型页） | `12px` · `rgb(154,157,163)` · `mt 4px` · 卡高 174 |

**新增铁律 9**：同网格内不得混排不同档位/变体（B 与 B+ 不可同网格）。

### 30.3 C 档列宽 200 → 320：一行恒 2 张

用户原话：「卡片 C 档宽度过小，在整个页面中卡片在一行的排版只允许展示两个」。

**原状计算**：`minmax(200px,1fr)` 在 880px 内容宽下 auto-fill 排 4 列
（4×200 + 3×12 = 836 ≤ 880），单卡仅 **264px**，描述频繁截断，视觉"碎且小"。

**改后**：`minmax(320px,1fr)` → 2×320 + 12 = 652 ≤ 880；3 张需 984 > 880 放不下
→ **恒定 2 列**，单卡实宽 **402px**。与 A / B 档列数恰好一致，三档网格右边界对齐。

### 30.4 已批准偏离：卡片悬浮投影

用户原话：「鼠标悬浮只有边框的变化，我希望再加上阴影的变化」。

零投影下 hover 只有 `1px l2→l3` 的描边明度变化，在 12px 密排网格里肉眼几乎不可辨。
登记为**受控偏离**，令牌 `--shadow-card-hover: 0 2px 12px rgba(31,33,36,.08)`
（定义于 `assets/tw-tokens.css §3.4`），并写入 `CARD-SPEC §2.2`，含 5 条硬约束：

1. 常态必须 `box-shadow: none`（页面静止无任何常驻投影）
2. 只在 `:hover` / `:focus-visible` 生效，≤ 120ms
3. Y ≤ 2px、模糊 ≤ 12px、透明度 ≤ .10（微抬升而非浮起）
4. **三档统一一档投影**，禁止按档位分级
5. 与浮层投影（dialog Y=12 / menu Y=24）严格区分

**关键区分**：**选中态与加载态不加投影** —— 选中是持久状态，常驻投影会让整页"浮起来"。

### 30.5 概览文档第 08 章：侧边栏区域 padding 补全

用户原话：「规范预览文档中侧边栏的设计是否少了整个区域的 padding 的描述，现在效果看着是紧贴的」。

**问题**：概览文档 `.sb-shell` 没有任何内边距，`.sb-row` 直接贴边 —— 与
`shell.css` 真实实现（`.sidebar-main { padding: 0 8px }`）不符。

**修复**：示例补齐三层 padding 结构，并新增 `.sb-main` 包裹层：

| 层 | padding | 作用 |
|---|---|---|
| `.sb-shell` | `8px 0` | 上下留白（本页特有，模拟侧栏上下边距） |
| `.sidebar-main` → `.sb-main` | `0 8px` | 主区左右各 8px |
| `.sidebar-foot` → `.sb-foot` | `0 8px 8px` | 左右 8px + 底部 8px |
| `.sb-row` | `0 10px` | 行内文字再内缩 10px |

**实测**：图标左缘距 `.sb-shell` 左缘 **19px**（8 + 10 + 1px 描边），
并在右侧说明区新增「整区 padding（三层，缺一即"紧贴"）」块 + 规则表新增一行。

### 30.6 本轮验收

```
verify-sidebar.js  →  断言 208 项，失败 0 项
verify-card.js     →  断言  47 项，失败 0 项（原 39 项 + 新增 8 项）
overview 量测      →  10 节 · C 档 434px×2 · B+ 164 vs B 150 · sub 12/18 ·
                      常态 shadow none · hover shadow 0 2px 12px · 无横向溢出 · error 0
```

新增断言编号：§8-3（常态零投影）、§8-10（B+ 178）、§8-12b（不混排）、
§8-17b（次要说明规格）、§8-20b（C 档 2 列）、§8-26b / §8-27b / §8-27c（投影）。

### 30.7 改动文件清单

| 文件 | 动作 |
|---|---|
| `assets/shell.css` | 修 `.page-head--inset` 定位（`margin:0 auto` → `width:100% + align-self:center`） |
| `assets/tw-tokens.css` | 新增 `§3.4` 卡片悬浮投影令牌 + 顶部冲突裁决第 2 条登记偏离 |
| `assets/cards.css` | 三档 hover 阴影 · C 档列宽 320 · B+ 变体样式 |
| `assets/models.css` | `.provider-card` hover 阴影 · `.pc-desc-sub` / `.provider-card--plus` |
| `pages/models.html` | 3 张云端提供商卡升级为 B+ 档 |
| `pages/card-spec.html` | 新增 B+ 档示例区（2 张）· C 档标注改 320px |
| `verify-card.js` | 39 → 47 项断言 |
| `CARD-SPEC.md` | v1.1 → v1.2：新增 §2.2 已批准偏离 / §4.2.1 B+ 档 / 铁律 9 / §4.5 与 §6 扩充 / §8 扩至 43 条 |
| `index.html` | 断言计数 39 → 47 |
| `../TraeWorkDesign/design-system-overview.html` | v1.1 → v1.2：08 章侧栏 padding 三层还原 · 09 章 B+ 档示例 + C 档 320px + 三档 hover 阴影 · 速比表扩为 5 列 · 规则表补 4 行 |
| `pages/*.html` `index.html` | 资源版本 `?v=20261015a` → `?v=20261015b` |
| `verify-sidebar.js` | 本轮无改（208 回归通过） |

### 30.8 仍未完成

- **`ICON_PATHS` → lucide 全量迁移**（承 §27.6 / §28.8，已补 `link`、`code`，其余 16×16 实心残留待清）
- **system.pdf 未重生成**（走概览文档章节路线；若需离线 PDF 可用浏览器打印导出）
- **`.page-head--inset` 未做无头断言**：当前靠一次性量测脚本验证，
  建议在 `verify-sidebar.js` 补一条「标题左缘 == 内容区左缘」的跨页断言，防止回归

---

## 31. 第三十一轮：C+ 档条目卡变体 + C 档 tile 等高化与图片支持

> 资源版本 `?v=20261015b` → `?v=20261016a`。
> 验证：`verify-card.js` 47 → **54** 断言全过 · `verify-sidebar.js` **208** 全过。

### 31.1 C+ 档 · 条目卡变体（新增，对应用户截图）

用户截图是典型的「技能库 / 插件市场」列表：左图标 + 中名称描述 + **右侧状态或操作**。
这是 C 档不具备的能力，故新增 C+ 档变体。

**与 C 档的唯一区别**：卡面右侧多一个 **38×38 尾区槽位**。
卡高、tile、文字、圆角、内边距**全部不变**，故 **C 与 C+ 可同网格混排**。

**尾区三型**

| 修饰类 | 内容 | 可点 | 规格 |
|---|---|---|---|
| `--ok` | 绿色对勾（已安装） | ❌ | 16px lucide `check` / `--status-success-default` |
| `--tag` | 文字角标（更新 / 离线） | ❌ | `ds-tag--neutral`（20 高 / r4 / 11px·500） |
| `--act` | 描边图标按钮（安装） | ✅ | `ds-btn--icon--sm` 28×28 / r8，**须 stopPropagation** |

**槽位尺寸恒定**是硬约束：`.card-cp__tail` 固定 `38×38`，
三型内容在槽内居中 —— 切换尾区类型不得改变卡高，否则同网格必然参差。

### 31.2 C 档 tile 28 → 38：与文字块等高（用户反馈 2）

用户原话：「C档卡片设计前面的图标高度有右侧内容高度是一致的，这点做下调整，
目前看着图标区域高度要比内容高度小一点」。

| | 原值 | 新值 |
|---|---|---|
| tile 边长 | 28×28 | **38×38** |
| 内嵌图标 | 14px | **18px** |
| 右侧文字块 | 38px（名称 20 + 描述 18） | 38px |
| **tile / 文字块高度比** | **0.74（矮一截）** | **1.00（严格等高）** |

**38 不是随手取的美观值**，而是由文字规格推导：名称行高 20px + 描述行高 18px。
文字规格一改，tile 必须同步改 —— 规范里写明了这个依赖关系。

**卡高仍是 72px**（未变）：72 = 12 padding ×2 + 38 内容 + 5 余量 ×2。

### 31.3 tile 支持图片（用户反馈 2 后半句）

「图标区域不一定只展示图标，可能会是图片」—— tile 定义为**媒体位**，两种内容共用同一盒模型：

| 模式 | 类名 | 内容 | 底色 | 实测 |
|---|---|---|---|---|
| 图标（默认） | — | Lucide 描边 18px | `--surface-field` | `rgb(242,242,243)` |
| 图片 | `.card-c__tile--image` | `<img>` 铺满 + `object-fit: cover` | **transparent** | `rgba(0,0,0,0)` |

**关键点**：图片模式**必须显式声明 `background: transparent`**，
否则图片四周露出 `--surface-field` 的灰边，深色图标上非常明显。
另加 `overflow: hidden`（裁切到 r8）与 `line-height: 0`（消除 SVG 基线偏移，
用 `line-height` 而非 `font-size: 0`，避免吞掉图片 alt 文本破坏无障碍）。

### 31.4 顺带修正：`.ico` 的 16px 默认值覆盖了 SVG width

排查 tile 图标尺寸时发现一个**实现与规范的漂移**：

```css
/* tw-tokens.css */
.ico { width: var(--icon-size-16); height: var(--icon-size-16); }
```

**CSS 声明的优先级高于 SVG 的 `width`/`height` 表现属性**——
HTML 里写 `data-size="20"` / `data-size="18"` 全都被压成 16px。
实测确认：A 档 tile 内图标实际是 16px（规范标称 20px）、B 档也是 16px（标称 18px）。

修复：在卡片层显式声明，**不依赖 `data-size`**：

```css
.card-a__tile .ico { width: 20px; height: 20px; }
.card-b__tile .ico { width: 18px; height: 18px; }
.card-c__tile .ico { width: 18px; height: 18px; }
```

> 这类问题只有靠**无头量测**才会暴露 —— 肉眼看「有个图标」不会发现它只有 16px。

### 31.5 混排判据

新增判据并写入规范与概览：**能否混排只看卡高是否改变**。

- B+ 加了一行说明 → 156→178 → **必须独立网格**（铁律 9）
- C+ 只在右侧加一列 → 仍 72 → **可与 C 档混排**

### 31.6 本轮验收

```
verify-card.js  →  断言 54 项，失败 0 项（原 47 + 新增 7）
verify-sidebar.js  →  断言 208 项，失败 0 项
card-spec.html 量测 →  C 档 5 张 + C+ 档 5 张全部 72px
                      tile 38×38 == meta 38×38；图标 18px
                      图片 tile：img 38×38 + cover + 底色透明
                      尾区槽位 5 个全 38×38，三型齐备
概览文档 v1.3   →  10 节 · 8 张 C/C+ 卡全 72px · 无横向溢出 · console error 0
```

新增断言：§8-9（tile 38）/ §8-12c（tile 与文字块等高）/ §8-12d（图标 20/18/18）/
§8-18b（图片 tile 规格）/ §8-18c（图片底色透明）/ §8-27d（尾区槽位 38×38 三型齐备）/ §8-27e（尾区按钮存在）。

### 31.7 改动文件清单

| 文件 | 动作 |
|---|---|
| `assets/cards.css` | C 档 tile 28→38 + `overflow/line-height` + `--image` 图片模式；新增 §3.2 C+ 尾区三型；三档 tile 内图标尺寸显式声明 |
| `pages/card-spec.html` | C 档示例补图片 tile；**新增 C+ 档示例区 5 张**（覆盖尾区三型）+ 尾区说明段 |
| `verify-card.js` | 47 → 54 项断言 |
| `CARD-SPEC.md` | v1.2 → v1.3：§1.1 补 tile 38 / 尾区槽位 / §4.3 重写（等高推导 + 图片模式）/ **新增 §4.3.1 C+ 档** / §4.5 扩为 5 列 / §8 补 5 条★ |
| `index.html` | 断言计数 47 → 54 |
| `../TraeWorkDesign/design-system-overview.html` | v1.2 → v1.3：C 档示例替换（含图片 tile）+ **新增 C+ 档示例区** / 速比表扩为 6 列 / 规则表补 5 行 |
| `pages/*.html` `index.html` | 资源版本 `?v=20261015b` → `?v=20261016a` |
| `verify-sidebar.js` | 本轮无改（208 回归通过） |

### 31.8 仍未完成

- **`ICON_PATHS` → lucide 全量迁移**（承 §27.6 / §28.8/ §30.8）
- **system.pdf 未重生成**（走概览文档章节路线；若需离线 PDF 可用浏览器打印导出）
- **`.page-head--inset` 未做无头断言**（建议在 `verify-sidebar.js` 补「标题左缘 == 内容区左缘」跨页断言）
- **`.ico` 的 16px 默认值是全局陷阱**：本轮只在卡片层局部覆盖，
  其他写 `data-size="18"/"20"` 但没有局部覆盖的地方（如 shell.js 渲染的行内图标）可能同样被压成 16px，
  后续应考虑给 `ico()` 生成的 SVG 加内联 `style="width:Npx"` 或改用 `.ico-18` 修饰类

---

## 32. 第三十二轮：四档卡高固定 + C+ hover-reveal 变体 + 状态标签规范

> 资源版本 `?v=20261016a` → `?v=20261019a`。
> 验证：`verify-card.js` 54 → **68** 断言全过 · `verify-sidebar.js` **208** 全过。

### 32.1 四档卡高全部硬锁 `height`

用户反馈：「每一类的卡片高度是否也能固定一下」。

**改动前实测的问题**（这是本轮的关键发现）：

| 档位 | 改动前 | 问题 |
|---|---|---|
| A | `min-height: auto`，3 条列表项 402px、**4 条 442px** | 靠网格 `stretch` 碰巧等高；脱离网格单用即漂移 |
| B | `min-height: auto`，156px（靠 `nowrap` 侥幸稳定） | 同上 |
| B+ | `min-height: auto`，178px | 同上 |
| C | `min-height: 72px` | 有下限但不是硬锁 |

**为什么必须从 `min-height` 换成 `height`**：
网格内 `align-items: stretch` 会把矮卡拉高、**把高的裁掉**——
项数不等时视觉上"没报错"但内容已经丢了。硬锁 `height` + `overflow: hidden` 后，
越界内容被**明确裁掉**而非静默溢出。

**四档固定值与推导**

| 档位 | 卡高 | 推导 |
|---|---|---|
| A | **402px** | 20 padding×2 + 卡头 44 + 16 + 列表 160 + 16 + 图示 112 + 16 + 卡底 40 |
| B | **156px** | 16 padding×2 + 卡头 36 + 12 + 描述 18 + 12 + 卡底 40 + 12 卡底内距 |
| B+ | **178px** | B 的 156 + 4 次要行间距 + 18 次要行 |
| C / C+ | **72px** | 12 padding×2 + 38 内容 + 5 余量×2 |

**A 档如何吸收项数差异**：`.card-a__list { flex: 1; min-height: 0 }`
—— 卡高锁死后由列表区吸收「项数不足」的空白，
实测 **2 条与 4 条列表项都恰好 402px**（改动前 4 条会撑到 442）。

> **写进规范的判据**：卡高必须**只由结构决定，不由内容量决定**。
> 内容量超出档位承载力（列表项 >4）时，正确做法是换档位，不是让卡变高。

### 32.2 C+ 档 hover-reveal 变体（悬浮显操作）

用户反馈：「C+ 档的卡片操作区能否再加一版鼠标悬浮卡片时显示操作区按钮的设计」。

**动机**：列表项一多，每张卡右侧都常驻操作按钮 → 右侧一排按钮墙，
且"每张卡能做什么"要逐个读，认知负担重。

**方案**：静态态只显**状态**（对勾/角标），悬浮时才显**操作**。

| | 状态层 `.card-cp__tail-state` | 操作层 `.card-cp__tail-action` |
|---|---|---|
| 静态 | `opacity: 1` | `opacity: 0` + **`pointer-events: none`** |
| 悬浮 / 键盘聚焦 | `opacity: 0` | `opacity: 1` + `pointer-events: auto` |

**三条硬约束**

1. **共享同一个 38×38 槽位**（`position:absolute; inset:0` 叠放），**不用 `display` 切换**
   —— `display` 切换会重排，描述宽度跳变一截（实测 meta 宽会抖动）；
2. 静态态操作层必须 **`opacity: 0` 且 `pointer-events: none`**
   —— 只隐藏不阻断会造出「看不见但能点到」的**幽灵热区**；
3. 显形条件必须同时挂 **`:focus-within`**
   —— **键盘用户没有 hover**，只挂 `:hover` 等于把操作入口对键盘用户彻底隐藏。
   这是可达性硬要求，不是可选增强。

**附加规则**：触控设备（`@media (hover:none)`）直接常显（无 hover 可依赖）；
禁用态不响应显形；选中态可与 hover 叠加；操作按钮仍须 `stopPropagation`。

**三态实测**（卡高与描述宽完全不变，这正是共享槽位的意义）：

| 状态 | 卡高 | 状态层 | 操作层 | 描述宽 |
|---|---|---|---|---|
| 静态 | `72px` | `1` | `0` / `none` | `280px` |
| 悬浮 | `72px` | `0` | `1` / `auto` | `280px` |
| 键盘聚焦 | `72px` | `0` | `1` / `auto` | `280px` |

### 32.3 状态标签规范成文（§5.1 从 4 行扩为 7 小节）

用户反馈：「A 档和B 档卡片中状态标签的样式规范也需设计和说明约束」。
原§5.1 只有 4 行表格且缺 info/run 两类、无实测、无约束。

**基础规格（六类共用，零例外）**

高 **20px** 固定 · 圆角 **4px** · 内距 **0 8px** · **11px/16px/500** ·
无描边 · 无 text-transform · `nowrap` · 宽度随文字伸缩（实测 35.4~93px）

**六类语义**（底色一律是前景色的 **12% tint**，不是随手调的浅色）

| 语义 | 类名 | 底 / 字（实测） |
|---|---|---|
| 成功在线 | `--success` | `rgb(228,244,234)` / `rgb(25,154,77)` |
| 警示待办 | `--warning` | `rgb(252,239,225)` / `rgb(239,114,13)` |
| 错误失败 | `--error` | `rgb(251,235,236)` / `rgb(227,71,76)` |
| 信息公测 | `--info` | `rgb(232,239,253)` / `rgb(47,116,255)` |
| 运行中 | `--run` | `rgb(234,231,255)` / `rgb(98,74,255)` |
| 中性备注 | `--neutral` | `rgb(242,242,243)` / `rgb(98,101,104)` |
| 品牌（**受限**） | `--brand` | `rgb(233,232,252)` / `rgb(75,63,227)` |

> `--run` 是唯一用品牌紫作前景的标签，因为「运行中」在 TraeWork 是跨色板恒定的运行语义
> （`--cpd-run` 定义在「运行态」段而非语义色段）。不是破例，但也不能当普通品牌标签用。

**计数胶囊**（`.ds-tag.num`）：高 **18px** / radius **full** / tabular-nums，
只表「有多少」不表「怎么样」，与状态标签**不可混用**。

**数量上限与合并**：每卡 **≤2 枚**（A 档亦同），超限合并为 `Live · FREE`
（禁止排第 3 枚/ 压缩字号 / 省略号截断——标签是状态声明，截断会丢语义）；
空间不足时**先丢 neutral**。

**六条硬约束**

1. 只表状态，不表操作（可点击的筛选标签属 tab / chip 职责）
2. 每卡 ≤2 枚
3. `--brand` 至多一枚且仅表「当前使用」——**禁止用品牌紫表「选中」**
   （选中用 `--bg-overlay-l2` + 字重 500，与 SIDEBAR-SPEC §4.2 同源纪律）
4. 不得省掉语义文字，纯图标状态须有 `aria-label`；`.dot` 不得单独承担状态表达
5. 标签不得换行、不得截断（换行会让20px 固定高失效并撑破卡高）
6. A / B / B+ 三档标签规格完全一致（标签是跨档统一的原子组件）

**C / C+ 档为何不用状态标签**：C 档卡头**没有** `.card-c__tags` 槽位。
状态走尾区 `--ok` / `--tag`；给 C 档加标签槽会把 72px 的紧凑卡拉回 B 档的信息密度。

### 32.4 本轮验收

```
verify-card.js     →  断言 68 项，失败 0 项（原 54 + 新增 14）
verify-sidebar.js  →  断言 208 项，失败 0 项
card-spec.html 量测 →  四档硬锁 402/156/178/72（唯一值）
                      A 档 2~4 条列表项均402px
                      状态标签 10 枚全部 20/r4/11px·500/无描边，宽度 6 种随文案伸缩
                      每卡标签数 ≤2；计数胶囊 18px/full
                      hover-reveal 三态：卡高恒 72、meta 宽恒 280
概览文档 v1.4      →  10 节 · 四档硬锁 · hover-reveal 4 张行为正确
                      7 张规则表 / 72 行 · 无横向溢出 · console error 0
```

新增断言：§8-12e（四档硬锁 + 用 height 非 min-height）/ §8-12f（A 档列表区 flex:1）/
§8-18d~18j（标签规格 6 项）/ §8-27f~27h（hover-reveal 三项）。

### 32.5 断言编写上的三个坑（本轮踩到并修正）

1. **`.ds-tag.num` 被算进状态标签断言** → 计数胶囊是 18px/full，与状态标签 20px/r4 规格不同，
   必须在选择器里 `:not(.num)` 排除；
2. **`min-width` 计算值不等于「无固定宽」**：`.num` 的计算 `min-width` 是 `18px`，
   断言 `minW === '0px'` 会误报。改为验证**「不同文案得到不同宽度」这一行为事实**，
   比断言某个 CSS 属性值更贴近规范要表达的意思；
3. **hover-reveal 的槽位不带尾区修饰类**（内容在两个层里），
   故「尾区三型齐备」的选择器要写 `.card-cp__tail--ok, --tag, --act` 而非 `.card-cp__tail`。

### 32.6 改动文件清单

| 文件 | 动作 |
|---|---|
| `assets/cards.css` | A/B/C 档 `min-height`→`height` + `overflow:hidden`；`.card-b--plus { height: 178px }`；`.card-a__list { flex:1; min-height:0 }`；**新增 §3.3 hover-reveal 变体** |
| `pages/card-spec.html` | **新增 hover-reveal 示例区 4 张**（常态 / tag 态 / 选中态 / 禁用态）+ 三约束说明；**新增状态标签规范区**（六类语义 + 长度伸缩 + 三个卡头实例 + 四约束说明） |
| `verify-card.js` | 54 → 68 项断言 |
| `CARD-SPEC.md` | v1.3 → v1.4：**新增 §4.1.1 固定高度机制**、**新增 §4.3.2 hover-reveal 变体**、**§5.1 重写为 7 小节**、§1.1 补固定高度与标签行、§4.5 补两行、§8 补 14 条★ |
| `index.html` | 断言计数 54 → 68 |
| `../TraeWorkDesign/design-system-overview.html` | v1.3 → v1.4：四档硬锁 + hover-reveal 样式与示例区（4 张）+ **状态标签规范表（10 行）** / 速比表补 3 行 / 规则表补 3 行 |
| `pages/*.html` `index.html` | 资源版本 `?v=20261016a` → `?v=20261019a` |
| `verify-sidebar.js` | 本轮无改（208 回归通过） |

### 32.7 仍未完成

- **`ICON_PATHS` → lucide 全量迁移**（承 §27.6 / §28.8 / §30.8 / §31.8）
- **system.pdf 未重生成**（走概览文档章节路线）
- **`.page-head--inset` 未做无头断言**（建议在 `verify-sidebar.js` 补「标题左缘 == 内容区左缘」跨页断言）
- **`.ico` 的 16px 默认值是全局陷阱**（承 §31.8，本轮在概览文档里也补了 `.card-a__tile .ico {20px}`，但根因未治）

---

## 32.1 第三十二轮补充：hover-reveal 操作按钮的 hover 反馈

用户反馈：「C+ 档的 hover-reveal 变体…鼠标悬浮到操作按钮上时，按钮要增加背景色高亮，
现在鼠标悬浮到操作按钮是没有样式的」。

排查后发现**两个叠加的根因**，都不是「忘了写 hover 规则」。

### 根因一：状态层拦截命中测试（真 bug，肉眼不可见）

状态层在显形态 `opacity: 0` 完全不可见，但 `pointer-events` 仍是 `auto`。
它与操作层绝对定位重叠、且在 DOM 中**排在前面**，
于是鼠标命中的是**透明的状态层**而不是按钮 —— **按钮永远收不到 `:hover`**。

实测证据：Playwright 直接 hover 操作按钮时**超时 30s**，报告
「`card-cp__tail-state` 子树拦截了指针事件」。

修法是**双向关闭指针**（原来只关了操作层，漏了状态层）：

```css
.card-cp--reveal .card-cp__tail-action { opacity: 0; pointer-events: none; }
.card-cp--reveal .card-cp__tail-state  { pointer-events: none; }   /* 本轮新增 */
```

> **可复用教训（已写进 §4.3.2.1 与概览文档规则表）**：
> **任何「淡出隐藏」的元素都必须同时关 `pointer-events`**。
> `opacity: 0` 只影响视觉、不影响命中测试 —— 这是重叠层布局最常见的隐形 bug，
> 而且「肉眼看确实没显示」所以极难自查。
> 上一轮实现时只想到「操作层不能有幽灵热区」，没想到反向也有同样的问题。

### 根因二：对比度不足（用户看到的现象）

`.ds-btn--icon:hover` **一直有** `background: var(--bg-overlay-l2)`（.12），
但 hover-reveal 卡在悬浮时**自身底色已经是 `--bg-overlay-l1`（.08）**——
两层中性叠加后差值仅 **.04**，肉眼基本分辨不出。
所以「悬浮卡片 → 按钮显形」看得见，「悬浮按钮 → 高亮」看不见。

修法：把 hover-reveal 内的按钮 hover 提到 **`--bg-overlay-l3`（.16）**，
差值从 .04 拉到 **.08**（两倍）；选中态卡片底更深（.12），对应用 **l4（.20）** 保持同样差值。

| 卡片状态 | 卡片底 | 按钮 hover 底 | 差值 |
|---|---|---|---|
| 常态 hover | `overlay-l1` (.08) | **`overlay-l3` (.16)** | **.08** ✅ |
| 选中态 hover | `overlay-l2` (.12) | **`overlay-l4` (.20)** | **.08** ✅ |
| （修正前） | `.08` | `.12` | .04 ❌ 不可辨 |

> **新写入的通用判据**：**控件与其所在容器的底色差值必须 ≥ 0.06**。
> 这条对任何「容器有底色 + 内部控件有 hover 底」的组合都成立，不限于卡片场景。
> 已在 §1.1 速查表与概览文档规则表各登记一行。

另补 `:focus-visible` 焦点环（`outline: 2px solid var(--border-brand)` + offset 2px），
让键盘聚焦按钮时也有可见落点。

### 验收

```
verify-card.js     →  断言 72 项，失败 0 项（原 68 + 新增 4：§8-27i ×4）
verify-sidebar.js  →  断言 208 项，失败 0 项
量测 → 按钮中心 elementFromPoint 命中按钮本身（hitBtn true / hitState false）
       按钮底 rgba(0,0,0,0) → rgba(115,115,115,0.16)，与卡片底差值 0.08
       卡高恒 72 / 描述宽恒 280（未受影响）
截图 → 齿轮按钮显示清晰的灰色圆角底高亮
```

### 改动文件清单

| 文件 | 动作 |
|---|---|
| `assets/cards.css` | 状态层补 `pointer-events: none`；新增按钮 hover `overlay-l3`（选中态 l4）+ focus-visible 焦点环 |
| `verify-card.js` | 68 → 72 项断言（§8-27i 四项：命中归属 / 状态层 PE / 底色变化 / 差值 ≥ 0.06） |
| `CARD-SPEC.md` | v1.4 → v1.5：**新增 §4.3.2.1**（两根因 + 通用判据 + 量测表）· §4.3.2 三约束 → **四约束** · §1.1 补按钮 hover 底 · §8 补 §8-27i/27j/27k |
| `../TraeWorkDesign/design-system-overview.html` | v1.4 → v1.5：同样三处 CSS 修复 + 规则表「hover-reveal 四约束」与新增「嵌套控件对比度」行 |
| `index.html` | 断言计数 68 → 72；资源版本 `?v=20261019a` → `?v=20261019b` |

### 排查方法沉淀

这次是靠 **Playwright hover 超时报错** 抓到根因一的 —— 它直接报告
「哪个元素的子树拦截了指针事件」，比人工用眼睛找快得多。
`page.hover()` 对「元素存在但被别的元素挡住」会超时而不是静默成功，
这个行为本身就是很好的探测手段，值得在后续涉及重叠层/浮层的验证中主动使用。
