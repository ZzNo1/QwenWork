# 技能页重构 · 交接手册（HANDOVER）

> 最后更新：2026-12-10 14:55　分支：`whz_2_2_2_skill`
> 状态：**原型阶段已完成并自检通过，尚未落码**。本文自包含，新会话读完即可接手，不必回翻聊天记录。

---

## 1. 任务是什么

对 QwenPaw 控制台的「技能」页做重构原型，覆盖：技能卡片列表、技能编辑弹窗（含历史快照 / 经验）、自进化提案详情、以及与页面卡片的联动。

- 源码位置：`console/src/pages/Agent/Skills/`、`console/src/components/SkillConfigEditor.tsx`、`console/src/cpd/skill-snapshot/`
- 设计系统：`docs/design/CPD Design/SKILL.zh.md`（`docs/` 被 .gitignore 排除，仅本地维护）
- 设计 token 前缀 `qwenpaw-`；light theme：`colorPrimary #624aff`、`colorError #ff6f81`、border `#7064fc`
- 所有原型放在本目录 `pal_sdd/feat_skills_page_redesign/`，纯静态 HTML + 原生 JS，无构建依赖
- **规约**：已验收原型（`mockup-v1.html`）不再直接改，新需求另存新文件；git 由用户自己提交，AI 不代提交

---

## 2. 产物地图

| 文件 | 角色 | 状态 |
|---|---|---|
| `mockup-v1.html` | 技能页主原型（通栏列表） | 已验收，**不要改** |
| `mockup-v1-dialog.html` | **三页签技能编辑器**（D1 主线） | 当前主线，已自检 |
| `mockup-v1-proposal.html` | **D5 自进化提案详情**（含 embed 模式） | 当前主线，已自检 |
| `mockup-v1-linked-meta.html` | **当前联动版**：卡片常显元信息 + 标签多选筛选 + 提案卡待办化 | 当前主线，已自检 |
| `PLAN-dialogs.md` | 全部弹窗（D1–D6、C1–C6）的清单与决策过程 | 历史记录，部分已被下文替代 |
| `DESIGN-editor-tabs.md` | 编辑器的信息架构、交互、落码映射 | **先读这份** |
| `DESIGN-proposal-detail.md` | D5 的信息结构、状态机、字段来源 | 次读 |
| `test_dialog.py` | 编辑器 50 项 Playwright 断言 | 可重复运行 |
| `test_proposal.py` | 提案详情 38 项断言 | 可重复运行 |
| `test_link.py` | 联动页（`linked-meta`）86 项断言（双渐隐 / 卡片状态 / 批量操作 / 面板箭头与锁定 / 自进化联动 / 评审确认 / 编辑器 / 提案） | 可重复运行 |
| `shot-*.png` | 33 张自检截图（深浅 / 异常态 / 联动） | 验收素材 |

> **2026-12-10 评审结论**：自进化放在页面顶部、上下布局的方案定稿（v1 系列）；右栏方案（`mockup-v2-*`）否决，2 个原型 + 6 张截图已按用户确认**永久删除**，不再保留。
>
> **2026-12-14 清理**：`mockup-v1-linked.html` 与 `mockup-v1-tray.html` 已按用户要求删除。联动唯一入口改为 `mockup-v1-linked-meta.html`，`test_link.py` 已指向它。

### 截图对照

- 编辑器：`shot-dialog-edit(.png/-dark)`、`shot-dialog-edit-meta(-bottom)`、`shot-dialog-history-list`、`shot-dialog-history(.png/-dark)`、`shot-dialog-history-dirty`、`shot-dialog-history-empty`、`shot-dialog-exp(.png/-dark)`、`shot-dialog-validation`
- 提案：`shot-proposal-detail(.png/-dark)`、`shot-proposal-apply`、`shot-proposal-stale`、`shot-proposal-gone`、`shot-proposal-applying`、`shot-proposal-confirm`
- 联动：`shot-meta*`（当前，含 `shot-meta-batch(.png/-dark)` / `shot-meta-evolve-exp` / `shot-meta-review-confirm` / hover 系列）；`shot-v1-linked-*` 为 12-14 删除前的旧版记录
- 页面：`shot-v1*`（v2 截图随右栏方案一并归档）

---

## 3. 已拍板的设计决策（不要重新讨论）

1. **打开即编辑**，没有「查看态」；点卡片直接进编辑器。
2. **显式保存**，不用自动保存；保存后**保持打开**，方便立刻看历史新快照。
3. 三个页签：**技能配置 / 历史快照 / 经验**；页签即头部，右上角 × 关闭，没有第二颗关闭按钮。
4. **保存只在「技能配置」页**出现；切到历史 / 经验，底部整条隐藏。未保存通过页签橙点 + 页内警告条（右侧「去保存」）跨页签提示。
5. 弹窗尺寸：**600 宽 × `min(80vh, 700px)` 固定高**（早期 560 会窄，且三页签高度会跳）。
6. **创建快照**放在「技能配置」页底部，与保存同排；有未保存改动时语义为「保存并创建」。历史页不再有创建入口。
7. 历史页：**保留数量配置行置顶** → 段头「历史快照 N」→ 时间线。
   - 条目两行：`YYYY-MM-DD HH:mm:ss + 触发标签 + 当前` / `作者 · 体积`
   - 第二行**固定 24px 高**，折叠与展开行高都是 63.57px（差 0）；展开后第二行右侧才出现 22px 高的「回滚 / 删除」
   - 展开区**只有 md 内容**（最高 120px），没有工具条
8. 经验页：设置行 **36px**（标题 + 描述 + info + 开关同一行，开关垂直居中）；状态筛选 chips；行首状态位（待应用=复选、已应用=绿勾、已拒绝=灰叉）；选中后吸底操作条（不占底部全局栏）。
9. D5 提案详情：600 宽，标题统一为**「技能自进化」**（不再用「技能提案」）；信息顺序为 身份 → 描述 → 变更预览 → 评审原因 → 影响说明 → 底部操作。
   - `stale`（已过期）/ `gone`（已被处理）只读：隐藏应用/拒绝与影响说明，只留关闭
   - 应用、拒绝、高峰评审都有居中二次确认
10. **联动**：`mockup-v1-linked-meta.html` 是 v1 的副本（原 v1 未动）。点技能卡 → 编辑器 iframe；点自进化卡 → 提案详情 iframe；均为透明 iframe + 遮罩 + postMessage。
11. 明确**不做**：第三方技能只读弹窗（用户 12-09 明确跳过）。
12. 暂缓：创建技能态、D6 自进化设置。

---

## 4. 关键实现机制

### 4.1 透明 iframe 联动

- 父页创建 `position:fixed; inset:0; width:100vw; height:100vh; background:transparent` 的 iframe，叠在页面上。
- 子页带 `?embed=1`，用 `html.embed` 隐藏自己的页面壳，只保留遮罩 + 弹窗：
  - 编辑器：隐藏 `.sidebar`、`.main`、`.preview-tools`、`.notes`、`.reopen`
  - 提案页：隐藏 `.sidebar`、`.main`、`.preview-tools`、`.notes`
- 遮罩是子页内部的 absolute 层（`rgba(0,0,0,.28)`），因此能真实压暗父页（实测像素 255 → 184）。
- postMessage 协议：
  | 消息 | 发送方 | 父页动作 |
  |---|---|---|
  | `close-skill-editor` | 编辑器 | 移除 `#skillEditorFrame` |
  | `close-skill-proposal` | 提案页 | 移除 `#skillProposalFrame` |
  | `resolve-skill-proposal {id}` | 提案页 | 按 id 删除父页卡片 → 重渲染 → 移除 iframe |
- z-index：编辑器 200，提案详情 210。
- 参数透传：编辑器 `?embed=1&name=&desc=&theme=`；提案 `?embed=1&open=<id>&theme=`。

### 4.2 提案页 embed

```css
html.embed, html.embed body{background:transparent !important}
html.embed .stage{padding:0;background:transparent;height:100vh !important;display:block;overflow:visible}
html.embed .app{width:100vw;height:100vh;border:0;border-radius:0;background:transparent;transform:none !important;overflow:visible}
html.embed .sidebar, html.embed .main, html.embed .preview-tools, html.embed .notes{display:none !important}
```

```js
var embed = params.get('embed') === '1';
if (embed) document.documentElement.classList.add('embed');
// closeProposal() 末尾
if (embed) window.parent.postMessage({ type: 'close-skill-proposal' }, '*');
// removeProposal() 内、closeProposal() 前
if (embed && idx !== -1) window.parent.postMessage({ type: 'resolve-skill-proposal', id: id }, '*');
```

### 4.3 历史展开行高不变

- `.entry-line2 { min-height:24px }`，操作按钮 `height:22px`，折叠时占位保留，所以展开只多出下方 md 区，行高不变。
- md 区 `.code { max-height:120px; overflow:auto }`，保证 6 条版本 + 1 条展开在 700 高内完整显示（无半行截断）。
- 时间是 `YYYY-MM-DD HH:mm:ss`；新建快照用同格式生成。

### 4.4 其他易错点

- **`pmLocked()` 依赖 `pmModal.hidden`**：必须先 `pmModal.hidden = false` 再 `applyPmMode()`，否则 stale 态按钮不切换。
- busy（应用中 / 拒绝中）时**两个按钮都要禁用**，不是只禁当前动作；禁用样式要同时覆盖 `.ds-btn:disabled` 与 `[aria-busy=true]`。
- 三页签固定高度，避免切换时 590→684 跳动；内容区文本框 370 高填满。
- 历史空态用「去技能配置页」把用户送回正确位置，不提供创建按钮。
- 联动页旧的简易 `pmModal` 已不再打开，属于死代码；保留不影响运行，可后续清理。

---

## 5. 源码事实（避免重复踩坑）

1. `SkillDrawer` 用的 `SettingsDrawer` 在桌面端渲染为 **居中 `SharedModal`**（宽 `clamp(480,960)`，技能详情传 520），历史/经验原本是 antd **右抽屉 560**。所以「详情是右抽屉」的直觉是错的。
2. 源码**没有查看态**：打开即可编辑，走 `useAutoSave`（1s 防抖，关闭前 flush，保存失败不关闭）。本轮改成显式保存，是产品决策而非还原。
3. 编辑态旧标题是「查看技能：X」，与本轮「技能配置」口径不同，落码时应改。
4. `SkillSnapshotButton` 位于 `console/src/cpd/skill-snapshot/`；创建快照逻辑可复用。
5. `SharedModal` 包裹层写死 `borderRadius:24`，与设计系统 `--radius-12` 冲突，落码必须覆盖。
6. 未做真实接口联调；`stale` / `gone` 是演示状态切换器模拟。

---

## 6. 如何自检 / 复跑

环境：Windows + Git Bash；Playwright 只装在 miniforge Python 里，用系统 Chrome 通道。

```bash
cd "E:/AI/github/QwenPaw/pal_sdd/feat_skills_page_redesign"

# 编辑器 50 项
"/e/Users/17109/miniforge3/python.exe" test_dialog.py

# 提案详情 38 项
"/e/Users/17109/miniforge3/python.exe" test_proposal.py

# 联动 86 项（linked-meta）
"/e/Users/17109/miniforge3/python.exe" test_link.py
```

预期结尾均为 `SUMMARY n / n`、`console errors: []`。

截图（Chrome headless，注意输出用绝对路径，`--hide-scrollbars` 会连弹窗滚动条一起隐藏，按需取舍）：

```bash
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
BASE="file:///E:/AI/github/QwenPaw/pal_sdd/feat_skills_page_redesign/mockup-v1-dialog.html"
"$CHROME" --headless=new --disable-gpu --force-device-scale-factor=1 \
  --window-size=1240,900 --virtual-time-budget=1600 \
  --screenshot="E:\AI\github\QwenPaw\pal_sdd\feat_skills_page_redesign\shot.png" "$BASE?tab=history"
```

演示参数：
- 编辑器：`?tab=edit|history|exp&expand=v5&select=e1&dirty=1&state=validation|emptyHistory|failure&meta=1&theme=dark`
- 提案：`?open=p1&state=normal|applying|stale|gone|peak&theme=dark&embed=1`

---

## 7. 未完成与风险

| 项 | 说明 | 优先级 |
|---|---|---|
| D6 自进化设置 | 每日自动沉淀 + 低峰窗口说明的落点，方案未定 | 中 |
| 创建技能态 | 与编辑器同壳、无历史/经验页签；用户曾选择暂不做，但「添加技能 → 创建技能」目前是断头路 | 中 |
| meta 页旧 `pmModal` | 已死代码，可删（约 40 行 markup + 60 行 JS） | 低 |
| v1 单文件化 | 若希望 `mockup-v1.html` 自身具备联动，把 meta 的约 40 行钩子搬过去即可 | 低 |
| 落码 | 映射表见 `DESIGN-editor-tabs.md` §9；注意 `SharedModal` 圆角与 `useAutoSave` 移除 | 高 |
| 未测 | 真实接口、移动端 BottomSheet、50 条历史性能 | 中 |

---

## 8. 建议接手顺序

1. 读 `DESIGN-editor-tabs.md`（编辑器全部决策与落码映射）
2. 读 `DESIGN-proposal-detail.md`（D5 状态机与字段来源）
3. 打开 `mockup-v1-linked-meta.html`，点卡片走一遍真实交互
4. 跑 `test_link.py` + `test_dialog.py`，确认基线
5. 只在需要时查 `PLAN-dialogs.md`（D2/D3/D4 原始方案，部分已被三页签方案替代，文首有决策注记）

---

## 9.1 评审优化版（12-10）

评审反馈两条，在 `mockup-v1-linked-meta.html`（当时以 linked 副本为底座）上落地，原 linked 与 1–4 号原型未动：

1. **元信息不再靠悬浮**：技能卡高度 72 → 100，图标与描述下方新增一行——来源（内置 / 自定义 / 第三方）、自进化标签（仅自进化技能）、版本号（等宽）、标签（最多 3 个，超出 +N）。
2. **标签二次筛选**：左侧五个分类不变；右侧搜索框后新增「标签」多选下拉，与分类、搜索三层串联，OR 语义，按钮显示已选数量，列表按使用次数降序。
3. **提案卡待办化**：面板头改收件箱图标 + 品牌色计数 +「项待你处理」；提案卡改浅品牌底 + 品牌边框 + 左侧 3px 竖条，「应用」提为主按钮，与白底技能卡形成明显层级差。
4. 复用 v1-linked 的透明 iframe 联动，`test_link` 在新文件上 16/16 通过、控制台 0 error。

代价：卡高增加约 28px，3 列布局同屏行数减少；标签筛选的 OR 语义需在产品侧确认是否符合预期。

## 9.2 卡片元信息与清理（12-14）

- 元信息改左右布局：来源 / 自进化 / 标签靠左，版本号贴右（内边距 16）；卡顶 72 → 68，卡片总高实测 106 → 102。
- 提案列表高度不变（156），底部渐隐 56 → 40，第二行清晰区约 11px → 28px，仍保留滚动提示。
- 收起态强制关闭渐隐（此前残留 `is-on` 会挂在 0 高度容器上形成阴影），仅展开且可滚动时显示。
- 删除 `mockup-v1-linked.html`、`mockup-v1-tray.html`；联动唯一入口改为 `mockup-v1-linked-meta.html`，`test_link.py` 指向 meta；新增渐隐断言后 20/20 通过。

## 9.3 卡片状态统一与 tooltip 清理（12-15）

- 提案卡正常态回到与技能卡一致（中性底 + 中性边框）；「应用」仍为主按钮，面板计数保留。
- 悬浮态统一：两类卡片均为 `--border-brand` 边框 + `--bg-brand-popup` 42% 混底 + `--shadow-card-hover`，深浅主题自动跟随。
- 去掉技能卡图标（`.tile`）悬浮的信息 tooltip：删除 `showInfo` 与事件绑定、`cursor:help`；描述超长时的 `.sub-text` tooltip 保留。
- `test_link.py` 增 6 项（正常态一致 / 提案悬浮 / 技能悬浮 / 两种悬浮一致 / 图标无 tooltip / 描述仍有 tooltip）→ 26/26。

## 9.4 技能卡悬浮与滚动渐隐（12-15）

- 技能卡悬浮只保留整卡品牌边框 + 主题浅底；去掉 `.tile` 在 `:hover/:focus-within` 下的边框、图标色与底色变化。
- 技能卡滚动区包 `.grid-shell`，滚动条隐藏（`scrollbar-width:none` + `::-webkit-scrollbar`），底部复用与自进化同款的 40px `.grid-fade`；`scroll`、`resize`、`ResizeObserver` 与 `paint()` 后同步，滚到底或筛选后不足一屏即消失。
- `test_link.py` 增 8 项（可滚动前置 / 滚动条隐藏 / 可滚动显示 / 触底消失 / 回顶恢复 / 筛选不足一屏隐藏 / 恢复分类显示 / 图标悬浮无背景）→ 34/34。

## 9.5 批量操作与自进化业务闭环（12-15 下午）

- **批量操作**（对齐源码 `HeaderActions` / `SkillCard`）：
  - 进入后顶部整组切换：已选 N 个 / 全选 / 清除 / 同步到技能池 / 启用 / 禁用 / 删除 (N) / 退出批量；非批量操作区隐藏。
  - 卡片用复选框替换开关与删除按钮（位于原开关位置）；点击卡片任意处即勾选，`role=checkbox` + `aria-checked`；选中卡片品牌边框 + 品牌浅底。
  - 第三方只读卡不展示复选框、不可选，点击 toast 提示；全选仅选当前筛选下可选卡片（12 个）。
  - 启用/禁用即时改状态并清空选择；删除弹确认（标题「删除 N 个技能？」+ 名称列表），成功后移除并 toast；同步到技能池 toast；退出批量恢复普通模式。
- **自进化分流**：`kind=apply` 提案卡点击 → `openSkillEditor(name, 'exp')`（编辑器自动选中经验页签）；`kind=create` 保持打开 `mockup-v1-proposal.html` 详情。
- **允许沉淀经验与「x 个经验」**：
  - 技能卡按 `s.evolve` 显示「自进化 + x 个经验」（chip 后跟 `.meta-evo-count`），未开启隐藏；x = `s.pending`。
  - 编辑器新增 `?evolve=0|1&pending=N`；`buildExperiences(N)` 按待应用数生成列表（默认无参时保持原 4 条，兼容 test_dialog）。
  - 编辑器经 postMessage 回传：`evolution-toggle {name, enabled}`、`evolution-pending {name, pending}`；外层实时重渲染卡片。
- **立即评审**：点击固定弹确认框，标题「当前不在低峰时段」，正文「技能评审默认只在每天的低峰窗口内运行，避免占用高峰期的模型资源。现在立即评审会与正常会话争用模型资源，确定继续？」，按钮「取消 / 仍然立即评审」；确认后按钮 spinner「评审中…」2.2s 后恢复并 toast。
- 通用确认框改造：`#confirmBody` 支持任意内容，单卡删除与批量删除、评审确认共用。
- 自检：`test_link.py` 77/77、`test_dialog.py` 50/50、`test_proposal.py` 38/38，console 0 error。

## 9.6 自进化面板箭头与批量锁定（12-15 傍晚）

- 自进化面板头部最右侧新增 `.pp-chevron` 箭头：收起朝下、展开朝上（`rotate(180deg)`），随状态带过渡；点击箭头（冒泡到头部）与点击头部都能切换。
- 头部布局改 `gap:12`，`.pp-controls` 用 `margin-left:auto` 靠右，箭头紧随其后。
- 批量模式：进入时记录原展开态 → 加 `is-batch-locked` 并强制 `setCollapsed(true)`；`#ppRun` / `#ppRefresh` / `.js-auto` 全部 `disabled`，`.pp-controls` 变淡且 `pointer-events:none`，头部点击/键盘与控件回调均加 `batchMode` 守卫；退出时解除锁定并恢复进入前状态（无提案则保持收起）。
- `test_link.py` 增 9 项（箭头可见 / 点击收起 / 方向切换 / 再展开；批量自动收起锁定 / 控件禁用 / 列表隐藏 / 点击头部不能展开 / 退出恢复）→ 86/86。

## 9. 本轮（12-09）变更速览

- 页签「编辑」→「技能内容」→ 最终 **「技能配置」**
- 去掉顶部身份区（图标/名称/来源），页签提升为头部；删除底部「关闭」和「所有修改已保存」状态区
- 创建快照从历史页移到技能配置页底部
- 历史页：配置置顶、段头改为「历史快照 N」、两行条目、展开行高不变、时间到秒、展开只 md
- 经验页：设置行压到 36px、开关居中、筛选与吸底操作条
- 弹窗 560 → 600
- D5 标题「技能提案」→「技能自进化」
- 新增 `mockup-v1-linked.html`：技能卡 → 编辑器、自进化卡 → 提案详情，双 iframe 联动
- 自检：50 / 38 / 16 全过，控制台 0 error
