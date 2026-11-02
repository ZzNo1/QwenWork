import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const stylesSource = readFileSync(
  join(
    process.cwd(),
    "src/cpd/pages/SettingsCenter/SettingsSidebar/index.module.less",
  ),
  "utf8",
);

describe("SettingsSidebar 样式契约（SIDEBAR-SPEC §1/§4/§8）", () => {
  it("行基元与分区标题令牌符合规格速查表", () => {
    expect(stylesSource).toContain("--sts-item-h: 32px;");
    expect(stylesSource).toContain("--sts-pad-x: 10px;");
    expect(stylesSource).toContain("--sts-gap: 8px;");
    expect(stylesSource).toContain("--sts-radius: 8px;");
    expect(stylesSource).toContain("--sts-head-pad: 12px 4px 4px 10px;");
    expect(stylesSource).toContain("--sts-icon: 16px;");
  });

  it("颜色一律桥接 --app-* 语义令牌，无硬编码色值与主题分支", () => {
    // 唯一允许的品牌紫字面：拖拽线（手测反馈#3 与聊天侧栏同款），见 --sts-brand-text
    const hexMatches = stylesSource.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    expect(hexMatches).toEqual(["#4b3fe3"]);
    expect(stylesSource).not.toMatch(/rgba?\(/);
    expect(stylesSource).not.toMatch(/\[data-theme/);
    expect(stylesSource).not.toMatch(/html\.dark-mode\s*[,{&]/);
    expect(stylesSource).toContain("--sts-hover: var(--app-fill);");
    expect(stylesSource).toContain("--sts-active: var(--app-fill-strong);");
    expect(stylesSource).toContain("--sts-bg: var(--app-shell-bg);");
  });

  it("行基元重置 UA 默认按钮边框与按钮面底色（手测反馈#2）", () => {
    const rowStart = stylesSource.indexOf(".stsRow {");
    const rowRule = stylesSource.slice(
      rowStart,
      stylesSource.indexOf("\n}", rowStart) + 2,
    );

    expect(rowStart).toBeGreaterThanOrEqual(0);
    expect(rowRule).toContain("border: 0;");
    expect(rowRule).toContain("background: transparent;");
    expect(rowRule).toContain("cursor: pointer;");
  });

  it("选中态零品牌紫，仅中性 overlay 加字重", () => {
    const activeStart = stylesSource.indexOf(".isActive {");
    const activeRule = stylesSource.slice(
      activeStart,
      stylesSource.indexOf("\n}", activeStart) + 2,
    );

    expect(activeStart).toBeGreaterThanOrEqual(0);
    expect(activeRule).toContain("background: var(--sts-active);");
    expect(activeRule).toContain("font-weight: 500;");
    expect(activeRule).not.toContain("brand");
  });

  it("移动端隐藏侧栏（导航由存量 mobileNavigation 承担）", () => {
    expect(stylesSource).toContain("@media (max-width: 768px) {");
    expect(stylesSource).toContain("display: none;");
  });
});
