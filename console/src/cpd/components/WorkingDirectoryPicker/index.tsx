import { Popover } from "antd";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { projectDirectoryApi } from "@/api/modules/projectDirectory";
import { useWorkingDirectories } from "@/cpd/hooks/useWorkingDirectories";
import { buildFolderZip, prepareFolderImport } from "@/cpd/utils/folderImport";
import { pickLocalDirectory } from "@/cpd/utils/localDirectoryPicker";
import type { FilesWorkspaceScope } from "@/features/files-workspace/filesWorkspaceScope";
import { loadSessionProjectDirs } from "@/features/project-directory/loadSessionProjectDirs";
import type { SessionProjectDirsSnapshot } from "@/features/project-directory/loadSessionProjectDirs";
import { setPendingProjectDirectory } from "@/features/project-directory/pendingProjectDirectory";
import { notifyProjectDirectoryChanged } from "@/features/project-directory/projectDirectoryChangeEvent";
import { useAppMessage } from "@/hooks/useAppMessage";
import { useSessionListStore } from "@/stores/sessionListStore";
import NewDirectoryModal from "./NewDirectoryModal";
import PickerPanel from "./PickerPanel";
import PickerTrigger from "./PickerTrigger";
import styles from "./index.module.less";

const PENDING_CHANGED_EVENT = "qwenpaw:pending-project-dir-changed";

type SessionScope = Extract<FilesWorkspaceScope, { kind: "session" }>;

export interface WorkingDirectoryPickerProps {
  scope: SessionScope;
  compact?: boolean;
  className?: string;
}

function directoryName(path: string): string {
  const segments = path.split(/[\\/]/).filter(Boolean);
  return segments[segments.length - 1] ?? path;
}

/** Chat composer 的新会话工作目录选择器；唯一写路径为 pending。 */
export default function WorkingDirectoryPicker({
  scope,
  compact = false,
  className,
}: WorkingDirectoryPickerProps) {
  const { t } = useTranslation();
  const { message } = useAppMessage();
  const [snapshot, setSnapshot] = useState<SessionProjectDirsSnapshot | null>(
    null,
  );
  const [currentError, setCurrentError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [newDirectoryOpen, setNewDirectoryOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const currentRequestIdRef = useRef(0);
  const isLocked = scope.chatId !== undefined;

  const refreshCurrent = useCallback(async () => {
    const requestId = ++currentRequestIdRef.current;
    setSnapshot(null);
    setCurrentError(null);
    try {
      const next = await loadSessionProjectDirs(
        scope.agentId,
        scope.sessionId,
        scope.chatId,
      );
      if (requestId === currentRequestIdRef.current) setSnapshot(next);
    } catch (cause) {
      if (requestId === currentRequestIdRef.current) {
        setCurrentError(cause instanceof Error ? cause.message : String(cause));
      }
    }
  }, [scope.agentId, scope.chatId, scope.sessionId]);

  useEffect(() => {
    void refreshCurrent();
  }, [refreshCurrent]);

  useEffect(() => {
    const handlePendingChanged = () => {
      void refreshCurrent();
    };
    window.addEventListener(PENDING_CHANGED_EVENT, handlePendingChanged);
    return () => {
      window.removeEventListener(PENDING_CHANGED_EVENT, handlePendingChanged);
    };
  }, [refreshCurrent]);

  useEffect(
    () => () => {
      currentRequestIdRef.current += 1;
    },
    [],
  );

  useEffect(() => {
    setOpen(false);
  }, [scope.agentId, scope.chatId, scope.sessionId]);

  const {
    directories,
    filteredDirectories,
    searchQuery,
    isLoading,
    error: listError,
    setSearchQuery,
    refresh: refreshDirectories,
  } = useWorkingDirectories(open && !isLocked, snapshot?.dirs);

  const primary = snapshot?.dirs[0];
  // [ZzNo1|2026-11-06] 原因：首条消息创建 chat 后，后端 chat meta 可能尚未返回目录 概述：用会话列表里已带 projectDir 的乐观条目兜底，避免短暂显示默认工作目录
  const sessionListPrimaryPath = useSessionListStore((state) => {
    const match = state.sessions.find((session) => {
      if (scope.chatId) {
        return session.realId === scope.chatId || session.id === scope.chatId;
      }
      return (
        session.realId === scope.sessionId || session.id === scope.sessionId
      );
    });
    return match?.projectDirSource === "session" && match.projectDir
      ? match.projectDir
      : null;
  });
  const sessionListPrimary = sessionListPrimaryPath
    ? {
        path: sessionListPrimaryPath,
        label: null,
        exists: true,
        nested_with: null,
        is_workspace: false,
      }
    : null;
  const displayPrimary = sessionListPrimary ?? primary;
  const hasSessionBinding =
    !!sessionListPrimary || snapshot?.source === "session";
  const currentLabel =
    hasSessionBinding && displayPrimary
      ? directoryName(displayPrimary.path)
      : t("cpd.workingDirectoryPicker.defaultWorkspace");
  const currentPath =
    displayPrimary?.path ??
    currentError ??
    t("cpd.workingDirectoryPicker.currentLoadFailed");

  const closePanel = useCallback(() => {
    setOpen(false);
    setSearchQuery("");
  }, [setSearchQuery]);

  const broadcastPendingChange = useCallback(() => {
    notifyProjectDirectoryChanged(scope);
    window.dispatchEvent(new Event(PENDING_CHANGED_EVENT));
  }, [scope]);

  const selectDirectory = useCallback(
    (path: string) => {
      if (isLocked) return;
      setPendingProjectDirectory(scope.agentId, scope.sessionId, [
        { path, label: null },
      ]);
      broadcastPendingChange();
      closePanel();
    },
    [
      broadcastPendingChange,
      closePanel,
      isLocked,
      scope.agentId,
      scope.sessionId,
    ],
  );

  const clearDirectory = useCallback(() => {
    if (isLocked) return;
    setPendingProjectDirectory(scope.agentId, scope.sessionId, null);
    broadcastPendingChange();
    closePanel();
  }, [
    broadcastPendingChange,
    closePanel,
    isLocked,
    scope.agentId,
    scope.sessionId,
  ]);

  const hasDuplicateName = useCallback(
    (name: string) =>
      directories.some(
        (directory) => directory.name.toLowerCase() === name.toLowerCase(),
      ),
    [directories],
  );

  const openNewDirectory = useCallback(() => {
    if (isImporting || isLoading || listError) return;
    setOpen(false);
    setSearchQuery("");
    setNewDirectoryOpen(true);
  }, [isImporting, isLoading, listError, setSearchQuery]);

  const handleDirectoryCreated = useCallback(
    (created: { path: string; name: string }) => {
      setNewDirectoryOpen(false);
      selectDirectory(created.path);
      message.success(t("cpd.workingDirectoryPicker.createSuccess"));
    },
    [message, selectDirectory, t],
  );

  const importLocalDirectory = useCallback(async () => {
    if (isLocked || isImporting || isLoading || listError) return;
    setIsImporting(true);
    try {
      const selection = await pickLocalDirectory();
      if (selection.canceled) return;

      if (selection.mode === "path") {
        // 原生路径直接绑定原目录，生成物留在用户选择的文件夹内。
        selectDirectory(selection.path);
        message.success(t("cpd.workingDirectoryPicker.openLocalSuccess"));
        return;
      }

      // [ZzNo1|2026-11-06] 原因：浏览器兜底需打包并上传，大目录期间缺少可见反馈 概述：加全局 loading，完成/失败/提前返回后统一关闭
      const loadingMessage = message.loading(
        t("cpd.workingDirectoryPicker.importing"),
        0,
      );
      try {
        const prepared = prepareFolderImport(selection.files);
        if (!prepared) {
          message.warning(t("cpd.workingDirectoryPicker.emptyFolder"));
          return;
        }
        if (hasDuplicateName(prepared.name)) {
          message.warning(
            t("cpd.workingDirectoryPicker.duplicateDirectoryName"),
          );
          return;
        }

        const zipFile = await buildFolderZip(prepared);
        const imported = await projectDirectoryApi.uploadZip(
          zipFile,
          prepared.name,
          false,
        );
        selectDirectory(imported.path);
        message.success(t("cpd.workingDirectoryPicker.importSuccess"));
      } finally {
        loadingMessage();
      }
    } catch (cause) {
      message.error(
        cause instanceof Error
          ? cause.message
          : t("cpd.workingDirectoryPicker.importFailed"),
      );
    } finally {
      setIsImporting(false);
    }
  }, [
    hasDuplicateName,
    isImporting,
    isLoading,
    isLocked,
    listError,
    message,
    selectDirectory,
    t,
  ]);

  const trigger = (
    <PickerTrigger
      className={className}
      compact={compact}
      currentLabel={currentLabel}
      currentPath={currentPath}
      isBusy={!snapshot && !currentError && !sessionListPrimary}
      isDefault={!hasSessionBinding}
      isLocked={isLocked}
    />
  );

  if (isLocked) return trigger;

  return (
    <>
      <Popover
        content={
          <PickerPanel
            directories={filteredDirectories}
            isImporting={isImporting}
            isLoading={isLoading}
            listError={listError}
            onClear={clearDirectory}
            onImport={() => void importLocalDirectory()}
            onNew={openNewDirectory}
            onRetry={() => void refreshDirectories()}
            onSearchChange={setSearchQuery}
            onSelect={selectDirectory}
            searchQuery={searchQuery}
          />
        }
        onOpenChange={(nextOpen) => {
          if (nextOpen) {
            setOpen(true);
          } else {
            closePanel();
          }
        }}
        open={open}
        overlayClassName={styles.popover}
        placement="topLeft"
        trigger="click"
      >
        <span>{trigger}</span>
      </Popover>
      <NewDirectoryModal
        existingNames={directories.map((directory) => directory.name)}
        onCancel={() => setNewDirectoryOpen(false)}
        onCreated={handleDirectoryCreated}
        open={newDirectoryOpen}
      />
    </>
  );
}
