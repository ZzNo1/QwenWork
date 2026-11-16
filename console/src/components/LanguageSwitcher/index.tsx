import { Dropdown } from "@agentscope-ai/design";
import { useTranslation } from "react-i18next";
import { Button, message, type MenuProps } from "antd";
import { Languages } from "lucide-react";
import { LANGUAGE_LIST } from "../../constants/languageList";
import { applyLanguagePreference } from "../../utils/languagePreference";
import styles from "./index.module.less";
export { LANGUAGE_LIST };

const KNOWN_LANG_KEYS = new Set(LANGUAGE_LIST.map((lang) => lang.key));

interface LanguageSwitcherProps {
  persistRemotely?: boolean;
}

export default function LanguageSwitcher({
  persistRemotely = true,
}: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation();

  const currentLanguage = i18n.resolvedLanguage || i18n.language;
  const currentLangKey = KNOWN_LANG_KEYS.has(currentLanguage)
    ? currentLanguage
    : currentLanguage.split("-")[0];

  const changeLanguage = (lang: string) => {
    applyLanguagePreference(i18n, lang, {
      persistRemotely,
      onPersistError: () => message.error(t("agentConfig.languageSaveFailed")),
    });
  };

  const items: MenuProps["items"] = LANGUAGE_LIST.map(({ key, label }) => ({
    key,
    label,
    onClick: () => changeLanguage(key),
  }));

  const iconMap: Record<string, React.ReactElement> = Object.fromEntries(
    LANGUAGE_LIST.map(({ key, icon }) => [key, icon]),
  );

  return (
    <Dropdown
      menu={{ items, selectedKeys: [currentLangKey] }}
      placement="bottomRight"
      overlayClassName={styles.languageDropdown}
    >
      <Button
        aria-label={t("sidebar.settings.language")}
        title={t("sidebar.settings.language")}
        // [ZzNo1|2026-11-15] 原因：语言清单收敛为中/英后，历史选择其它语言的用户
        // 在 iconMap 里取不到图标，按钮会渲染成空白方块
        // 概述：缺图标时退回通用语言图标，避免无内容按钮
        icon={iconMap[currentLangKey] ?? <Languages size="1em" />}
        type="text"
      />
    </Dropdown>
  );
}
