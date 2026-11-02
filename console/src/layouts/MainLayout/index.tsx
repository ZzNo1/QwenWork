import { useMemo } from "react";
import { Layout, Spin } from "antd";
import { Routes, Route, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
// [WorkBuddy|2026-10-24] 原因：侧边栏重构（docs/design/sidebar-refactor/PLAN-V2.md P1） 概述：以 cpd 新组件 ChatSidebar 替换旧 Sidebar 挂载，旧组件保留至 P5 验收通过后删除
import ChatSidebar from "@/cpd/components/ChatSidebar";
// [ZzNo1|2026-10-29] 原因：顶部区域重构（docs/design/topbar-refactor/PLAN.md） 概述：挂载全局 TopBar 常驻顶栏，旧 Header 同步下线（源码保留不删）
import TopBar from "@/cpd/components/TopBar";
import AmbientLight from "../AmbientLight";
import ConsolePollService from "../../components/ConsolePollService";
import { AgentStatusPollingController } from "../../components/AgentStatusPollingController";
import { ChunkErrorBoundary } from "../../components/ChunkErrorBoundary";
import { ChunkRecoverySuspense } from "../../components/ChunkRecoverySuspense";
import { useSyncCodingMode } from "../../stores/useSyncCodingMode";
import styles from "../index.module.less";
import { useRoutes } from "../../plugins/registry/hooks";
import { Slot } from "../../plugins/registry/Slot";
import { PageShell } from "../../components/PageShell";
import { pickSelectedKey } from "./routeSelection";
import { RouteDocumentTitle } from "./RouteDocumentTitle";
import { getRouteTitle } from "./routeTitle";

import { HubModeContext } from "../../contexts/HubModeContext";

const { Content } = Layout;

export default function MainLayout({ hubMode = false }: { hubMode?: boolean }) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const currentPath = location.pathname;
  const routes = useRoutes();

  // Backend is the source of truth for Coding Mode state — refill the
  // in-memory store every time the selected agent changes.
  useSyncCodingMode();

  const selectedKey = useMemo(
    () => pickSelectedKey(currentPath, routes),
    [currentPath, routes],
  );
  const settingsCenterActive = selectedKey === "core.settings-center";
  const selectedRoute = routes.find((route) => route.id === selectedKey);
  const pageTitle = getRouteTitle(selectedRoute, i18n.language);

  // PawApp inline routes (`/apps/<id>`) are rendered *inside* the App Center
  // page (with its "← App Center" bar), never as standalone full-page routes.
  // They stay in the registry so the App Center can look up their component;
  // we just skip them here. The App Center's own `/apps/:appId` route (with a
  // colon) is kept, so a deep-link / refresh lands on the App Center wrapper.
  const renderableRoutes = useMemo(
    () => routes.filter((r) => !/^\/apps\/(?!:)/.test(r.path)),
    [routes],
  );

  return (
    <HubModeContext.Provider value={hubMode}>
      <Layout className={styles.mainLayout}>
        <RouteDocumentTitle title={pageTitle} />
        <AmbientLight />
        {/* [ZzNo1|2026-10-29] 原因：顶部区域重构（PLAN §4.1 方案A） 概述：TopBar 横跨全宽常驻最顶，内容行下沉至 mainBody */}
        {/* [ZzNo1|2026-10-30] 原因：设置页侧栏菜单显示时顶栏入口无对应目标 概述：向 TopBar 传入 actionsDisabled 禁用收起/搜索按钮 */}
        <TopBar actionsDisabled={settingsCenterActive} />
        <div className={styles.mainBody}>
          {/* [WorkBuddy|2026-10-24] 原因：侧边栏重构 P1 接线 概述：挂载点替换为新 ChatSidebar，props 契约不变 */}
          {!settingsCenterActive && (
            <ChatSidebar selectedKey={selectedKey} hubMode={hubMode} />
          )}
          {/* [ZzNo1|2026-10-28] 原因：设置侧栏 v1.2 手测反馈#1 概述：设置视图表面卡去边框线与外边距，圆角改由设置页内容卡承担 */}
          <Layout
            className={`${styles.mainContentLayout} ${
              settingsCenterActive ? styles.settingsContentShell : ""
            }`}
          >
            {/* [ZzNo1|2026-10-29] 原因：顶部区域重构（PLAN §2 决策1） 概述：旧 Header 整体下线（Header.tsx 源码保留不删），顶部区域职责由全局 TopBar 承接 */}
            <Content

              className="page-container"
            >
              <ConsolePollService />
              <AgentStatusPollingController />
              <Slot name="content.statusBar" kind="fill" />
              <div className="page-content">
                <ChunkErrorBoundary
                  resetKey={currentPath}
                  canRestartRuntime={hubMode}
                >
                  <ChunkRecoverySuspense
                    fallback={
                      <Spin
                        tip={t("common.loading")}
                        style={{ display: "block", margin: "20vh auto" }}
                      />
                    }
                  >
                    <Routes>
                      {renderableRoutes.map((r) => (
                        <Route
                          key={r.id}
                          path={r.path}

                          element={
                            <PageShell
                              title={getRouteTitle(r, i18n.language)}
                              mode="compat"
                            >
                              <r.Component />
                            </PageShell>
                          }
                        />
                      ))}
                    </Routes>
                  </ChunkRecoverySuspense>
                </ChunkErrorBoundary>
              </div>
            </Content>
          </Layout>
        </div>
        <Slot name="overlay.global" kind="fill" />
      </Layout>
    </HubModeContext.Provider>
  );
}
