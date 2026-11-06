import type { LocalDirectorySelection } from "@/cpd/types/workingDirectory";
import { isDesktopTauriRuntime } from "@/utils/openExternalLink";

/** 从绝对路径或目录选择结果中取最后一级名称。 */
function directoryName(path: string): string {
  const segments = path.split(/[\\/]/).filter(Boolean);
  return segments[segments.length - 1] ?? path;
}

function pathSelection(path: string): LocalDirectorySelection {
  return {
    canceled: false,
    mode: "path",
    path,
    name: directoryName(path),
  };
}

async function pickWithTauri(): Promise<LocalDirectorySelection> {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: true,
    multiple: false,
  });
  const path = Array.isArray(selected) ? selected[0] : selected;
  return path ? pathSelection(path) : { canceled: true };
}

function pickWithBrowser(): Promise<LocalDirectorySelection> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    let settled = false;
    let focusTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      input.removeEventListener("change", handleChange);
      input.removeEventListener("cancel", handleCancel);
      window.removeEventListener("focus", handleFocus);
      if (focusTimer !== null) clearTimeout(focusTimer);
      input.remove();
    };

    const finish = (selection: LocalDirectorySelection) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(selection);
    };

    const handleChange = () => {
      const files = Array.from(input.files ?? []);
      if (files.length === 0) {
        finish({ canceled: true });
        return;
      }
      const firstPath = files[0]?.webkitRelativePath ?? "";
      const name = firstPath.split("/")[0] || files[0]?.name || "";
      finish({
        canceled: false,
        mode: "files",
        name,
        files,
      });
    };

    const handleCancel = () => {
      finish({ canceled: true });
    };

    const handleFocus = () => {
      // 部分浏览器关闭目录对话框时不派发 cancel；回到页面后延迟兜底。
      // [ZzNo1|2026-11-06] 原因：大目录在部分 Chromium/WebKit 上 change 事件晚于 focus 概述：兜底等待由 300ms 放宽到 1500ms，避免误判取消
      focusTimer = setTimeout(() => {
        if (!settled) finish({ canceled: true });
      }, 1500);
    };

    input.type = "file";
    input.hidden = true;
    input.multiple = true;
    input.setAttribute("webkitdirectory", "");
    input.addEventListener("change", handleChange);
    input.addEventListener("cancel", handleCancel);
    document.body.appendChild(input);
    window.addEventListener("focus", handleFocus, { once: true });
    input.click();
  });
}

/** 原生路径桥优先，其次 Tauri 原生目录框，最后浏览器目录选择框。 */
export async function pickLocalDirectory(): Promise<LocalDirectorySelection> {
  const bridge = window.CMBPalBridge ?? window.qwenpawDesktop;
  if (bridge?.selectDirectory) {
    const result = await bridge.selectDirectory();
    if (result.canceled || !result.path?.trim()) return { canceled: true };
    return pathSelection(result.path);
  }
  if (isDesktopTauriRuntime()) return pickWithTauri();
  return pickWithBrowser();
}
