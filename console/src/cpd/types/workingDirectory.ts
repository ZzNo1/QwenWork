/**
 * Electron 壳 preload（contextBridge）按此契约暴露目录选择能力。
 * 壳未接入时 window.CMBPalBridge 不存在，组件自动走浏览器兜底。
 */
export interface QwenPawDesktopBridge {
  /** 系统原生目录选择框；用户取消返回 { canceled: true }。 */
  selectDirectory(options?: { title?: string }): Promise<
    | { canceled: true }
    | {
        canceled: false;
        /** 所选目录的绝对路径。 */
        path: string;
      }
  >;
}

/** Electron 壳 CMBPalBridge 兼容别名。 */
export type CMBPalBridge = QwenPawDesktopBridge;

/** 用户选择的本地文件夹：桥接路径或浏览器目录文件集合。 */
export type LocalDirectorySelection =
  | { canceled: true }
  | {
      canceled: false;
      mode: "path";
      path: string;
      name: string;
    }
  | {
      canceled: false;
      mode: "files";
      name: string;
      files: File[];
    };

/** 已过滤、已去掉顶层文件夹前缀的待打包文件。 */
export interface PreparedFolderImport {
  name: string;
  entries: Array<{ path: string; file: File }>;
}

declare global {
  interface Window {
    CMBPalBridge?: CMBPalBridge;
    /** 旧桥名，保留兼容；新壳优先使用 CMBPalBridge。 */
    qwenpawDesktop?: QwenPawDesktopBridge;
  }
}
