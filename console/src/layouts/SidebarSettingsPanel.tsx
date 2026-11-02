import { Popover, message } from "antd";
import {
  BookOpen,
  Github,
  CirclePlay,
  BrainCircuit,
  Check,
  ChevronRight,
  CircleHelp,
  FileText,
  Info,
  Languages,
  ListCollapse,
  LogOut,
  MessageSquareText,
  Monitor,
  Moon,
  Palette,
  Settings,
  Sun,
  UnfoldHorizontal,
  UserRound,
  Wrench,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

import { applyLanguagePreference } from "../utils/languagePreference";
import { LANGUAGE_LIST } from "../constants/languageList";
import { useTheme, type ThemeMode } from "../contexts/ThemeContext";
import {
  getChatWideModePreference,
  setChatWideModePreference,
} from "../utils/chatLayoutPreference";
import {
  getAssistantMessageDisplayPreference,
  getShowThinkingPreference,
  getToolDisplayPreference,
  setAssistantMessageDisplayPreference,
  setShowThinkingPreference,
  setToolDisplayPreference,
  type AssistantMessageDisplayPreference,
  type ToolDisplayPreference,
} from "../utils/chatDisplayPreference";
import { openExternalLink } from "../utils/openExternalLink";
import {
  GITHUB_URL,
  getFeatureDemosUrl,
  getDocsUrl,
  getFaqUrl,
  getReleaseNotesUrl,
} from "./constants";
import styles from "./sidebarSettingsPanel.module.less";
import LocalAvatarPicker from "./LocalAvatarPicker";
import PointsBalanceCard from "@/cpd/components/PointsBalanceCard";

type ContentWidth = "standard" | "wide";

const QWENPAW_WEBSITE_URL = "https://qwenpaw.agentscope.io/";

type QuickSettingsEntry =
  | "avatarPicker"
  | "featureDemos"
  | "github"
  | "about"
  | "desktopMode";

/**
 * [WorkBuddy|2026-10-30] 快捷设置菜单入口显隐开关（用户裁决）。
 * 原因：用户要求**暂时隐藏**「头像管理 / 功能演示 / GitHub / 关于 QwenPaw」
 *       以及「外观 → 桌面模式」，保留实现以便后续随时恢复。
 * 概述：仅在本组件消费端做条件渲染（按钮 JSX 与事件绑定原样保留，改 true 即恢复）；
 *       导航、设置中心、桌面模式跳转本身与其余入口零改动；
 *       类型用 Record<..., boolean> 而非字面量，避免常量条件告警。
 * 影响面：hide 后「关于 QwenPaw」一行的版本号（v{{version}}）随之不展示；
 *        分隔线随「关于」一起条件渲染，不会出现悬空分隔线。
 */
// 常量与组件同文件导出（测试据此条件执行被隐藏入口的用例）；
// 不影响运行，仅 HMR 颗粒度稍粗，故对 fast-refresh 规则定向豁免。
// eslint-disable-next-line react-refresh/only-export-components
export const QUICK_SETTINGS_VISIBLE: Record<QuickSettingsEntry, boolean> = {
  avatarPicker: false,
  featureDemos: false,
  github: false,
  about: false,
  desktopMode: false,
};

const LANGUAGES = LANGUAGE_LIST.map(({ key, label }) => ({
  value: key,
  label,
}));

interface SidebarSettingsPanelProps {
  version?: string;
  onClose?: () => void;
  onOpenDesktopMode: () => void;
  onOpenSettings: () => void;
  authEnabled?: boolean;
  onOpenAccount?: () => void;
  onLogout?: () => void;
}

interface FlyoutItemProps {
  icon: ReactNode;
  label: ReactNode;
  content: ReactNode;
}

interface FlyoutContextValue {
  setChildOpen: (id: string, open: boolean) => void;
}

// Popover content is portaled, so hovering a child can close its parent before
// the pointer reaches the child. Track open descendants to keep ancestors open.
const FlyoutContext = createContext<FlyoutContextValue | null>(null);

function FlyoutItem({ icon, label, content }: FlyoutItemProps) {
  const parentFlyout = useContext(FlyoutContext);
  const flyoutId = useId();
  const [requestedOpen, setRequestedOpen] = useState(false);
  const [openChildIds, setOpenChildIds] = useState<Set<string>>(
    () => new Set(),
  );
  const open = requestedOpen || openChildIds.size > 0;
  const setChildOpen = useCallback((id: string, childOpen: boolean) => {
    setOpenChildIds((current) => {
      if (current.has(id) === childOpen) return current;
      const next = new Set(current);
      if (childOpen) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  const contextValue = useMemo(() => ({ setChildOpen }), [setChildOpen]);

  useEffect(() => {
    parentFlyout?.setChildOpen(flyoutId, open);
  }, [flyoutId, open, parentFlyout]);

  useEffect(
    () => () => parentFlyout?.setChildOpen(flyoutId, false),
    [flyoutId, parentFlyout],
  );

  return (
    <Popover
      open={open}
      onOpenChange={setRequestedOpen}
      placement="rightTop"
      trigger={["hover", "click"]}
      content={
        <FlyoutContext.Provider value={contextValue}>
          {content}
        </FlyoutContext.Provider>
      }
      overlayClassName={styles.nestedPopover}
      destroyOnHidden
      mouseEnterDelay={0.06}
      mouseLeaveDelay={0.18}
    >
      <button
        type="button"
        className={styles.menuItem}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {icon}
        <span>{label}</span>
        <ChevronRight className={styles.chevron} size={15} />
      </button>
    </Popover>
  );
}

interface Choice<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
}

function ChoicePanel<T extends string>({
  choices,
  value,
  onChange,
}: {
  choices: Choice<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className={styles.choicePanel}>
      {choices.map((choice) => {
        const selected = choice.value === value;
        return (
          <button
            type="button"
            key={choice.value}
            className={`${styles.choiceItem} ${
              selected ? styles.choiceItemSelected : ""
            }`}
            aria-current={selected ? "true" : undefined}
            onClick={() => onChange(choice.value)}
          >
            {choice.icon}
            <span>{choice.label}</span>
            {selected && <Check className={styles.check} size={16} />}
          </button>
        );
      })}
    </div>
  );
}

export default function SidebarSettingsPanel({
  version,
  onClose,
  onOpenDesktopMode,
  onOpenSettings,
  authEnabled = false,
  onOpenAccount,
  onLogout,
}: SidebarSettingsPanelProps) {
  const { t, i18n } = useTranslation();
  const { themeMode, setThemeMode } = useTheme();
  const [wideMode, setWideMode] = useState(getChatWideModePreference);
  const [showThinking, setShowThinking] = useState(getShowThinkingPreference);
  const [toolDisplayMode, setToolDisplayMode] = useState(
    getToolDisplayPreference,
  );
  const [assistantDisplayMode, setAssistantDisplayMode] = useState(
    getAssistantMessageDisplayPreference,
  );
  const rawLanguage = i18n.resolvedLanguage || i18n.language || "en";
  const currentLanguage = LANGUAGES.some(
    (language) => language.value === rawLanguage,
  )
    ? rawLanguage
    : rawLanguage.split("-")[0];

  const finishAction = (action: () => void) => {
    action();
    onClose?.();
  };

  const changeLanguage = (language: string) => {
    finishAction(() => {
      applyLanguagePreference(i18n, language, {
        onPersistError: () =>
          message.error(t("agentConfig.languageSaveFailed")),
      });
    });
  };

  const changeTheme = (theme: ThemeMode) => {
    finishAction(() => setThemeMode(theme));
  };

  const changeContentWidth = (width: ContentWidth) => {
    const enabled = width === "wide";
    finishAction(() => {
      setChatWideModePreference(enabled);
      setWideMode(enabled);
    });
  };

  const toggleThinkingDisplay = () => {
    const show = !showThinking;
    finishAction(() => {
      setShowThinkingPreference(show);
      setShowThinking(show);
    });
  };

  const changeToolDisplay = (mode: ToolDisplayPreference) => {
    finishAction(() => {
      setToolDisplayPreference(mode);
      setToolDisplayMode(mode);
    });
  };

  const changeAssistantDisplay = (mode: AssistantMessageDisplayPreference) => {
    finishAction(() => {
      setAssistantMessageDisplayPreference(mode);
      setAssistantDisplayMode(mode);
    });
  };

  const openLink = (url: string) => {
    finishAction(() => openExternalLink(url));
  };

  const languageChoices = (
    <ChoicePanel
      choices={LANGUAGES}
      value={currentLanguage}
      onChange={changeLanguage}
    />
  );

  const themeChoices = (
    <ChoicePanel<ThemeMode>
      choices={[
        {
          value: "light",
          label: t("theme.light", "Light"),
          icon: <Sun size={15} />,
        },
        {
          value: "dark",
          label: t("theme.dark", "Dark"),
          icon: <Moon size={15} />,
        },
        {
          value: "system",
          label: t("theme.system", "System"),
          icon: <Monitor size={15} />,
        },
      ]}
      value={themeMode}
      onChange={changeTheme}
    />
  );

  const widthChoices = (
    <ChoicePanel<ContentWidth>
      choices={[
        {
          value: "standard",
          label: t("settingsCenter.contentWidthStandard", "Standard"),
        },
        {
          value: "wide",
          label: t("settingsCenter.contentWidthWide", "Wide"),
        },
      ]}
      value={wideMode ? "wide" : "standard"}
      onChange={changeContentWidth}
    />
  );

  const toolDisplayChoices = (
    <ChoicePanel<ToolDisplayPreference>
      choices={[
        {
          value: "current",
          label: t("settingsCenter.toolDisplayCurrent", "Card view"),
        },
        {
          value: "raw-input-output",
          label: t("settingsCenter.toolDisplayRaw", "Raw parameters"),
        },
      ]}
      value={toolDisplayMode}
      onChange={changeToolDisplay}
    />
  );

  const assistantDisplayChoices = (
    <ChoicePanel<AssistantMessageDisplayPreference>
      choices={[
        {
          value: "expanded",
          label: t("settingsCenter.displayExpanded", "Expanded"),
        },
        {
          value: "process-collapsed",
          label: t(
            "settingsCenter.displayProcessCollapsed",
            "Collapse process",
          ),
        },
        {
          value: "result-collapsed",
          label: t("settingsCenter.displayResultCollapsed", "Collapse results"),
        },
      ]}
      value={assistantDisplayMode}
      onChange={changeAssistantDisplay}
    />
  );

  const appearanceContent = (
    <div className={styles.flyoutPanel}>
      <FlyoutItem
        icon={<Languages size={16} />}
        label={t("sidebar.settings.language", "Language")}
        content={languageChoices}
      />
      <FlyoutItem
        icon={<Palette size={16} />}
        label={t("sidebar.settings.theme", "Theme")}
        content={themeChoices}
      />
      {/* [WorkBuddy|2026-10-30] 桌面模式入口暂时隐藏（见 QUICK_SETTINGS_VISIBLE），
          实现与 onOpenDesktopMode 绑定原样保留 */}
      {QUICK_SETTINGS_VISIBLE.desktopMode && (
        <button
          type="button"
          className={styles.menuItem}
          onClick={() => finishAction(onOpenDesktopMode)}
        >
          <Monitor size={16} />
          <span>{t("sidebar.settings.desktopMode", "Desktop mode")}</span>
        </button>
      )}
    </div>
  );

  const messageDisplayContent = (
    <div className={styles.flyoutPanel}>
      <FlyoutItem
        icon={<UnfoldHorizontal size={16} />}
        label={t("settingsCenter.contentWidth", "Message width")}
        content={widthChoices}
      />
      <FlyoutItem
        icon={<ListCollapse size={16} />}
        label={t(
          "settingsCenter.assistantDisplay",
          "Assistant message collapse",
        )}
        content={assistantDisplayChoices}
      />
      <button
        type="button"
        className={styles.menuItem}
        aria-pressed={showThinking}
        onClick={toggleThinkingDisplay}
      >
        <BrainCircuit size={16} />
        <span>{t("settingsCenter.thinkingDisplay", "Show thinking")}</span>
        {showThinking && <Check className={styles.check} size={16} />}
      </button>
      <FlyoutItem
        icon={<Wrench size={16} />}
        label={t("settingsCenter.toolDisplay", "Tool display")}
        content={toolDisplayChoices}
      />
    </div>
  );

  return (
    <div className={styles.panel}>
      {/* 卡片一（用户裁决 2026-10-30）：积分余额 + 刷新（每次展开菜单重新拉取） */}
      <div className={styles.panelCard}>
        <PointsBalanceCard />
      </div>

      {/* 卡片二：全部菜单入口（原内容不变，只换卡壳） */}
      <div className={styles.panelCard}>
        {/* [WorkBuddy|2026-10-30] 头像管理入口暂时隐藏（见 QUICK_SETTINGS_VISIBLE），
            LocalAvatarPicker 组件与头像存储逻辑零改动 */}
        {QUICK_SETTINGS_VISIBLE.avatarPicker && <LocalAvatarPicker />}
        <FlyoutItem
          icon={<Palette size={16} />}
          label={t("sidebar.quickMenu.appearance", "Appearance")}
          content={appearanceContent}
        />
        <FlyoutItem
          icon={<MessageSquareText size={16} />}
          label={t("settingsCenter.chatDisplay", "Message display")}
          content={messageDisplayContent}
        />
        <button
          type="button"
          className={styles.menuItem}
          onClick={() => finishAction(onOpenSettings)}
        >
          <Settings size={16} />
          <span>{t("sidebar.quickMenu.settings", "Settings")}</span>
        </button>

        <div className={styles.divider} />

        <button
          type="button"
          className={styles.menuItem}
          onClick={() => openLink(getDocsUrl(i18n.language))}
        >
          <BookOpen size={16} />
          <span>{t("header.tutorial", "Tutorial")}</span>
        </button>
        <button
          type="button"
          className={styles.menuItem}
          onClick={() => openLink(getReleaseNotesUrl(i18n.language))}
        >
          <FileText size={16} />
          <span>{t("header.changelog", "Changelog")}</span>
        </button>
        <button
          type="button"
          className={styles.menuItem}
          onClick={() => openLink(getFaqUrl(i18n.language))}
        >
          <CircleHelp size={16} />
          <span>{t("header.faq", "FAQ")}</span>
        </button>
        {/* [WorkBuddy|2026-10-30] 功能演示 / GitHub 入口暂时隐藏
          （见 QUICK_SETTINGS_VISIBLE），openLink 跳转实现原样保留 */}
        {QUICK_SETTINGS_VISIBLE.featureDemos && (
          <button
            type="button"
            className={styles.menuItem}
            onClick={() => openLink(getFeatureDemosUrl(i18n.language))}
          >
            <CirclePlay size={16} />
            <span>{t("header.featureDemos")}</span>
          </button>
        )}
        {QUICK_SETTINGS_VISIBLE.github && (
          <button
            type="button"
            className={styles.menuItem}
            onClick={() => openLink(GITHUB_URL)}
          >
            <Github size={16} />
            <span>{t("header.github")}</span>
          </button>
        )}

        {/* [WorkBuddy|2026-10-30] 关于 QwenPaw 暂时隐藏：分隔线随之条件渲染，
          避免隐藏后留下悬空分隔线；版本号展示随该行一起隐藏 */}
        {QUICK_SETTINGS_VISIBLE.about && (
          <>
            <div className={styles.divider} />
            <button
              type="button"
              className={styles.menuItem}
              onClick={() => openLink(QWENPAW_WEBSITE_URL)}
            >
              <Info size={16} />
              <span>{t("sidebar.quickMenu.about", "About QwenPaw")}</span>
              {version && <span className={styles.menuMeta}>v{version}</span>}
            </button>
          </>
        )}

        {authEnabled && (
          <>
            <div className={styles.divider} />
            <button
              type="button"
              className={styles.menuItem}
              onClick={() => onOpenAccount && finishAction(onOpenAccount)}
            >
              <UserRound size={16} />
              <span>{t("account.title", "Account")}</span>
            </button>
            <button
              type="button"
              className={`${styles.menuItem} ${styles.dangerItem}`}
              onClick={() => onLogout && finishAction(onLogout)}
            >
              <LogOut size={16} />
              <span>{t("login.logout", "Logout")}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
