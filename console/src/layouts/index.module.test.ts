import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const stylesSource = readFileSync(
  join(process.cwd(), "src/layouts/index.module.less"),
  "utf8",
);
const sidebarSource = readFileSync(
  join(process.cwd(), "src/layouts/Sidebar.tsx"),
  "utf8",
);
const headerSource = readFileSync(
  join(process.cwd(), "src/layouts/Header.tsx"),
  "utf8",
);
const appBrandSource = readFileSync(
  join(process.cwd(), "src/layouts/AppBrand.tsx"),
  "utf8",
);
const mainLayoutSource = readFileSync(
  join(process.cwd(), "src/layouts/MainLayout/index.tsx"),
  "utf8",
);
const sessionListStylesSource = readFileSync(
  join(process.cwd(), "src/layouts/sidebarSessionList.module.less"),
  "utf8",
);

describe("Sidebar overflow layout", () => {
  it("owns the application brand while preserving plugin header slots", () => {
    expect(sidebarSource).toContain("<AppBrand");
    expect(sidebarSource).toContain("className={styles.brandCollapseToggle}");
    expect(stylesSource).toMatch(
      /\.appBrand\s*\{[\s\S]*?&\[hidden\]\s*\{\s*display:\s*none;/,
    );
    expect(appBrandSource).toContain(
      '<Slot name="header.logo" kind="replace">',
    );
    expect(headerSource).toContain('<Slot name="header.left" kind="fill" />');
    expect(headerSource).toContain('<Slot name="header.right" kind="fill" />');
    expect(headerSource).toContain("showBrand && <AppBrand />");
    // [ZzNo1|2026-10-29] 原因：顶部区域重构（docs/design/topbar-refactor/PLAN.md §2 决策1） 概述：MainLayout 的 Header 挂载断言改为 TopBar 挂载断言（Header.tsx 源码与 slot 契约断言保留不变）
    // [WorkBuddy|2026-10-30] 原因：TopBar 新增 actionsDisabled 入参（设置页禁用顶栏入口），字面量 `<TopBar />` 断言失效
    // 概述：改为 `<TopBar` 前缀匹配，断言目标不变（TopBar 仍挂载于 MainLayout）
    expect(mainLayoutSource).toContain("<TopBar");
  });

  it("places the sidebar beside the content column under the topbar", () => {
    // [WorkBuddy|2026-10-24] 原因：侧边栏重构 P1 挂载点切换 概述：断言目标由旧 <Sidebar 更新为 cpd 新组件 <ChatSidebar（PLAN-V2 D1 分支内直接替换）
    // [ZzNo1|2026-10-29] 原因：顶部区域重构（docs/design/topbar-refactor/PLAN.md §4.1 方案A） 概述：断言改为 TopBar → mainBody → ChatSidebar → mainContentLayout 纵向分层契约，旧 Header 位置断言作废（mainContentLayout 已为模板字符串写法，indexOf 目标同步去掉 className 前缀）
    // [WorkBuddy|2026-10-30] 原因：同上一用例，TopBar 带 actionsDisabled 入参 概述：位置断言改用 `<TopBar` 前缀
    const topBarIndex = mainLayoutSource.indexOf("<TopBar");
    const mainBodyIndex = mainLayoutSource.indexOf(
      "className={styles.mainBody}",
    );
    const sidebarIndex = mainLayoutSource.indexOf("<ChatSidebar");
    const contentLayoutIndex = mainLayoutSource.indexOf(
      "styles.mainContentLayout",
    );

    expect(topBarIndex).toBeGreaterThanOrEqual(0);
    expect(mainBodyIndex).toBeGreaterThan(topBarIndex);
    expect(sidebarIndex).toBeGreaterThan(mainBodyIndex);
    expect(contentLayoutIndex).toBeGreaterThan(sidebarIndex);
    expect(stylesSource).toContain(".mainContentLayout {");
    expect(stylesSource).toContain(".mainBody {");
    expect(stylesSource).toContain("height: 100vh !important;");
  });

  it("bounds non-chat shortcuts to roughly five rows", () => {
    const ruleStart = stylesSource.indexOf(".navigationScroll {");
    const rule = stylesSource.slice(
      ruleStart,
      stylesSource.indexOf("\n}", ruleStart) + 2,
    );

    expect(ruleStart).toBeGreaterThanOrEqual(0);
    expect(rule).toContain("max-height: min(198px, 30vh);");
    expect(rule).toContain("overflow-y: auto;");
    expect(rule).toContain("overscroll-behavior: contain;");
    expect(rule).toContain("> .navigationItem {");
    expect(rule).toContain("flex: 0 0 36px;");
  });

  it("keeps a visible thin scrollbar as an overflow affordance", () => {
    const ruleStart = stylesSource.indexOf(".navigationScroll {");
    const rule = stylesSource.slice(
      ruleStart,
      stylesSource.indexOf(".inboxItem {", ruleStart),
    );

    expect(rule).toContain("scrollbar-width: thin;");
    expect(rule).toContain("&::-webkit-scrollbar");
    expect(rule).toContain("width: 4px;");
    expect(rule).not.toContain("display: none;");
  });

  it("does not retain the old disclosure control", () => {
    expect(sidebarSource).not.toContain("sidebar.expandShortcuts");
    expect(sidebarSource).not.toContain("sidebar.collapseShortcuts");
  });

  it("uses the configured accent tokens for the new-task button", () => {
    const taskStart = stylesSource.indexOf(".newTask {");
    const taskRule = stylesSource.slice(
      taskStart,
      stylesSource.indexOf(".navigationItems {", taskStart),
    );

    expect(taskRule).toContain("background: var(--app-accent-soft);");
    expect(taskRule).toContain("color: var(--app-accent-text);");
    expect(taskRule).toContain("background: var(--app-accent-soft-hover);");
    expect(taskRule).not.toContain("#ff7f16");
  });

  it("separates conversation history from the shortcut panel", () => {
    const historyAreaStart = stylesSource.indexOf(".sessionArea {");
    const historyAreaRule = stylesSource.slice(
      historyAreaStart,
      stylesSource.indexOf("\n}", historyAreaStart) + 2,
    );

    expect(historyAreaStart).toBeGreaterThanOrEqual(0);
    expect(historyAreaRule).toContain("margin-top: 10px;");
    expect(sidebarSource).toContain("className={styles.sessionArea}");
  });

  it("removes the prefixed popover shell around quick settings", () => {
    const popoverStart = stylesSource.indexOf(".quickSettingsPopover {");
    const popoverRule = stylesSource.slice(
      popoverStart,
      stylesSource.indexOf(".collapsedHistoryPopover", popoverStart),
    );

    expect(popoverRule).toContain(":global(.qwenpaw-popover-inner)");
    expect(popoverRule).toContain("padding: 0 !important;");
    expect(popoverRule).toContain("background: transparent !important;");
    expect(popoverRule).toContain("box-shadow: none;");
  });

  it("pins new task and history outside the shortcut scroller", () => {
    const pinnedStart = sidebarSource.indexOf(
      "className={styles.collapsedNavPinned}",
    );
    const scrollStart = sidebarSource.indexOf(
      "className={styles.collapsedNavScroll}",
    );
    const pinnedRegion = sidebarSource.slice(pinnedStart, scrollStart);

    expect(pinnedStart).toBeGreaterThanOrEqual(0);
    expect(pinnedRegion).toContain('chat.newTask", "New task');
    expect(pinnedRegion).toContain("onClick={handleNewChat}");
    expect(pinnedRegion).toContain("<SparkNewChatLine size={18} />");
    expect(pinnedRegion).toContain("chat.chatHistoryTooltip");
    expect(pinnedRegion).toContain("open={historyPopoverOpen}");
    expect(pinnedRegion).toContain("<SidebarSessionList");
    expect(pinnedRegion).toContain("<History size={18} />");
    expect(pinnedRegion).toContain("open={agentPopoverOpen}");
    expect(pinnedRegion).toContain("<SparkAgentLine size={18} />");
  });

  it("removes the standalone chat navigation entry", () => {
    expect(sidebarSource).not.toContain('t("nav.chat")');
  });

  it("keeps history actions visible in dark mode", () => {
    const darkStart = sessionListStylesSource.indexOf(":global(.dark-mode)");
    const darkRule = sessionListStylesSource.slice(
      darkStart,
      sessionListStylesSource.indexOf(
        "/* ── Collapsible history header",
        darkStart,
      ),
    );

    expect(darkRule).toContain(".historyAction");
    expect(darkRule).toContain("color: rgba(255, 255, 255, 0.68);");
    expect(darkRule).toContain("background: rgba(255, 255, 255, 0.08);");
  });
});
