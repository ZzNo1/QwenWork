# 聊天会话滚动异常 · 修复 v2 会话交接（滚动锚定系列第 3 棒）

> 用途：把本文档整段粘贴给新会话，作为唯一上下文即可接手。「已验证」与「推断」严格区分，未确认的按假设处理。
> 代码基线：`console/` 前端，依赖 `@agentscope-ai/chat@1.2.0-beta.1791860734622`。
> 前序文档：同目录 `HANDOVER_scroll_anchor.md`（原始排查交接，其中 E1–E5 实验事实仍然全部有效，但 §3 排除表里「库内无 content-visibility」是**漏检错误**，见下文根因②）。
> 约束不变：**不改 `node_modules`**；新代码只进 `console/src/cpd/`；改存量带四要素注释 `// [ZzNo1|YYYY-MM-DD] 原因：… 概述：…`；git 由用户自理。

---

## 1. 一页结论（新会话先读这 20 行）

- **根因已锁定**：聊天消息滚动容器是 flex column-reverse（坐标镜像）+ 库 `Bubble.tsx:132-141` 给每条消息内联 `content-visibility:auto; contain-intrinsic-size:auto 160px`（屏外 160px 估算、滚近才真实渲染）。**滚动过程 = 内容高度持续突变**。浏览器原生 scroll anchoring 在此几何下方向算错（回弹）；关掉它又无人补偿（跳段/导航失准）。五个症状同根。
- **修复 = 旁路替换两样东西**（不碰库一行代码）：①CSS 一条规则覆盖库的 cv 估算（治本）；②自研「反向滚动锚定引擎」替换浏览器 scroll anchoring（保语义）。
- **当前状态**：方案与代码已全部交付（v2 含顶部跟随 + CSS 根治层），用户已迁移 v1 进内网并反馈了 3 个后续症状（已归因、已给 v2 修复）；**v2 + 文件5 尚待用户迁移内网验证**。
- **迁移真源**：同目录 `reverse_scroll_anchor.md`（v2 全量代码：文件1 引擎 / 文件3 hook / 文件5 CSS / 文件4 接线）。注意该文件曾被用户从 `CODE_reverse_scroll_anchor.md` 改名，别找旧名。
- **下一步**：等用户内网验证 v2 回归清单（见 §7）；如再出新现象，第一动作是让用户开诊断开关拿日志（见 §6）。

---

## 2. 根因细节（含证据，勿重复推导）

**根因①（布局反转）**：`column-reverse`，DOM 新→旧 = 视觉底→顶；`scrollTop=0` 在视觉底部（最新），历史方向为负值（E1 实测）。所有按常规布局设计的浏览器机制在此镜像。

**根因②（高度估算，关键新证据）**：`console/node_modules/@agentscope-ai/chat/components/Bubble/Bubble.tsx:132-141`：

```tsx
<div style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 160px', ...style }} id={id} data-role={role}>
```

**它是 TSX 内联 style，不在 CSS 文件里**——原始排查按 CSS 检索所以漏检并错误排除。此证据推翻原 HANDOVER §3 的「content-visibility 已排除」条目。

**五个症状统一解释**：

| 症状 | 机制 | 验证状态 |
|---|---|---|
| 回弹（滚不动、拉回顶部） | cv 高度突变触发浏览器锚定，其补偿方向在镜像布局下错误 | 已验证（E2：关锚定即消失） |
| 跳段（位移型） | 关锚定后下方内容长高把视口顶走、无补偿 | 已验证（E2 伴随现象） |
| 永远滚不到顶 | 上滚时每滚 160px 顶部后退 (real−160)，real>320 的会话净进度≤0（通胀级联） | 已验证（v1 内网实测） |
| 导航点首轮来回抖动后落位 | 跳转动画途中落点被膨胀持续推走，settle 循环追打移动靶 | 已验证（v1 内网实测） |
| 下滚一点直接跳到第二轮 | 轮间助手回复是快扫未渲染的 160px 空白块（跳轮型） | 已验证（v1 内网实测） |

**已证伪**：分页插入假设（用户实测 `pagination:false` 回弹仍在）；滚动条隐藏假设；虚拟列表假设。

---

## 3. 修复方案架构（三层）

```
文件5 CSS 根治层   content-visibility: visible !important（压库内联 style）
                   → 估算突变消失：回弹/跳段/滚不到顶/抖动/跳轮的触发源全灭
文件1+3 引擎语义层  容器加 overflow-anchor:none（辞退方向错误的浏览器锚定）
                   + 自研 worldBottom 补偿 → 接管「内容变了视口别动」
文件4 接线层       chatMessagesAreaRef 挂 hook，圈定作用域（只碰聊天消息列表）
```

**引擎核心机制速记（新会话勿重新推导）**：

- **worldBottom = 容器底边(rect) − 锚点底边(rect) − scrollTop**：与滚动无关、只随内容变化 → 区分「用户滚了」（不干预）与「内容动了」（补偿）。
- 锚点 = 视口顶边的消息元素，**跟踪底边**（锚点自身 cv 揭示不影响测量）。
- 内容在锚点之下长高 Δ → `scrollTop -= Δ`（视觉复原）；之上插入（loadMore）→ worldBottom 不变 → 不补偿（与浏览器无限滚动语义一致）。
- 贴底区（scrollTop ≥ −2）不补偿，贴底交还库策略；避免与 scrollToBottom 打架。
- **d-check**：锚点视觉位置已被其他逻辑复位（LazyAccordion 自补偿 useLayoutEffect 写 scrollTop）→ 跳过，防双重补偿。
- **v2 顶部跟随**：`wasAtTop` 且上方增长 ≤400px（`TOP_FOLLOW_MAX_STEP_PX`）→ 跟随新顶界（骑通胀浪头）；>400px 视为整页插入不跟随（保分页停留语义）。判用户滚动方向用帧末快照 `lastSettledScrollTop/lastMaxDistance/wasAtTop`。
- 锚点随每滚动帧重选（防滞留锚点——浏览器锚定就是死在这）。
- 容器随会话切换重建（Bubble.List 带 key）→ root 级 MutationObserver 自动重连。

---

## 4. 文件与产物位置

| 产物 | 位置 | 说明 |
|---|---|---|
| 迁移真源（v2 全量代码） | `pal_sdd/feat_chat_scroll_anchor/reverse_scroll_anchor.md` | 含文件1（引擎 v2）/文件3（hook 含 CSS 副作用导入）/文件5（less）/文件4（接线 2 处）；用户内网迁移以此为准 |
| 引擎源码（内网） | `console/src/cpd/utils/reverseScrollAnchor.ts` | 用户已建（v1→待覆盖 v2） |
| hook（内网） | `console/src/cpd/hooks/useReverseScrollAnchor.ts` | 待加 CSS import 行 |
| CSS 根治层（内网） | `console/src/cpd/hooks/useReverseScrollAnchor.module.less` | v2 新增待建 |
| 接线 | `console/src/pages/Chat/index.tsx` | import 在 `./messageScroll` 导入后一行；hook 调用在 wheel useEffect（~3553 行）之后；带四要素注释 |
| 测试文件 | **未落盘** | `reverseScrollAnchor.test.ts` 完整代码只在首个会话回答里给过（含 worldBottom 不变性、钳制、selectAnchor 步进、补偿/跳过/贴底三集成测试）；跑 `test:run` 门禁前需补 |

v2 改动核对（内网覆盖后 grep）：`AT_TOP_TOLERANCE_PX/TOP_FOLLOW_MAX_STEP_PX/wasAtTop/lastSettledScrollTop` 在 utils 文件约 15 处命中、`"top-follow"` 1 处、hook 里 `useReverseScrollAnchor.module.less` 1 处、less 文件存在。

---

## 5. 关键库代码地图（读代码别走丢）

| 位置 | 职责 |
|---|---|
| 库 `Bubble/Bubble.tsx:132-141` | 消息根节点内联 cv:auto（根因②证据） |
| 库 `Bubble/style/list.ts` | 滚动容器即 column-reverse flex；`order-desc-short` 占位（DOM 首子=视觉底部） |
| 库 `Bubble/BubbleList.tsx` | checkIsAtBottom（desc: scrollTop≤2）、scrollToBottom（desc: =0）、LoadMore 递归 doLoad |
| 库 `AgentScopeRuntimeWebUI/core/Chat/MessageList/index.tsx` | 模拟分页（flushSync+300ms）、ensureMessageVisible 整段替换窗口 i−24~i+36 |
| 库 `.../UserMessageAnchors/index.tsx` | 导航跳转：smooth scrollBy + 逐帧校正（360ms 延迟 / 1600ms 兜底 / 边界提前退出） |
| 项目 `pages/Chat/messageScroll.ts` | wheel capture 接管直写 scrollTop（保留未动；若日志显示跳段无补偿记录，下一个嫌疑是它的 deltaMode=2 一屏/次） |
| 项目 `pages/Chat/LazyAccordion.tsx` | 折叠块自补偿（引擎 d-check 与之协同） |

---

## 6. 排查与验证工具（接手第一动作）

**诊断开关**（内网 devtools）：

```js
localStorage.setItem("qwenpaw-cpd-reverse-scroll-anchor-debug", "1")  // 开；removeItem 关
```

刷新后复现操作，`console.debug` 输出每次补偿：锚点消息 id / delta / applied / scrollTop / sources。**日志判读法**：

| 日志表现 | 结论 |
|---|---|
| 复现期间完全静默 | 增长在锚点上方（cv 通胀 / 整页插入）——引擎按设计零干预 |
| 连续 `delta>0` 输出 | 下方有东西持续长高（流式输出等）——另一条路径 |
| `sources` 含 `"top-follow"` | 顶部跟随在工作（CSS 生效后应基本不再出现，静默=正常） |

**scrollHeight 监视**（确认通胀）：`setInterval(() => { const el = document.querySelector('[class*="chat-anywhere-message-list-bubble-scroll"]'); console.log(el.scrollHeight, el.scrollTop); }, 500)`——scrollHeight 随滚动持续增长 = 估算膨胀实锤。

**性能测量协议**（判定文件5 是否真卡）：Performance 面板录「长会话深翻页+滚动 10s」，看 Bottom-Up 的 Long Task 归属——只有 Recalculate Style / Layout 增大才是 cv 的锅；本项目每帧最贵的是库导航组件全列表 rect 扫描，先别冤枉 CSS。

---

## 7. 回归清单（v2 迁移后人工验证）

核心 5：①导航跳到第一条（一次到位无抖动）②从第一条跳中间 ③停在历史中间时来新消息/流式（位置稳定）④含图片/代码块老消息上下滚（无跳段无回弹）⑤折叠块展开收起（无双重补偿）。
补充 7：⑥会话切换（容器重建重连）⑦贴底流式（保持贴底）⑧loadMore 向上翻页（视口停留、不连环加载）⑨手动上滚到达真实顶部（不再无限上滚）⑩落位后下滚能看到首轮完整回复（不跳轮）⑪宽窄模式/resize ⑫深翻长会话滚动流畅度（性能抽查）。

---

## 8. 权衡与回滚楼梯（用户问过，口径已对齐）

- **删文件5 ≠ 退回原始 bug**：退到「引擎兜底档」——回弹/位移型跳段/滚不到顶仍修着；回来的是**跳轮型**（空白块，引擎无法补偿不存在的渲染）与部分导航抖动。两种「跳段」要区分：位移型（下方长高顶走视口，引擎兜住）vs 跳轮型（内容没渲染+几何压缩，需 CSS）。
- 三级楼梯：**先测量**（大概率不卡）→ 真卡且仅超长会话 → **条件化 CSS**（引擎 syncResizeTargets 已在数消息子节点，加 ~15 行：>300 条摘容器 class 退估算模式，代码待写，用户要就说）→ 千条级常态化 → 库级上游解（估算预量/虚拟化），当前补丁是务实桥。
- 引擎单独回滚 = 删 `Chat/index.tsx` 一行调用 + 一行 import；dispose 自清理内联 overflow-anchor。

---

## 9. 未解之谜（如实告知新会话）

1. **为何仅内网复现**：两个候选未证伪——内网 Chromium 版本差异（cv+锚定交互版本敏感）；`contain-intrinsic-size:auto` 的 remembered size 使「滚过一遍的会话」稳定而首次打开不稳（内网恰测首开）。文件5 上线后此问题大概率整体消失（触发源被移除），可不再追。
2. Chromium 锚定错误补偿的精确内部路径（滞留锚点 vs 方向反转）：只做到机制推断，修复不依赖它。

---

## 10. 接手动作建议（按序）

1. 用户报新现象 → 先开诊断开关拿日志（§6 判读法），别先改代码。
2. 日志显示引擎在补偿但行为怪 → 对照 §3 机制速记查 runFrame 分支；改前先在内网确认 v2 已按 §4 核对清单覆盖到位（v1 残留会静默退化）。
3. 要补测试门禁 → 首答会话里的 `reverseScrollAnchor.test.ts`（jsdom + 动态 rect stub 模拟滚动平移），或按同思路重写。
4. 任何改动继承原 HANDOVER §6 约束：每次只改一处、改完即验、门禁四件套（lint / format:check / test:run / build 由 Review Gate 补跑）。

---

## 11. v3/v4 修复记录（2026-12-03）：文件5 build 蒸发问题（已定位已修复，v4 为最终形态）

> 正式归档文档：`prd_scroll_anchor.md`（为什么）/ `design_scroll_anchor.md`（方案与决策链）/ `test_scroll_anchor.md`（验证矩阵与执行记录）/ `acceptance_scroll_anchor.md`（验收状态与遗留）。本节保留操作型摘要。

**现象**（用户内网报告）：v2 迁移后 dev 正常，`npm run build` 部署后 `content-visibility:visible` 规则消失，「滚不到顶部」「导航跳转」复发。本地复现一致（dist 全量 CSS 搜 `content-visibility` 0 命中）。

**根因**（本地实证，非推断）：
1. dev 与 build 均正确完成 `:global()` 剥壳（transformRequest 实验输出裸选择器），排除语法层嫌疑；
2. 文件5 全 `:global()` → **零本地类名** → CSS Modules 转换后导出映射为**空对象**；
3. vite 6.4.1 `vite:css-post` 源码：CSS Module 一律标记 `moduleSideEffects: false`（靠「JS 引用其导出」保活），普通 CSS 才标 `"no-treeshake"`；
4. JS 侧 `import "./xxx.module.less"` 是纯副作用导入、不引用任何导出 + 空导出 + 无副作用标记 → **rollup tree-shake 删除整个模块**，CSS 提取（renderChunk 遍历 chunk.modules）自然找不到它；
5. dev 不走 rollup（CSS 内嵌 JS 模块直接注入 `<style>`）→ 「dev OK、build 蒸发」的完整解释。

**修复（v4 最终形态，已落盘本地仓库并验证）**：
- 覆盖规则**改为引擎内置 JS 注入**：`CV_OVERRIDE_CSS` 字符串常量 + `acquireCVOverrideStyle()`（引用计数，attach 注入 `<style>`、dispose 移除；不挂引擎则页面零额外样式）；
- 所有 `.less` 文件删除（`.module.less` 被 tree-shake；普通 `.less` 属"新增全局样式"禁令范畴，二者皆弃）；
- hook 不再 import 样式文件；`Chat/index.tsx` 接线不变（2 处）。
- 验证：①临时 vitest 用例实测注入/多实例去重/归零移除（过）；②dev transformRequest 引擎模块含覆盖字符串（过）；③`vite build` 后产物 JS 含 `content-visibility: visible !important` 字符串（过）；④lint / tsc / prettier 全绿。
- 影响面确认：样式仅在 `useReverseScrollAnchor` 挂载期间存在（聊天页），卸载即移除；覆盖选择器 `[class*=chat-anywhere-message-list-bubble-scroll][class*=bubble-list-order-desc] > [data-role]` 不外溢到非聊天区域。

**通用教训**（适用于本项目一切 CSS）：
- 「纯全局覆盖规则」不要用 `.module.less` 承载——要么普通 `.less` 副作用导入（全局规则），要么 `.module.less` 且 **JS 必须引用至少一个导出**（否则 build 即蒸发）；
- 更优解：全局覆盖样式走**引擎内置注入**（生命周期精准、零构建依赖、无规范冲突）；
- 检验手段：build 后 `grep -r "<关键选择器片段>" dist/assets/*.css`（或注入式则 grep `dist/assets/*.js` 的 CSS 字符串），0 命中即被 tree-shake/丢失。

**内网迁移动作**：按 `reverse_scroll_anchor.md`（v4）覆盖文件 1/3 + 接线；**删除内网已有的 `.module.less` / `.less` 样式文件**。核对 grep：引擎含 `CV_OVERRIDE_CSS`、hook 无样式 import、内网不存在 `useReverseScrollAnchor.less`。
