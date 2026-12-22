# Acceptance · 聊天会话滚动锚定修复（scroll_anchor）

> 状态：**待完成**（本地验证通过；内网部署回归未执行——不存在"基本完成"）
> 最后更新：2026-12-03

---

## 1. 验收环境

| 项 | 值 |
|---|---|
| 本地仓库 | `E:/AI/github/QwenPaw`，`console/`（Vite 6.4.1 + `@agentscope-ai/chat@1.2.0-beta.1791860734622`） |
| 目标环境 | 内网部署环境（问题复现环境，用户侧迁移验证） |
| 验证形态 | 必须**打包部署后**的构建（`npm run build` 产物），dev 模式不能作为验收依据（v2→v3 事故教训） |

## 2. 逐条对照 PRD 完成判据

| # | PRD 判据 | 当前结论 | 证据 |
|---|---|---|---|
| 1 | 12 场景人工回归全过（含内网） | ⏳ **未执行**（等内网迁移 v4 后回归） | `test_scroll_anchor.md` §1 |
| 2 | build 产物含覆盖规则字符串 | ✅ 通过 | `grep cpd-reverse-scroll-anchor-cv-override dist/assets/index-BsUy86hE.js` → 1；完整选择器 1 命中 |
| 3 | 门禁通过、无新增失败 | ✅ 通过（有 2 条既有问题，见 §4） | tsc exit 0 / eslint 0 错 / prettier All matched / vitest 5274 过 |
| 4 | 两行接线删除即完全回滚 | ✅ 设计成立 | `dispose` 自清理：style 标签、`overflow-anchor` 内联、observers、rAF |

## 3. 本次交付物清单（已落盘）

| 产物 | 位置 | 状态 |
|---|---|---|
| 引擎 v4（含覆盖注入） | `console/src/cpd/utils/reverseScrollAnchor.ts` | ✅ 落盘 |
| hook（无样式 import） | `console/src/cpd/hooks/useReverseScrollAnchor.ts` | ✅ 落盘 |
| 存量接线（2 行 + 四要素注释） | `console/src/pages/Chat/index.tsx` | ✅ 落盘 |
| 迁移真源（v4） | `pal_sdd/feat_chat_scroll_anchor/reverse_scroll_anchor.md` | ✅ 更新 |
| 交接文档（§11 v3/v4 事故复盘） | `pal_sdd/feat_chat_scroll_anchor/HANDOVER_scroll_anchor_v2.md` | ✅ 更新 |
| 四件套（prd/design/test/acceptance） | 本目录 | ✅ 本次新建 |

## 4. 遗留项与责任人

| # | 遗留项 | 责任人 | 说明 |
|---|---|---|---|
| 1 | **内网迁移 v4 + 12 场景回归** | 用户 | 删内网所有 `.less` 样式文件；覆盖引擎/hook；核对 grep（引擎含 `CV_OVERRIDE_CSS`、hook 无样式 import） |
| 2 | **正式单测 `reverseScrollAnchor.test.ts`** | ZzNo1 | 按 v4 引擎分支重写；临时注入用例可复用（见 `test_scroll_anchor.md` §3） |
| 3 | `ui-vendor ↔ chat-vendor` 循环依赖 | 待定（非本特性） | `verify:initial-bundle` 既有失败；环内全为库符号、他人 `vite.config.ts` 改动未触 manualChunks → 另行核查归属 |
| 4 | `settingsCenterLocales.test.ts` 5 失败 | 他人并行任务 | 未提交 locales 改动（zh 增 key、五语言未同步）；与本特性无关 |
| 5 | `console/dist_stale_build/` 目录 | 用户 | 本次构建排查产生的垃圾目录（沙箱批量删除受限），手动删除即可 |
| 6 | 条件化 CSS（>300 条退回估算模式） | ZzNo1（按需） | 代码待写；仅当内网实测超长会话卡顿时启用（用户要求时补齐） |

## 5. 人工验证路径（内网，用户执行）

1. 按 `reverse_scroll_anchor.md` v4 覆盖文件 1/3，保留 `Chat/index.tsx` 两行接线，**删除**已有的 `useReverseScrollAnchor.*.less`；
2. 核对：引擎含 `CV_OVERRIDE_CSS`、hook 无 `import .*less`、`document` 注入无报错；
3. `npm run build` 后部署 → DevTools Elements 检查消息节点：`content-visibility` 应为 `visible`（来自注入的 `<style id="cpd-reverse-scroll-anchor-cv-override">`）；
4. 执行 `test_scroll_anchor.md` §1 的 12 场景，记录每条结果；
5. 如有异常：先开诊断开关拿日志（判读法见 HANDOVER §6），**不要先改代码**。
