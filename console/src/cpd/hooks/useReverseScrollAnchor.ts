import { useEffect } from "react";
import type { RefObject } from "react";
import {
  attachReverseScrollAnchor,
  type ReverseScrollAnchorDebugEntry,
} from "../utils/reverseScrollAnchor";

/**
 * 排查开关：内网 devtools 执行
 * localStorage.setItem("qwenpaw-cpd-reverse-scroll-anchor-debug", "1")
 * 后刷新页面，每次补偿会输出触发源消息 id 与位移量（console.debug），
 * 用于实证滚动期间布局变化的来源（cv 高度切换 / 图片加载 / 流式输出）。
 */
const DEBUG_FLAG_STORAGE_KEY = "qwenpaw-cpd-reverse-scroll-anchor-debug";

function createDebugLogger(): (entry: ReverseScrollAnchorDebugEntry) => void {
  let enabled: boolean | null = null;
  return (entry) => {
    if (enabled === null) {
      try {
        enabled = window.localStorage.getItem(DEBUG_FLAG_STORAGE_KEY) === "1";
      } catch {
        enabled = false;
      }
    }
    if (!enabled) return;
    // 排查专用诊断日志，默认关闭，不面向用户
    console.debug(
      "[ReverseScrollAnchor]",
      `anchor=${entry.anchorId}`,
      `delta=${entry.delta.toFixed(1)}px`,
      `applied=${entry.applied.toFixed(1)}px`,
      `scrollTop=${entry.scrollTop.toFixed(1)}`,
      `sources=${entry.sources.join(",") || "unknown"}`,
    );
  };
}

/**
 * 为 column-reverse 消息列表接入自定义滚动锚定（见 utils/reverseScrollAnchor）。
 * 传入承载聊天区域的容器 ref，随组件卸载自动清理。
 */
export function useReverseScrollAnchor(
  rootRef: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    return attachReverseScrollAnchor(root, {
      onDebug: createDebugLogger(),
    });
  }, [rootRef]);
}
