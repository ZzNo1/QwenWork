# 验收记录：界面栏位收敛（智能体列表 / 设置中心通用页）

- 需求来源：用户 2026-11-15 截图（两张：智能体列表红框列、通用页红框行）+ 三项口头裁决
- 执行人：ZzNo1　日期：2026-11-15
- 环境：Windows / Git Bash，`console/` 前端（React 18 + TS + antd 5 + Vitest）

## 一、需求逐条结论

| # | 需求 | 结论 | 证据 |
|---|---|---|---|
| 1 | 智能体列表红框列（状态点 + 后端名）隐藏 | 已达成（按裁决只隐藏后端名文字，保留状态点） | `AgentGallery.tsx` 删除后端名 span；测试断言 `queryByText("QwenPaw")` 为空 |
| 2 | 通用页隐藏「桌面模式」配置、不提供进入入口 | 已达成 | `GeneralSettings.tsx` 删除整行；`index.test.tsx` 断言 `Desktop Mode` 与 `Open` 均不存在 |
| 3 | 语言选项只提供中文、英文（全局） | 已达成 | `languageList.tsx` 收敛为 en/zh；`LanguageSwitcher` / `SidebarSettingsPanel` / `Header` / `HubShell` 共用同一常量，随之收敛 |
| 4 | 设置搜索不留悬空结果 | 已达成 | `settingsSearch.ts` 移除 `sidebar.settings.desktopMode` |
| 5 | 不影响其它功能 | 已做影响面回归，见第四节 | 40 个相关测试文件全绿 |

## 二、改造范围与代码逻辑

新增代码 0 行，全部为存量展示层收敛；每处均带 `[ZzNo1|2026-11-15]` 中文四要素注释（`vibe-coding-guide` §4）。

| 文件 | 改动 | 逻辑 |
|---|---|---|
| `pages/Settings/Agents/components/AgentGallery.tsx` | 删 1 个 `<span>` | 该 span 只渲染 `agent.backend` 文案；删除后 `.top` 剩状态点、置顶、拖拽三个子元素，行为零变化 |
| `.../AgentGallery.module.less` | 首列 `164px`→`auto`（含 601–1100px 断点）、删 `.top > span:nth-child(2)`、删 `.top` 的 `font-size`/`color` | 文案删除后 164px 会留空白列，改 `auto` 让列宽跟随内容；后两条是随之失效的死样式 |
| `pages/SettingsCenter/GeneralSettings.tsx` | 删「桌面模式」整行 JSX + 删 `getOsRootHref` 导入 | 该行是桌面模式唯一入口，删除即「不提供进入」；导入随之无调用方 |
| `pages/SettingsCenter/settingsSearch.ts` | 删 `sidebar.settings.desktopMode` 关键词 | 行已不在，保留关键词会产生「搜到却跳不到」 |
| `constants/languageList.tsx` | 7 项→2 项，删 3 个未用图标导入与 `LanguageBadge` 导入 | 单点收敛，所有语言入口共用此常量 |
| `components/LanguageSwitcher/index.tsx` | `iconMap[key] ?? <Languages/>` | 历史语言（如 ja）在裁剪后的 iconMap 里查不到，不加兜底会渲染成空白按钮 |

连带测试同步（旧断言编码的是旧行为，必须随需求更新）：`AgentGallery.test.tsx`、`SettingsCenter/index.test.tsx`、`GeneralSettings.language.test.tsx`、`LanguageSwitcher.test.tsx`（含新增兜底用例）、`Header.language.test.tsx`、`SidebarSettingsPanel.test.tsx`。

## 三、影响分析

| 面向 | 影响 | 判断 |
|---|---|---|
| 智能体列表交互 | 置顶、拖拽排序、编辑、复制、启停、详情弹窗全部未改；后端信息仍可在详情弹窗与模型列看到 | 无回归 |
| 桌面模式 | 通用页入口消失；OS 菜单栏里的「桌面模式」本来就是 `disabled` 标签项，非入口；旧侧栏 `QUICK_SETTINGS_VISIBLE.desktopMode` 早已为 false | 无残留入口 |
| 语言 | i18n locale 资源未删，已选 ja/ru/pt-BR/id/vi 的用户界面仍按原语言渲染，偏好不被改写；只是列表里不再提供这些选项 | 可用性无中断 |
| 搜索 | 少一个关键词，其余分页索引未动 | 无回归 |
| 深链 / 路由 | 未改路由表与管理页路由 | 无回归 |

## 四、测试与门禁

| 命令 | 结果 |
|---|---|
| `npx tsc -b --noEmit`（console） | 通过，无输出 |
| `npx eslint`（全部改动文件 + `src/pages/SettingsCenter`、`src/pages/Settings/Agents`、`src/components/LanguageSwitcher`） | 0 error / 0 warning |
| `npx prettier --check`（改动文件） | 全部通过 |
| `vitest run src/pages/SettingsCenter src/layouts src/components/LanguageSwitcher src/pages/Settings/Agents src/pages/Hub src/pages/Login` | **40 files / 354 passed / 7 skipped**，0 失败 |

新增/改写的用例：
1. 列表不出现后端名字面量（`queryByText("QwenPaw")` 为空，第三方后端只剩模型列 1 处）。
2. 通用页 `Desktop Mode` 与 `Open` 均不存在。
3. 语言菜单只有 English / 简体中文，其余 5 种断言为不存在。
4. 历史语言（ja）下顶栏语言按钮仍有图标（兜底分支）。

未跑全量 `vitest run`：全量存在与本次无关的存量失败（locale 内容缺口、WebSearch 配置用例），按「不新增失败用例」标准以影响面回归为准。

## 五、独立检视记录

- 检视者：独立 subagent（未参与编写，只给 diff / 改动文件 / 三份规范，未给作者方案说明）
- 检视时间：2026-11-15
- 检视范围：`git diff -- console/src`，本次 12 个文件（排除他人未提交的 `api/config.ts`）

| # | 严重度 | 位置 | 发现 | 处理 |
|---|---|---|---|---|
| 1 | 一般 | `LanguageSwitcher/index.tsx:51` | 历史语言用户在 iconMap 取不到图标，按钮渲染为空白 | 已修：加 `Languages` 兜底图标 + 新增用例 |
| 2 | 一般 | `GeneralSettings.tsx` 语言 Select | 历史语言会显示原始 code（如 `ja`）而非语言名；不改写偏好、不崩溃 | 未修，见遗留 1 |
| 3 | 一般 | 三处注释块 | 「注释掉保留」违反 `vibe-coding-guide` §4.4「删除代码直接删除」 | 已修：三处改为真实删除，仅留四要素注释 |
| 4 | 建议 | `components/LanguageBadge` | 收敛后无生产引用 | 未修，见遗留 2 |
| 5 | 建议 | `AgentGallery.module.less` `.top` | 字号/颜色样式随文案删除变成死样式 | 已修：两行删除 |
| 6 | 建议 | `AgentGallery.tsx` 模型列 | 第三方后端名仍从模型列回退值露出 | 保留，见遗留 3 |
| 7 | 建议 | `.card` 首列 `auto` | 跨行对齐依赖「各行首列内容等宽」的隐式前提 | 保留 `auto`（当前三行同构，实测对齐）；不引入魔数，见遗留 4 |

性能 / 未处理异常 / 资源泄漏 / 阻塞卡顿 / 日志：五类均无发现。`AgentTile` 的 `useMemo` 依赖未受影响。

结论：无严重项，一般项 1 项已修、1 项登记遗留，可以提交（提交由执行人自行完成，AI 不代提交）。

## 六、遗留项

| # | 遗留 | 理由 | 责任人 | 期限 |
|---|---|---|---|---|
| 1 | 历史语言用户的语言下拉显示 `ja` 等原始 code | 修复要么把隐藏语言加回下拉（与需求相反），要么硬映射到中/英（谎报状态）；需产品先表态 | ZzNo1 | 下个迭代评估 |
| 2 | `components/LanguageBadge` 暂无引用 | 临时屏蔽期保留恢复件，删了恢复成本更高 | ZzNo1 | 恢复多语言时一并评估 |
| 3 | 第三方后端的名字仍出现在模型列回退值 | 该列语义是「模型」，回退到 backend 是存量行为；本次需求只针对红框列，改回退会隐藏外部后端信息 | ZzNo1 | 不做 |
| 4 | 首列 `auto` 依赖各行内容同构 | 当前成立；若将来 `.top` 出现变宽内容需改定值 | ZzNo1 | 观察 |

## 七、功能验证建议（人工）

1. 智能体管理列表：确认每行左侧只剩绿点 + 图钉 + 拖拽，列宽变窄且多行名称左边界对齐；置顶、拖拽排序、编辑/复制/启停、点开详情均正常。
2. 设置中心 → 通用：确认「控制台基础字号」下直接是「自定义主题」，无「桌面模式」；语言下拉只有两项，切中文/英文即时生效并保持。
3. 设置搜索输入「桌面模式」：无结果。
4. 顶栏 / 侧栏外观面板 / Hub 的语言入口：同样只有中/英。
