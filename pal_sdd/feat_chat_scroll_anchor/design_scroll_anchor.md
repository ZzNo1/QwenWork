# Design · 聊天会话滚动锚定修复（scroll_anchor）

> 本文记录**最终方案（v4）的架构与全部关键决策**，含 v1→v4 演进史与事故复盘（2026-12-03 build 蒸发）。
> 机制细节与排查纪律见 `HANDOVER_scroll_anchor_v2.md`；可直接迁移的完整代码见 `reverse_scroll_anchor.md`。

---

## 1. 方案总览（v4 最终形态）

三层结构，**库代码零改动**：

```
覆盖层（引擎内置 JS 注入）  content-visibility: visible !important（压库内联 style）
                          → 估算突变消失：回弹/跳段/滚不到顶/抖动/跳轮的触发源全灭
语义层（自研锚定引擎）      容器 overflow-anchor:none（辞退方向错误的浏览器锚定）
                          + worldBottom 补偿 + 顶部跟随 → 接管「内容变了视口别动」
接线层（Chat 页面 2 行）    chatMessagesAreaRef 挂 useReverseScrollAnchor，圈定作用域
```

**最终文件清单（v4）**：

| 文件 | 性质 | 职责 |
|---|---|---|
| `console/src/cpd/utils/reverseScrollAnchor.ts` | 新增 | 锚定引擎全量（含 `CV_OVERRIDE_CSS` 注入与引用计数） |
| `console/src/cpd/hooks/useReverseScrollAnchor.ts` | 新增 | React 生命周期接线 + 诊断开关（无样式 import） |
| `console/src/pages/Chat/index.tsx` | 存量接线 | import 1 行 + hook 调用 1 行（四要素注释 `[ZzNo1\|2026-12-03]`） |

## 2. 核心机制速记（勿重新推导）

- **worldBottom = 容器底边(rect) − 锚点底边(rect) − scrollTop**：与滚动无关、只随内容变化 → 区分「用户滚了」（不干预）与「内容动了」（补偿）。
- 锚点 = 视口顶边的消息元素，**跟踪底边**（锚点自身 cv 揭示不影响测量）；**每滚动帧重选**（防滞留锚点——浏览器锚定就死在这）。
- 锚点之下长高 Δ → `scrollTop -= Δ`；之上插入（loadMore）→ worldBottom 不变 → 不补偿（与浏览器无限滚动语义一致）。
- 贴底区（`scrollTop ≥ −2`）不补偿，交还库策略，避免与 scrollToBottom 打架。
- **d-check**：锚点视觉位置已被其他逻辑复位（LazyAccordion 自补偿）→ 跳过，防双重补偿。
- **顶部跟随（v2）**：`wasAtTop` 且上方增长 ≤400px → 跟随新顶界（骑通胀浪头）；>400px 视为整页插入不跟随（保分页停留语义）。
- 容器随会话切换重建（Bubble.List 带 key）→ root 级 MutationObserver 自动重连。

## 3. 决策记录（溯源核心）

### D1 · 为什么必须覆盖 `content-visibility`（而非别的什么）

库给消息根节点**内联** `content-visibility:auto` + `contain-intrinsic-size:auto 160px`（`Bubble.tsx:134-135`）。内联 style 只接受 `!important` 覆盖；而"关掉估算"是消除全部五个症状**触发源**的唯一手段。不改库的前提下，注入带 `!important` 的样式规则是唯一解。

### D2 · 为什么自研锚定引擎，而不是「关掉浏览器锚定」

E2/E3 实测（内网）：`overflow-anchor:none` 消除回弹，但导航跳转随之失准——浏览器锚定在这套列表里**参与了导航正确性**，不能纯关。引擎 = 辞退错误方向补偿（`overflow-anchor:none`）+ 按内容坐标系提供正确补偿（worldBottom），两者都拿下。

### D3 · 覆盖样式为什么走「JS 注入」而非样式文件（v3 事故复盘）

**事故**：v2 用 `useReverseScrollAnchor.module.less`（全 `:global()`、零本地类名）。dev 正常，build 后规则蒸发，症状复发。

**根因链**（本地实证）：全 `:global()` → CSS Modules 转换后导出**空对象** → vite 6.4.1 `vite:css-post` 对 CSS Module 统一标记 `moduleSideEffects: false`（设计上靠"JS 引用其导出"保活）→ hook 的纯副作用 import 无人引用导出 → **rollup tree-shake 删除整个模块** → CSS 提取（renderChunk 遍历 chunk.modules）随模块消失。dev 不走 rollup（CSS 内嵌 JS 注入 `<style>`），故 dev/build 行为分叉。

**v3 过渡**：改普通 `.less` + 裸选择器（build 恢复）——但"新增非 module 全局样式"属 `AGENTS.md §3.4` 禁令，且 CSS 生命周期与引擎脱钩（页面级常驻）。

**v4 定稿**：CSS 字符串内置引擎，`attach` 注入 `<style>`（引用计数共享多实例）、`dispose` 归零移除。
- 规避 tree-shake（字符串是 TS 代码的一部分）；
- 规避全局样式禁令（无样式文件）；
- **生命周期精准**——不挂引擎则页面零额外样式，回滚即无残留；
- 字符串 CSS 的可维护性代价：仅一条规则，可接受。

### D4 · 为什么不做虚拟列表 / patch-package

- 虚拟列表：库不支持，等于重写消息列表，风险与成本远超收益；
- patch-package：HANDOVER 原始约束明确不接受（合并官方更新时变成永久负债）。

## 4. 版本演进史（一表溯源）

| 版本 | 日期 | 变更 | 状态 |
|---|---|---|---|
| v1 | 2026-11 底 | 反向锚定引擎（worldBottom 补偿 + d-check） | 内网曾迁移；遗留"滚不到顶/导航抖动/跳轮"三症状 |
| v2 | 2026-12-02 | ①顶部跟随（治上滚通胀）②CSS 根治层（文件5，`.module.less`） | 代码交付；**build 后 CSS 蒸发**（内网发现） |
| v3 | 2026-12-03 | 定位 tree-shake 根因；`.less` 改名过渡 | 验证通过但落位违规，当日废弃 |
| **v4** | **2026-12-03** | **CSS 改引擎内置 JS 注入；删除全部样式文件** | **当前形态，本地落盘+全链路验证通过；待内网迁移回归** |

## 5. 影响分析与风险控制

**存量改动面**：`Chat/index.tsx` 仅 2 行 + 注释（远低于 10 行自查线）；其余全部为 cpd 新增。无新增依赖、无 tsconfig/eslint 放宽、无 `any`。

**作用域**：覆盖选择器锚定库聊天容器（`[class*=chat-anywhere-message-list-bubble-scroll][class*=bubble-list-order-desc] > [data-role]`），不外溢；引擎只观察 `chatMessagesAreaRef` 子树。

**性能**（详细分析见 HANDOVER §6 测量协议与 §8 楼梯）：
- 分页默认开启 → DOM 消息量 10 条起、导航窗口 ≤60 条，放开 cv 的布局成本可忽略；
- cv 在原规模下是"负收益优化"（省的是微秒级布局，代价是滚动几何失控）；
- 风险场景：`pagination:false` 全量渲染。兜底：先测量（Long Task 归属），真卡且仅超长会话 → 条件化 CSS（>300 条摘覆盖退回估算模式，代码待写、用户要求时补齐）。

**回滚楼梯**：
1. 删 `Chat/index.tsx` 两行接线 → 引擎退场，`dispose` 自清理（style 标签、overflow-anchor、observers）；
2. 已上线需保留引擎但怀疑 CSS 成本 → 条件化 CSS（代码待写）；
3. 引擎保留、CSS 退场属于**不可取**组合之外的安全档（回弹/位移型跳段仍修着，跳轮型回来）。

## 6. 与宿主页面的协同点（改前必读）

| 协同对象 | 关系 |
|---|---|
| `Chat/messageScroll.ts`（wheel capture 接管） | 引擎与其互不干涉；若日志显示跳段无补偿记录，下一个嫌疑是它的 `deltaMode=2` 一屏/次 |
| `Chat/LazyAccordion.tsx`（折叠自补偿） | 引擎 d-check 跳过其已复位的帧，防双重补偿 |
| 库 `UserMessageAnchors`（导航跳转） | 跳转期间引擎不补偿（导航自身 settle 循环负责），导航完成后锚点随滚动帧重选 |
| 库 `BubbleList` 贴底策略 | 贴底区（scrollTop ≥ −2）引擎不补偿，交还库 |
