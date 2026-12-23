import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { AmbientIntensity } from "../hooks/useAmbientPreference";
import styles from "../AmbientSnow.module.less";

export interface AmbientToggleProps {
  /** 当前是否真的有雪（崩溃熄火时为 false，即使偏好仍是开） */
  isOn: boolean;
  intensity: AmbientIntensity;
  onToggle(next: boolean): void;
  onIntensity(next: AmbientIntensity): void;
  /**
   * 开关图标图片地址（可选）：不传用内置手绘 SVG 小雪人；要换成图片时传图片 URL
   * （如 `/cpd/ambient/snowman.png` 或 import 的资源），建议 80×80 透明底 PNG。
   * 未开启时自动套灰度 + 半透明（与 SVG 一致）。
   */
  iconSrc?: string | null;
}

/**
 * 全局开关图标图片：留 null 用内置手绘 SVG 小雪人。
 * 替换成图片时把它改成图片地址（或在宿主组件上传 `iconSrc`）。
 */
export const AMBIENT_TOGGLE_ICON_SRC: string | null = null;

/**
 * 吸附在发送框右上角的氛围开关 + 设置菜单。
 *
 * 参考「附件入口」的吸附方式：小圆形图标骑在输入框右上角，点击展开菜单。
 * 菜单只有两件事：开关氛围、调强度（轻 / 标准）。强度变化 live 生效，不重置雪堆。
 */
export default function AmbientToggle({
  isOn,
  intensity,
  onToggle,
  onIntensity,
  iconSrc = AMBIENT_TOGGLE_ICON_SRC,
}: AmbientToggleProps) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  const switchRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  // 触发按钮的动作是「打开设置」，不是切换；状态由菜单里的 switch 播报
  const triggerLabel = t("cpd.ambient.menu.title");
  const stateLabel = t(isOn ? "cpd.ambient.toggleOff" : "cpd.ambient.toggleOn");

  useEffect(() => {
    if (!open) return;
    // 打开后把焦点放到第一个可操作项，键盘用户不用再 Tab 一圈
    switchRef.current?.focus();
    const onPointerDown = (event: PointerEvent): void => {
      if (rootRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={styles.toggle}>
      <button
        type="button"
        className={styles.toggleButton}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={triggerLabel}
        title={stateLabel}
        data-on={isOn}
        onClick={() => setOpen((current) => !current)}
      >
        {iconSrc ? (
          <img
            className={styles.toggleImage}
            src={iconSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
            data-active={isOn}
          />
        ) : (
          <SnowmanIcon active={isOn} />
        )}
      </button>

      {open ? (
        <div
          className={styles.menu}
          role="dialog"
          aria-label={t("cpd.ambient.menu.title")}
          data-ambient-menu="true"
        >
          <div className={styles.menuRow}>
            <span className={styles.menuLabel}>
              {t("cpd.ambient.menu.enabled")}
            </span>
            <button
              ref={switchRef}
              type="button"
              role="switch"
              aria-checked={isOn}
              aria-label={t("cpd.ambient.menu.enabled")}
              className={styles.switch}
              onClick={() => onToggle(!isOn)}
            >
              <span className={styles.switchKnob} aria-hidden="true" />
            </button>
          </div>

          <div className={styles.menuRow}>
            <span className={styles.menuLabel}>
              {t("cpd.ambient.menu.intensity")}
            </span>
            <div
              className={styles.segments}
              role="radiogroup"
              aria-label={t("cpd.ambient.menu.intensity")}
            >
              {(["light", "standard"] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  role="radio"
                  aria-checked={intensity === level}
                  className={styles.segment}
                  data-active={intensity === level}
                  onClick={() => onIntensity(level)}
                >
                  {t(`cpd.ambient.intensity.${level}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** 小雪人：戴红帽、围红围巾；开启时眨眼 / 轻晃，关闭时闭眼静止 */
function SnowmanIcon({ active }: { active: boolean }) {
  return (
    <svg
      className={styles.toggleIcon}
      data-active={active}
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse
        className={styles.snowShadow}
        cx="20"
        cy="35.5"
        rx="10"
        ry="2.2"
      />
      <g className={styles.snowBody}>
        <path
          className={styles.snowArm}
          d="M10 23 L4.5 20.5 M30 23 L35.5 20.5"
        />
        <circle className={styles.snowHead} cx="20" cy="18" r="11.5" />
        <path
          className={styles.snowHat}
          d="M9.5 12.5 Q20 3.5 30.5 12.5 L29.5 14.5 Q20 8 10.5 14.5 Z"
        />
        <path
          className={styles.snowHatDark}
          d="M10.2 13.8 Q20 6.5 29.8 13.8"
          fill="none"
          strokeWidth="1.4"
        />
        <circle className={styles.snowPom} cx="20" cy="4" r="2.6" />
        <path
          className={styles.snowScarf}
          d="M11.5 25.5 Q20 29 28.5 25.5 L28.5 29 Q20 32.2 11.5 29 Z"
        />
        <path
          className={styles.snowScarfDark}
          d="M13 29 Q10 33 12.5 37 L16.5 36 Q14.5 32 16.5 29.5 Z"
        />
        {active ? (
          <>
            <circle className={styles.snowEye} cx="16.2" cy="16.4" r="1.5" />
            <circle className={styles.snowEye} cx="23.8" cy="16.4" r="1.5" />
            <circle className={styles.snowEyeHi} cx="15.7" cy="15.9" r="0.5" />
            <circle className={styles.snowEyeHi} cx="23.3" cy="15.9" r="0.5" />
          </>
        ) : (
          <>
            <path
              className={styles.snowEyeLine}
              d="M14.8 16.4 Q16.2 17.6 17.6 16.4"
            />
            <path
              className={styles.snowEyeLine}
              d="M22.4 16.4 Q23.8 17.6 25.2 16.4"
            />
          </>
        )}
        <circle className={styles.snowCheek} cx="13.6" cy="20.4" r="1.7" />
        <circle className={styles.snowCheek} cx="26.4" cy="20.4" r="1.7" />
        <path className={styles.snowNose} d="M20 18.2 L27 19.8 L20 21.4 Z" />
        <path className={styles.snowSmile} d="M16.5 22.6 Q20 25.2 23.5 22.6" />
      </g>
      {active ? (
        <>
          <path
            className={styles.snowSpark}
            d="M34 8 l0.7 1.8 1.8 0.7 -1.8 0.7 -0.7 1.8 -0.7 -1.8 -1.8 -0.7 1.8 -0.7 z"
          />
          <path
            className={styles.snowSparkB}
            d="M6 14 l0.5 1.3 1.3 0.5 -1.3 0.5 -0.5 1.3 -0.5 -1.3 -1.3 -0.5 1.3 -0.5 z"
          />
        </>
      ) : null}
    </svg>
  );
}
