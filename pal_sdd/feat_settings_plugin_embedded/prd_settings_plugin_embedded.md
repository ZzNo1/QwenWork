# 设置侧栏：插件设置页内嵌渲染（去 legacyPath 跳出）

> **改哪里**：`console/src/pages/SettingsCenter/{index.tsx,index.test.tsx}`
> **验收怎么判**：设置中心「扩展设置」点击「宠物」后 URL 变 `/settings/extension-<encoded>`、宠物页在设置内容卡内渲染、设置侧栏高亮宠物项、ChatSidebar 不出现；直链 `/plugin/qwenpaw-pet/pets` 与 App Center 行为不变；非白名单插件仍不出现
> **参照哪份规范**：`docs/design/settings-sidebar/HANDOVER.md`（§5 约束）、`console/src/cpd/docs/vibe-coding-guide.md`（存量留痕）、`rules/pre-commit-independent-review.md`（独立检视）

## 为什么

1. 白名单插件（qwenpaw-pet）的设置入口虽在设置中心「扩展设置」分组，但点击后 `openPage` 走 `legacyPath` 直接 `navigate("/plugin/qwenpaw-pet/pets")`——URL 离开 `/settings/*`，MainLayout 判定非设置态，ChatSidebar 恢复、设置壳摘除，用户被"弹"回聊天布局，浏览连续性中断。
2. 该行为系 legacy shim（`plugins/hostExternals.ts` 注释 "Visual output matches the pre-refactor Sidebar plugins-group rendering"）刻意保留的旧版跳转，非缺陷；本次按用户裁决改为设置中心内嵌渲染。

## 做什么

1. `extensionPages` 生成段：插件菜单 `item.route`（= 路由 id）在 `componentByRouteId` 有可解析组件时，为 extension 页注入 `routeId` 且**不再赋 `legacyPath`**——`openPage` 自动走 `navigate("/settings/<key>")` 分支，`ActiveComponent` 经 `componentByRouteId.get(routeId)` 解析，宠物页在设置内容卡内渲染。
2. 组件缺失守卫：`item.route` 无组件（理论上 legacy registerRoutes 必带 component，防御未来形态）时**保留 `legacyPath` 兜底**，点击仍跳出全局路由，与旧行为一致。
3. 测试：改写「点击 Pets 跳转 `/plugin/...`」断言为内嵌 URL + 组件渲染断言；新增 URL 直达 extension 页渲染用例。

## 不做什么

- 不动全局路由 `/plugin/<id>/*`（直链、App Center、聊天布局渲染行为零变化，两入口并存）。
- 不动 hostExternals / menuRegistry / routeRegistry / MainLayout / cpd 组件（含 ChatSidebar 禁改区）。
- 不动 `HIDDEN_SETTINGS_IDS`、白名单机制本身、`href` 外链分支。
- 不加 `layout: "flush"`（宠物页为 antd Table 型管理页，适用设置内容卡常规几何）。
- i18n 零新增 key。

## 勘测依据（源码事实）

| # | 事实 | 位置 |
|---|---|---|
| 1 | `ActiveComponent = Component ?? routeId→componentByRouteId.get`，extension 页注入 routeId 即自动解析 | `SettingsCenter/index.tsx:501-505` |
| 2 | `componentByRouteId` 由 `useRoutes()` 构建，**已含插件路由**（`legacy:qwenpaw-pet:...` → `Component`） | `SettingsCenter/index.tsx:420-424` |
| 3 | 插件页组件 PetControlPage 零 router hooks；暗色适配 MutationObserver 盯 documentElement（与路由无关） | `plugins/bundle/qwenpaw-pet/frontend/src/index.tsx:167-196` |
| 4 | PageShell compat = `display: contents` 纯透传（视觉零差异，仅 sr-only h1） | `components/PageShell/index.module.less` |
| 5 | extension key 经 encodeURIComponent 无裸 `/`，`pageKeyFromPath` 正则 `[^/]+` 可匹配 | `SettingsCenter/index.tsx:397-400, 464` |
| 6 | `data-core-settings` 已排除 `extension-` 前缀（样式帧不串味） | `SettingsCenter/index.tsx:679-683` |
| 7 | 旁系消费方 NavigationSettings 只读菜单数据，不涉跳转 | `NavigationSettings.tsx:126` |

## 裁剪登记

裁剪 `design_`、`test_` 两份：改动是单点菜单定义微调（routeId 注入 + 条件去 legacyPath），无新交互模型可设计；测试矩阵与执行记录并入 `acceptance_settings_plugin_embedded.md`。
