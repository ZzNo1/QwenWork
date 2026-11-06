import { Input, Tooltip } from "antd";
import {
  Folder,
  FolderOpen,
  FolderPlus,
  FolderRoot,
  LoaderCircle,
  Search,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ProjectListItem } from "@/api/modules/projectDirectory";
import styles from "./index.module.less";

interface PickerPanelProps {
  directories: ProjectListItem[];
  searchQuery: string;
  isLoading: boolean;
  listError: string | null;
  isImporting: boolean;
  onSearchChange: (value: string) => void;
  onRetry: () => void;
  onSelect: (path: string) => void;
  onClear: () => void;
  onNew: () => void;
  onImport: () => void;
}

/** 搜索置顶、列表居中、三操作沉底的目录选择面板。 */
export default function PickerPanel({
  directories,
  searchQuery,
  isLoading,
  listError,
  isImporting,
  onSearchChange,
  onRetry,
  onSelect,
  onClear,
  onNew,
  onImport,
}: PickerPanelProps) {
  const { t } = useTranslation();
  const actionsDisabled = isImporting || isLoading || !!listError;

  return (
    <div className={styles.panel}>
      <div className={styles.searchArea}>
        <Input
          allowClear
          aria-label={t("cpd.workingDirectoryPicker.searchPlaceholder")}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={t("cpd.workingDirectoryPicker.searchPlaceholder")}
          prefix={<Search size={16} />}
          value={searchQuery}
        />
      </div>
      <div className={styles.directoryList}>
        {isLoading && (
          <div className={styles.listStatus}>
            <LoaderCircle className={styles.spin} size={16} />
          </div>
        )}
        {!isLoading && listError && (
          <div className={styles.listStatus} role="alert">
            <span>{t("cpd.workingDirectoryPicker.listLoadFailed")}</span>
            <button type="button" onClick={onRetry}>
              {t("cpd.workingDirectoryPicker.retry")}
            </button>
          </div>
        )}
        {!isLoading && !listError && directories.length === 0 && (
          <div className={styles.listStatus}>
            {t(
              searchQuery.trim()
                ? "cpd.workingDirectoryPicker.emptySearchResults"
                : "cpd.workingDirectoryPicker.emptyDirectories",
            )}
          </div>
        )}
        {!isLoading &&
          !listError &&
          directories.map((directory) => (
            <Tooltip
              key={directory.path}
              mouseEnterDelay={0.35}
              overlayClassName={styles.pathTooltip}
              placement="right"
              title={directory.path}
            >
              <button
                className={styles.directoryItem}
                data-path={directory.path}
                onClick={() => onSelect(directory.path)}
                type="button"
              >
                <Folder className={styles.folderIcon} size={16} />
                <span className={styles.directoryName}>{directory.name}</span>
              </button>
            </Tooltip>
          ))}
      </div>
      <div className={styles.actions}>
        <button
          className={styles.actionItem}
          disabled={actionsDisabled}
          onClick={onNew}
          type="button"
        >
          <FolderPlus size={16} />
          <span>{t("cpd.workingDirectoryPicker.newDirectory")}</span>
        </button>
        <button
          className={styles.actionItem}
          disabled={actionsDisabled}
          onClick={onImport}
          type="button"
        >
          {isImporting ? (
            <LoaderCircle className={styles.spin} size={16} />
          ) : (
            <FolderOpen size={16} />
          )}
          <span>
            {t(
              isImporting
                ? "cpd.workingDirectoryPicker.importing"
                : "cpd.workingDirectoryPicker.openLocalDirectory",
            )}
          </span>
        </button>
        <button
          className={styles.actionItem}
          disabled={isImporting}
          onClick={onClear}
          type="button"
        >
          <FolderRoot size={16} />
          <span>{t("cpd.workingDirectoryPicker.clearDirectory")}</span>
        </button>
      </div>
    </div>
  );
}
