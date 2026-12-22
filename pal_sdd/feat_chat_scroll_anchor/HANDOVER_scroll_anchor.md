# 聊天会话滚动异常 · 排查交接

> 用途：把本文档整段粘贴给新会话，作为唯一上下文。文中「已确认」与「推论」严格区分，未确认的一律按假设处理，不要当结论用。
> 代码基线：`console/` 前端，依赖 `@agentscope-ai/chat@1.2.0-beta.1791860734622`。
> 约束：**不改 `node_modules`（插件源码）**，只改项目仓库内代码。

---

## 1. 现象

聊天会话页，历史消息较多（多到出现右侧「用户消息导航」组件）时：

1. **回弹**：点击导航跳到某一轮，随后手动滚到会话最顶部（最早的历史），再往下滚，内容滚一小截就被拉回顶部；滚得再快也会被拉回。表现为「滚不动」。
2. **跳段**：关掉滚动锚定后，回弹消失，但往下滚时会突然跳过一大段，落到中间位置，中间内容快速掠过。
3. 只在**内网部署环境**复现，外网本地开发环境未复现。
4. 与操作时间窗口无关（不是跳转后 1.6 秒内才出现，任何时候滚都可能有）。

内网与外网唯一已知差异：内网做了「滚动条默认隐藏、滚动时才展示」。但把该逻辑去掉后问题仍在。

---

## 2. 已确认的事实（已实测，不要重复验证）

| 编号 | 事实 | 采集方式 |
|---|---|---|
| E1 | 滚动容器是 `column-reverse` 反向列表，`scrollTop` 为 0 表示视觉最底部（最新），负值表示向历史方向 | 读 `Bubble/style/list.ts` + 实测 |
| E2 | 给滚动容器加 `overflow-anchor: none` 后，**回弹消失，能正常滚动** | 内网实测 |
| E3 | **同时，`overflow-anchor: none` 会让导航组件点击跳转混乱，无法正确跳到对应轮次** | 内网实测（关键反例） |
| E4 | 滚动「相对跟手」，不是明显掉帧 | 内网实测 |
| E5 | 问题与「历史消息数量」强相关，少历史时感知不到 | 现象观察 |

**E2 + E3 一起说明**：浏览器锚定在这套列表里参与了导航跳转的正确性，不能把它当成纯噪声关掉。这是本次排查最重要的结论，也推翻了此前「关掉锚定即可」的判断。

---

## 3. 已排除的假设

| 假设 | 排除依据 |
|---|---|
| 滚动条隐藏样式导致 | 去掉隐藏逻辑后问题仍在 |
| 导航的 1.6s 平滑校正循环在抢滚动 | 与时间窗口无关，非跳转后也会出现 |
| 消息虚拟化 / 虚拟列表尺寸回填 | 项目与库内均未使用虚拟列表 |
| `content-visibility: auto` 估算高度 | 项目 CSS 与库内均无该属性（仅有一处注释提及） |

---

## 4. 关键代码地图

路径省略公共前缀：
- 库：`console/node_modules/@agentscope-ai/chat/components/`
- 项目：`console/src/`

| 位置 | 职责 | 关注点 |
|---|---|---|
| 库 `Bubble/style/list.ts:10-49` | 滚动容器样式、`column-reverse`、`.order-desc-short{height:0;flex:1}` 占位 | flex 占位高度会在「内容刚好填满容器」的临界点突变 |
| 库 `Bubble/BubbleList.tsx:202-244` | `checkIsAtBottom`（desc 下 `scrollTop<=2`）、`scrollToBottom`（desc 下 `scrollTop=0`） | 自动贴底会强制写 0 |
| 库 `Bubble/BubbleList.tsx:70-129` | `LoadMore` 组件，`useInViewport` 判可见，加载完在 `rAF` 里**自我递归** `doLoad` | 哨兵若仍可见会连续加载多页 |
| 库 `Bubble/BubbleList.tsx:154-156` | `handleLoadMore` 调 `loadMore(scrollRef)` | 传了 ref 但下游**完全没用**，插入时无任何位置补偿 |
| 库 `.../MessageList/index.tsx:50-159` | 模拟分页：`PAGE_SIZE=10`、`loadMore`（`setTimeout 300ms` + `flushSync`）、`ensureMessageVisible`（整段替换可见窗口 `i-24 ~ i+36`） | 三条会改变 `scrollHeight` 的路径都在这 |
| 库 `.../MessageList/index.tsx:200-211` | `shouldScrollForMessageUpdate` 命中时 `scrollToBottom()` | 不判断用户是否正在看历史 |
| 库 `.../MessageList/messageScrollPolicy.ts:6-18` | 判断是否该自动贴底 | 只判断「是否出现了更新的消息」 |
| 库 `.../MessageList/UserMessageAnchors/index.tsx:83-135` | 跳转后 `smooth scrollBy` + 逐帧校正，上限 1600ms | 校正依赖 `getBoundingClientRect` |
| 库 `.../UserMessageAnchors/helpers.ts:272-285` | `scrollTargetIntoContainerTop` → `scrollBy({top: offset})` | desc 下方向语义需实测确认 |
| 库 `.../UserMessageAnchors/helpers.ts:178-205` | `isScrollAtBoundaryForOffset`，到边界提前退出校正 | 边界误判会让跳转提前结束 |
| 库 `.../UserMessageAnchors/index.tsx:447-613` | `measureAnchors`：每帧 `querySelectorAll` + 逐元素 `getBoundingClientRect` + `getComputedStyle`，另有 `MutationObserver` 监听 `subtree` | 长会话下的主要开销来源 |
| 项目 `pages/Chat/index.tsx:3532-3553` | capture 阶段接管 `wheel`，直接写 `scrollTop` 并 `preventDefault` | 会打断浏览器平滑滚动 |
| 项目 `pages/Chat/messageScroll.ts:8-29` | `wheelDeltaInPixels`、`getNextReverseScrollTop` | `deltaMode=2` 时一次滚一整屏，`deltaY` 无上限保护 |
| 项目 `pages/Chat/LazyAccordion.tsx:36-47` | 折叠时按 header 位移手写补偿 `scrollTop` | 说明该列表对高度变化极敏感 |

---

## 5. 待验证假设（按优先级，每条都带可执行的隔离实验）

### H1（最高优先）：导航跳转的正确性依赖浏览器锚定补偿

**理由**：E3 说明关掉锚定就跳不准。而 `ensureMessageVisible` 会把可见窗口从 10 条**整段替换**成最多 61 条（`flushSync`），`scrollHeight` 骤增；`loadMore` 插入时又没有任何补偿。合理推测：导航靠锚定把「位置被内容变化冲掉」这件事兜住了。

**实验**：在同一次跳转里，分别记录（有 / 无 `overflow-anchor: none`）以下序列，对比差异：
- 跳转前：`scrollHeight`、`scrollTop`、目标元素 `getBoundingClientRect().top`
- `flushSync` 后一帧：同上
- `scrollBy` 发起后每帧：`scrollTop`（看是否单调）
- settle 结束：目标元素实测 `top` 与期望的差值

判据：如果无锚定时目标 `top` 与期望差值显著偏大，且 `scrollTop` 序列出现非单调，即坐实 H1。

### H2：`scrollBy` 在 `column-reverse` 中的方向语义

**理由**：`scrollTargetIntoContainerTop` 用 `scrollBy({top: offset})`，而 `offset` 由 `getBoundingClientRect` 的视觉差值算出。desc 容器 `scrollTop` 为负，方向是否一致必须实测，不能靠推断。

**实验**：在 desc 容器上手动执行 `scrollBy({top: 100})` 与 `scrollBy({top: -100})`，观察视觉是向上还是向下；再与 `scrollTop` 数值变化对照。

### H3：分页插入与跳转校正的时序竞争

**理由**：跳转会把 `LoadMore` 哨兵推入视口，触发 300ms 后插入 10 条；`doLoad` 还会递归。插入发生在 settle 循环期间。

**实验**（成本最低，建议最先做）：把 `theme.bubbleList.pagination` 设为 `false`（项目侧配置，位置见 `pages/Chat/index.tsx` 的 options 组装处与 `OptionsPanel/defaultConfig.ts`），让列表全量渲染、不再触发 `loadMore`。然后重测导航跳转与滚动回弹。

判据：
- 若导航恢复正常且回弹消失 → 根因锁定在「分页插入」，后续只针对分页补偿做设计
- 若导航正常但回弹仍在 → 回弹与分页无关，转查 E1 的坐标系与 `wheel` 接管
- 若都不变 → 分页不是变量，转 H4

### H4：内网滚动条策略导致布局宽度变化

**理由**：内网隐藏滚动条，滚动条出现/消失会改变 `clientWidth`，引起消息重新换行、高度变化，在 `column-reverse` 下表现为位置漂移。虽然「去掉隐藏逻辑后仍复现」，但可能是隐藏方式（`scrollbar-width: none` vs `::-webkit-scrollbar{width:0}` vs 覆盖层）不同，影响不同。

**实验**：临时把滚动条常显（`scrollbar-gutter: stable` + 不隐藏），并在跳转期间记录 `clientWidth` 是否变化。

---

## 6. 排查约束（务必遵守）

1. **不改 `node_modules`**，也不接受 `patch-package` 方案；所有改动落在 `console/src/`。
2. 项目内新增代码优先放 `console/src/cpd/`；改存量文件需带四要素注释 `// [ZzNo1|YYYY-MM-DD] 原因：… 概述：…`。
3. 每次只改**一处**，改完立刻验证，避免多变量混杂导致归因失败。
4. 不允许用 `any`、`@ts-ignore`、注释测试、放宽 lint/tsconfig 来绕过报错。
5. 改完必须跑：`npm run lint`、`npm run format:check`、`npm run test:run`；涉及 `messageScroll.ts` 时补跑 `messageScroll.test.ts`。
6. 只做与「滚动位置」相关的改动，不顺带重构、不调整无关样式。

---

## 7. 机制速记（避免重复推导）

- **坐标系**：`column-reverse` 把 `scrollTop` 原点翻到底部。0 = 最新，负值 = 历史。所有位移计算都要按这个语义核对方向。
- **布局流方向 vs 视觉方向**：`column-reverse` 只翻转视觉，不翻转 DOM 顺序。浏览器 scroll anchoring 按**块流方向**选锚点，因此其判断与用户视觉体验可能相反。这是 E2 的成因，也是 E3 的可能成因。
- **插入位置**：`visibleMessages = [...newMessages, ...visibleHistory]`（新→旧），DOM 末尾 = 视觉顶部。`loadMore` 只在 `end` 上追加，即**永远往视觉顶部插**。
- **三条改高度路径**：① `loadMore` 追加旧消息；② `ensureMessageVisible` 整段替换窗口；③ `sessionId` 变化时 `useLayoutEffect` 重置回 `[0,10]`。
- **两个自动贴底入口**：`shouldScrollForMessageUpdate` 命中后 `scrollToBottom()`（desc 下写 `scrollTop=0`）；`ScrollToBottom` 按钮。
- **一个手动接管**：项目 `wheel` capture 处理，直接赋值 `scrollTop`，会打断浏览器 smooth 动画。
- **时间常数**：分页等待 300ms；settle 上限 1600ms；校正延迟 360ms；对齐容差 2px；稳定帧数 4。

---

## 8. 期望输出

请按以下结构给结论，不要只给「可能」：

1. **根因判定**：哪一条假设被证实，证据是什么（数据/序列/对比表）。
2. **因果链**：从触发动作到视觉表现的完整链路，每一步标出对应的 `文件:行号`。
3. **修复方案**：落位到 `console/src/` 的具体文件与改动；说明为什么这是最小侵入、有哪些可枚举的副作用、如何回滚。
4. **回归清单**：至少覆盖「跳到第一条」「从第一条跳到中间」「停在历史中间时来新消息」「含图片/代码块的老消息滚动」「折叠块展开收起」五个场景。
5. **仍未解释的部分**：明确写出哪些现象不在本次结论覆盖范围内。
