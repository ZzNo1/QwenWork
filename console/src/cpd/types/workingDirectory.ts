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
  /**
   * 窗口控制（2026-11-09 新增，均可选）：TopBar 右上角三键。
   * 壳未实现时渲染层自动降级为占位日志（Web / Tauri 同理）。
   * preload 建议实现为：minimize / maximize↔unmaximize / close。
   */
  minimizeWindow?: () => void;
  /** 最大化 ↔ 还原 切换 */
  toggleMaximizeWindow?: () => void;
  /** 关闭窗口（是否转托盘由壳的 close 策略决定） */
  closeWindow?: () => void;
  /**
   * webview 手动拖拽（2026-11-10，可选）：页面被 `<webview>` 引入时
   * CSS `app-region` 不生效，由壳用 IPC + `win.setPosition` 跟随光标移动窗口。
   * 实现这两个方法即启用渲染层手动拖拽；不实现则沿用原生 CSS 拖拽。
   * @param screenX 鼠标按下时的屏幕坐标（`MouseEvent.screenX`）
   */
  startWindowDrag?: (screenX: number, screenY: number) => void;
  /** 结束手动拖拽（鼠标抬起 / 窗口失焦时调用） */
  endWindowDrag?: () => void;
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
