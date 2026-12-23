/**
 * 崩溃标记（design §21.2）。
 *
 * 有标记时本次浏览器会话内不再自动启动，防止崩溃循环反复烧 CPU；
 * 用户手动打开开关可以清除标记并重试一次。sessionStorage 不可用时退化为内存标记。
 */

const STORAGE_KEY = "cpd.ambient.crashed";

let memoryFlag = false;

export function isCrashed(): boolean {
  if (memoryFlag) return true;
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markCrashed(): void {
  memoryFlag = true;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // 隐私模式等：内存标记已经够用，本次会话内同样不会自动重启
  }
}

export function clearCrashed(): void {
  memoryFlag = false;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // 忽略：内存标记已清
  }
}
