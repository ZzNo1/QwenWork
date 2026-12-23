/**
 * 世界编排：创建、固定步长推进、表面同步、指针边沿、掀雪、销毁、快照。
 *
 * 这一层是 core 的唯一入口，宿主只碰它（以及 balls / pile 的纯查询函数）。
 * core 自身不 catch 异常：异常隔离是宿主的三道防线（design §21），
 * 在这里吞掉会让 G2 的「连续抛错 → 熄火」失去注入点。
 */
import {
  AVALANCHE_FLING_RATIO,
  AVALANCHE_MAX_FLING,
  AVALANCHE_MIN_SNOW,
  AVALANCHE_STEP,
  AVALANCHE_VX_JITTER,
  AVALANCHE_VY_MAX,
  AVALANCHE_VY_MIN,
  FIXED_STEP,
  MAX_FRAME_DT,
  MAX_STEPS_PER_FRAME,
} from "./config";
import {
  beginRoll,
  clampBallsToPiles,
  createBallPool,
  dropBallsOnPile,
  endRoll,
  grabBall,
  hitTestBall,
  hitTestRollBand,
  moveRoll,
  releaseDraggedBall,
  stepBalls,
} from "./balls";
import { clearBursts, createBursts, stepBursts } from "./burst";
import {
  attachHanging,
  createHanging,
  detachHanging,
  layoutHanging,
  stepHanging,
} from "./hanging";
import { clamp } from "./math";
import {
  clearParticles,
  createParticlePool,
  spawnClump,
  stepParticles,
} from "./particles";
import {
  clearPile,
  columnCenterX,
  createPile,
  findPile,
  relaxPile,
  syncPileGeometry,
} from "./pile";
import { createMulberry32, randomRange, type Rng } from "./rng";
import type {
  BurstKind,
  ParticleTarget,
  Pile,
  PointerInput,
  QualityLevel,
  Surface,
  World,
} from "./types";

/**
 * 宿主在指针事件时刻要调 balls 的两个纯查询函数（design §0.1 #11）。
 * 转出一份，让「core 的唯一入口是 world」对动态 import 出来的引擎模块也成立。
 */
export { hitTestBall, hitTestRollBand } from "./balls";
/** 宿主在零点 / 手动开氛围时放爆发（P4b）；world 仍是唯一入口 */
export { spawnBurst } from "./burst";

export interface WorldOptions {
  width: number;
  height: number;
  seed?: number;
  /** 注入随机源；不传则按 seed 建 mulberry32 */
  rng?: Rng;
  quality?: QualityLevel;
  /** 各强度档的基准粒子数（来自 pack）；不传则用 core 默认值 */
  particleTarget?: ParticleTarget;
  /** 金色亮片占比 0..1（来自 pack） */
  goldChance?: number;
  /** 挂件数量与类型（来自 pack）；不传 = 不挂 */
  hangingCount?: number;
  hangingTexture?: "lantern" | "bulb";
  /** 堆成雪人时放哪种爆发；null = 不放 */
  snowmanBurst?: BurstKind | null;
}

export function createWorld(options: WorldOptions): World {
  return {
    width: Math.max(1, options.width),
    height: Math.max(1, options.height),
    time: 0,
    acc: 0,
    paused: false,
    released: false,
    quality: options.quality ?? "standard",
    particleTarget: options.particleTarget ?? null,
    goldChance: options.goldChance ?? 0,
    hangingCount: Math.max(0, options.hangingCount ?? 0),
    hangingTexture: options.hangingTexture ?? "bulb",
    rng: options.rng ?? createMulberry32(options.seed ?? 1),
    piles: [],
    particles: createParticlePool(),
    balls: createBallPool(),
    ballCount: 0,
    roll: {
      active: false,
      surfaceId: "",
      x: 0,
      y: 0,
      r: 0,
      area: 0,
      collected: 0,
      moved: 0,
      startX: 0,
      startY: 0,
      rot: 0,
      dir: 1,
      blocked: false,
    },
    drag: { ballId: null, offX: 0, offY: 0, velX: 0, velY: 0 },
    pointer: { x: 0, y: 0, isDown: false, isTouch: false, blocked: false },
    pointerWasDown: false,
    hanging: createHanging(),
    bursts: createBursts(),
    snowmanBurst: options.snowmanBurst ?? null,
  };
}

function hasSurface(surfaces: readonly Surface[], id: string): boolean {
  for (let i = 0; i < surfaces.length; i++) {
    if (surfaces[i].id === id) return true;
  }
  return false;
}

/**
 * 把宿主采样的几何对齐进 world。
 *
 * 新增 surface 建 pile；消失的 surface 移除 pile 并把站在上面的球赶下去（INV1）；
 * 宽度变化走体积守恒重采样，顶边移动只重算基线。宿主每帧调用一次即可。
 */
export function syncSurfaces(world: World, surfaces: readonly Surface[]): void {
  for (let i = 0; i < surfaces.length; i++) {
    const surface = surfaces[i];
    const pile = findPile(world, surface.id);
    if (pile === null) {
      world.piles.push(createPile(surface));
      // 挂件跟着表面一起挂上：只在新 pile 创建时挂一次（sender remount 会重新挂）
      if (world.hangingCount > 0) {
        attachHanging(
          world,
          surface.id,
          world.hangingCount,
          world.hangingTexture,
        );
      }
      continue;
    }
    const beforeLeft = pile.left;
    const beforeTop = pile.top;
    const beforeWidth = pile.width;
    const beforeRadius = pile.radius;
    syncPileGeometry(pile, surface);
    // 窗口缩放 / 侧栏开合 / sender 位移：挂件跟着表面重新排，不留在旧坐标
    if (
      pile.left !== beforeLeft ||
      pile.top !== beforeTop ||
      pile.width !== beforeWidth ||
      pile.radius !== beforeRadius
    ) {
      layoutHanging(world, surface.id);
    }
  }
  for (let i = world.piles.length - 1; i >= 0; i--) {
    const pile = world.piles[i];
    if (hasSurface(surfaces, pile.surfaceId)) continue;
    world.piles.splice(i, 1);
    dropBallsOnPile(world, pile.surfaceId);
    detachHanging(world, pile.surfaceId);
  }
  clampBallsToPiles(world);
}

/**
 * 容器尺寸变化（窗口缩放 / 全屏 / 抽屉开合）：更新世界尺寸。
 *
 * 世界尺寸只在 `createWorld` 定过一次。窗口变宽后画布按新尺寸铺开，粒子却仍按旧宽度
 * 分布 → 雪花被横向拉伸成扁椭圆（用户把预览切全屏后实测到）。粒子按比例横向重排，
 * 避免变宽后左半边挤满、右半边空着。
 */
export function resizeWorld(world: World, width: number, height: number): void {
  const nextWidth = Math.max(1, width);
  const nextHeight = Math.max(1, height);
  if (nextWidth === world.width && nextHeight === world.height) return;
  const ratio = nextWidth / world.width;
  world.width = nextWidth;
  world.height = nextHeight;
  const { items, count } = world.particles;
  for (let i = 0; i < count; i++) {
    items[i].x *= ratio;
  }
}

/** 指针边沿：按下时决定抓球还是滚球，移动时推预览球，松开时落定。 */
function applyPointer(world: World, pointer: PointerInput | null): void {
  const input = world.pointer;
  if (pointer !== null) {
    input.x = pointer.x;
    input.y = pointer.y;
    input.isDown = pointer.isDown;
    input.isTouch = pointer.isTouch;
    input.blocked = pointer.blocked;
  } else {
    input.isDown = false;
  }

  const pressed = input.isDown && !world.pointerWasDown;
  const released = !input.isDown && world.pointerWasDown;
  world.pointerWasDown = input.isDown;

  // 排除项只在按下那一刻判定：拖到一半经过手柄不该中断滚球
  if (pressed && !input.blocked && !input.isTouch) {
    const ball = hitTestBall(world, input.x, input.y);
    if (ball !== null) {
      grabBall(world, ball, input.x, input.y);
    } else {
      const pile = hitTestRollBand(world, input.x, input.y);
      if (pile !== null) beginRoll(world, pile, input.x, input.y);
    }
  }
  if (input.isDown && world.roll.active) moveRoll(world, input.x);
  if (released) {
    if (world.drag.ballId !== null) releaseDraggedBall(world);
    if (world.roll.active) endRoll(world);
  }
}

function stepOnce(world: World, dt: number): void {
  world.time += dt;
  stepParticles(world, dt);
  stepBalls(world, dt);
  stepHanging(world);
  stepBursts(world, dt);
  for (let i = 0; i < world.piles.length; i++) {
    const pile = world.piles[i];
    if (pile.dirty) relaxPile(pile);
  }
}

/**
 * 推进一步。frameDt 是宿主量到的帧间隔；内部用 1/60 固定步长 + 累加器，
 * 每帧最多补 3 步（design §5 P1）。paused / released 时整体 no-op（test A19）。
 */
export function stepWorld(
  world: World,
  frameDt: number,
  surfaces: readonly Surface[],
  pointer: PointerInput | null,
): void {
  if (world.paused || world.released) return;
  syncSurfaces(world, surfaces);
  applyPointer(world, pointer);

  world.acc += frameDt > 0 ? Math.min(frameDt, MAX_FRAME_DT) : 0;
  let steps = 0;
  while (world.acc >= FIXED_STEP && steps < MAX_STEPS_PER_FRAME) {
    stepOnce(world, FIXED_STEP);
    world.acc -= FIXED_STEP;
    steps++;
  }
}

export function setQuality(world: World, level: QualityLevel): void {
  world.quality = level;
}

/**
 * 整片雪滑落（会话切换触发，design §7.4）。
 * 扬起雪块 → 清空高度图 → 把站在上面的球赶下去（不允许悬空）。
 */
export function releasePile(world: World, pile: Pile, flingVx: number): void {
  const fling = clamp(
    flingVx * AVALANCHE_FLING_RATIO,
    -AVALANCHE_MAX_FLING,
    AVALANCHE_MAX_FLING,
  );
  for (let c = 0; c < pile.n; c += AVALANCHE_STEP) {
    if (pile.h[c] <= AVALANCHE_MIN_SNOW) continue;
    spawnClump(
      world,
      columnCenterX(pile, c),
      pile.top - pile.h[c],
      fling + randomRange(world.rng, -AVALANCHE_VX_JITTER, AVALANCHE_VX_JITTER),
      randomRange(world.rng, AVALANCHE_VY_MIN, AVALANCHE_VY_MAX),
    );
  }
  clearPile(pile);
  dropBallsOnPile(world, pile.surfaceId);
}

/**
 * 释放世界：清空全部池与表面，之后 step 变 no-op。
 *
 * 这是宿主 destroy() 七项清单里的最后一项（design §7.5）。rAF / window 监听 /
 * ResizeObserver / MutationObserver / matchMedia / 2Hz 定时器 / canvas 移除
 * 都由宿主负责，P2 的 C12 与 G6 负责断言，这里只保证 core 侧零残留（INV6 代理）。
 */
export function releaseWorld(world: World): void {
  clearParticles(world);
  clearBursts(world);
  for (let i = 0; i < world.hanging.length; i++) {
    world.hanging[i].active = false;
    world.hanging[i].count = 0;
  }
  for (let i = 0; i < world.piles.length; i++) clearPile(world.piles[i]);
  world.piles.length = 0;
  world.ballCount = 0;
  world.roll.active = false;
  world.drag.ballId = null;
  world.pointerWasDown = false;
  world.acc = 0;
  world.released = true;
}

/** 确定性快照：同输入两次序列化必须逐字相同（test A17）。仅测试与排查用。 */
export function serializeWorld(world: World): string {
  return JSON.stringify({
    width: world.width,
    height: world.height,
    time: world.time,
    acc: world.acc,
    paused: world.paused,
    released: world.released,
    quality: world.quality,
    particleTarget: world.particleTarget,
    goldChance: world.goldChance,
    hangingCount: world.hangingCount,
    hangingTexture: world.hangingTexture,
    rng: world.rng.getState(),
    snowmanBurst: world.snowmanBurst,
    pointer: { ...world.pointer },
    pointerWasDown: world.pointerWasDown,
    piles: world.piles.map((pile) => ({
      surfaceId: pile.surfaceId,
      left: pile.left,
      top: pile.top,
      width: pile.width,
      radius: pile.radius,
      maxHeight: pile.maxHeight,
      n: pile.n,
      colWidth: pile.colWidth,
      h: Array.from(pile.h),
      caps: Array.from(pile.caps),
      baseY: Array.from(pile.baseY),
      dirty: pile.dirty,
    })),
    particles: {
      count: world.particles.count,
      flakeCount: world.particles.flakeCount,
      clumpCount: world.particles.clumpCount,
      primed: world.particles.primed,
      items: world.particles.items
        .slice(0, world.particles.count)
        .map((particle) => ({ ...particle })),
    },
    balls: world.balls.slice(0, world.ballCount).map((ball) => ({ ...ball })),
    roll: { ...world.roll },
    drag: { ...world.drag },
    hanging: world.hanging.map((string) => ({
      active: string.active,
      surfaceId: string.surfaceId,
      texture: string.texture,
      count: string.count,
      items: string.items.slice(0, string.count).map((item) => ({ ...item })),
    })),
    bursts: world.bursts.map((burst) => ({
      active: burst.active,
      kind: burst.kind,
      age: burst.age,
      x: burst.x,
      y: burst.y,
      count: burst.count,
      items: burst.items.slice(0, burst.count).map((item) => ({ ...item })),
    })),
  });
}
