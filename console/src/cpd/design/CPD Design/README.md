---
name: "设计系统"
---

# 设计系统

该设计系统是一套面向 AI workspace 产品的**浅色（Light-mode）设计语言**，用于快速搭建视觉一致的产品界面。视觉行为通过全新的 Light token 解析，旧 token 名称作为兼容别名保留。本目录是这套设计系统的完整交付物：**规约、设计 token、组件样式、组件图鉴、屏幕蓝图与可分发示例**。

## 快速开始

- **想快速看懂这套规约是做什么的**：直接双击打开 `design-system-overview.html`（单文件自包含，无需任何依赖即可在浏览器查看）。
- **要查阅权威规约文本**：读 `SKILL.zh.md`（中文）/ `SKILL.md`（英文）。
- **要取用设计 token / 组件样式**：看 `src/` 下的源文件（见下文）。

## 目录结构

| 目录 / 文件 | 职责 |
|---|---|
| `SKILL.zh.md` / `SKILL.md` | 规约文本（权威说明，中文 / 英文） |
| `README.md` | 本文件 |
| `design-system-overview.html` | 规约可视化概览页（单文件自包含，作为规约导读） |
| `src/` | **设计 token 与组件样式的唯一真源**：`colors_and_type.css`（token）、`components.css`（组件样式）、`css.json`（token 的机器可读版） |
| `meta/` | 集成契约：`library-consumption.json`（如何消费这套库的总纲）、`uikit-plan.json`（UIKit 与屏幕计划） |
| `components/` | 14 个组件的 JSON 规范契约（与 `preview/` 一一对应） |
| `preview/` | 组件活体图鉴：14 个 `component-*.html`，通过 `../src/` 引用真源样式（随整包分发时可用，需保留 `src/`） |
| `ui_kits/` | 10 个**屏幕蓝图**，每个是一个**自包含文件夹**（含 `index.html` + 本地 css 副本 + `quality-report.json`） |
| `examples/` | 演示页，每个是一个**自包含文件夹**（含 html + 本地 css 副本），可单独发给他人查看效果 |
| `assets/icons/` | 671 个图标资源 |
| `_archive_output_*/` | 工作产物归档（截图 / 渲染输出），**非设计系统资产**，可忽略 |

## 设计 token 与组件样式的唯一真源

所有颜色、字号、间距、圆角、状态色都定义在 `src/colors_and_type.css`（CSS 变量）与 `src/css.json`（JSON，供程序 / 构建 / lint 消费），两者必须保持同步。组件样式在 `src/components.css`。

> 约定：所有页面与组件都应**引用这些变量，不写死颜色值**。

## 示例页面如何分发

`ui_kits/` 与 `examples/` 下的每个文件夹都是**自包含**的：文件夹内带有 `colors_and_type.css` 与 `components.css` 的**快照副本**，html 通过 `./colors_and_type.css` 引用同目录样式。

因此：

- **把任意一个示例文件夹（如 `examples/demo-console/`、`ui_kits/dashboard/`）单独发给别人，对方双击其中的 `index.html` 或 `*.html` 即可看到完整效果，无需附带 `src/`。**
- 这些 css 副本是"展示用快照"，**真源仍在 `src/`**。若改了 `src/` 里的 token / 组件，需手动把变更同步进各示例文件夹的副本（或重新复制覆盖）。

## preview 组件图鉴

`preview/` 是给开发者在本地查看组件各种状态 / 变体的图鉴，通过 `../src/` 引用真源。它**不单独分发**——需随整个本目录一起使用（保留 `src/`）。

## 机器可读数据

- `meta/library-consumption.json` 是面向下游消费者的路由契约，用它判断任务需要 token、组件、图标还是 UI Kit 证据。
- `src/css.json` 不是扁平的 `--token: value` 映射，而是按 `color`、`font`、`radius`、`spacing`、`size`、`shadow` 等顶层键分组；部分分组嵌套，radius / spacing / size 为扁平映射。
- `components/{slug}.json` 是组件契约，最有用的字段是 `tokensConsumed`、`domAnatomy`、`assetsConsumed`、`coverageMatrix`、`provenance`。
- `ui_kits/*/quality-report.json` 记录屏幕蓝图的使用证据。在把某个 UI Kit 页面当作强组件复用证据前，先看 `previewClassReuseRate` 与 `componentUsageBasis`。

## Token 速查

| 分组 | 示例 |
|---|---|
| 表面 | `--bg-base-default`、`--bg-base-secondary`、`--bg-overlay-l1..l4` |
| 品牌 | `--bg-brand`、`--bg-brand-hover`、`--bg-brand-popup` |
| 文字 / 图标 | `--text-default`、`--text-secondary`、`--icon-tertiary`、`--icon-size-12..24` |
| 边框 | `--border-neutral-l1..l3`、`--border-contrast`、`--border-brand` |
| 字体 | `--body-base-*`、`--body-lg-*`、`--heading-*`、`--code-editor-*`、`--font-family-metric` |
| 圆角 | `--radius-0`、`--radius-2..32`、`--radius-full`，另有语义别名 |
| 间距 | `--spacer-0`、`--spacer-2..64` |

## 已知限制

- 组件契约是针对当前包的中置信度实现契约。在将其当作最终设计意图前，需对照渲染预览验证。
- UI Kit 页面是可视化展示。若 `previewClassReuseRate` 低或 `componentUsageBasis: "semantic-fallback"`，即便视觉上有用，其组件复用证据也较弱。
- 旧的 preview-shell CSS 已从消费契约中移除。仅预览用的布局辅助类内联在 `preview/component-*.html` 中；稳定原子样式在 `components.css`。
- `components.css` 中的组件段落镜像 preview 标记块。抽取脚本未随包发布，除非抽取路径可用且已验证，否则不要声称可重新生成。

## 编写规则

1. 使用 `src/colors_and_type.css` 中的 token；不要写死原始颜色或新增临时色阶。
2. 优先使用 `src/components.css` 里的 `.ds-*` 原子组件，再考虑页面级局部样式。
3. 浅色模式是这套库的交付主模式，同时提供 `[data-theme="dark"]` 深色主题覆盖。除非迁移范围变化，不要新增其它主题覆盖。
4. 保持现有文件名与目录稳定，避免影响下游消费者。
5. 仅使用 `assets/icons/` 中打包的 SVG 图标资源。
6. 单色图标在 token 着色按钮内使用 `currentColor` CSS mask，使图标颜色跟随按钮变体 token；多色品牌素材仍用 `<img>`。源自 `components.css` 的 mask 规则写相对 `components.css` 的 `--icon-url` 路径，页面级规则写相对该页面的路径。
7. 组件预览与核心 CSS 应能用 `file://` 直接打开；不要添加根级预览辅助 CSS 或新的远程关键资源。

## 备注

- `design-system-overview.html` 是规约的"可视化导读"，其内联了一份 token / 组件核心样式的副本；与 `src/` 同源，但物理上不依赖 `src/`。改 `src/` 不会自动反映进该概览页，需手动重同步。
- 本目录曾用于验证的临时产物（截图、PDF 渲染等）已移出至 `D:/designSys/_archive_output_<时间戳>/`，不属于设计系统资产范围。
