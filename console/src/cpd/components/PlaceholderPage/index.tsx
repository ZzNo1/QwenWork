import type { LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import styles from "./index.module.less";

export interface PlaceholderPageProps {
  icon: LucideIcon;
  /** 菜单标题 i18n key（与 nav.* 复用，保证标题一致） */
  titleKey: string;
  /** i18n 未就绪时的兜底标题 */
  defaultTitle: string;
}

/**
 * 插件页占位（用户裁决 2026-11-03）：
 * 「知识库 / 项目」当前只占位，页面后续以插件形式接入——
 * 插件接管时替换对应路由组件即可，菜单项与路由 id 保持稳定。
 */
export default function PlaceholderPage({
  icon: Icon,
  titleKey,
  defaultTitle,
}: PlaceholderPageProps) {
  const { t } = useTranslation();

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <span className={styles.iconWrap} aria-hidden>
          <Icon size={26} strokeWidth={1.75} />
        </span>
        <h1 className={styles.title}>{t(titleKey, defaultTitle)}</h1>
        <p className={styles.description}>
          {t("cpd.placeholder.description", "功能建设中，敬请期待")}
        </p>
        <p className={styles.hint}>
          {t("cpd.placeholder.pluginHint", "该页面后续将以插件形式接入")}
        </p>
      </div>
    </div>
  );
}
