# 验收记录：设置侧栏工作区入口 + 插件扩展白名单

- 需求来源：用户 2026-11-27 口头两条（工作区入口、只放开宠物插件）
- 执行人：ZzNo1　日期：2026-11-27
- 环境：Windows / Git Bash，`console/` 前端（React 18 + TS + antd 5 + Vitest）

## 一、需求逐条结论

| # | 需求 | 结论 | 证据 |
|---|---|---|---|
| 1 | 设置侧栏增加【工作区】，归「智能体配置」组 | 已达成（位于「技能」之后） | `SETTINGS_GROUPS` 新增 `files` 页；用例断言按钮可见 + 点击跳 `/settings/files` |
| 2 | 插件扩展组只放开【宠物】，其它插件菜单继续屏蔽 | 已达成（插件 id 白名单） | 用例：宠物可见、其它插件不可见、无白名单插件时整组不渲染 |
| 3 | 不影响设置侧栏既有功能 | 已回归 | 设置中心 / cpd 侧栏 / layouts 共 29 文件 280 通过 |
| 4 | 基于源码事实实施 | 已核 | 菜单 id / 路径形状取自 `hostExternals.ts:289` 与宠物插件 `index.tsx:697` |

## 二、改造范围与代码逻辑

| 文件 | 改动 | 逻辑 |
|---|---|---|
| `SettingsCenter/index.tsx` | 新增 `files` 页定义（`routeId: core.files`、`labelKey: cpd.sidebar.workspace`、`icon: LayoutGrid`、`layout: flush`） | 复用现有路由与 `pages/Files`，不新建页面；文案复用聊天侧栏已存在的 key（i18n 零新增） |
| 同上 | 图标优先级：`menuIcon` 覆盖改为「页面自带 icon 优先」 | 否则 registry 的 `SparkFile2Line` 会盖掉 LayoutGrid；其余 24 个页均未自带 icon，行为不变 |
| 同上 | `SHOW_EXTENSION_SETTINGS_GROUP`（整组开关）→ `EXTENSION_SETTINGS_ALLOWED_PLUGINS`（`Set(["qwenpaw-pet"])`） | 匹配 `legacy:<id>:` 前缀或 `/plugin/<id>[/]` 路径；白名单为空等价原整组隐藏 |
| 同上 | `SettingsPageDefinition` 增 `layout?: "flush"`；`isFlushLayout` 由页面定义派生 | 渲染层不再硬编码页面 key；flush 页同时跳过 `data-core-settings` 样式帧 |
| `SettingsCenter/index.module.less` | 新增 `.content[data-settings-flush] { padding: 0; overflow: auto }` | 工作台铺满内容卡、自身滚动；`auto` 保留异常态兜底；权重 (0,2,0) 高于移动端媒体块，移动端同样生效 |
| `SettingsCenter/index.test.tsx` | 新增 4 例、改写 2 处 | 工作区入口/图标、白名单三分支（legacy / 路径 / 相似 id）、空白名单整组消失 |

## 三、影响分析

| 面向 | 影响 |
|---|---|
| 其它设置页 | 只多一次白名单判断与一个可选字段；菜单顺序、分组、几何、样式帧均未变 |
| 聊天侧栏 | 未改；图标与文案为只读借鉴 |
| 插件 | 非白名单插件的设置入口仍不显示，直链与 App Center 不受影响；宠物插件设置页经 `legacyPath` 跳回原注册路径（与旧扩展行为一致） |
| 移动端 | Select 由 `visibleGroups` 派生，自动包含工作区、自动排除非白名单插件 |
| 路由 | 新增可达路径 `/settings/files`；`core.files` 路由本身未改 |

## 四、测试与门禁

| 命令 | 结果 |
|---|---|
| `npx tsc -b --noEmit` | 通过 |
| `npx eslint src/pages/SettingsCenter` | 0 error / 0 warning |
| `npx prettier --check`（触碰文件） | 通过 |
| `vitest run src/pages/SettingsCenter src/cpd/pages/SettingsCenter src/layouts` | **29 files / 280 passed / 7 skipped** |
| `vitest run src/pages/SettingsCenter/index.test.tsx` | 22 passed / 5 skipped（新增 4 例全绿） |

**未执行运行时验证**（`npm run dev` 冒烟与视觉走查），按分工由用户手测，见第七节。

## 五、独立检视记录

- 检视者：独立 subagent（未参与编写，仅给 diff / 改动文件 / 三份规范 / 客观背景）
- 检视时间：2026-11-27
- 范围：`git diff -- console/src/pages/SettingsCenter`（3 文件）

| # | 严重度 | 位置 | 发现 | 处理 |
|---|---|---|---|---|
| 1 | 一般 | `index.tsx:116` 白名单 | 根路径 `/plugin/<id>`（无尾斜杠）漏匹配；注释「只加 id 就生效」对任意插件不成立 | 已修：补根路径等值判定；注释写明「插件设置路由须挂 `/plugin/<id>/`」的前提约定 |
| 2 | 建议 | `index.module.less` flush | `overflow: hidden` 在高度异常/chunk 兜底时无滚动兜底 | 已修：改 `overflow: auto`（滚动条已被父规则隐藏，视觉不变） |
| 3 | 建议 | 测试图标断言 | `querySelector("svg")` 过松 | 已修：改为 `.lucide-layout-grid` |
| 4 | 建议 | 白名单用例 | 只覆盖 legacy 分支与平铺菜单 | 已修：菜单改为 `plugins-group` + `__children`；新增「路径命中放行」「相似 id 不放行」两例 |
| 5 | 建议 | 测试旧注释 | 注释写「文件此处不再展示」与新增断言矛盾 | 已修 |
| 6 | 建议 | `index.tsx` 文件头 | 改动 ≥20 行未追加变更记录块 | 已修：追加 2026-11-27 条目 |
| 7 | 建议 | flush 判定 | 渲染层硬编码页面 key，改 key 即静默失效 | 已修：改为页面定义 `layout: "flush"` |

复检：修改后 tsc / eslint / prettier 全绿，设置中心 22 通过（含新增两例），未发现新问题。
性能 / 未处理异常 / 资源泄漏 / 阻塞 / 日志：五类除 #1 外无发现；`useMemo` 依赖完整，白名单匹配不在热点路径。

## 六、遗留项

| # | 遗留 | 理由 | 责任人 |
|---|---|---|---|
| 1 | `href` 型（外链）插件设置页无法进白名单 | 无插件 id / 路径可识别；当前无此类设置页 | ZzNo1 |
| 2 | 工作区页头部标题仍是「文件」 | 来自共享的 `pages/Files`，改了会同时影响 `/files` 路由 | ZzNo1 |
| 3 | 非白名单插件入口被丢弃时无诊断日志 | 设置页属渲染热路径，按日志规范不逐条打印；排查靠菜单 registry | ZzNo1 |
| 4 | 旧的两条扩展组用例仍 `skip` | 其示例插件不在白名单，恢复需替换为宠物插件夹具 | ZzNo1 |

## 七、功能验证建议（人工 `npm run dev`）

1. 设置中心 → 智能体配置：确认「技能」之后出现「工作区」，图标为格子图标（与聊天侧栏一致）。
2. 点击「工作区」：URL 变 `/settings/files`，工作区铺满内容卡（无外边距/双滚动条），文件树与预览可正常操作、可滚动；切换深浅主题检查底色。
3. 切到其它设置页再切回：内容区几何恢复（内边距回来），无样式串味。
4. 扩展设置组：确认只有「宠物」，点击进入 `/plugin/qwenpaw-pet/pets`；其它已安装插件的设置入口不出现。
5. 未安装/禁用宠物插件时：确认「扩展设置」整组不显示。
6. 移动端（≤768px）：Select 导航里能看到工作区，选中后可正常使用。
