# 验收记录：插件设置页内嵌渲染（去 legacyPath 跳出）

- 需求来源：用户 2026-11-30 文字裁决（方案 A 勘测结论"可控侵入无害可以实施"——本记录即为实施授权登记）
- 执行人：ZzNo1　日期：2026-11-30
- 环境：Windows / Git Bash，`console/` 前端（React 18 + TS + antd 5 + Vitest）

## 一、需求逐条结论

| # | 需求 | 结论 | 证据 |
|---|---|---|---|
| 1 | 设置中心「扩展设置」点击宠物后留在设置布局内展示 | 已达成 | URL 停留 `/settings/extension-<encoded>`、插件组件在设置内容卡内渲染、侧栏项 `aria-current="page"` 高亮（改写用例断言） |
| 2 | URL 直达 extension 页可渲染（此前内容区空白） | 已达成 | 新增 deep link 用例：直达时组件渲染 + 高亮 |
| 3 | 直链 `/plugin/<id>/*` 与聊天布局行为不变 | 已回归 | 全局路由零改动；`openPage` href 分支优先级不变；旁系消费方（NavigationSettings）只读菜单数据 |
| 4 | 非白名单插件仍不出现 | 已回归 | 原有白名单用例全绿（Other plugin 不可见、整组消失用例） |

## 二、改动范围与代码逻辑

| 文件 | 改动 | 逻辑 |
|---|---|---|
| `SettingsCenter/index.tsx` | extensionPages 生成段 +11 行（含四要素留痕与文件头变更记录） | `embedRouteId = item.route ∈ componentByRouteId ? item.route : undefined`；命中时注入 `routeId`、**不赋 `legacyPath`**——`ActiveComponent` 经 `componentByRouteId.get(routeId)` 自动解析、`openPage` 走 `/settings/<key>` 分支；未命中保留 `legacyPath` 兜底跳出（旧行为） |
| `SettingsCenter/index.test.tsx` | 改写 1 处断言 + 新增 1 用例 | 点击断言：内嵌 URL 全量 key + 组件渲染 + `aria-current` 高亮；deep link 用例：直达渲染 + 高亮 |

## 三、影响分析

| 面向 | 影响 |
|---|---|
| 设置侧栏 cpd 组件 | 零改动（渲染层不动，数据仍经 props 下发） |
| MainLayout / hostExternals / registry | 零改动（设置态判定、legacy shim、路由注册链路均不动） |
| 全局路由 | 零改动（`/plugin/<id>/*` 直链、App Center、聊天布局渲染不变，两入口并存） |
| 移动端 mobileNavigation | Select 选项由 `visibleGroups` 派生，点击统一走 `openPage`，自动内嵌一致 |
| 兜底语义 | `item.route` 无可解析组件时保留 `legacyPath` 跳出（防御分支：现数据源下 `entry.path` 非空 ⟺ 路由已注册 ⟺ 组件必存在，理论不可达，防未来数据源分叉） |
| i18n | 零新增 key |

## 四、测试与门禁

| 命令 | 结果 |
|---|---|
| `npx eslint src/pages/SettingsCenter --max-warnings=0` | 0 error / 0 warning |
| `npx tsc -b --noEmit` | 通过 |
| `npx prettier --check`（触碰文件） | 行尾归一后通过（默认模式报红仅 autocrlf CRLF 存量现象，与 HANDOVER §7.1 记载一致） |
| `npx vitest run src/pages/SettingsCenter src/cpd/pages/SettingsCenter src/layouts` | **29 files / 281 passed / 7 skipped**（较改动前 +1 为新增 deep link 用例） |
| 复跑（检视修正后）`npx vitest run src/pages/SettingsCenter/index.test.tsx` | 23 passed / 5 skipped |

**未执行运行时验证**（`npm run dev` 冒烟与视觉走查），按分工由用户手测，见第七节。

## 五、独立检视记录

- 检视者：独立 subagent（agent-e63cb8da，未参与编写，仅给 diff / 改动文件 / 三份规范）
- 检视时间：2026-11-30
- 范围：`git diff -- console/src/pages/SettingsCenter`（2 文件，实现 +11 行 / 测试 +64 行）

| # | 严重度 | 位置 | 发现 | 处理 |
|---|---|---|---|---|
| 1 | 建议 | `index.test.tsx:755` | deep link 用例 URL 断言只查前缀 `/settings/extension-`，弱于同文件全量断言，捕获不了编码回归 | 已修：改为全量 `extension-${encodeURIComponent(...)}` 断言并复跑全绿 |
| 2 | 一般 | `index.tsx`（存量文件） | 核心目录改动需审批/裁决登记 | 已处理：用户 2026-11-30 文字裁决「可控侵入无害可以实施」即本次实施授权，登记于本节（对应 cpd 规约第 4 路的裁决留痕要求） |
| 3 | 观察 | `index.test.tsx:796/886、821/911` | 存量两组完全重复用例（`allows a plugin settings page...`、`does not treat a similarly named...`） | 不改（"不改无关的东西"），记入遗留 |

五类必查：性能 / 未处理异常 / 资源泄漏 / 阻塞卡顿 / 日志——除上表外**均无发现**（Map O(1) 查找在既有 useMemo 内、deep link 失效 key 由既有回落守卫兜底、`Route.component` 必填类型使 `Map.has` 语义与存量约定一致、无新增监听器、无 console 残留）。

复检：断言修正后 tsc / eslint / vitest 全绿（23 passed / 5 skipped），未发现新问题。

## 六、遗留项

| # | 遗留 | 理由 | 责任人 |
|---|---|---|---|
| 1 | 存量两组重复测试用例（检视发现 #3） | diff 之外的存量问题，单独提交清理为宜 | ZzNo1 |
| 2 | `useMemo` 依赖数组同时含 `componentByRouteId` 与 `routes`（冗余，存量写法） | 仅致 memo 多失效一次，非本次引入 | ZzNo1 |
| 3 | 工作区页头部标题仍是「文件」（v1.4 既有遗留） | 共享 `pages/Files`，改标题波及 `/files` 路由 | ZzNo1 |

## 七、功能验证建议（人工 `npm run dev`）

1. 设置中心 → 扩展设置 → 点击「宠物」：URL 变 `/settings/extension-legacy%3A...`、宠物管理页（列表/导入/切换）在设置内容卡内渲染、左侧设置侧栏不消失且「宠物」项高亮；
2. 直接在地址栏输入 `/settings/extension-legacy%3Aqwenpaw-pet%3Aplugin%2Fqwenpaw-pet%2Fpets` 刷新：页面正常渲染（不再空白）；
3. 宠物页内操作（刷新列表/导入/切换宠物）功能正常，暗色主题下底色正确；
4. 直链 `http://localhost:<port>/plugin/qwenpaw-pet/pets` 打开：仍走聊天布局（ChatSidebar + 宠物页），行为与改动前一致；
5. 移动端（≤768px）：Select 导航内选「宠物」同样内嵌展示；
6. 未装宠物插件时「扩展设置」整组不显示（回归确认）。
