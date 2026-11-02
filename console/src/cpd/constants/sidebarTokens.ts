/**
 * 侧边栏尺寸常量（JS 侧兜底真源）。
 *
 * 常规路径下运行时通过 getComputedStyle 读取
 * cpd/components/ChatSidebar/index.module.less 中定义的 --sb-* CSS 令牌
 * （单一真源）；本文件仅在 CSS 令牌不可读（测试环境未加载样式、极端
 * 加载时序）时提供防御性兜底。两处取值必须保持同步。
 * 取值依据：docs/design/refactor2/SIDEBAR-SPEC.md §1 速查表。
 */

/** 默认展开宽度（px） */
export const SIDEBAR_WIDTH = 250;

/** 最小可拖拽宽度（px） */
export const SIDEBAR_WIDTH_MIN = 230;

/** 最大可拖拽宽度（px） */
export const SIDEBAR_WIDTH_MAX = 300;

/** 折叠 rail 宽度（px），P2 折叠态启用；2026-10-27 用户裁决收紧至 48 */
export const SIDEBAR_WIDTH_COLLAPSED = 48;

/** 智能体下拉浮层宽度（px）：fixed 定位可超出侧栏右缘，避免条目信息过于紧凑 */
export const SIDEBAR_AGENT_POP_WIDTH = 300;
