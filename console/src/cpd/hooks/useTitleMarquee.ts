import { useEffect, useRef, useState } from "react";

/** 滚动速度（px/s）：恒定速度，标题越长滚一圈越久 */
const MARQUEE_SPEED = 40;
/** 两份副本之间的视觉间隔（px），与样式 .sbSessionTitleText 的 padding-right 同步 */
const MARQUEE_GAP = 24;
/** 单圈最短时长（ms），避免小幅溢出滚得过急 */
const MIN_DURATION_MS = 4000;

export interface TitleMarqueeState {
  /** 文本是否溢出可用宽度（溢出才启用滚动 + 第二份副本） */
  overflow: boolean;
  /** 滚过一份文本 + 间隔所需时长（ms），供样式 --sb-marquee-duration 消费 */
  durationMs: number;
}

/**
 * 会话标题无缝循环滚动测量 hook（用户裁决 2026-10-27，自研实现，不复用旧
 * SessionItem 的往返 marquee）。
 *
 * 行为：文本超出可用宽度时返回 overflow=true；调用方渲染两份文本副本，
 * 轨道由 CSS 以 `translateX(-50%)` linear infinite 无缝循环；时长按恒定速度
 * 计算（短标题有下限，长标题自然变慢）。
 *
 * 性能约束（用户要求不卡顿）：
 * - 仅在挂载 / 标题宽度变化时测量，ResizeObserver 回调经 rAF 合并为每帧一次；
 * - Range 量宽 + clientWidth 读取各一次，不做逐帧 JS；
 * - 悬浮让位期间行尾槽位展开、标题被压缩（用户反馈 2026-10-30：压缩后只剩
 *   省略号、不滚动）——此时**照常测量压缩后的宽度**，让「静止态刚好放得下、
 *   悬浮后放不下」的标题也能启用滚动展示（原实现跳过悬浮测量，导致该场景
 *   永远不判定溢出）；宽度过渡期间由 rAF 合并，避免逐帧抖动；
 * - 动画为纯 transform（合成层），will-change 仅在动画期由样式挂载。
 */
export function useTitleMarquee(name: string) {
  /** 视口（overflow: hidden 的标题 span） */
  const titleRef = useRef<HTMLSpanElement | null>(null);
  /** 滚动轨道（内含两份文本副本） */
  const trackRef = useRef<HTMLSpanElement | null>(null);
  /** 第一份文本副本（量宽基准，不受轨道位移影响） */
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [state, setState] = useState<TitleMarqueeState>({
    overflow: false,
    durationMs: MIN_DURATION_MS,
  });

  useEffect(() => {
    const title = titleRef.current;
    if (!title) return;

    const measure = () => {
      const textEl = textRef.current;
      if (!textEl) return;
      const available = title.clientWidth;
      // 隐藏 / 折叠 / 尚未布局时可用宽度为 0，跳过（恢复后 ResizeObserver 会补测）
      if (available <= 0) return;
      const range = document.createRange();
      range.selectNodeContents(textEl);
      const textWidth = range.getBoundingClientRect().width;
      const overflow = textWidth > available + 1;
      const durationMs = Math.max(
        MIN_DURATION_MS,
        Math.round(((textWidth + MARQUEE_GAP) / MARQUEE_SPEED) * 1000),
      );
      setState((prev) =>
        prev.overflow === overflow && prev.durationMs === durationMs
          ? prev
          : { overflow, durationMs },
      );
    };

    measure();

    // 宽度过渡（悬浮让位 200ms）期间 ResizeObserver 会高频回调：
    // 用 rAF 合并为每帧最多一次测量，避免逐帧布局读取造成的抖动
    let frame = 0;
    const scheduleMeasure = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(title);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [name]);

  return { titleRef, trackRef, textRef, ...state };
}
