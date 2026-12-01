/**
 * SettingsCenter — 设置中心页面容器（分组菜单 + 内容区切换）。
 *
 * 变更记录：
 * - [ZzNo1|2026-10-27] 设置侧栏重构为 cpd SettingsSidebar（删除内联 aside 与桌面搜索框，+接线 -死类）
 * - [ZzNo1|2026-11-27] 新增「工作区」入口（智能体配置组，layout=flush 铺满内容卡）；
 *   页面自带图标优先于 registry 覆盖；插件扩展组由整组开关改为插件 id 白名单
 * - [ZzNo1|2026-11-30] 白名单插件设置页改为设置内容卡内嵌渲染（routeId 注入、不赋
 *   legacyPath）；组件缺失时保留 legacyPath 兜底跳出（旧行为不变）
 */
import {
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
// [ZzNo1|2026-10-27] 原因：设置侧栏重构 概述：桌面搜索框随内联侧栏移除，Input 不再使用
import { Button, Select, Spin } from "antd";
import {
  Archive,
  Blocks,
  CalendarDays,
  ArrowLeft,
  Bot,
  Bug,
  ChartNoAxesCombined,
  Cpu,
  Download,
  Gauge,
  Globe,
  HeartPulse,
  History,
  LayoutGrid,
  MessagesSquare,
  Mic,
  Plug,
  Radio,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { ChunkErrorBoundary } from "@/components/ChunkErrorBoundary";
import { ChunkRecoverySuspense } from "@/components/ChunkRecoverySuspense";
// [ZzNo1|2026-10-27] 原因：设置侧栏重构 概述：挂载 cpd 新设置侧边栏组件替换内联 aside
import SettingsSidebar from "@/cpd/pages/SettingsCenter/SettingsSidebar";
import { useTheme } from "@/contexts/ThemeContext";
import { useMenuItems, useRoutes } from "@/plugins/registry/hooks";
import { usePlugins } from "@/plugins/PluginContext";
import {
  findMenuItem,
  flattenMenu,
  renderIcon,
  type FlatMenuEntry,
} from "@/layouts/registry/adapter";
import { useAgentStore } from "@/stores/agentStore";
import { supportsPortabilityImport } from "@/utils/agentBackend";
import GeneralSettings from "./GeneralSettings";
import { useModelsMenuEnabled } from "./useSettingsFeatureFlags";
import SettingsAgentSelector from "./SettingsAgentSelector";
import styles from "./index.module.less";
import {
  matchesSettingsSearch,
  searchSettingsItems,
  SETTINGS_SEARCH_TABS,
} from "./settingsSearch";
import { useSettingsSearchTarget } from "./useSettingsSearchTarget";

interface SettingsPageDefinition {
  key: string;
  labelKey?: string;
  label?: ReactNode;
  fallback: string;
  descriptionKey: string;
  descriptionFallback: string;
  routeId?: string;
  Component?: ComponentType;
  Icon?: LucideIcon;
  icon?: ReactNode;
  /** 内容区版式：flush = 自带滚动的全屏页面，去掉设置内容卡内边距并跳过设置页样式帧 */
  layout?: "flush";
  legacyPath?: string;
  href?: string;
}

interface SettingsGroupDefinition {
  key: string;
  labelKey: string;
  fallback: string;
  pages: SettingsPageDefinition[];
}

/**
 * [ZzNo1|2026-11-07] 原因：设置中心需要可逆地隐藏菜单项与页面（用户裁决：语音转写暂不放出）
 * 概述：按「页面 key / 菜单（路由）id」隐藏设置侧边栏条目——核心页匹配 routeId 或 key，
 * 扩展页（插件 settings 菜单）匹配菜单 key 或其 route；命中项不进侧栏、不进搜索，
 * 直达路径 `/settings/<key>` 因 matchedActivePage 为空自动回落 `/settings/general`。
 * ⚠️ 后续要隐藏其它设置项：把对应 key（如 "voice"）或菜单/路由 id（如 "core.voice-transcription"）
 * 加进下面的集合即可，无需改其它逻辑。
 */
const HIDDEN_SETTINGS_IDS = new Set<string>([
  "core.voice-transcription", // 语音转写（2026-11-07 用户裁决：不放出该页面）
]);

const isHiddenSettingsPage = (page: { key: string; routeId?: string }) =>
  HIDDEN_SETTINGS_IDS.has(page.key) ||
  (!!page.routeId && HIDDEN_SETTINGS_IDS.has(page.routeId));

/**
 * [ZzNo1|2026-11-27] 原因：插件扩展设置组此前整组隐藏（原 SHOW_EXTENSION_SETTINGS_GROUP=false），
 * 用户裁决为只放开宠物插件、其余插件设置入口继续屏蔽
 * 概述：改为按插件 id 的白名单——扩展菜单命中 legacy id 前缀 `legacy:<id>:` 或解析路径
 * `/plugin/<id>` 才进侧栏；白名单为空即整组不渲染（等价原来的整组开关）。
 * 前提约定：插件设置路由必须挂在 `/plugin/<id>/` 下，否则加 id 也不会被识别；
 * 新增插件默认不出现，放开时追加 id 即可。
 */
const EXTENSION_SETTINGS_ALLOWED_PLUGINS = new Set<string>(["qwenpaw-pet"]);

const isAllowedExtensionEntry = (entry: FlatMenuEntry): boolean => {
  for (const pluginId of EXTENSION_SETTINGS_ALLOWED_PLUGINS) {
    // 约定：插件设置页要么走 legacy registerRoutes（id 前缀 legacy:<id>:），
    // 要么把路由挂在 /plugin/<id>/ 下；其它形态的插件设置页无法被白名单识别
    if (entry.key.startsWith(`legacy:${pluginId}:`)) return true;
    const pluginRoot = `/plugin/${pluginId}`;
    if (entry.path === pluginRoot) return true;
    if (entry.path.startsWith(`${pluginRoot}/`)) return true;
  }
  return false;
};

const SETTINGS_GROUPS: SettingsGroupDefinition[] = [
  {
    key: "application",
    labelKey: "settingsCenter.groups.application",
    fallback: "Application",
    pages: [
      {
        key: "general",
        labelKey: "settingsCenter.pages.general",
        fallback: "General",
        descriptionKey: "settingsCenter.descriptions.general",
        descriptionFallback: "Language, theme and application behavior",
        Component: GeneralSettings,
        Icon: Wrench,
      },
    ],
  },
  {
    key: "agent-configuration",
    labelKey: "settingsCenter.groups.agentConfiguration",
    fallback: "Agent configuration",
    pages: [
      {
        key: "cron-jobs",
        labelKey: "nav.cronJobs",
        fallback: "Scheduled tasks",
        descriptionKey: "nav.cronJobs",
        descriptionFallback: "Scheduled tasks",
        routeId: "core.cron-jobs",
        Icon: CalendarDays,
      },
      {
        key: "channels",
        labelKey: "nav.channels",
        fallback: "Channels",
        descriptionKey: "settingsCenter.descriptions.channels",
        descriptionFallback: "Connect IM and message channels",
        routeId: "core.channels",
        Icon: Radio,
      },
      {
        key: "heartbeat",
        labelKey: "nav.heartbeat",
        fallback: "Heartbeat",
        descriptionKey: "settingsCenter.descriptions.heartbeat",
        descriptionFallback: "Agent availability and periodic wake-up",
        routeId: "core.heartbeat",
        Icon: HeartPulse,
      },
      {
        key: "agent-skills",
        labelKey: "nav.skills",
        fallback: "Skills",
        descriptionKey: "settingsCenter.descriptions.skills",
        descriptionFallback: "Manage agent skills",
        routeId: "core.skills",
        Icon: Sparkles,
      },
      // [ZzNo1|2026-11-27] 原因：用户裁决设置侧栏补「工作区」入口（此前只在聊天侧栏有）
      // 概述：复用 core.files 路由与页面组件，文案沿用聊天侧栏的「工作区」，
      //   图标显式给 LayoutGrid（与聊天侧栏一致，见下方图标优先级注释），
      //   layout=flush 让全屏工作台铺满内容卡
      {
        key: "files",
        labelKey: "cpd.sidebar.workspace",
        fallback: "Workspace",
        descriptionKey: "nav.files",
        descriptionFallback: "Files",
        routeId: "core.files",
        icon: <LayoutGrid size={16} strokeWidth={1.75} />,
        layout: "flush",
      },
      {
        key: "tools",
        labelKey: "nav.tools",
        fallback: "Tools",
        descriptionKey: "settingsCenter.descriptions.tools",
        descriptionFallback: "Configure available tools",
        routeId: "core.tools",
        Icon: Wrench,
      },
      {
        key: "mcp",
        labelKey: "nav.mcp",
        fallback: "MCP",
        descriptionKey: "settingsCenter.descriptions.mcp",
        descriptionFallback: "Configure MCP services",
        routeId: "core.mcp",
        Icon: Plug,
      },
      {
        key: "acp",
        labelKey: "nav.acp",
        fallback: "ACP",
        descriptionKey: "settingsCenter.descriptions.acp",
        descriptionFallback: "Configure ACP agents",
        routeId: "core.acp",
        Icon: ScanLine,
      },
      {
        key: "import",
        labelKey: "nav.import",
        fallback: "Import",
        descriptionKey: "portabilityImport.description",
        descriptionFallback:
          "Bring conversations and tool settings from other AI applications into QwenPaw.",
        routeId: "core.import",
        Icon: Download,
      },
      {
        key: "agent-config",
        labelKey: "nav.agentConfig",
        fallback: "Configuration",
        descriptionKey: "settingsCenter.descriptions.agentConfig",
        descriptionFallback: "Configure agent runtime behavior",
        routeId: "core.agent-config",
        Icon: SlidersHorizontal,
      },
      // [ZzNo1|2026-11-07] 原因：聊天侧栏改白名单后「Agent 统计 / 检查点」两边均无入口
      // 概述：补入「智能体配置」分组（两者均随所选智能体切换：AgentStats 展示当前智能体、
      //   Checkpoints 监听 selectedAgent 重载）；「文件」已于 2026-11-09 迁回聊天侧栏（工作区）
      {
        key: "agent-stats",
        labelKey: "nav.agentStats",
        fallback: "Agent statistics",
        descriptionKey: "settingsCenter.descriptions.agentStats",
        descriptionFallback:
          "Runtime statistics and trends for the current agent",
        routeId: "core.agent-stats",
        Icon: ChartNoAxesCombined,
      },
      {
        key: "checkpoints",
        labelKey: "checkpoints.nav",
        fallback: "Checkpoints",
        descriptionKey: "settingsCenter.descriptions.checkpoints",
        descriptionFallback: "Checkpoints and rollback for the current agent",
        routeId: "core.checkpoints",
        Icon: History,
      },
    ],
  },
  {
    key: "global",
    labelKey: "settingsCenter.groups.global",
    fallback: "Global settings",
    pages: [
      {
        key: "marketplace",
        labelKey: "nav.marketplace",
        fallback: "Extensions",
        descriptionKey: "nav.marketplace",
        descriptionFallback: "Extensions",
        routeId: "core.marketplace",
        Icon: Blocks,
      },
      {
        key: "agents",
        labelKey: "nav.agents",
        fallback: "Agents",
        descriptionKey: "settingsCenter.descriptions.agents",
        descriptionFallback: "QwenPaw, Codex and Qoder profiles",
        routeId: "core.agents",
        Icon: Bot,
      },
      {
        key: "models",
        labelKey: "nav.models",
        fallback: "Models",
        descriptionKey: "settingsCenter.descriptions.models",
        descriptionFallback: "Providers, credentials and model catalog",
        routeId: "core.models",
        Icon: Cpu,
      },
      {
        key: "skill-pool",
        labelKey: "nav.skillPool",
        fallback: "Skill Pool",
        descriptionKey: "settingsCenter.descriptions.skillPool",
        descriptionFallback: "Reusable skills and extensions",
        routeId: "core.skill-pool",
        Icon: Sparkles,
      },
      {
        key: "environments",
        labelKey: "nav.environments",
        fallback: "Environment variables",
        descriptionKey: "settingsCenter.descriptions.environments",
        descriptionFallback: "Runtime variables and secrets",
        routeId: "core.environments",
        Icon: Globe,
      },
      {
        key: "security",
        labelKey: "nav.security",
        fallback: "Security",
        descriptionKey: "settingsCenter.descriptions.security",
        descriptionFallback: "Execution policies and protection rules",
        routeId: "core.security",
        Icon: ShieldCheck,
      },
      {
        key: "offload-policy",
        labelKey: "nav.offloadPolicy",
        fallback: "Tool offload",
        descriptionKey: "settingsCenter.descriptions.offloadPolicy",
        descriptionFallback: "Background execution policy",
        routeId: "core.offload-policy",
        Icon: Wrench,
      },
      {
        key: "token-usage",
        labelKey: "nav.tokenUsage",
        fallback: "Token usage",
        descriptionKey: "settingsCenter.descriptions.tokenUsage",
        descriptionFallback: "Usage statistics and trends",
        routeId: "core.token-usage",
        Icon: Gauge,
      },
      {
        key: "backups",
        labelKey: "nav.backups",
        fallback: "Backups",
        descriptionKey: "settingsCenter.descriptions.backups",
        descriptionFallback: "Export, restore and migrate data",
        routeId: "core.backups",
        Icon: Archive,
      },
      {
        key: "debug",
        labelKey: "nav.debug",
        fallback: "Debug",
        descriptionKey: "settingsCenter.descriptions.debug",
        descriptionFallback: "Logs and diagnostics",
        routeId: "core.debug",
        Icon: Bug,
      },
      // [ZzNo1|2026-11-07] 原因：聊天侧栏改白名单后「会话」两边均无入口
      // 概述：补入「全局设置」分组（会话页数据源为全局 /chats，不随所选智能体过滤，
      //   带用户/通道筛选，属跨智能体的全局管理视图）
      {
        key: "sessions",
        labelKey: "nav.sessions",
        fallback: "Sessions",
        descriptionKey: "settingsCenter.descriptions.sessions",
        descriptionFallback: "Review and manage all sessions across agents",
        routeId: "core.sessions",
        Icon: MessagesSquare,
      },
      {
        key: "voice",
        labelKey: "nav.voiceTranscription",
        fallback: "Voice",
        descriptionKey: "settingsCenter.descriptions.voice",
        descriptionFallback: "Speech input and transcription",
        routeId: "core.voice-transcription",
        Icon: Mic,
      },
    ],
  },
];

function pageKeyFromPath(pathname: string) {
  const key = pathname.match(/\/settings\/([^/]+)/)?.[1];
  return key || "general";
}

export default function SettingsCenter() {
  const { t } = useTranslation();
  const { isDark } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const routes = useRoutes();
  const { loading: pluginsLoading } = usePlugins();
  // [ZzNo1|2026-11-09] 用户裁决：模型菜单由接口 enabled 控制（失败默认展示）
  const modelsMenuEnabled = useModelsMenuEnabled();
  const rawAgentMenu = useMenuItems("primary.agentScoped");
  const rawSettingsMenu = useMenuItems("primary.settings");
  const canImport = useAgentStore(({ selectedAgent, agents }) =>
    supportsPortabilityImport(
      agents.find((agent) => agent.id === selectedAgent),
    ),
  );
  const [query, setQuery] = useState("");

  const componentByRouteId = useMemo(() => {
    const result = new Map<string, ComponentType>();
    for (const route of routes) result.set(route.id, route.Component);
    return result;
  }, [routes]);

  const availableGroups = useMemo(() => {
    const registeredMenu = [...rawAgentMenu, ...rawSettingsMenu];
    const coreGroups = SETTINGS_GROUPS.map((group) => ({
      ...group,
      pages: group.pages
        .filter((page) => !isHiddenSettingsPage(page))
        // [ZzNo1|2026-11-09] 模型菜单接口开关：enabled=false 时不进侧栏（失败默认展示）
        .filter((page) => page.key !== "models" || modelsMenuEnabled)
        .filter((page) => !page.routeId || componentByRouteId.has(page.routeId))
        .map((page) => {
          const menuIcon = page.routeId
            ? findMenuItem(registeredMenu, page.routeId)?.icon
            : undefined;
          // [ZzNo1|2026-10-27] 原因：设置侧栏重构 概述：插件图标尺寸对齐 SIDEBAR-SPEC 侧栏主图标 16px
          // [ZzNo1|2026-11-27] 原因：工作区页要与聊天侧栏同图标（LayoutGrid），页面自带图标必须优先
          // 概述：仅当页面未显式给 icon 时才用菜单 registry 图标覆盖；其余页均未自带 icon，行为不变
          if (!menuIcon || page.icon) return page;
          return { ...page, icon: renderIcon(menuIcon, 16) };
        }),
    })).filter((group) => group.pages.length > 0);
    const representedRoutes = new Set(
      coreGroups.flatMap((group) =>
        group.pages.flatMap((page) => (page.routeId ? [page.routeId] : [])),
      ),
    );
    const extensionPages = flattenMenu(rawSettingsMenu, routes, 16).flatMap(
      (entry): SettingsPageDefinition[] => {
        const item = findMenuItem(rawSettingsMenu, entry.key);
        // 隐藏项（2026-11-07）：扩展页同样按菜单 key / route 过滤，避免隐蔽回补
        if (HIDDEN_SETTINGS_IDS.has(entry.key)) return [];
        if (item?.route && HIDDEN_SETTINGS_IDS.has(item.route)) return [];
        // [ZzNo1|2026-11-27] 原因：扩展组改为插件白名单，非白名单插件的设置入口一律不进侧栏
        // 概述：条目类型 / 去重 / 路径校验保持在白名单之后，四类判断职责不重叠
        if (!isAllowedExtensionEntry(entry)) return [];
        if (item?.route && representedRoutes.has(item.route)) return [];
        if (!entry.path && !entry.href) return [];
        // [ZzNo1|2026-11-30] 原因：插件设置页点击后 legacyPath 直跳全局路由会脱离设置布局
        //   （MainLayout 按 URL 判定非设置态，ChatSidebar 回归、设置壳摘除），浏览连续性中断
        // 概述：插件路由组件可解析（componentByRouteId 命中）时内嵌设置内容卡渲染——注入
        //   routeId 让 ActiveComponent 自动解析、不赋 legacyPath 使 openPage 走 /settings/<key>
        //   分支；组件缺失时保留 legacyPath 兜底跳出（旧行为不变）
        const embedRouteId =
          item?.route && componentByRouteId.has(item.route)
            ? item.route
            : undefined;
        return [
          {
            key: `extension-${encodeURIComponent(entry.key)}`,
            label: entry.label,
            fallback: typeof entry.label === "string" ? entry.label : entry.key,
            descriptionKey: "settingsCenter.descriptions.extension",
            descriptionFallback: "Extension settings",
            icon: entry.icon,
            routeId: embedRouteId,
            legacyPath: embedRouteId ? undefined : entry.path || undefined,
            href: entry.href,
          },
        ];
      },
    );
    // [ZzNo1|2026-11-27] 原因：扩展组放开粒度由整组开关改为插件白名单
    // 概述：白名单命中项为空时整组不渲染（等价原 SHOW_EXTENSION_SETTINGS_GROUP=false）
    return extensionPages.length > 0
      ? [
          ...coreGroups,
          {
            key: "extensions",
            labelKey: "settingsCenter.groups.extensions",
            fallback: "Extensions",
            pages: extensionPages,
          },
        ]
      : coreGroups;
  }, [
    componentByRouteId,
    modelsMenuEnabled,
    rawAgentMenu,
    rawSettingsMenu,
    routes,
  ]);

  const activeKey = pageKeyFromPath(location.pathname);
  const allPages = availableGroups.flatMap((group) => group.pages);
  const matchedActivePage = allPages.find((page) => page.key === activeKey);
  const activePage = matchedActivePage ?? allPages[0];
  const ActiveComponent = activePage?.Component
    ? activePage.Component
    : activePage?.routeId
    ? componentByRouteId.get(activePage.routeId)
    : undefined;
  // [ZzNo1|2026-11-27] 原因：工作区页是自带滚动的全屏工作台，套设置页统一内边距会被挤压并出现双滚动，
  //   也不应继承设置页对 antd 圆角/卡片的覆盖
  // 概述：由页面定义的 layout 标记判定（不在渲染层硬编码页面 key），其余页几何与样式不变
  const isFlushLayout = activePage?.layout === "flush";

  const pageLabel = (page: SettingsPageDefinition): ReactNode =>
    page.label ?? t(page.labelKey ?? page.key, page.fallback);
  const searchablePageLabel = (page: SettingsPageDefinition): string => {
    const label = pageLabel(page);
    return typeof label === "string" || typeof label === "number"
      ? String(label)
      : page.fallback;
  };

  const contentRef = useRef<HTMLElement>(null);
  const [searchTarget, setSearchTarget] = useState<{
    page: string;
    label: string;
    tab?: string;
  } | null>(null);
  useSettingsSearchTarget(contentRef, searchTarget, activePage?.key);
  const matchingItems = new Map(
    allPages.map((page) => [page.key, searchSettingsItems(page.key, query, t)]),
  );

  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filterNavigation = normalizedQuery !== "" || !canImport;
  const visibleGroups = filterNavigation
    ? availableGroups
        .map((group) => ({
          ...group,
          pages: group.pages.filter(
            (page) =>
              (page.routeId !== "core.import" || canImport) &&
              (!normalizedQuery ||
                matchesSettingsSearch(
                  normalizedQuery,
                  `${searchablePageLabel(page)} ${t(
                    page.descriptionKey,
                    page.descriptionFallback,
                  )} ${page.fallback}`,
                ) ||
                (matchingItems.get(page.key)?.length ?? 0) > 0),
          ),
        }))
        .filter((group) => group.pages.length > 0)
    : availableGroups;

  const returnTo =
    (location.state as { settingsReturnTo?: string } | null)
      ?.settingsReturnTo || "/chat";

  if (pluginsLoading && !matchedActivePage && activeKey !== "general") {
    return (
      <div
        className={`${styles.root} ${isDark ? styles.rootDark : ""}`}
        data-theme={isDark ? "dark" : "light"}
      >
        <div className={styles.loading}>
          <Spin tip={t("common.loading")} />
        </div>
      </div>
    );
  }

  if (!pluginsLoading && !matchedActivePage && activeKey !== "general") {
    return (
      <Navigate
        to="/settings/general"
        replace
        state={{ settingsReturnTo: returnTo }}
      />
    );
  }

  const openPage = (page: SettingsPageDefinition) => {
    if (page.href) {
      window.open(page.href, "_blank", "noopener,noreferrer");
      return;
    }
    if (page.legacyPath) {
      navigate(page.legacyPath);
      return;
    }
    navigate(`/settings/${page.key}`, {
      state: { settingsReturnTo: returnTo },
    });
  };

  return (
    <div
      className={`${styles.root} ${isDark ? styles.rootDark : ""}`}
      data-theme={isDark ? "dark" : "light"}
    >
      <div className={styles.body}>
        <div className={styles.mobileNavigation}>
          <Button
            type="text"
            icon={<ArrowLeft size={18} />}
            aria-label={t("settingsCenter.backToApp", "Back to app")}
            onClick={() => navigate(returnTo)}
          />
          <Select
            aria-label={t("nav.settings")}
            value={activePage?.key}
            showSearch
            filterOption={false}
            onSearch={setQuery}
            onChange={(value) => {
              const [pageKey, itemKey] = value.split("::");
              const page = allPages.find((item) => item.key === pageKey);
              if (page) {
                setSearchTarget(
                  itemKey
                    ? {
                        page: pageKey,
                        label: t(itemKey),
                        tab: SETTINGS_SEARCH_TABS[itemKey]
                          ? t(SETTINGS_SEARCH_TABS[itemKey])
                          : undefined,
                      }
                    : null,
                );
                openPage(page);
              }
              setQuery("");
            }}
            options={visibleGroups.map((group) => ({
              label: t(group.labelKey, group.fallback),
              options: group.pages.flatMap((page) => [
                { value: page.key, label: pageLabel(page) },
                ...(matchingItems.get(page.key) ?? []).map((key) => ({
                  value: `${page.key}::${key}`,
                  label: `${searchablePageLabel(page)} · ${t(key)}`,
                })),
              ]),
            }))}
          />
          {activePage?.routeId &&
            SETTINGS_GROUPS[1].pages.some(
              (page) => page.key === activePage.key,
            ) && <SettingsAgentSelector />}
        </div>
        {/* [ZzNo1|2026-10-27] 原因：设置侧栏重构 概述：内联 aside 替换为 cpd SettingsSidebar，桌面搜索框不迁移 */}
        <SettingsSidebar
          groups={visibleGroups.map((group) => ({
            key: group.key,
            label: t(group.labelKey, group.fallback),
            pages: group.pages.map((page) => {
              const Icon = page.Icon;
              return {
                key: page.key,
                label: pageLabel(page),
                icon:
                  page.icon ??
                  (Icon ? <Icon size={16} strokeWidth={1.75} /> : undefined),
                isActive: activePage?.key === page.key,
              };
            }),
          }))}
          onBack={() => navigate(returnTo)}
          onSelect={(pageKey) => {
            const page = allPages.find((item) => item.key === pageKey);
            if (!page) return;
            setSearchTarget(null);
            openPage(page);
          }}
          agentSelectorSlot={<SettingsAgentSelector />}
        />

        <main
          ref={contentRef}
          className={styles.content}
          data-core-settings={
            !isFlushLayout &&
            activePage?.key !== "models" &&
            !activePage?.key.startsWith("extension-")
          }
          data-settings-flush={isFlushLayout || undefined}
        >
          {ActiveComponent ? (
            <ChunkErrorBoundary resetKey={activePage?.key ?? "settings"}>
              <ChunkRecoverySuspense
                fallback={
                  <div className={styles.loading}>
                    <Spin tip={t("common.loading")} />
                  </div>
                }
              >
                <ActiveComponent />
              </ChunkRecoverySuspense>
            </ChunkErrorBoundary>
          ) : null}
        </main>
      </div>
    </div>
  );
}
