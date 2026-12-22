# PRD · 聊天会话滚动锚定修复（scroll_anchor）

> **改哪里**：`console/src/cpd/utils/reverseScrollAnchor.ts`（引擎，新增）、`console/src/cpd/hooks/useReverseScrollAnchor.ts`（hook，新增）、`console/src/pages/Chat/index.tsx`（存量接线 2 行，四要素留痕）
> **验收怎么判**：`test_scroll_anchor.md` 的 12 场景人工回归全过 + 本文件「完成判据」4 条
> **参照哪份规范**：`AGENTS.md`（CPD 隔离 / 接线白名单 / 门禁）、`HANDOVER_scroll_anchor_v2.md`（机制与排查纪律）、`reverse_scroll_anchor.md`（v4 迁移真源）

---

## 为什么做

聊天页在历史消息较多（触发用户消息导航组件）时出现五种滚动异常，**只在部署环境复现**，严重影响长会话可用性：

1. **回弹**：从顶部往下滚，内容被拉回顶部，表现为"滚不动"；
2. **跳段（位移型）**：关闭浏览器滚动锚定后，下滚突然跳过一大段；
3. **滚不到顶**：向上滚动永远到不了最早的历史消息（通胀级联）；
4. **导航抖动**：点击用户消息导航，落点来回抖动后才停，或停不准；
5. **跳轮（空白型）**：下滚一点直接跳过一整轮对话（轮间是未渲染的 160px 估算块）。

## 根因一句话

库 `Bubble.tsx:134-135` 给每条消息根节点内联 `content-visibility:auto; contain-intrinsic-size:auto 160px`（屏外按 160px 估算、滚近才渲染真实高度），在 flex `column-reverse` 镜像布局下造成**滚动期间内容高度持续突变**；浏览器原生 scroll anchoring 在该几何下补偿方向算错（回弹），关掉后无人补偿（跳段/导航失准）。五个症状同一根因。

## 给谁做

所有在长会话中回看历史的用户；内网部署环境（问题复现环境）优先。

## 不做什么

- 不修改 `node_modules`（库代码零改动，不使用 patch-package）；
- 不做虚拟列表 / 消息列表重构（库不支持，成本与风险不可接受）；
- 不改变分页策略、不改动 `messageScroll.ts` 的 wheel 接管逻辑；
- 不追求"零风险"（不存在），以「最小侵入 + 可回滚楼梯 + 实测兜底」控制风险。

## 完成判据（可观察，禁止形容词）

1. 12 场景人工回归清单（`test_scroll_anchor.md`）全部通过，含内网部署环境；
2. `vite build` 产物中覆盖规则字符串存在（`grep content-visibility: visible !important dist/assets/*.js` ≥1 命中）；
3. 门禁四件套通过（lint / tsc / prettier / 专项测试），无新增失败；
4. 删 `Chat/index.tsx` 两行接线即完全回滚（引擎 dispose 自清理）。
