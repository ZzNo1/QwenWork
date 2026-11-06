import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ProjectDirEntry } from "@/api/modules/chatProjectDirectory";
import {
  projectDirectoryApi,
  type ProjectListItem,
} from "@/api/modules/projectDirectory";
import { useSessionListStore } from "@/stores/sessionListStore";

const EMPTY_DIRECTORIES: ProjectDirEntry[] = [];

interface UseWorkingDirectoriesResult {
  directories: ProjectListItem[];
  filteredDirectories: ProjectListItem[];
  searchQuery: string;
  isLoading: boolean;
  error: string | null;
  setSearchQuery: (query: string) => void;
  refresh: () => Promise<void>;
}

function directoryName(path: string): string {
  const segments = path.split(/[\\/]/).filter(Boolean);
  return segments[segments.length - 1] ?? path;
}

function pathKey(path: string): string {
  return path
    .replace(/[\\/]+$/, "")
    .replace(/\\/g, "/")
    .toLowerCase();
}

/**
 * 拉取 coding_projects 列表，并合并历史会话目录与当前生效目录。
 *
 * 旧版选择器允许绑定 coding_projects 之外的任意路径，这些目录只存在于
 * chat meta / session list 中，必须从历史数据补回，不能只依赖 /list。
 */
export function useWorkingDirectories(
  enabled: boolean,
  currentDirs: ProjectDirEntry[] = EMPTY_DIRECTORIES,
): UseWorkingDirectoriesResult {
  const [projectDirectories, setProjectDirectories] = useState<
    ProjectListItem[]
  >([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const sessions = useSessionListStore((state) => state.sessions);

  const refresh = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const next = await projectDirectoryApi.list();
      if (requestId === requestIdRef.current) setProjectDirectories(next);
    } catch (cause) {
      if (requestId === requestIdRef.current) {
        setProjectDirectories([]);
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false);
    }
  }, []);

  const historyDirectories = useMemo(() => {
    const result: Array<{ path: string; name: string }> = [];
    for (const session of sessions) {
      if (session.projectDirSource !== "session" || !session.projectDir) {
        continue;
      }
      result.push({
        path: session.projectDir,
        name: session.projectDirLabel || directoryName(session.projectDir),
      });
    }
    return result;
  }, [sessions]);

  const directories = useMemo(() => {
    const seen = new Set<string>();
    const fromList: ProjectListItem[] = [];
    const extras = new Map<string, ProjectListItem>();

    for (const directory of projectDirectories) {
      const key = pathKey(directory.path);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      fromList.push({
        path: directory.path,
        name: directory.name,
        is_git: directory.is_git,
        is_active: directory.is_active,
      });
    }

    const addExtra = (path: string, name: string) => {
      const key = pathKey(path);
      if (!key || seen.has(key)) return;
      seen.add(key);
      extras.set(key, { path, name, is_git: false, is_active: false });
    };

    for (const directory of currentDirs) {
      if (directory.is_workspace) continue;
      addExtra(
        directory.path,
        directory.label || directoryName(directory.path),
      );
    }
    for (const directory of historyDirectories) {
      addExtra(directory.path, directory.name);
    }

    // /list 顺序为准；当前目录与历史目录统一按名称+路径排序后追加，
    // 避免选中某个历史目录后它被“提升”到当前目录位置而打乱顺序。
    const sortedExtras = [...extras.values()].sort(
      (left, right) =>
        left.name.localeCompare(right.name) ||
        left.path.localeCompare(right.path),
    );
    return [...fromList, ...sortedExtras];
  }, [currentDirs, historyDirectories, projectDirectories]);

  useEffect(() => {
    if (enabled) {
      void refresh();
    } else {
      // 使关闭面板前发出的请求失效，避免旧响应覆盖新会话的数据。
      requestIdRef.current += 1;
    }
  }, [enabled, refresh]);

  useEffect(
    () => () => {
      requestIdRef.current += 1;
    },
    [],
  );

  const filteredDirectories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return directories;
    return directories.filter(
      (directory) =>
        directory.name.toLowerCase().includes(query) ||
        directory.path.toLowerCase().includes(query),
    );
  }, [directories, searchQuery]);

  return {
    directories,
    filteredDirectories,
    searchQuery,
    isLoading,
    error,
    setSearchQuery,
    refresh,
  };
}
