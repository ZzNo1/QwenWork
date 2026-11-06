import { Tooltip } from "antd";
import { FolderOpen, FolderRoot, LoaderCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import styles from "./index.module.less";

interface PickerTriggerProps {
  currentLabel: string;
  currentPath: string;
  isBusy: boolean;
  isLocked: boolean;
  isDefault: boolean;
  compact: boolean;
  className?: string;
}

/** composer 触发器：路径/默认态、锁定禁用与完整路径 tooltip。 */
export default function PickerTrigger({
  currentLabel,
  currentPath,
  isBusy,
  isLocked,
  isDefault,
  compact,
  className,
}: PickerTriggerProps) {
  const { t } = useTranslation();

  return (
    <Tooltip
      title={
        <div className={styles.tooltipContent}>
          <div>{currentPath}</div>
          {isLocked && <div>{t("cpd.workingDirectoryPicker.lockedHint")}</div>}
        </div>
      }
    >
      <span className={styles.triggerAnchor}>
        <button
          aria-busy={isBusy}
          aria-label={currentLabel}
          className={`${styles.trigger} ${compact ? styles.compact : ""} ${
            className ?? ""
          }`}
          disabled={isLocked}
          title={compact ? currentLabel : undefined}
          type="button"
        >
          {isBusy ? (
            <LoaderCircle className={styles.spin} size={14} />
          ) : isDefault ? (
            <FolderRoot size={14} />
          ) : (
            <FolderOpen size={14} />
          )}
          {!compact && (
            <span className={styles.triggerName}>{currentLabel}</span>
          )}
        </button>
      </span>
    </Tooltip>
  );
}
