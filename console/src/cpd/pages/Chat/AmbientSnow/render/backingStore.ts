/**
 * 画布 backing store 的尺寸与 DPR 监听（design §6 R5）。
 *
 * 单独成文件而不是塞进 canvasRenderer：尺寸换算是纯函数、要被 B5/B8 直接断言，
 * DPR 监听又是 DOM 生命周期，两者都跟「怎么画」无关。
 */
import type { QualityLevel } from "../core/types";

/** backing store 设备像素总量上限（design §12：1080p 永不触发的休眠保险） */
export const MAX_BACKING_STORE_PIXELS = 4_200_000;
/** DPR 上限：轻档 1.5 / 标准档 2 */
const DPR_CAP: Record<QualityLevel, number> = { light: 1.5, standard: 2 };

export interface BackingStoreSize {
  /** 设备像素宽高 */
  width: number;
  height: number;
  /** 实际使用的缩放（已含像素上限的按比例下调） */
  scale: number;
  /** 是否因像素上限被下调过 */
  clamped: boolean;
}

/**
 * 算 backing store 尺寸：CSS 尺寸不变，只调内部分辨率。
 *
 * 像素上限只在超大屏（外接 4K）触发；2K 聊天区约 2.5M 设备像素，不触发。
 */
export function resolveBackingStore(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
  quality: QualityLevel,
): BackingStoreSize {
  const scale = Math.min(devicePixelRatio || 1, DPR_CAP[quality]);
  const pixels = cssWidth * cssHeight * scale * scale;
  if (pixels <= MAX_BACKING_STORE_PIXELS) {
    return {
      // 0 宽高必须兜成 1：给 canvas.width/height 赋 0 会回落成默认 300×150
      width: Math.max(1, Math.round(cssWidth * scale)),
      height: Math.max(1, Math.round(cssHeight * scale)),
      scale,
      clamped: false,
    };
  }
  const ratio = Math.sqrt(MAX_BACKING_STORE_PIXELS / pixels);
  const clampedScale = scale * ratio;
  return {
    width: Math.max(1, Math.round(cssWidth * clampedScale)),
    height: Math.max(1, Math.round(cssHeight * clampedScale)),
    scale: clampedScale,
    clamped: true,
  };
}

/**
 * 监听设备像素比变化。
 *
 * 跨屏拖动 / 系统缩放 / 浏览器缩放时 `window.resize` 不保证触发，
 * 所以必须用 `matchMedia('(resolution: Xdppx)')`（test B6）。DPR 变了就换一条
 * 查询重新监听，否则旧查询再也不会命中。
 */
export function watchDevicePixelRatio(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => {};
  let query: MediaQueryList | null = null;

  const handler = (): void => {
    unbind();
    onChange();
    bind();
  };

  const unbind = (): void => {
    if (query === null) return;
    query.removeEventListener("change", handler);
    query = null;
  };

  const bind = (): void => {
    const dpr = window.devicePixelRatio || 1;
    query = window.matchMedia(`(resolution: ${dpr}dppx)`);
    query.addEventListener("change", handler);
  };

  bind();
  return unbind;
}
