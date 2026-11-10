import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const stylesSource = readFileSync(
  join(
    process.cwd(),
    "src/cpd/components/WorkingDirectoryPicker/index.module.less",
  ),
  "utf8",
);

describe("WorkingDirectoryPicker 样式契约", () => {
  it("触发器为无边框纯图标+文字，28px 高、14px 图标、12px 字号", () => {
    expect(stylesSource).toContain("border: 0;");
    expect(stylesSource).toContain("background: transparent;");
    expect(stylesSource).toContain("min-height: var(--spacer-28, 28px);");
    expect(stylesSource).toContain(
      "font-size: var(--body-md-font-size, 12px);",
    );
    expect(stylesSource).toContain(
      "width: var(--icon-size-14, 14px) !important;",
    );
    expect(stylesSource).toContain(
      "height: var(--icon-size-14, 14px) !important;",
    );
  });

  it("触发器 hover/active 只用 overlay token，不再有描边状态阶梯", () => {
    expect(stylesSource).toContain(
      "background: var(--bg-overlay-l1, var(--app-fill));",
    );
    expect(stylesSource).toContain(
      "background: var(--bg-overlay-l2, var(--app-fill-strong));",
    );
    expect(stylesSource).not.toContain("border-color: var(--border-neutral-l2");
    expect(stylesSource).not.toContain("border-color: var(--border-neutral-l3");
  });

  it("弹层内边距 4px 且 !important 覆盖 antd 运行时样式", () => {
    expect(stylesSource).toContain(":global(.qwenpaw-popover-inner)");
    expect(stylesSource).toContain(":global(.ant-popover-inner)");
    expect(stylesSource).toContain("padding: var(--spacer-4, 4px) !important;");
  });

  it("搜索区无下边框，输入框为填充无边框风格", () => {
    expect(stylesSource).toContain(":global(.qwenpaw-input-affix-wrapper)");
    expect(stylesSource).toContain("border: 0;");
    expect(stylesSource).not.toMatch(/\.searchArea\s*\{[^}]*border-bottom/s);
  });

  it("列表 4px 0、操作区 4px 0 0，列表项间距 2px", () => {
    expect(stylesSource).toContain("gap: var(--spacer-2, 2px);");
    expect(stylesSource).toContain(
      "padding: var(--spacer-4, 4px) var(--spacer-0, 0);",
    );
    expect(stylesSource).toContain(
      "padding: var(--spacer-4, 4px) var(--spacer-0, 0) var(--spacer-0, 0);",
    );
    expect(stylesSource).toContain("overscroll-behavior: contain;");
    expect(stylesSource).toContain(
      "max-height: calc(var(--spacer-40, 40px) * 6);",
    );
    expect(stylesSource).toContain("overflow-y: auto;");
  });

  it("目录路径用 Tooltip 展示而非原生 title", () => {
    expect(stylesSource).toContain(".pathTooltip");
    expect(stylesSource).toContain("word-break: break-all;");
  });

  it("颜色使用语义 token，无硬编码色值与主题分支", () => {
    expect(stylesSource).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(stylesSource).not.toMatch(/\[data-theme/);
    expect(stylesSource).not.toMatch(/html\.dark-mode/);
  });
});
