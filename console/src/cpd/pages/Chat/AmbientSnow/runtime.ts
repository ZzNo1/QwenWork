/**
 * 引擎运行时：宿主层的「生命周期 + 崩溃隔离」。
 *
 * 抽出来而不是塞进 index.tsx 的 useEffect，是因为 G 组（崩溃隔离，P2 硬门禁）
 * 必须能在不渲染 React 的情况下断言：连续抛错第 3 次熄火、崩溃标记压制、
 * chunk 加载失败静默、崩溃后零残留。
 *
 * 异常一律不上抛（design §21）：任何 catch 到的错误终点都是「熄火 + 标记」。
 */
import { createGovernor, reportFrameCost } from "./core/quality";
import type { FrameGovernor } from "./core/quality";
import type {
  BurstKind,
  PointerInput,
  QualityLevel,
  World,
} from "./core/types";
import { isCrashed, markCrashed } from "./crashMarker";
import type { SurfaceSampler } from "./hooks/useSurfaceSampler";
import type { AmbientPack } from "./packs/types";
import { winterPack } from "./packs/winter";
import { watchDevicePixelRatio } from "./render/backingStore";
import {
  createCanvasRenderer,
  type CanvasRenderer,
} from "./render/canvasRenderer";
import type { SnowPalette } from "./render/palette";

/** 引擎 chunk（core/world 及其依赖），懒加载 */
export type EngineModule = typeof import("./core/world");

/** 连续异常达到该次数就熄火（design §21 防线②） */
const MAX_CONSECUTIVE_FAILURES = 3;
/** 没有 requestIdleCallback 时退化成的延时 */
const IDLE_FALLBACK_MS = 200;
/** 拖拽手柄：命中即不接管（design §8 排除项） */
const RESIZE_HANDLE_SELECTOR = ".qwenpaw-resize-handle";
/** 手柄拖拽期间 sender 上的 class：全面让路，一个字符的光标都不写 */
const DRAGGING_CLASS = "qwenpaw-dragging";
/** 表单控件与可点元素：命中即不接管 */
const EXCLUDED_SELECTOR =
  "textarea, input, button, a, [contenteditable], [role=button], [data-ambient-menu]";

export interface AmbientRuntimeOptions {
  canvas: HTMLCanvasElement;
  sampler: SurfaceSampler;
  palette: SnowPalette;
  quality: QualityLevel;
  /** 当前生效的节日包；不传用 winter（既有调用与单测） */
  pack?: AmbientPack;
  /**
   * 手动打开开关时放哪种爆发（design §19.2 toggleOn）。
   * 自动开（节日窗口首进 / 崩溃后重启）不传，避免礼花重放。
   */
  openBurst?: BurstKind | null;
  /** 引擎 chunk 加载器；默认动态 import，测试可注入假模块 */
  loadEngine?: () => Promise<EngineModule>;
  /**
   * 帧耗时计时源；默认 `performance.now`。
   * 测试注入它来固定每帧耗时 —— 降级梯子（§16.3）的阈值判定不该依赖机器负载。
   */
  clock?: () => number;
  /** 性能超预算被自动关闭：宿主把开关置为关 */
  onAutoOff?: () => void;
  /**
   * 崩溃熄火后通知宿主。宿主据此卸载氛围层子树 —— 采样器的 ResizeObserver /
   * 2Hz 定时器挂在组件上，只有卸载才能全放（design §21.2「等价于关闭态精确 0」）。
   */
  onCrash?: () => void;
}

export interface AmbientRuntime {
  /** 启动。已崩溃或引擎加载失败时静默放弃，返回是否真的发起了启动。 */
  start(): boolean;
  /** 关闭路径：停循环 + 清屏 + 释放池（canvas 保留，用户可以再打开）。 */
  stop(): void;
  /** 卸载 / 崩溃熄火：teardown 全量 + 清空画布 + 丢弃引擎引用。canvas 节点留给 React 卸载。 */
  destroy(): void;
  /**
   * 主题切换：只重建贴图与积雪缓存，world 不动（design §6 R4 / test B3）。
   * renderer 还没创建时只记下最新值，begin() 时用。
   */
  setPalette(palette: SnowPalette): void;
  isRunning(): boolean;
  /** 分享模式开始：停掉 rAF（宿主在可见性恢复时调 resume 续帧） */
  suspend(): void;
  /** 分享模式结束：恢复 rAF。非分享态调用无副作用。 */
  resume(): void;
  /** 切强度：live 生效，不重建世界（菜单调档用） */
  setQuality(level: QualityLevel): void;
  /** 放一束爆发；引擎未就绪时挂起，begin 后补放 */
  burst(kind: BurstKind): void;
}

export function createAmbientRuntime(
  options: AmbientRuntimeOptions,
): AmbientRuntime {
  const { canvas, sampler } = options;
  const pack = options.pack ?? winterPack;
  const loadEngine =
    options.loadEngine ??
    (() => import("./core/world") as Promise<EngineModule>);
  // 注意别叫 now：frame(now) 的参数会把它遮蔽掉
  const clockNow = options.clock ?? ((): number => performance.now());

  let engine: EngineModule | null = null;
  let world: World | null = null;
  let renderer: CanvasRenderer | null = null;
  // 记住最新调色板：renderer 要等引擎 chunk 加载完才在 begin() 里创建，
  // 这期间进来的 setPalette 只更新这里，创建时用最新值（否则主题切换会被丢掉）
  let palette = options.palette;
  /** 当前强度（菜单可 live 切换；不重建世界） */
  let quality = options.quality;
  let governor: FrameGovernor = createGovernor(quality);
  /** 引擎未就绪时挂起的爆发（零点 / 手动开） */
  let pendingBurst: BurstKind | null = null;
  let rafId = 0;
  let running = false;
  /** 已 start、引擎 chunk 还在路上：此时允许挂起爆发 */
  let starting = false;
  let destroyed = false;
  /** 启动代数：stop/destroy 后递增，作废还在排队的 idle 回调与 chunk 加载 */
  let startToken = 0;
  let failures = 0;
  let lastFrameTime = 0;
  let lastWidth = 0;
  let lastHeight = 0;
  let stopDprWatch: (() => void) | null = null;
  /** 30fps 档：下一帧是否跳过（design §16.3 降级梯子第一级） */
  let skipNextFrame = false;
  /** 被跳过的帧攒下的时间，下一帧一次性补上（雪花速度按时间补偿，观感不变） */
  let carriedDt = 0;

  /**
   * 指针快照：window 监听只更新它，core 在 step 里做按下 / 松开边沿判定
   * （design §0.1 #11）。整个生命周期复用同一个对象，事件里不分配。
   */
  const pointer: PointerInput = {
    x: 0,
    y: 0,
    isDown: false,
    isTouch: false,
    blocked: false,
  };
  /** body cursor 是否是我们写的：不是我们写的就不清，免得抹掉别人的光标 */
  let cursorOwned = false;
  /** 会话切换掀雪：单元素 MutationObserver（design §7.4） */
  let busyObserver: MutationObserver | null = null;
  let busyTarget: Element | null = null;
  let observedSender: HTMLElement | null = null;

  /** 排除项（design §8）：命中任一即不接管。 */
  function isExcluded(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return true;
    if (target.closest(RESIZE_HANDLE_SELECTOR) !== null) return true;
    if (target.closest(EXCLUDED_SELECTOR) !== null) return true;
    const sender = sampler.sender();
    return sender !== null && sender.classList.contains(DRAGGING_CLASS);
  }

  /**
   * 事件时刻的命中判定：core 的纯查询函数，坐标先换算成画布局部。
   * 引擎还没加载完（没有 world）时一律不命中。
   */
  function hitAt(clientX: number, clientY: number): "ball" | "roll" | null {
    if (engine === null || world === null) return null;
    const sample = sampler.read();
    // 分享模式下 sender 不可见：world 根本不 step，雪带是冻结的，不能在上面拦截指针
    if (!sample.senderFound || !sample.senderVisible) return null;
    const x = clientX - sample.originX;
    const y = clientY - sample.originY;
    // 页面其它区域的 move 也会进来：不在容器内就不跑命中判定
    if (x < 0 || y < 0 || x > sample.width || y > sample.height) return null;
    // 包没开的交互不接管：winter 三项全开，P4b 的包可按需关掉。
    // 球优先：即使 drag 关闭，压在球上的按下也不能落给 roll —— core 的
    // applyPointer 会先命中球，宿主却说是滚球，两边会打架。
    if (engine.hitTestBall(world, x, y) !== null) {
      return pack.interaction.drag ? "ball" : null;
    }
    if (pack.interaction.roll && engine.hitTestRollBand(world, x, y) !== null) {
      return "roll";
    }
    return null;
  }

  /**
   * 写 body cursor：可滚区 crosshair / 可抓球 grab / 拖拽中 grabbing（design §8）。
   * 手柄拖拽期间一个字符都不写；不是我们写上去的光标也不清。
   */
  function applyCursor(next: string): void {
    const sender = sampler.sender();
    if (sender !== null && sender.classList.contains(DRAGGING_CLASS)) {
      cursorOwned = false;
      return;
    }
    if (next === "" && !cursorOwned) return;
    if (document.body.style.cursor === next) return;
    document.body.style.cursor = next;
    cursorOwned = next !== "";
  }

  function hoverCursor(clientX: number, clientY: number): void {
    const hit = hitAt(clientX, clientY);
    applyCursor(hit === "ball" ? "grab" : hit === "roll" ? "crosshair" : "");
  }

  function releasePointer(): void {
    pointer.isDown = false;
    applyCursor("");
  }

  function onPointerDown(event: PointerEvent): void {
    // 只接管主键：右键 / 中键是聊天页的常规操作（右键菜单），既不接管也不碰快照，
    // 免得把正在进行的拖拽打断
    if (event.button !== 0) return;
    const sample = sampler.read();
    pointer.x = event.clientX - sample.originX;
    pointer.y = event.clientY - sample.originY;
    pointer.isTouch = event.pointerType === "touch";
    // 触屏不滚球也不抓球（design §8）：同样不碰 isDown，不打断进行中的拖拽
    if (pointer.isTouch) return;
    // 排除项只在按下那一刻判定：拖到一半经过手柄不该中断滚球（与 core 同口径）
    pointer.blocked = isExcluded(event.target);
    const hit = pointer.blocked ? null : hitAt(event.clientX, event.clientY);
    pointer.isDown = hit !== null;
    if (hit === null) return;
    // 接管这一串指针：不让浏览器把这次按下当成文本选择 / 聚焦
    event.preventDefault();
    applyCursor("grabbing");
  }

  function onPointerMove(event: PointerEvent): void {
    const sample = sampler.read();
    pointer.x = event.clientX - sample.originX;
    pointer.y = event.clientY - sample.originY;
    if (pointer.isDown) {
      // 兜底：按钮已松开却没收到 pointerup（指针移出窗口等）
      if (event.buttons === 0) {
        releasePointer();
        return;
      }
      // 拖拽中光标已经是 grabbing（onPointerDown 时写过）：不再每个 pointermove
      // 都读一次 body.style / classList，高频鼠标（500~1000Hz）下少一截 DOM 访问
      if (!cursorOwned) applyCursor("grabbing");
      return;
    }
    if (event.pointerType === "touch") return;
    hoverCursor(event.clientX, event.clientY);
  }

  function onPointerUp(event: PointerEvent): void {
    if (!pointer.isDown) return;
    const sample = sampler.read();
    pointer.x = event.clientX - sample.originX;
    pointer.y = event.clientY - sample.originY;
    pointer.isDown = false;
    if (event.pointerType === "touch") {
      applyCursor("");
      return;
    }
    hoverCursor(event.clientX, event.clientY);
  }

  function attachPointerListeners(): void {
    // capture：先于元素自身的 onMouseDown 拿到事件，命中才接管（design §7.5）
    window.addEventListener("pointerdown", onPointerDown, {
      capture: true,
      passive: false,
    });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", releasePointer, { passive: true });
    window.addEventListener("blur", releasePointer);
  }

  function detachPointerListeners(): void {
    window.removeEventListener("pointerdown", onPointerDown, true);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", releasePointer);
    window.removeEventListener("blur", releasePointer);
    pointer.isDown = false;
    if (cursorOwned) {
      document.body.style.cursor = "";
      cursorOwned = false;
    }
  }

  /**
   * 整片雪滑落（会话切换）。`flingVx` 传 0：会话切换没有横向速度来源（用户拍板），
   * 雪块只受 core 自带的抖动与向上初速。
   */
  function releaseAllPiles(): void {
    if (engine === null || world === null) return;
    for (let i = 0; i < world.piles.length; i++) {
      engine.releasePile(world, world.piles[i], 0);
    }
  }

  function detachBusyObserver(): void {
    busyObserver?.disconnect();
    busyObserver = null;
    busyTarget = null;
  }

  /**
   * 观察 ChatSessionTransition 容器的 `aria-busy`：单元素 + 窄过滤，
   * 切换时回调 1 次，不读布局、不进 React（design §7.4 / §16.2 零订阅）。
   */
  function attachBusyObserver(): void {
    const sender = sampler.sender();
    const target = sender?.closest("[aria-busy]") ?? null;
    detachBusyObserver();
    if (target === null) return;
    busyTarget = target;
    busyObserver = new MutationObserver((records) => {
      for (const record of records) {
        if (record.attributeName !== "aria-busy") continue;
        const nowBusy = target.getAttribute("aria-busy") === "true";
        const wasBusy = record.oldValue === "true";
        // 只认上升沿（会话开始切换）；true → false 是会话就绪，不动雪
        if (nowBusy && !wasBusy) releaseAllPiles();
      }
    });
    busyObserver.observe(target, {
      attributes: true,
      attributeFilter: ["aria-busy"],
      attributeOldValue: true,
    });
  }

  /**
   * sender 被 `key={refreshKey}` remount 后重挂 observer。
   * 每帧只做引用比较与 isConnected，不读布局。
   */
  function syncBusyObserver(): void {
    const sender = sampler.sender();
    const stale =
      sender !== observedSender ||
      (busyTarget !== null && !busyTarget.isConnected);
    if (!stale) return;
    observedSender = sender;
    attachBusyObserver();
  }

  /**
   * 容器尺寸或 DPR 变化：重建 backing store + 同步世界尺寸。
   *
   * 尺寸从采样器拿（已缓存），不在动画循环里读 DOM。只在尺寸真的变了才进来，
   * 所以不会变成每帧重建。
   */
  function applySize(nextWidth: number, nextHeight: number): void {
    lastWidth = nextWidth;
    lastHeight = nextHeight;
    renderer?.resize(
      nextWidth,
      nextHeight,
      window.devicePixelRatio || 1,
      world?.quality ?? quality,
    );
    if (engine !== null && world !== null) {
      engine.resizeWorld(world, nextWidth, nextHeight);
    }
  }

  function onVisibilityChange(): void {
    if (document.visibilityState !== "visible") {
      // 页面隐藏时松开指针：否则回来后 core 会以为还按着（design §7.5 全覆盖）
      releasePointer();
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      return;
    }
    if (running && rafId === 0) {
      resume();
    }
  }

  function teardown(): void {
    // 作废还在排队的启动任务：stop 发生在 idle 回调 / chunk 加载完成之前时，
    // 旧任务必须彻底放弃，否则「关掉氛围」之后仍会拉引擎 chunk 并起一条 rAF
    startToken++;
    if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    running = false;
    starting = false;
    stopDprWatch?.();
    stopDprWatch = null;
    window.removeEventListener("visibilitychange", onVisibilityChange);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    detachPointerListeners();
    detachBusyObserver();
    observedSender = null;
    // 关闭路径先把 core 侧的池清掉（§7.5 七项清单的「清池」），再丢引用
    if (engine !== null && world !== null) engine.releaseWorld(world);
    world = null;
    renderer?.dispose();
    renderer = null;
    engine = null;
    governor = createGovernor(quality);
    pendingBurst = null;
    failures = 0;
    lastWidth = 0;
    lastHeight = 0;
    skipNextFrame = false;
    carriedDt = 0;
  }

  /** 分享模式开始：停帧并松开指针。宿主在 sender 重新可见时调 resume。 */
  function suspend(): void {
    if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    // 拖球途中进入分享模式：不复位指针的话，resume 后 core 会带着冻结坐标继续拖
    releasePointer();
  }

  function resume(): void {
    if (!running || destroyed || rafId !== 0) return;
    const sample = sampler.read();
    // 还在分享模式 / 页面隐藏：等下一次可见性变化
    if (sample.senderFound && !sample.senderVisible) return;
    if (document.visibilityState !== "visible") return;
    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(frame);
  }

  /** 菜单切换强度：live 生效，不重建世界（雪堆与雪人保留） */
  function setQuality(level: QualityLevel): void {
    if (destroyed) return;
    quality = level;
    governor = createGovernor(level);
    if (engine !== null && world !== null) {
      engine.setQuality(world, level);
      if (lastWidth > 0 && lastHeight > 0) {
        applySize(lastWidth, lastHeight);
      }
    }
  }

  /** 放一束爆发；引擎未就绪时挂起，begin 后补放 */
  function burst(kind: BurstKind): void {
    if (destroyed || (!running && !starting)) return;
    if (engine === null || world === null) {
      pendingBurst = kind;
      return;
    }
    engine.spawnBurst(world, kind, world.width / 2, world.height * 0.35);
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    teardown();
    // 不摘 canvas：节点归 React 所有。摘掉后宿主 effect 重跑（强度切换、CSS 模块 HMR
    // 等会让 effect 重跑而 React 不重建节点的情况）会拿到一个游离节点，新 runtime
    // 画上去也看不见，而开关仍显示「已开启」。节点卸载交给 React。
  }

  function frame(now: number): void {
    if (!running) return;
    rafId = window.requestAnimationFrame(frame);
    const frameDt = lastFrameTime === 0 ? 0 : (now - lastFrameTime) / 1000;
    lastFrameTime = now;

    // 降级梯子第一级（design §16.3）：连续 30 帧 > 6ms → 降到 30fps。
    // 跳过的帧不 step 也不 draw，只把 dt 攒到下一帧
    if (governor.fpsCap === 30) {
      if (skipNextFrame) {
        skipNextFrame = false;
        carriedDt += frameDt;
        return;
      }
      skipNextFrame = true;
    } else {
      skipNextFrame = false;
    }
    const dt = frameDt + carriedDt;
    carriedDt = 0;

    const startedAt = clockNow();
    try {
      const sample = sampler.read();
      // 分享模式（sender 在但不可见）：0 帧 —— 停掉 rAF，等宿主在可见性恢复时
      // 调 resume() 续帧。sender 找不到时不在此列，按 §7.3 / §10 降级成「只飘雪」
      if (sample.senderFound && !sample.senderVisible) {
        suspend();
        return;
      }
      if (engine === null || world === null || renderer === null) return;

      // sender 被 remount 时重挂掀雪 observer（引用比较，不读布局）
      syncBusyObserver();

      // 容器尺寸变了（窗口缩放 / 全屏 / 抽屉开合）：画布与世界一起跟上，
      // 否则雪花会被横向拉伸
      if (sample.width !== lastWidth || sample.height !== lastHeight) {
        applySize(sample.width, sample.height);
      }

      engine.stepWorld(world, dt, sample.surfaces, pointer);
      renderer.draw(world);
      failures = 0;

      reportFrameCost(governor, clockNow() - startedAt);
      if (governor.overloaded) {
        // 性能超预算：走关闭路径而不是崩溃路径，用户可以再打开
        teardown();
        options.onAutoOff?.();
        return;
      }
      if (governor.level !== world.quality) {
        engine.setQuality(world, governor.level);
        // 自动降档也要把画布分辨率一起降下来（轻档 DPR 上限 1.5），
        // 与手动切档走同一条路径
        if (lastWidth > 0 && lastHeight > 0) {
          applySize(lastWidth, lastHeight);
        }
      }
    } catch (error) {
      failures++;
      if (failures < MAX_CONSECUTIVE_FAILURES) return;
      // 连续异常：全量清场 + 写标记 + 通知宿主卸载，本会话不再自动重启。
      // 只在熄火这一刻打一条：单次异常不刷屏，但「雪为什么没了」必须查得到原因
      console.warn("[AmbientSnow] 连续异常，已熄火", error);
      markCrashed();
      // destroy 内部若再抛错，也必须在 finally 里通知宿主卸载：
      // 采样器的 RO / 2Hz 定时器只有卸载才能全放（design §21.2）
      try {
        destroy();
      } finally {
        options.onCrash?.();
      }
    }
  }

  function begin(): void {
    if (destroyed || engine === null) return;
    const sample = sampler.read();
    renderer = createCanvasRenderer(canvas, palette);
    // 没有 2d 上下文：不建世界、不起 rAF（test B1）
    if (renderer === null) {
      starting = false;
      return;
    }

    world = engine.createWorld({
      width: Math.max(1, sample.width),
      height: Math.max(1, sample.height),
      quality,
      // 粒子数 / 金色亮片 / 挂件 / 雪人爆发都由 pack 决定（design §9）
      particleTarget: pack.particle.count,
      goldChance: pack.particle.goldChance ?? 0,
      hangingCount: pack.hanging?.count ?? 0,
      hangingTexture: pack.hanging?.texture ?? "bulb",
      snowmanBurst: pack.burst?.snowman ?? null,
    });
    applySize(sample.width, sample.height);

    // 引擎就绪前的爆发（零点 / 手动开）在这里补放
    const burst = pendingBurst ?? options.openBurst ?? null;
    pendingBurst = null;
    if (burst !== null) {
      engine.spawnBurst(world, burst, world.width / 2, world.height * 0.35);
    }
    stopDprWatch = watchDevicePixelRatio(() => {
      const next = sampler.read();
      applySize(next.width, next.height);
    });

    // 指针监听挂在 world 建好之后：命中判定要读 world
    attachPointerListeners();
    observedSender = sampler.sender();
    attachBusyObserver();
    running = true;
    starting = false;
    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(frame);
    // visibilitychange 由浏览器发在 document 上；window 能不能收到取决于它是否冒泡，
    // 两处都挂上，handler 幂等（重复触发只是再释放一次指针、再判一次 rAF）
    window.addEventListener("visibilitychange", onVisibilityChange);
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  function start(): boolean {
    if (destroyed || running) return running;
    // 崩溃标记压制：有标记时本次会话不自动启动（test G3）
    if (isCrashed()) return false;

    starting = true;
    const token = ++startToken;
    const idle = window.requestIdleCallback;
    const schedule =
      typeof idle === "function"
        ? (task: () => void) => idle(task)
        : (task: () => void) => window.setTimeout(task, IDLE_FALLBACK_MS);

    schedule(() => {
      // stop/destroy 发生在空闲回调之前：整条启动链作废，不拉 chunk
      if (destroyed || token !== startToken) return;
      void loadEngine()
        .then((module) => {
          if (destroyed || token !== startToken) return;
          engine = module;
          try {
            begin();
          } catch (error) {
            // 初始化同步抛错（建渲染器 / 建世界 / 挂监听）：按防线②口径熄火，
            // 不能落进下面那个「chunk 加载失败」的静默 catch 里 —— 那样会留下
            // 半初始化状态（renderer 已建未 dispose、监听已挂）且无人知晓
            console.warn("[AmbientSnow] 初始化失败，已熄火", error);
            markCrashed();
            destroy();
            options.onCrash?.();
          }
        })
        .catch(() => {
          // chunk 加载失败：静默放弃，不重试、不报错到 UI（test G5）
          starting = false;
        });
    });
    return true;
  }

  return {
    start,
    stop: teardown,
    destroy,
    setPalette: (nextPalette) => {
      palette = nextPalette;
      renderer?.setPalette(nextPalette);
    },
    isRunning: () => running,
    suspend,
    resume,
    setQuality,
    burst,
  };
}
