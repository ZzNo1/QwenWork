/**
 * 桌面壳窗口控制桥（2026-11-09 新增，TopBar 最小化 / 最大化 / 关闭对接 Electron 壳）。
 *
 * 复用既有 `QwenPawDesktopBridge` 契约（`cpd/types/workingDirectory.ts`，与原生选目录同一桥）：
 * preload 通过 `contextBridge` 暴露 `window.CMBPalBridge ?? window.qwenpawDesktop`，
 * 新增三个**可选**方法：`minimizeWindow` / `toggleMaximizeWindow` / `closeWindow`。
 *
 * 运行环境三态：
 * - Electron 壳：调用桥方法；
 * - Tauri / 浏览器：无注入对象 → 降级为 console 占位日志（与改造前行为一致）；
 * - 桥方法抛错（例如窗口已销毁）→ 记 warning 后同样走占位日志，不影响 UI。
 *
 * 为什么要这一层：TopBar 是 cpd 组件，不应直接依赖 electron 模块或写死全局变量，
 * 桌面壳实现（preload / IPC 通道名）变化时渲染层零改动。
 */
import type { QwenPawDesktopBridge } from "@/cpd/types/workingDirectory";

type WindowAction = "minimizeWindow" | "toggleMaximizeWindow" | "closeWindow";

function bridge(): QwenPawDesktopBridge | undefined {
  if (typeof window === "undefined") return undefined;
  // 与 pickLocalDirectory 的读取顺序保持一致：CMBPalBridge 优先，其次 qwenpawDesktop
  return window.CMBPalBridge ?? window.qwenpawDesktop;
}

/** 优先调用桌面桥；缺失 / 抛错时降级为占位日志 */
function invoke(action: WindowAction, fallbackLog: string): void {
  const method = bridge()?.[action];
  if (typeof method === "function") {
    try {
      method();
      return;
    } catch (error) {
      console.warn(`[desktop] window.${action} failed`, error);
    }
  }
  console.log(fallbackLog);
}

export function minimizeWindow(): void {
  invoke("minimizeWindow", "[TopBar] window minimize clicked");
}

export function toggleMaximizeWindow(): void {
  invoke("toggleMaximizeWindow", "[TopBar] window toggle-maximize clicked");
}

export function closeWindow(): void {
  invoke("closeWindow", "[TopBar] window close clicked");
}

/**
 * webview 场景的手动拖拽（2026-11-10）。
 *
 * CSS `-webkit-app-region: drag` 只在**宿主窗口主 frame** 生效——页面被
 * `<webview>` 引入时拖不动 BrowserWindow，需由壳侧用 IPC 手动 `setPosition`。
 * 约定桥实现 `startWindowDrag / endWindowDrag` 时才启用（直接 loadURL 的壳
 * 不实现 → 保持原生 CSS 拖拽，零开销）。
 */
export function hasManualWindowDrag(): boolean {
  return typeof bridge()?.startWindowDrag === "function";
}

export function startWindowDrag(screenX: number, screenY: number): void {
  bridge()?.startWindowDrag?.(screenX, screenY);
}

export function endWindowDrag(): void {
  bridge()?.endWindowDrag?.();
}
