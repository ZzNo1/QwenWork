import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAmbientStore } from "../AmbientSnow/stores/ambientStore";
import styles from "./index.module.less";

interface ChatInputResizeHandleProps {
  /** 当前高度（px）。0 表示使用 SDK 默认高度（未手动拖拽过）。 */
  height: number;
  minHeight: number;
  maxHeight: number;
  onHeightChange: (height: number) => void;
  atMaxHeight: boolean;
  /** 拖拽过程中实时通知是否到达最大高度（去重，仅在边界变化时触发） */
  onReachMaxChange?: (atMax: boolean) => void;
}

/**
 * 查找 SDK sender 根元素（class 含 "sender" 且含 "qwenpaw" 且包含 textarea 的容器）。
 *
 * 导出供 AmbientSnow 的 surface 采样器复用同一份 DOM 契约：SDK 升级改了类名时
 * 只改这一处，避免两个模块各自漂移。
 */
export function findSenderRoot(): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(
    '[class*="sender"][class*="qwenpaw"]',
  );
  for (const el of candidates) {
    if (el.querySelector("textarea")) return el;
  }
  return null;
}

/** sender 查找轮询上限：≈1s @60fps，覆盖 SDK 异步挂载的常规延迟 */
const SENDER_FIND_MAX_ATTEMPTS = 60;

/**
 * 输入框顶部拖拽手柄。
 *
 * 通过 createPortal 注入 SDK sender DOM 内部（sender 本身已 position: relative）。
 * 悬浮 sender 时显示，拖拽调整输入框高度（挤压上方会话内容）。
 *
 * 性能：拖拽过程中用 requestAnimationFrame + 直接 DOM 操作（CSS 变量），
 * 不触发 React 重渲染，仅 mouseup 时提交最终高度到 React state。
 */
export function ChatInputResizeHandle({
  height,
  minHeight,
  maxHeight,
  onHeightChange,
  atMaxHeight,
  onReachMaxChange,
}: ChatInputResizeHandleProps) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [hovering, setHovering] = useState(false);
  // 氛围积雪开启时只隐藏握把的视觉（条带仍在、仍可拖拽高度）：
  // 积雪与滚雪球的光标都落在顶边上方，握把骑在顶边上会与它们视觉重合
  const ambientOn = useAmbientStore((state) => state.enabled);
  const lastReachedRef = useRef<boolean>(false);
  // 拖拽进行中的全局副作用清理函数（document 监听器 / body 样式 /
  // dragging class）。存入 ref 是为组件 unmount 的兜底清理：若拖拽进行
  // 中路由切换/父组件卸载，document 上的 mousemove/mouseup 监听器会
  // 残留并持有 target 引用，mouseup 也永远等不到 → 必须由 unmount
  // cleanup 兜底执行 teardown。unmount 不提交高度（页面已卸载，提交无
  // 意义且 React 不推荐卸载期 setState 父组件），仅清理副作用。
  const teardownRef = useRef<(() => void) | null>(null);

  // 拖拽进行中 unmount 的兜底清理。空依赖：仅访问 ref（稳定引用），
  // teardown 本身是每次 onMouseDown 重新组装的最新版本。
  useEffect(() => {
    return () => {
      teardownRef.current?.();
    };
  }, []);

  // 挂载后查找 sender 根元素，作为 portal 目标
  useEffect(() => {
    let raf = 0;
    let attempts = 0;
    const tryFind = () => {
      const el = findSenderRoot();
      if (el) {
        setTarget(el);
        return;
      }
      if (attempts++ < SENDER_FIND_MAX_ATTEMPTS) {
        raf = requestAnimationFrame(tryFind);
      }
    };
    tryFind();
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // 在 sender 上监听 mouseenter/mouseleave 控制手柄显隐
  useEffect(() => {
    if (!target) return;
    const onEnter = () => setHovering(true);
    const onLeave = () => setHovering(false);
    target.addEventListener("mouseenter", onEnter);
    target.addEventListener("mouseleave", onLeave);
    return () => {
      target.removeEventListener("mouseenter", onEnter);
      target.removeEventListener("mouseleave", onLeave);
    };
  }, [target]);

  /**
   * 直接操作 DOM：在 sender 根元素上设 CSS 变量 + manual class。
   * 不操作 textarea inline style；textarea 高度由 CSS 控制
   * （min-height 撑开、挤压上方会话内容，不改变 sender 位置/圆角/阴影）。
   */
  const applyHeightToDOM = useCallback(
    (h: number) => {
      if (!target) return;
      target.style.setProperty("--qwenpaw-input-h", `${h}px`);
      target.style.setProperty("--qwenpaw-max-h", `${maxHeight}px`);
      target.classList.add("qwenpaw-manual-height");
    },
    [target, maxHeight],
  );

  const onMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      if (!target) return;
      e.preventDefault();
      const startY = e.clientY;
      const startHeight = height > 0 ? height : minHeight;
      let currentHeight = startHeight;
      let rafId = 0;

      // 拖拽中：禁用过渡，保证跟手不卡顿
      target.classList.add("qwenpaw-dragging");

      const onMouseMove = (ev: MouseEvent) => {
        if (rafId) return; // 已有帧在等待，跳过
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          const delta = startY - ev.clientY;
          currentHeight = Math.min(
            maxHeight,
            Math.max(minHeight, startHeight + delta),
          );
          applyHeightToDOM(currentHeight);
          // 实时通知是否到达最大高度（去重，仅在进入/离开边界时触发）
          const reached = currentHeight >= maxHeight;
          if (reached !== lastReachedRef.current) {
            lastReachedRef.current = reached;
            onReachMaxChange?.(reached);
          }
        });
      };

      // teardown：清理本次拖拽挂的全局副作用。仅在 mouseup 正常路径与
      // 组件 unmount 兜底路径调用。unmount 路径下不调用 onHeightChange
      // （页面已卸载，提交无意义），正常 mouseup 在 teardown 后单独提交。
      const teardown = () => {
        if (rafId) cancelAnimationFrame(rafId);
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        target.classList.remove("qwenpaw-dragging");
        teardownRef.current = null;
      };
      // 注册到 ref 供 unmount cleanup 兜底执行
      teardownRef.current = teardown;

      const onMouseUp = () => {
        teardown();
        // 提交最终高度到 React state
        onHeightChange(currentHeight);
      };

      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
      document.body.style.cursor = "ns-resize";
      document.body.style.userSelect = "none";
    },
    [
      height,
      minHeight,
      maxHeight,
      onHeightChange,
      onReachMaxChange,
      applyHeightToDOM,
    ],
  );

  const onDoubleClick = useCallback(() => {
    lastReachedRef.current = false;
    onReachMaxChange?.(false);
    onHeightChange(0);
  }, [onHeightChange, onReachMaxChange]);

  if (!target) return null;

  return createPortal(
    <div
      className={`${styles.resizeHandle} qwenpaw-resize-handle`}
      data-hovering={hovering ? "true" : "false"}
      data-ambient={ambientOn ? "on" : "off"}
      data-at-max={atMaxHeight ? "true" : "false"}
      onDoubleClick={onDoubleClick}
      onMouseDown={onMouseDown}
      role="separator"
      aria-orientation="horizontal"
      aria-label="拖拽调整输入框高度，双击恢复默认"
      title="拖拽调整高度 · 双击恢复默认"
    />,
    target,
  );
}

export default ChatInputResizeHandle;
