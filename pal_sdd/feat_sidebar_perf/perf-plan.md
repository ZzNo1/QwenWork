# 侧边栏 / 路由切换性能优化记录

> 状态：**未实施（待单独立项）** | 记录日期：2026-11-11 | 触发人：用户反馈
> 适用范围：`console/` 聊天侧栏、设置侧栏、路由切换
> 关联文档：`docs/design/sidebar-refactor/HANDOVER.md`（R40 记录本期小改）

## 1. 现象

在聊天侧栏与设置侧栏之间、以及各菜单项之间切换页面时，存在可感知停顿：
点击后约数百毫秒到 1 秒才完成跳转，期间界面无反馈或整块内容被 loading 占据。

## 2. 诊断（按影响排序，均有代码依据）

| # | 瓶颈 | 位置 | 机理 |
|---|---|---|---|
| 1 | 路由 chunk 无预取 | `src/utils/lazyWithRetry.ts` | 页面按路由分包，但**点击才开始**下载（dev 下 Vite 还要现场编译） |
| 2 | 单一 Suspense 包全部路由 | `src/layouts/MainLayout/index.tsx` | 任一页面未就绪 → 整块内容被 `20vh` 的 Spin 顶掉，视觉上"白一下再跳" |
| 3 | 侧栏互切 = 双向卸载重挂 | `ChatSidebar` / `SettingsCenter` | 聊天→设置：ChatSidebar 卸载（含会话列表）、SettingsCenter 挂载（29 个分组按钮 + 搜索索引 + 智能体选择器）；反向同理 |
| 4 | 设置中心渲染期重算 | `src/pages/SettingsCenter/index.tsx` | `matchingItems`（29 页 × 每页约 8 个 i18n key）与 `visibleGroups` 每次 render 现算，未 memo |
| 5 | 页面数据零缓存 | `useSessions`、Models/Skills/Tools/Files 等 | 每次进入 mount→请求→渲染，后端稍慢即表现为"等一会儿" |
| 6 | 广播式重渲 | `src/stores/useSyncCodingMode.ts` | `useAgentStore()` 不带选择器订阅整个 store，任何 agent 状态变化都会重渲 MainLayout 及当前页面 |

放大器：
- `AmbientLight` 全屏双层径向渐变 + 8s 无限 opacity 动画，持续占用合成/绘制
- dev 环境（Vite 按需编译）显著放大第 1 项；**基线应以 `npm run build && npm run preview` 为准**

## 3. 优化方案

### P0（低风险，预计感知提升最明显）

| 动作 | 做法 | 收益 |
|---|---|---|
| 路由预取 | `recoverableLazy` 返回组件上挂 `prefetch`；侧栏菜单 `onMouseEnter/focus` 触发，**直接调 glob 原始 factory** 并静默 catch | 悬停后 chunk 就绪，点击接近秒开 |
| 设置中心 memo | `matchingItems` / `visibleGroups` 包 `useMemo`，依赖 `[allPages, query, i18n.language, canImport]` | 去掉每次渲染数百次 `t()` |
| store 精准订阅 | `useAgentStore((s) => s.selectedAgent)` | 去掉无关整树重渲 |
| Suspense 骨架 | fallback 由 20vh Spin 换成与内容卡同几何的骨架 | 减少"白一下"的跳变 |

### P1（结构性改善）

- 页面数据轻缓存：模块级 TTL（30–60s）+ 先渲染缓存再后台刷新（Sessions / Models / Skills / Tools / Files）
- 重页再拆块：页面内部大表格/图表/编辑器单独 lazy，缩短首帧
- AmbientLight 降级：`prefers-reduced-motion` 或标签页隐藏时停动画

### P2（进阶，按需）

- 路由级 keep-alive（保留最近 3 个页面实例）
- bundle 分析 + `manualChunks` 调优，建立 build/preview 下的导航耗时基线

## 4. P0 风险与规避

| 风险 | 说明 | 规避 |
|---|---|---|
| 预取污染 chunk 重试状态 | `recoverableLazy` 的 `load()` 失败会写 `importFailures` 并替换 `LazyPage`，预取无错误边界兜底 | 预取**不要调 `load()`**，直接调 `PAGE_MODULES[key]()` + 静默 catch；失败不记账 |
| 浏览器缓存失败 import | 预取撞上瞬时错误可能让后续点击直接命中失败缓存 | 预取前判 `navigator.onLine`；失败后该路由 30s 冷却 |
| 提前流量 / 内存 | 悬停即加载，快速扫菜单会连发 | 悬停 120ms 延迟 + 路由去重 + 并发上限 2 + 独立开关 |
| 测试变慢 | jsdom 下 glob 工厂会真的 import 页面模块 | 预取在 `import.meta.env.MODE === "test"` 下短路 |
| `startTransition` 导航 | 选中态由 `location` 推导，一起变低优先级 → 高亮延迟 | **本期不采用**；如采用需配乐观高亮与进度反馈 |
| 核心文件改动 | 涉及 `layouts/MainLayout`、`utils/lazyWithRetry`、`stores/*`、`pages/SettingsCenter` | 按 `rules/cpd-extension-over-core-edit.md` 走审批；或把性能工具放 `console/src/cpd/perf/`，核心仅最小接线 |
| 并行任务边界 | `cpd/pages/SettingsCenter/SettingsSidebar` 属并行任务 | 动它前需对方确认；否则先只覆盖聊天侧栏 |

## 5. 验收与测量方法

1. Chrome Performance 录制「点击菜单 → 内容首帧」，看长任务归属：chunk 加载 / 路由提交 / 接口响应
2. 打三条时间戳：click、pathname 变化后的 commit、首个接口 resolve
3. dev 与 `build + preview` 各测一遍，避免把 Vite 开销当成产品问题
4. 成功判据（建议）：菜单点击到内容首帧 **≤ 150ms（本地壳）**，无整块白屏

## 6. 实施前置条件

- [ ] 用户确认立项与优先级
- [ ] 核心文件直改审批（审批人 / 时间 / 方式）或改用 CPD 优先方案
- [ ] `SettingsSidebar`（并行任务）变更确认
- [ ] 建立改动前基线数据（build/preview）
