import { useEffect, useRef, useState, type RefObject } from "react";

import { findSenderRoot } from "../../ChatInputResizeHandle";
import type { Surface } from "../core/types";
import { winterPack } from "../packs/winter";

/** 低频兜底：2Hz（design §7.2） */
const FALLBACK_INTERVAL_MS = 500;
/** 容器尺寸小于它就不产出 surface（宿主会因此不启动引擎） */
const MIN_CONTAINER_SIZE = 1;

export interface SurfaceSample {
  /** 复用同一个数组与对象，read() 零分配 */
  surfaces: Surface[];
  /** 宿主容器（画布）尺寸，CSS px */
  width: number;
  height: number;
  /**
   * 容器左上角的 client 坐标。指针事件把 clientX/Y 换算成画布局部坐标时用它，
   * 事件时刻不必再读 DOM（守住「布局读取只在采样时发生」）。
   */
  originX: number;
  originY: number;
  senderFound: boolean;
  /** sender 不可见（分享模式 `.webUIHidden`）→ 宿主应暂停绘制 */
  senderVisible: boolean;
}

export interface SurfaceSampler {
  /** 读最新采样。动画循环内可安全调用：不做布局读取、不分配对象。 */
  read(): SurfaceSample;
  /**
   * 立即采样一次。生产路径由 ResizeObserver / window resize / 2Hz 三条通道覆盖，
   * 这个接口供手动触发与测试使用。
   */
  sample(): void;
  /**
   * 当前缓存的 sender（已断开则 null，不触发重新查找）。
   * 指针排除项要读它的 `qwenpaw-dragging` class。
   */
  sender(): HTMLElement | null;
  /**
   * 几何真的变了才回调（ResizeObserver / resize / 2Hz / 手动 sample），
   * 注册时立即推一次当前值。返回取消函数。
   */
  onSample(listener: () => void): () => void;
}

const EMPTY_SAMPLE: SurfaceSample = {
  surfaces: [],
  width: 0,
  height: 0,
  originX: 0,
  originY: 0,
  senderFound: false,
  senderVisible: false,
};

interface SamplerInternals {
  read(): SurfaceSample;
  sample(): void;
  sender(): HTMLElement | null;
  dispose(): void;
}

/**
 * 采样发送框顶边在画布里的几何。
 *
 * 三条通道（design §7.2）：ResizeObserver（sender + 宿主容器）、window resize、
 * 2Hz 低频兜底。兜底兼三项职责：防 SDK 用 transform 移动、校验缓存的 sender 仍
 * `isConnected`（`key={refreshKey}` 会让 SDK 整树 remount）、查可见性。
 *
 * 刻意不管 DPR：设备像素比变化不改 CSS 几何，只影响画布 backing store，
 * 由渲染层/宿主负责（test B6）。
 */
function createSampler(
  container: HTMLElement,
  maxHeight: number,
  onChange: () => void,
): SamplerInternals {
  const surface: Surface = {
    id: "sender",
    left: 0,
    top: 0,
    width: 0,
    radius: 0,
    maxHeight,
    // Plan B（notch 常驻）才启用，EX1 结论出来前恒为 null
    notch: null,
  };
  const surfaces: Surface[] = [];
  const sample: SurfaceSample = {
    surfaces,
    width: 0,
    height: 0,
    originX: 0,
    originY: 0,
    senderFound: false,
    senderVisible: false,
  };

  let sender: HTMLElement | null = null;
  const observer = new ResizeObserver(() => sampleNow());

  // 上次通知宿主时的几何：surface 对象是复用的，必须单独存一份数值才能比较
  const notifiedSurface: Surface = {
    id: "sender",
    left: 0,
    top: 0,
    width: 0,
    radius: 0,
    maxHeight,
    notch: null,
  };
  let notified = false;
  let notifiedWidth = 0;
  let notifiedHeight = 0;
  let notifiedOriginX = 0;
  let notifiedOriginY = 0;
  let notifiedFound = false;
  let notifiedVisible = false;

  const resolveSender = (): HTMLElement | null => {
    if (sender !== null && sender.isConnected) return sender;
    if (sender !== null) observer.unobserve(sender);
    sender = findSenderRoot();
    if (sender !== null) observer.observe(sender);
    return sender;
  };

  /** 只有几何真的变了才通知宿主：2Hz 兜底多数时候什么都没变。 */
  function notifyIfChanged(): void {
    const current = surfaces[0];
    const changed =
      !notified ||
      sample.senderFound !== notifiedFound ||
      sample.senderVisible !== notifiedVisible ||
      sample.width !== notifiedWidth ||
      sample.height !== notifiedHeight ||
      sample.originX !== notifiedOriginX ||
      sample.originY !== notifiedOriginY ||
      (current !== undefined &&
        (current.left !== notifiedSurface.left ||
          current.top !== notifiedSurface.top ||
          current.width !== notifiedSurface.width ||
          current.radius !== notifiedSurface.radius));
    if (!changed) return;
    notified = true;
    notifiedFound = sample.senderFound;
    notifiedVisible = sample.senderVisible;
    notifiedWidth = sample.width;
    notifiedHeight = sample.height;
    notifiedOriginX = sample.originX;
    notifiedOriginY = sample.originY;
    if (current !== undefined) {
      notifiedSurface.left = current.left;
      notifiedSurface.top = current.top;
      notifiedSurface.width = current.width;
      notifiedSurface.radius = current.radius;
    }
    onChange();
  }

  function sampleNow(): void {
    const containerRect = container.getBoundingClientRect();
    sample.width = containerRect.width;
    sample.height = containerRect.height;
    sample.originX = containerRect.left;
    sample.originY = containerRect.top;

    const element = resolveSender();
    if (
      element === null ||
      containerRect.width < MIN_CONTAINER_SIZE ||
      containerRect.height < MIN_CONTAINER_SIZE
    ) {
      sample.senderFound = false;
      sample.senderVisible = false;
      surfaces.length = 0;
      notifyIfChanged();
      return;
    }

    const senderRect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    surface.left = senderRect.left - containerRect.left;
    surface.top = senderRect.top - containerRect.top;
    surface.width = senderRect.width;
    surface.radius = Number.parseFloat(style.borderTopLeftRadius) || 0;
    if (surfaces.length === 0) surfaces.push(surface);

    sample.senderFound = true;
    sample.senderVisible = style.visibility !== "hidden";
    notifyIfChanged();
  }

  observer.observe(container);
  const onWindowResize = (): void => sampleNow();
  window.addEventListener("resize", onWindowResize);

  // 只在页面可见时兜底：隐藏标签页不该为了采样醒过来。
  //
  // 这条兜底**必须常驻**，而且和「开关是否开启」无关：它同时承担三件事 ——
  // ① sender 是 SDK 异步挂载的，首次采样常发生在它出现之前；
  // ② `key={refreshKey}` 会 remount 整棵 SDK 树，缓存的 sender 会断开；
  // ③ 拉开「分享模式隐藏 / 恢复」时要把整层 visibility 纠回来。
  // 曾经为了「关闭态零布局读取」把它停掉，结果关闭态刷新后开关彻底找不到
  // （层停在 hidden、定位变量从不写入）。成本 2 rect / 500ms ≈ 微秒级，
  // 用户不可感知，design §7.2 本来也把它算作常驻通道（10s ≤ 40 次）。
  const timer = window.setInterval(() => {
    if (document.visibilityState !== "visible") return;
    sampleNow();
  }, FALLBACK_INTERVAL_MS);

  // 首次采样由 hook 在 internalsRef 赋值之后调用：onChange 回调里的监听器
  // 会通过 sampler.read() 读数，赋值前读到的会是 EMPTY_SAMPLE
  return {
    read: () => sample,
    sample: sampleNow,
    sender: () => (sender !== null && sender.isConnected ? sender : null),
    dispose: () => {
      observer.disconnect();
      window.removeEventListener("resize", onWindowResize);
      window.clearInterval(timer);
    },
  };
}

/**
 * 采样器 hook。返回对象在整个生命周期内稳定，宿主在 rAF 里 `read()` 即可，
 * 不需要 React 重渲染。
 *
 * 采样通道常驻（ResizeObserver / window resize / 2Hz 兜底），与开关状态无关：
 * 关闭态也需要它来定位开关、发现被 remount 的 sender。
 *
 * `maxHeight` 由宿主传入当前 pack 的积雪上限（design §4），默认取 winter 包；
 * 关闭态没有引擎，开关定位也要读 `surface.maxHeight`，所以它必须由采样器携带。
 * containerRef 为 null 或尺寸为 0 时 sample.surfaces 为空，宿主应直接不启动引擎。
 */
export function useSurfaceSampler(
  containerRef: RefObject<HTMLElement>,
  maxHeight: number = winterPack.pile.maxHeight,
): SurfaceSampler {
  const internalsRef = useRef<SamplerInternals | null>(null);
  const listenerRef = useRef<(() => void) | null>(null);
  const [sampler] = useState<SurfaceSampler>(() => ({
    read: () => internalsRef.current?.read() ?? EMPTY_SAMPLE,
    sample: () => internalsRef.current?.sample(),
    sender: () => internalsRef.current?.sender() ?? null,
    onSample: (listener) => {
      listenerRef.current = listener;
      // 注册即推一次：开关要在第一帧就贴到发送框右上角
      listener();
      return () => {
        if (listenerRef.current === listener) listenerRef.current = null;
      };
    },
  }));

  useEffect(() => {
    const element = containerRef.current;
    if (element === null) return;
    const internals = createSampler(
      element,
      maxHeight,
      () => listenerRef.current?.(),
    );
    internalsRef.current = internals;
    internals.sample();
    return () => {
      internals.dispose();
      internalsRef.current = null;
    };
  }, [containerRef, maxHeight]);

  return sampler;
}
