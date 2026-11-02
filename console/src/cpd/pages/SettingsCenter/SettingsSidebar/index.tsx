/**
 * 设置视图侧边栏（refactor2 设计原型 settings.html + SIDEBAR-SPEC 规格）。
 *
 * 结构：返回应用行 → 唯一滚动区（分组标题 h2 + 导航行列表）；右缘拖拽手柄调宽。
 * 菜单数据与切换逻辑由存量 SettingsCenter 计算后经 props 下发（含插件扩展分组），
 * 本组件只承担渲染与视觉层；智能体选择器经 agentSelectorSlot 插槽保留在
 * 「智能体配置」分组内。样式令牌与桥接策略见 index.module.less 头注释。
 */
import { ArrowLeft } from "lucide-react";
import {
  useCallback,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

import {
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
} from "@/cpd/constants/sidebarTokens";
import { useSidebarWidthPreference } from "@/cpd/hooks/useSidebarWidthPreference";

import styles from "./index.module.less";

export interface SettingsSidebarPage {
  key: string;
  label: ReactNode;
  /** 存量侧已渲染为 16px 的图标节点（Lucide 或插件 registry 图标） */
  icon?: ReactNode;
  isActive: boolean;
}

export interface SettingsSidebarGroup {
  key: string;
  label: ReactNode;
  pages: SettingsSidebarPage[];
}

export interface SettingsSidebarProps {
  groups: SettingsSidebarGroup[];
  onBack: () => void;
  onSelect: (pageKey: string) => void;
  /** 仅渲染在 key 为 agent-configuration 的分组标题之后 */
  agentSelectorSlot?: ReactNode;
}

export default function SettingsSidebar({
  groups,
  onBack,
  onSelect,
  agentSelectorSlot,
}: SettingsSidebarProps) {
  const { t } = useTranslation();
  const { width, persistWidth } = useSidebarWidthPreference();
  const rootRef = useRef<HTMLElement | null>(null);
  const resizerRef = useRef<HTMLDivElement | null>(null);

  /** 拖拽调宽：pointer capture + 拖拽中直改 DOM，松手一次性持久化偏好 */
  const handleResizerPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const resizer = resizerRef.current;
      const root = rootRef.current;
      if (!resizer || !root) return;
      resizer.setPointerCapture(event.pointerId);
      root.classList.add(styles.isDragging);
      const startX = event.clientX;
      const startWidth = width;

      const handleMove = (moveEvent: PointerEvent) => {
        const next = Math.min(
          SIDEBAR_WIDTH_MAX,
          Math.max(SIDEBAR_WIDTH_MIN, startWidth + moveEvent.clientX - startX),
        );
        root.style.width = `${next}px`;
      };
      const handleUp = (upEvent: PointerEvent) => {
        resizer.releasePointerCapture(upEvent.pointerId);
        root.classList.remove(styles.isDragging);
        resizer.removeEventListener("pointermove", handleMove);
        resizer.removeEventListener("pointerup", handleUp);
        const finalWidth = Number.parseFloat(root.style.width);
        if (Number.isFinite(finalWidth)) persistWidth(finalWidth);
      };
      resizer.addEventListener("pointermove", handleMove);
      resizer.addEventListener("pointerup", handleUp);
    },
    [persistWidth, width],
  );

  return (
    <aside
      ref={rootRef}
      className={styles.settingsSidebar}
      style={{ width: `${width}px` }}
    >
      <div
        ref={resizerRef}
        role="separator"
        aria-orientation="vertical"
        aria-label={t("cpd.sidebar.resizeLabel", "Resize sidebar width")}
        className={styles.stsResizer}
        onPointerDown={handleResizerPointerDown}
      />

      <button
        type="button"
        className={`${styles.stsRow} ${styles.stsBack}`}
        onClick={onBack}
      >
        <span className={styles.stsIcon} aria-hidden>
          <ArrowLeft size={16} />
        </span>
        <span className={styles.stsLabel}>
          {t("settingsCenter.backToApp", "Back to app")}
        </span>
      </button>

      <nav className={styles.stsScroll} aria-label={t("nav.settings")}>
        {groups.map((group) => (
          <section key={group.key}>
            <h2 className={styles.stsGroupHead}>{group.label}</h2>
            {group.key === "agent-configuration" ? agentSelectorSlot : null}
            <div className={styles.stsNav}>
              {group.pages.map((page) => (
                <button
                  key={page.key}
                  type="button"
                  className={`${styles.stsRow} ${
                    page.isActive ? styles.isActive : ""
                  }`}
                  aria-current={page.isActive ? "page" : undefined}
                  onClick={() => onSelect(page.key)}
                >
                  <span className={styles.stsIcon} aria-hidden>
                    {page.icon}
                  </span>
                  <span className={styles.stsLabel}>{page.label}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </nav>
    </aside>
  );
}
