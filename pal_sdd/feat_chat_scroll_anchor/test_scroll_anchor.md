# Test · 聊天会话滚动锚定修复（scroll_anchor）

> 本文 = 验证矩阵 + 执行记录。执行记录必须带**可复现命令与原始结果**，无证据视为未测。

---

## 1. 人工回归矩阵（12 场景，内网部署环境执行）

> 执行人：用户（内网环境，本仓库无法访问）；每次回归需在**打包部署后**的构建上执行，不能只看 `npm run dev`。

| # | 场景 | 判据 | 关联症状 |
|---|---|---|---|
| 1 | 导航跳转到第一条 | 一次到位，无抖动、无回弹 | ④导航抖动 |
| 2 | 从第一条跳中间轮次 | 落点准确（目标消息顶边对齐视口顶） | ④ |
| 3 | 停在历史中间时来新消息/流式输出 | 视口稳定，不被拽走、不跳动 | ②跳段 |
| 4 | 含图片/代码块的老消息上下滚 | 无跳段、无回弹 | ①② |
| 5 | 折叠块（LazyAccordion）展开收起 | 位置正确，无双重补偿抖动 | 引擎 d-check |
| 6 | 会话切换 | 容器重建后引擎自动重连（滚动行为正常） | 引擎重连 |
| 7 | 贴底流式输出 | 保持贴底，不中途脱落 | 贴底区策略 |
| 8 | loadMore 向上翻页 | 视口停留原处、不连环加载 | ③通胀 |
| 9 | 手动上滚到达**真实顶部** | 能到顶，不再无限上滚 | ③滚不到顶 |
| 10 | 落位后继续下滚 | 能看到首轮完整回复（无 160px 空白块） | ⑤跳轮 |
| 11 | 宽窄模式/resize | 布局变化后滚动仍正常 | 重排 |
| 12 | 深翻长会话滚动流畅度 | 主观流畅，Performance 无长任务恶化 | 性能抽查 |

**辅助判读工具**：诊断开关 `localStorage.setItem("qwenpaw-cpd-reverse-scroll-anchor-debug", "1")`（刷新生效）；日志判读法见 `HANDOVER_scroll_anchor_v2.md` §6。

## 2. 自动化与门禁执行记录

### 2026-12-03 · v4 定稿验证（本地仓库）

| 验证项 | 命令 | 结果 |
|---|---|---|
| 注入行为（临时单测） | `npx vitest run src/cpd/utils/__inject-verify.test.ts` | ✅ 1 passed（attach 注入 / 多实例去重 / 逐个释放 / 归零移除；用例跑完即删） |
| dev 管道冒烟 | Vite `transformRequest` 引擎+hook 模块 | ✅ 引擎 10433 chars、hook 1110 chars，覆盖字符串在案 |
| 生产构建 | `npx vite build` | ✅ built in 2m08s |
| 产物取证（JS） | `grep -c "cpd-reverse-scroll-anchor-cv-override" dist/assets/index-*.js` | ✅ 1（style id）；完整选择器 1 命中 |
| 产物取证（CSS 反证） | `grep -l "content-visibility" dist/assets/*.css` | ✅ 0 命中（无样式文件，符合预期） |
| 类型检查 | `npx tsc -b --noEmit` | ✅ exit 0 |
| ESLint（改动文件） | `npx eslint src/cpd/utils/reverseScrollAnchor.ts src/cpd/hooks/useReverseScrollAnchor.ts` | ✅ 0 错 |
| Prettier（改动文件） | `npx prettier --check <两文件>` | ✅ All matched |
| 全量单测 | `npm run test:run` | ⚠️ 5274 过 / 5 失败——`src/locales/settingsCenterLocales.test.ts`（他人未提交 locales 改动致 ja/pt-BR/ru/vi/id 五语言缺 key，**与本特性无关**） |
| 构建后置校验 | `verify:monaco-css` / `precompress` | ✅ OK / 499 assets |
| 初始包校验 | `verify:initial-bundle` | ⚠️ 报 `ui-vendor ↔ chat-vendor` 循环依赖（环内全为 antd/design 库符号；`vite.config.ts` 他人改动未触及 manualChunks → 判定存量/他处问题，另行核查） |

### 2026-12-03 · v3 过渡验证（同日废弃，记录备查）

`vite build` 后 `dist/assets/index-*.css` 命中 `[class*=chat-anywhere-message-list-bubble-scroll][class*=bubble-list-order-desc]>[data-role]{content-visibility:visible!important}`（证明改名普通 .less 可救活 CSS；因规范禁令于当日切换 v4，文件已删）。

### 2026-12-03 · 根因取证（build 蒸发问题）

| 实验 | 命令/方法 | 结果 |
|---|---|---|
| Less 编译透传 | `less.render` 直接编译 less 源 | `:global()` 原样输出（无嫌疑） |
| dev 是否有规则 | Vite `transformRequest('/…module.less')` | `__vite__css` 含裸选择器完整规则（dev 正常实锤） |
| build 是否有规则 | `grep content-visibility dist/assets/*.css` | 0 命中（蒸发实锤）；模块专属 CSS 文件未生成 |
| 凶手定位 | 读 `node_modules/vite/dist/node/chunks/dep-D4NMHUTW.js` `vite:css-post` | `moduleSideEffects: modulesCode \|\| inlined ? false : "no-treeshake"`——空导出 CSS Module 无保活即被 tree-shake |

## 3. 待补测试（缺口登记）

| 项 | 说明 | 状态 |
|---|---|---|
| `reverseScrollAnchor.test.ts`（正式单测） | 建议覆盖：worldBottom 不变性、applyAnchoredScroll 钳制、selectAnchor 步进、补偿/跳过/贴底三集成路径、**CV 覆盖注入与引用计数**（临时用例可复用） | ❌ 未落盘（首个会话给过一版代码，新会话需按 v4 引擎分支重写） |
