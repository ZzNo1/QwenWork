/**
 * 画布渲染（design §6）。
 *
 * 层序按 R1：远景雪 → 积雪 → 雪球 → 拖拽预览 → 中近景雪 → 碎雪。挂件与爆发粒子
 * 在 P4 接入，层序位置已留好（见 draw 里的注释）。
 *
 * 两条硬约束：
 * - draw 只读 world（INV4 / test B4）；
 * - 没有 2d 上下文就返回 null，宿主据此不启动引擎（test B1）。
 */
import { columnCenterX, surfaceY } from "../core/pile";
import type {
  BallDecor,
  BallState,
  Particle,
  Pile,
  QualityLevel,
  World,
} from "../core/types";
import { resolveBackingStore } from "./backingStore";
import type { SnowPalette } from "./palette";
import {
  createFlakeTextures,
  FLAKE_DRAW_SCALE,
  type FlakeTextures,
} from "./textures";

/** 积雪离屏缓存底部留的接触阴影高度 */
const PILE_SHADOW_HEIGHT = 2;
/** 接触阴影外再垫一层更宽更淡的柔化带，避免阴影是一条硬线 */
const PILE_SHADOW_SOFT_HEIGHT = 5;
const PILE_SHADOW_SOFT_ALPHA = 0.4;
/**
 * 顶边柔化描边：三次由宽到窄、由淡到实的描边叠出近似模糊的边缘。
 * 早期版本是一条 1px 硬轮廓线，浅色主题下像矢量插画（v3.2 雪效真实感修订）。
 */
const PILE_RIM_PASSES: readonly { width: number; alpha: number }[] = [
  { width: 4.5, alpha: 0.08 },
  { width: 2.6, alpha: 0.16 },
  { width: 1.2, alpha: 0.3 },
];
/** 粒子分组：远景 / 中近景 / 碎雪 */
const GROUP_FAR = 0;
const GROUP_NEAR = 1;
const GROUP_CLUMP = 2;

/** 球压在雪面上的接触阴影：一个扁椭圆（几何参照 winter-agent-v3.html） */
const BALL_SHADOW_ALPHA = 0.42;
const BALL_SHADOW_Y_RATIO = 0.88;
const BALL_SHADOW_RX_RATIO = 0.92;
const BALL_SHADOW_RY_RATIO = 0.26;
/** 球体径向渐变的高光位置（相对半径）：左上打光 */
const BALL_HIGHLIGHT_X = -0.38;
const BALL_HIGHLIGHT_Y = -0.42;
const BALL_HIGHLIGHT_R = 0.08;
/** 雪粒：半径大于它才画，最多 9 颗；随 rot 转，推球时看得出在滚 */
const BALL_SPECK_MIN_RADIUS = 7;
const BALL_SPECK_MAX = 9;
/** 滚动弧线（用户拍板）：雪人部件不滚，不画 */
const BALL_ROLL_ARC_RATIO = 0.62;
const BALL_ROLL_ARC_SPAN = 1.1;
const BALL_ROLL_ARC_ALPHA = 0.3;
const BALL_ROLL_ARC_WIDTH_RATIO = 0.07;
/**
 * 滚新球的预览球：用对应主题的深一档雪色（亮色深蓝 / 暗色淡蓝紫）画，
 * 不再只是 0.55 透明度的浅色球——拖拽时更实、颜色更深，松手落定后才变回纯雪球。
 */
const ROLL_PREVIEW_ALPHA = 0.88;
const ROLL_PREVIEW_DASH: readonly number[] = [3, 3];
const TAU = Math.PI * 2;

/**
 * 积雪顶边的视觉起伏（纯渲染层，不改 core 的物理高度图）。
 *
 * 物理 caps 是平滑平台，雪堆满后顶边是一条直线；满雪时按列在顶边「挖」出
 * 深浅不一的凹坑，让积雪像参考图一样凹凸不平。只下凹不上凸——上凸会超出
 * 离屏缓存的顶部（originY = top - maxHeight）。
 */
const PILE_RELIEF_MAX = 6.5;
/** 高度达到 maxHeight 的该比例后起伏开始出现 */
const PILE_RELIEF_START = 0.3;
/** 从 START 再涨这么多比例，起伏达到最大值 */
const PILE_RELIEF_SPAN = 0.5;
/** 两层值噪声的列跨度（3px/列）：细碎 + 宽阔叠出自然起伏 */
const PILE_RELIEF_FINE_SPAN = 3.6;
const PILE_RELIEF_WIDE_SPAN = 11.5;

/**
 * 沿容器顶边（含圆角下沉）画一条连续的接触阴影带：上边界与积雪底边重合，
 * 向下延伸 height。整条一次填充——旧实现逐列 fillRect（列宽 +0.5 重叠），
 * 半透明蓝色下重叠处 alpha 叠加，变成一条明暗相间的「格子线」。
 */
function fillBaseBand(
  target: CanvasRenderingContext2D,
  pile: Pile,
  originY: number,
  height: number,
  alpha: number,
): void {
  const last = pile.n - 1;
  const edgeY = (column: number): number => pile.baseY[column] - originY;
  target.beginPath();
  target.moveTo(0, edgeY(0));
  for (let c = 0; c < last; c++) {
    const x0 = columnCenterX(pile, c) - pile.left;
    const x1 = columnCenterX(pile, c + 1) - pile.left;
    target.quadraticCurveTo(
      x0,
      edgeY(c),
      (x0 + x1) / 2,
      (edgeY(c) + edgeY(c + 1)) / 2,
    );
  }
  target.quadraticCurveTo(
    columnCenterX(pile, last) - pile.left,
    edgeY(last),
    pile.width,
    edgeY(last),
  );
  target.lineTo(pile.width, edgeY(last) + height);
  for (let c = last; c > 0; c--) {
    const x0 = columnCenterX(pile, c) - pile.left;
    const x1 = columnCenterX(pile, c - 1) - pile.left;
    target.quadraticCurveTo(
      x0,
      edgeY(c) + height,
      (x0 + x1) / 2,
      (edgeY(c) + edgeY(c - 1)) / 2 + height,
    );
  }
  target.quadraticCurveTo(
    columnCenterX(pile, 0) - pile.left,
    edgeY(0) + height,
    0,
    edgeY(0) + height,
  );
  target.closePath();
  target.globalAlpha = alpha;
  target.fill();
  target.globalAlpha = 1;
}

function hashUnit(index: number): number {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function valueNoise(position: number): number {
  const lattice = Math.floor(position);
  const t = position - lattice;
  const smooth = t * t * (3 - 2 * t);
  return hashUnit(lattice) * (1 - smooth) + hashUnit(lattice + 1) * smooth;
}

/** 每列的起伏系数（0 = 保持物理高度，1 = 下凹到最深）；只跟列号有关，形状稳定不抖 */
function buildPileRelief(columns: number): Float32Array {
  const relief = new Float32Array(columns);
  for (let c = 0; c < columns; c++) {
    const fine = valueNoise(c / PILE_RELIEF_FINE_SPAN + 5.1);
    const wide = valueNoise(c / PILE_RELIEF_WIDE_SPAN + 41.7);
    relief[c] = Math.pow(fine * 0.6 + wide * 0.4, 1.2);
  }
  return relief;
}

export interface CanvasRenderer {
  /** 画一帧。只读 world，不抛错。 */
  draw(world: World): void;
  /** 画布尺寸或 DPR 变化：重建 backing store 与贴图缓存 */
  resize(
    cssWidth: number,
    cssHeight: number,
    devicePixelRatio: number,
    quality: QualityLevel,
  ): void;
  /** 主题切换：重建贴图与积雪缓存，world 不动（test B3） */
  setPalette(palette: SnowPalette): void;
  dispose(): void;
}

interface PileCache {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  /** 画的是哪个 pile.version */
  version: number;
  paletteStamp: number;
  width: number;
  scale: number;
  /** 圆角与上限也影响离屏内容；不依赖 core「几何变化必 bump version」的隐含约定 */
  radius: number;
  maxHeight: number;
  /** 每列起伏系数（随列数重建）与本次绘制的视觉顶边 y */
  relief: Float32Array | null;
  reliefColumns: number;
  topEdge: Float32Array | null;
  topEdgeColumns: number;
}

function hasSurface(world: World, surfaceId: string): boolean {
  for (let i = 0; i < world.piles.length; i++) {
    if (world.piles[i].surfaceId === surfaceId) return true;
  }
  return false;
}

/**
 * 创建渲染器。canvas 拿不到 2d 上下文时返回 null —— 宿主应当直接不启动，
 * 不建世界、不起 rAF。
 */
export function createCanvasRenderer(
  canvas: HTMLCanvasElement,
  palette: SnowPalette,
): CanvasRenderer | null {
  const context = canvas.getContext("2d");
  if (context === null) return null;

  let currentPalette = palette;
  let paletteStamp = 0;
  let scale = 1;
  /** 本帧的模拟时间（只读自 world.time），圣诞帽摆动用 */
  let animationTime = 0;
  let cssWidth = 0;
  let cssHeight = 0;
  let textures: FlakeTextures | null = null;
  let goldTextures: FlakeTextures | null = null;
  const pileCaches = new Map<string, PileCache>();

  /**
   * 雪尘（纯视觉，参照 winter-agent-v3.html 的 dust）：
   * 滚球时在球后扬起、松手 / 落地时补一小团；不写回 world、不沉积、不影响物理。
   */
  interface DustParticle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    max: number;
    size: number;
  }
  const DUST_CAP = 110;
  const DUST_GRAVITY = 560; // 参照实现：重力 × 0.35
  const DUST_DRAG = 2.4;
  /** 雪尘落到积雪表面就结束：积雪只是一条窄脊，穿下去会像往输入框里掉渣 */
  const DUST_FLOOR_OFFSET = 0.5;
  /**
   * 雪尘用预生成贴图（drawImage）画，不再每颗每帧两次 arc+fill：
   * 桌面端拖拽时最多 110 颗 = 220 次路径填充，是滚球交互卡顿的主要来源之一。
   * 贴图把「冷色外圈 0.4 + 白色内芯 0.9」烘进去，逐帧只乘 fade。
   */
  const DUST_SPRITE_SIZE = 32;
  const DUST_SPRITE_OUTER_RADIUS = 14;
  const DUST_SPRITE_INNER_RADIUS = 8.5;
  const DUST_SPRITE_DRAW_SCALE =
    (1.6 * DUST_SPRITE_SIZE) / DUST_SPRITE_OUTER_RADIUS;
  /** 对象池：复用同一批雪尘对象，拖拽时不再每帧 new 对象触发 GC 抖动 */
  const dustPool: DustParticle[] = [];
  for (let i = 0; i < DUST_CAP; i++) {
    dustPool.push({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      max: 0,
      size: 0,
    });
  }
  let dustCount = 0;
  let dustSprite: HTMLCanvasElement | null = null;
  let dustSpriteStamp = -1;
  const lastBallStates = new Map<number, BallState>();
  let lastDustTime = 0;
  let lastRollX = Number.NaN;
  let lastRollActive = false;

  const randomBetween = (min: number, max: number): number =>
    min + Math.random() * (max - min);

  const removeDust = (index: number): void => {
    dustCount--;
    const removed = dustPool[index];
    dustPool[index] = dustPool[dustCount];
    dustPool[dustCount] = removed;
  };

  const spawnDust = (x: number, y: number, vx: number, vy: number): void => {
    if (dustCount >= DUST_CAP) return;
    const particle = dustPool[dustCount];
    dustCount++;
    particle.x = x;
    particle.y = y;
    particle.vx = vx;
    particle.vy = vy;
    particle.life = 0;
    particle.max = randomBetween(0.34, 0.72);
    particle.size = randomBetween(1.3, 2.8);
  };

  /** 该 x 处的积雪表面 y；不在任何积雪上返回 NaN。 */
  const pileSurfaceAt = (world: World, x: number): number => {
    for (let i = 0; i < world.piles.length; i++) {
      const pile = world.piles[i];
      if (x < pile.left || x > pile.left + pile.width) continue;
      const column = Math.min(
        pile.n - 1,
        Math.max(0, Math.floor((x - pile.left) / pile.colWidth)),
      );
      return surfaceY(pile, column);
    }
    return Number.NaN;
  };

  /** 落地 / 松手的一撮扬雪：往上炸开，落到雪面即消失 */
  const spawnDustBurst = (x: number, y: number, radius: number): void => {
    const count = 10;
    for (let i = 0; i < count; i++) {
      spawnDust(
        x + randomBetween(-radius, radius),
        y,
        randomBetween(-130, 130),
        randomBetween(-180, -70),
      );
    }
  };

  const stepDust = (world: World): void => {
    const dt = Math.min(0.05, Math.max(0, world.time - lastDustTime));
    lastDustTime = world.time;

    for (let i = dustCount - 1; i >= 0; i--) {
      const particle = dustPool[i];
      particle.life += dt;
      if (particle.life >= particle.max) {
        removeDust(i);
        continue;
      }
      particle.vx *= Math.max(0, 1 - DUST_DRAG * dt);
      particle.vy += DUST_GRAVITY * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      const floor = pileSurfaceAt(world, particle.x);
      if (Number.isFinite(floor) && particle.y >= floor - DUST_FLOOR_OFFSET) {
        removeDust(i);
      }
    }

    // 滚球扬尘：预览球每帧位移 ≥ 0.5 才喷，静止时不冒雪
    const roll = world.roll;
    if (roll.active) {
      if (!lastRollActive) {
        lastRollX = roll.x;
        // 起手先给一小撮，低帧率/快速拖动时也能看到扬雪
        spawnDust(roll.x - roll.r * 0.4, roll.y + roll.r * 0.55, -10, -110);
        spawnDust(roll.x - roll.r * 0.8, roll.y + roll.r * 0.55, -34, -150);
      }
      const dx = roll.x - lastRollX;
      if (Math.abs(dx) >= 0.5) {
        const dir = Math.sign(dx);
        // 按位移补粒子：低帧率下一次拖动可能跳很远，固定 2 颗会看不见
        const count = Math.min(8, Math.max(2, Math.ceil(Math.abs(dx) / 3)));
        for (let i = 0; i < count; i++) {
          spawnDust(
            roll.x -
              dir * roll.r * 0.7 +
              randomBetween(-roll.r * 0.4, roll.r * 0.4),
            roll.y + roll.r * 0.55,
            -dir * randomBetween(30, 110),
            randomBetween(-150, -60),
          );
        }
      }
      lastRollX = roll.x;
    } else if (lastRollActive) {
      // 松手落定：预览球位置补一小团雪尘
      spawnDustBurst(roll.x, roll.y + roll.r * 0.6, roll.r);
    }
    lastRollActive = roll.active;

    // 抛起后落地：falling → settling 时补雪尘；球保留，仍可三球堆雪人
    for (let i = 0; i < world.ballCount; i++) {
      const ball = world.balls[i];
      if (
        lastBallStates.get(ball.id) === "falling" &&
        ball.state === "settling"
      ) {
        spawnDustBurst(ball.x, ball.y + ball.r * 0.6, ball.r);
      }
      lastBallStates.set(ball.id, ball.state);
    }
    if (lastBallStates.size > world.ballCount) {
      const alive = new Set<number>();
      for (let i = 0; i < world.ballCount; i++) alive.add(world.balls[i].id);
      for (const id of lastBallStates.keys()) {
        if (!alive.has(id)) lastBallStates.delete(id);
      }
    }
  };

  const ensureDustSprite = (): HTMLCanvasElement | null => {
    if (dustSprite !== null && dustSpriteStamp === paletteStamp) {
      return dustSprite;
    }
    const canvas = document.createElement("canvas");
    canvas.width = DUST_SPRITE_SIZE;
    canvas.height = DUST_SPRITE_SIZE;
    const spriteContext = canvas.getContext("2d");
    if (spriteContext === null) return null;
    const center = DUST_SPRITE_SIZE / 2;
    spriteContext.fillStyle = currentPalette.pileEdge;
    spriteContext.globalAlpha = 0.4;
    spriteContext.beginPath();
    spriteContext.arc(center, center, DUST_SPRITE_OUTER_RADIUS, 0, TAU);
    spriteContext.fill();
    spriteContext.fillStyle = currentPalette.pileTop;
    spriteContext.globalAlpha = 0.9;
    spriteContext.beginPath();
    spriteContext.arc(center, center, DUST_SPRITE_INNER_RADIUS, 0, TAU);
    spriteContext.fill();
    spriteContext.globalAlpha = 1;
    dustSprite = canvas;
    dustSpriteStamp = paletteStamp;
    return canvas;
  };

  const drawDust = (): void => {
    if (dustCount === 0) return;
    const sprite = ensureDustSprite();
    if (sprite === null) return;
    for (let i = 0; i < dustCount; i++) {
      const particle = dustPool[i];
      const fade = 1 - particle.life / particle.max;
      const size = particle.size * DUST_SPRITE_DRAW_SCALE;
      context.globalAlpha = fade;
      context.drawImage(
        sprite,
        particle.x - size / 2,
        particle.y - size / 2,
        size,
        size,
      );
    }
    context.globalAlpha = 1;
  };

  const dropTextures = (): void => {
    textures = null;
    goldTextures = null;
    if (dustSprite !== null) {
      dustSprite.width = 0;
      dustSprite.height = 0;
      dustSprite = null;
    }
  };

  const dropPileCaches = (): void => {
    for (const cache of pileCaches.values()) {
      cache.canvas.width = 0;
      cache.canvas.height = 0;
    }
    pileCaches.clear();
  };

  const ensureTextures = (): FlakeTextures | null => {
    if (textures !== null && textures.scale === scale) return textures;
    textures = createFlakeTextures(currentPalette, scale);
    return textures;
  };

  /** 金色贴图按需生成：冬天没有金片，不该为它付三张 canvas 的成本 */
  const ensureGoldTextures = (): FlakeTextures | null => {
    if (goldTextures !== null && goldTextures.scale === scale)
      return goldTextures;
    goldTextures = createFlakeTextures(currentPalette, scale, "gold");
    return goldTextures;
  };

  const drawFlakeGroup = (
    world: World,
    group: number,
    flakeTextures: FlakeTextures,
  ): void => {
    const { items, count } = world.particles;
    // 金色贴图每组只解析一次：即使 getContext 失败，也不该每颗金片每帧重建
    let goldSet: FlakeTextures | null | undefined;
    let goldResolved = false;
    for (let i = 0; i < count; i++) {
      const particle: Particle = items[i];
      if (particle.isClump) {
        if (group !== GROUP_CLUMP) continue;
      } else if (group === GROUP_CLUMP) {
        continue;
      } else if (group === GROUP_FAR) {
        if (particle.layer !== 0 || particle.inFront) continue;
      } else if (particle.layer === 0 && !particle.inFront) {
        continue;
      }
      if (particle.gold && !goldResolved) {
        goldSet = ensureGoldTextures();
        goldResolved = true;
      }
      const set = particle.gold ? goldSet ?? flakeTextures : flakeTextures;
      const texture = set.layers[particle.layer] ?? set.layers[0];
      const size = particle.size * FLAKE_DRAW_SCALE;
      context.globalAlpha = particle.alpha;
      context.drawImage(
        texture,
        particle.x - size / 2,
        particle.y - size / 2,
        size,
        size,
      );
    }
    // 必须还原：后面的积雪 / 雪球 / 挂件都是整体绘制，会继承这里最后一片雪花的
    // alpha（0.3~1.0 且每帧不同）→ 积雪整片忽明忽暗地闪，深色下尤其明显。
    context.globalAlpha = 1;
  };

  /**
   * 只走顶边一条开放路径：列中心之间用中点二次曲线连起来。
   * 11 列直接折线相连会在浅色主题下露出多边形棱角。
   */
  const traceTopEdge = (
    off: CanvasRenderingContext2D,
    pile: Pile,
    originY: number,
    topEdge: Float32Array,
  ): void => {
    const firstY = topEdge[0] - originY;
    off.beginPath();
    off.moveTo(0, firstY);
    for (let c = 0; c < pile.n - 1; c++) {
      const x0 = columnCenterX(pile, c) - pile.left;
      const y0 = topEdge[c] - originY;
      const x1 = columnCenterX(pile, c + 1) - pile.left;
      const y1 = topEdge[c + 1] - originY;
      off.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
    }
    const lastColumn = pile.n - 1;
    off.quadraticCurveTo(
      columnCenterX(pile, lastColumn) - pile.left,
      topEdge[lastColumn] - originY,
      pile.width,
      topEdge[lastColumn] - originY,
    );
  };

  /** 画一个 pile 的积雪到离屏缓存：主体渐变 + 顶边柔化 + 接触阴影（design §6 R3）。 */
  const paintPile = (pile: Pile, cache: PileCache): void => {
    const cssHeightLocal = pile.maxHeight + pile.radius + PILE_SHADOW_HEIGHT;
    const originY = pile.top - pile.maxHeight;
    const { context: off, canvas } = cache;
    const columns = pile.n;
    if (cache.relief === null || cache.reliefColumns !== columns) {
      cache.relief = buildPileRelief(columns);
      cache.reliefColumns = columns;
    }
    if (cache.topEdge === null || cache.topEdgeColumns !== columns) {
      cache.topEdge = new Float32Array(columns);
      cache.topEdgeColumns = columns;
    }
    const relief = cache.relief;
    const topEdge = cache.topEdge;
    for (let c = 0; c < columns; c++) {
      const cover =
        pile.maxHeight > 0 ? Math.min(1, pile.h[c] / pile.maxHeight) : 0;
      const visible = Math.min(
        1,
        Math.max(0, (cover - PILE_RELIEF_START) / PILE_RELIEF_SPAN),
      );
      topEdge[c] = surfaceY(pile, c) + relief[c] * PILE_RELIEF_MAX * visible;
    }
    const pixelWidth = Math.max(1, Math.ceil(pile.width * scale));
    const pixelHeight = Math.max(1, Math.ceil(cssHeightLocal * scale));
    // 给 canvas.width/height 赋同值也会重置整张位图（规范行为）：
    // 滚球期间 pile.version 每帧变、每次都要重画，必须比较后再写
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    off.setTransform(scale, 0, 0, scale, 0, 0);
    off.clearRect(0, 0, pile.width, cssHeightLocal);

    const gradient = off.createLinearGradient(0, 0, 0, cssHeightLocal);
    gradient.addColorStop(0, currentPalette.pileTop);
    gradient.addColorStop(1, currentPalette.pileBottom);

    traceTopEdge(off, pile, originY, topEdge);
    // 底边沿容器顶边回走（含圆角下沉），而不是填到缓存底部：
    // 填到底会在直边区域多出 radius + 阴影高 的一截白色，盖住发送框顶边
    const lastColumn = pile.n - 1;
    off.lineTo(pile.width, pile.baseY[lastColumn] - originY);
    for (let c = lastColumn; c > 0; c--) {
      const x0 = columnCenterX(pile, c) - pile.left;
      const y0 = pile.baseY[c] - originY;
      const x1 = columnCenterX(pile, c - 1) - pile.left;
      const y1 = pile.baseY[c - 1] - originY;
      off.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
    }
    off.lineTo(0, pile.baseY[0] - originY);
    off.closePath();
    off.fillStyle = gradient;
    off.fill();

    // 顶边柔化：把雪面从白底里托出来，但不留轮廓线
    off.strokeStyle = currentPalette.pileEdge;
    off.lineJoin = "round";
    for (const pass of PILE_RIM_PASSES) {
      traceTopEdge(off, pile, originY, topEdge);
      off.globalAlpha = pass.alpha;
      off.lineWidth = pass.width;
      off.stroke();
    }
    off.globalAlpha = 1;

    // 接触阴影默认不画（浅色 / 深色的 pileShadow 都是 transparent，避免输入框顶边出现一条线）
    if (
      currentPalette.pileShadow !== "transparent" &&
      currentPalette.pileShadow !== ""
    ) {
      off.fillStyle = currentPalette.pileShadow;
      fillBaseBand(
        off,
        pile,
        originY,
        PILE_SHADOW_SOFT_HEIGHT,
        PILE_SHADOW_SOFT_ALPHA,
      );
      fillBaseBand(off, pile, originY, PILE_SHADOW_HEIGHT, 1);
    }
  };

  const drawPiles = (world: World): void => {
    for (const [surfaceId, cache] of pileCaches) {
      if (hasSurface(world, surfaceId)) continue;
      // 先归零再删：位图立即释放，不等 GC（sender remount 时会有短暂累积）
      cache.canvas.width = 0;
      cache.canvas.height = 0;
      pileCaches.delete(surfaceId);
    }
    for (const pile of world.piles) {
      let cache = pileCaches.get(pile.surfaceId);
      if (cache === undefined) {
        const cacheCanvas = document.createElement("canvas");
        const cacheContext = cacheCanvas.getContext("2d");
        if (cacheContext === null) continue;
        cache = {
          canvas: cacheCanvas,
          context: cacheContext,
          version: -1,
          paletteStamp: -1,
          width: 0,
          scale: 0,
          radius: 0,
          maxHeight: 0,
          relief: null,
          reliefColumns: 0,
          topEdge: null,
          topEdgeColumns: 0,
        };
        pileCaches.set(pile.surfaceId, cache);
      }
      const stale =
        cache.version !== pile.version ||
        cache.paletteStamp !== paletteStamp ||
        cache.width !== pile.width ||
        cache.scale !== scale ||
        cache.radius !== pile.radius ||
        cache.maxHeight !== pile.maxHeight;
      if (stale) {
        paintPile(pile, cache);
        cache.version = pile.version;
        cache.paletteStamp = paletteStamp;
        cache.width = pile.width;
        cache.scale = scale;
        cache.radius = pile.radius;
        cache.maxHeight = pile.maxHeight;
      }
      const cssHeightLocal = pile.maxHeight + pile.radius + PILE_SHADOW_HEIGHT;
      context.drawImage(
        cache.canvas,
        pile.left,
        pile.top - pile.maxHeight,
        pile.width,
        cssHeightLocal,
      );
    }
  };

  /**
   * 挂件串（design §19.1）：从表面顶边垂下，摆角 / 亮度都由 core 算好。
   * 彩灯 = 小圆点 + 光晕；灯笼 = 红身 + 金盖 + 金流苏。
   */
  const drawHanging = (world: World): void => {
    const wire = currentPalette.hangingWire ?? currentPalette.pileEdge;
    const bulb = currentPalette.bulb ?? currentPalette.carrotA;
    const bulbGlow = currentPalette.bulbGlow ?? currentPalette.carrotB;
    const lantern = currentPalette.lantern ?? currentPalette.scarf;
    const lanternDark = currentPalette.lanternDark ?? currentPalette.scarfDark;
    const lanternGold = currentPalette.lanternGold ?? currentPalette.carrotA;
    const bulbs = currentPalette.burst ?? [bulb];

    for (const string of world.hanging) {
      if (!string.active) continue;
      const isLantern = string.texture === "lantern";
      const length = isLantern ? 20 : 16;
      for (let i = 0; i < string.count; i++) {
        const item = string.items[i];
        const x = item.x + Math.sin(item.swing) * length;
        const y = item.y + Math.cos(item.swing) * length;

        context.globalAlpha = 0.55;
        context.strokeStyle = wire;
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(item.x, item.y);
        context.lineTo(x, y);
        context.stroke();

        if (isLantern) {
          context.globalAlpha = 0.28 * item.glow;
          context.fillStyle = lantern;
          context.beginPath();
          context.arc(x, y + 6, 9, 0, TAU);
          context.fill();

          context.globalAlpha = 1;
          context.fillStyle = lantern;
          context.beginPath();
          context.ellipse(x, y + 6, 5, 6.5, 0, 0, TAU);
          context.fill();
          context.strokeStyle = lanternDark;
          context.lineWidth = 0.8;
          context.stroke();

          context.fillStyle = lanternGold;
          context.fillRect(x - 2.5, y - 0.5, 5, 1.6);
          context.fillRect(x - 2.5, y + 11.2, 5, 1.6);
          context.strokeStyle = lanternGold;
          context.beginPath();
          context.moveTo(x, y + 12.8);
          context.lineTo(x, y + 16);
          context.stroke();
        } else {
          const color = bulbs[i % bulbs.length] ?? bulb;
          context.globalAlpha = 0.3 * item.glow;
          context.fillStyle = bulbGlow;
          context.beginPath();
          context.arc(x, y + 4, 6, 0, TAU);
          context.fill();

          context.globalAlpha = 1;
          context.fillStyle = color;
          context.beginPath();
          context.arc(x, y + 4, 2.6, 0, TAU);
          context.fill();
        }
      }
    }
    context.globalAlpha = 1;
  };

  /** 爆发（design §19.2）：礼炮 / 礼花的粒子，颜色按 colorIndex 取 5 色槽位 */
  const drawBursts = (world: World): void => {
    const colors = currentPalette.burst ?? [
      currentPalette.scarf,
      currentPalette.carrotA,
      currentPalette.ballLight,
      currentPalette.pileEdge,
      currentPalette.coal,
    ];
    for (const burst of world.bursts) {
      if (!burst.active) continue;
      for (let i = 0; i < burst.count; i++) {
        const item = burst.items[i];
        const life = item.maxLife > 0 ? 1 - item.life / item.maxLife : 0;
        if (life <= 0) continue;
        const color = colors[item.colorIndex % colors.length] ?? colors[0];
        context.fillStyle = color;
        context.globalAlpha = life * 0.22;
        context.beginPath();
        context.arc(item.x, item.y, item.size * 2.1, 0, TAU);
        context.fill();
        context.globalAlpha = life;
        context.beginPath();
        context.arc(item.x, item.y, item.size, 0, TAU);
        context.fill();
      }
    }
    context.globalAlpha = 1;
  };

  /**
   * 雪人的头：造型与开关里的小雪人（`AmbientToggle` 的 `SnowmanIcon`，viewBox 40×40）
   * 保持同一套——红帽 + 帽檐暗线 + 白绒球、带高光的圆眼、腮红、三角形胡萝卜鼻、
   * 弧形微笑、纯红围巾与垂下的一截。
   *
   * 坐标直接沿用 SVG：头心 (20, 18)、半径 11.5，按 s = r / 11.5 缩放到画布。
   * 颜色仍全部来自 palette（`--app-*` 派生），不新增色值。
   */
  const paintHead = (x: number, y: number, r: number, alpha: number): void => {
    const s = r / 11.5;
    const px = (value: number): number => x + (value - 20) * s;
    const py = (value: number): number => y + (value - 18) * s;
    context.globalAlpha = alpha;
    context.lineCap = "round";
    context.lineJoin = "round";

    // 腮红
    context.fillStyle = currentPalette.blush;
    for (const side of [-1, 1]) {
      context.beginPath();
      context.arc(px(20 + side * 6.4), py(20.4), 1.7 * s, 0, TAU);
      context.fill();
    }

    // 眼睛 + 高光
    for (const side of [-1, 1]) {
      const eyeX = px(20 + side * 3.8);
      const eyeY = py(16.4);
      context.fillStyle = currentPalette.coal;
      context.beginPath();
      context.arc(eyeX, eyeY, 1.5 * s, 0, TAU);
      context.fill();
      context.fillStyle = currentPalette.coalHi;
      context.beginPath();
      context.arc(eyeX - 0.5 * s, eyeY - 0.5 * s, 0.5 * s, 0, TAU);
      context.fill();
    }

    // 胡萝卜鼻子（三角形，与开关一致）
    context.fillStyle = currentPalette.carrotA;
    context.strokeStyle = currentPalette.carrotLine;
    context.lineWidth = Math.max(0.5, 0.5 * s);
    context.beginPath();
    context.moveTo(px(20), py(18.2));
    context.lineTo(px(27), py(19.8));
    context.lineTo(px(20), py(21.4));
    context.closePath();
    context.fill();
    context.stroke();

    // 微笑（一条弧线，替代原来的煤球点嘴）
    context.strokeStyle = currentPalette.coal;
    context.lineWidth = Math.max(1, 1.2 * s);
    context.beginPath();
    context.moveTo(px(16.5), py(22.6));
    context.quadraticCurveTo(px(20), py(25.2), px(23.5), py(22.6));
    context.stroke();

    // 围巾：绕颈一圈 + 左侧垂下的一截
    context.fillStyle = currentPalette.scarf;
    context.beginPath();
    context.moveTo(px(11.5), py(25.5));
    context.quadraticCurveTo(px(20), py(29), px(28.5), py(25.5));
    context.lineTo(px(28.5), py(29));
    context.quadraticCurveTo(px(20), py(32.2), px(11.5), py(29));
    context.closePath();
    context.fill();
    context.fillStyle = currentPalette.scarfDark;
    context.beginPath();
    context.moveTo(px(13), py(29));
    context.quadraticCurveTo(px(10), py(33), px(12.5), py(37));
    context.lineTo(px(16.5), py(36));
    context.quadraticCurveTo(px(14.5), py(32), px(16.5), py(29.5));
    context.closePath();
    context.fill();

    // 圣诞帽（带摆动）：红色帽身 + 白绒边 + 帽尖白球。帽身绕帽檐中心轻摆，
    // 相位取 world.time（只在 draw 里读、不新增 rAF / 状态）；颜色全部来自
    // palette，浅色（冷蓝雪 + 浅帽边）与深色（白雪 + 白帽边）都成立。
    const pivotY = y - r * 0.55;
    const sway =
      Math.sin(animationTime * 2.4) * 0.1 +
      Math.sin(animationTime * 4.7 + 0.6) * 0.035;
    const cosSway = Math.cos(sway);
    const sinSway = Math.sin(sway);
    const swingX = (unitX: number, unitY: number): number => {
      const dx = unitX * r;
      const dy = (unitY + 0.55) * r;
      return x + dx * cosSway - dy * sinSway;
    };
    const swingY = (unitX: number, unitY: number): number => {
      const dx = unitX * r;
      const dy = (unitY + 0.55) * r;
      return pivotY + dx * sinSway + dy * cosSway;
    };

    // 帽身
    context.fillStyle = currentPalette.scarf;
    context.beginPath();
    context.moveTo(x - r * 0.68, y - r * 0.48);
    context.quadraticCurveTo(
      swingX(-0.18, -1.32),
      swingY(-0.18, -1.32),
      swingX(0.6, -1.58),
      swingY(0.6, -1.58),
    );
    context.quadraticCurveTo(
      swingX(0.58, -0.94),
      swingY(0.58, -0.94),
      x + r * 0.64,
      y - r * 0.5,
    );
    context.closePath();
    context.fill();

    // 帽身折痕与高光（与围巾同一组红色系）
    context.strokeStyle = currentPalette.scarfDark;
    context.lineWidth = Math.max(0.8, r * 0.05);
    context.beginPath();
    context.moveTo(x + r * 0.64, y - r * 0.5);
    context.quadraticCurveTo(
      swingX(0.58, -0.94),
      swingY(0.58, -0.94),
      swingX(0.58, -1.48),
      swingY(0.58, -1.48),
    );
    context.stroke();
    context.strokeStyle = currentPalette.scarfLight;
    context.lineWidth = Math.max(0.8, r * 0.07);
    context.beginPath();
    context.moveTo(x - r * 0.46, y - r * 0.66);
    context.quadraticCurveTo(
      swingX(-0.1, -1.14),
      swingY(-0.1, -1.14),
      swingX(0.32, -1.38),
      swingY(0.32, -1.38),
    );
    context.stroke();

    // 白绒边：先描边打底再压亮色，浅色主题下也能和冷蓝雪头分开
    context.lineCap = "round";
    context.strokeStyle = currentPalette.ballStroke;
    context.lineWidth = Math.max(1.4, r * 0.34);
    context.beginPath();
    context.moveTo(x - r * 0.84, y - r * 0.43);
    context.quadraticCurveTo(x, y - r * 1.27, x + r * 0.78, y - r * 0.43);
    context.stroke();
    context.strokeStyle = currentPalette.ballLight;
    context.lineWidth = Math.max(1.1, r * 0.28);
    context.beginPath();
    context.moveTo(x - r * 0.84, y - r * 0.43);
    context.quadraticCurveTo(x, y - r * 1.27, x + r * 0.78, y - r * 0.43);
    context.stroke();

    // 帽尖白球（随帽尖一起摆）
    context.fillStyle = currentPalette.ballLight;
    context.strokeStyle = currentPalette.ballStroke;
    context.lineWidth = Math.max(0.6, r * 0.06);
    context.beginPath();
    context.arc(
      swingX(0.63, -1.7),
      swingY(0.63, -1.7),
      Math.max(1, r * 0.21),
      0,
      TAU,
    );
    context.fill();
    context.stroke();

    context.globalAlpha = 1;
  };

  /** 雪人的身体：三颗纽扣 + 两侧树枝手臂（暗面打底、亮面压一层）。 */
  const paintBody = (x: number, y: number, r: number, alpha: number): void => {
    context.globalAlpha = alpha;
    for (let k = 0; k < 3; k++) {
      const buttonY = y + r * (0.4 - k * 0.34);
      const buttonR = Math.max(1, r * 0.075);
      context.fillStyle = currentPalette.coal;
      context.beginPath();
      context.arc(x, buttonY, buttonR, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = currentPalette.coalHi;
      context.beginPath();
      context.arc(
        x - buttonR * 0.3,
        buttonY - buttonR * 0.3,
        buttonR * 0.3,
        0,
        Math.PI * 2,
      );
      context.fill();
    }

    const strokeTwigs = (color: string, lineWidth: number): void => {
      context.strokeStyle = color;
      context.lineWidth = lineWidth;
      for (const side of [-1, 1]) {
        context.beginPath();
        context.moveTo(x + side * r * 0.72, y - r * 0.08);
        context.lineTo(x + side * r * 1.5, y - r * 0.58);
        context.moveTo(x + side * r * 1.16, y - r * 0.38);
        context.lineTo(x + side * r * 1.44, y - r * 0.1);
        context.moveTo(x + side * r * 1.32, y - r * 0.49);
        context.lineTo(x + side * r * 1.62, y - r * 0.38);
        context.stroke();
      }
    };
    context.lineCap = "round";
    context.lineJoin = "round";
    strokeTwigs(currentPalette.twigDark, Math.max(2, r * 0.12));
    strokeTwigs(currentPalette.twig, Math.max(1.2, r * 0.07));
  };

  /**
   * 画一个雪球。雪球与预览球共用同一套画法，只有整体不透明度不同。
   *
   * 层内临时改 alpha 没问题（整体绘制层进入时 `globalAlpha` 已是 1），
   * 但调用方画完必须还原，否则后面的中近景雪花会继承这里的 alpha。
   */
  const paintBall = (
    x: number,
    y: number,
    r: number,
    rot: number,
    decor: BallDecor,
    alpha: number,
    darker = false,
  ): void => {
    // 接触阴影：球压在雪面上的扁椭圆（雪色主题默认 transparent，不画）
    if (
      currentPalette.pileShadow !== "transparent" &&
      currentPalette.pileShadow !== ""
    ) {
      context.globalAlpha = BALL_SHADOW_ALPHA * alpha;
      context.fillStyle = currentPalette.pileShadow;
      context.beginPath();
      context.ellipse(
        x,
        y + r * BALL_SHADOW_Y_RATIO,
        r * BALL_SHADOW_RX_RATIO,
        r * BALL_SHADOW_RY_RATIO,
        0,
        0,
        Math.PI * 2,
      );
      context.fill();
    }

    // 球体：左上打光的三段径向渐变（球最多 26 个，每球一次渐变可接受）
    const body = context.createRadialGradient(
      x + r * BALL_HIGHLIGHT_X,
      y + r * BALL_HIGHLIGHT_Y,
      r * BALL_HIGHLIGHT_R,
      x,
      y,
      r * 1.02,
    );
    body.addColorStop(
      0,
      darker ? currentPalette.ballMid : currentPalette.ballLight,
    );
    body.addColorStop(
      0.62,
      darker ? currentPalette.ballDark : currentPalette.ballMid,
    );
    body.addColorStop(1, currentPalette.ballDark);
    context.globalAlpha = alpha;
    context.fillStyle = body;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = currentPalette.ballStroke;
    context.lineWidth = 1;
    context.stroke();

    // 雪粒：随 rot 转，推球 / 滚球时看得出在滚
    if (r > BALL_SPECK_MIN_RADIUS) {
      context.fillStyle = currentPalette.ballSpeck;
      const count = Math.min(BALL_SPECK_MAX, Math.floor(r / 2));
      for (let i = 0; i < count; i++) {
        const angle = rot + i * 2.399;
        const distance = r * (0.25 + (0.6 * ((i * 37) % 10)) / 10);
        context.beginPath();
        context.arc(
          x + Math.cos(angle) * distance,
          y + Math.sin(angle) * distance,
          0.75,
          0,
          Math.PI * 2,
        );
        context.fill();
      }
    }

    // 滚动弧线：雪人部件不滚，不画
    if (decor === "none") {
      context.globalAlpha = BALL_ROLL_ARC_ALPHA * alpha;
      context.strokeStyle = currentPalette.ballStroke;
      context.lineWidth = Math.max(1, r * BALL_ROLL_ARC_WIDTH_RATIO);
      context.beginPath();
      context.arc(x, y, r * BALL_ROLL_ARC_RATIO, rot, rot + BALL_ROLL_ARC_SPAN);
      context.stroke();
    }

    if (decor === "head") paintHead(x, y, r, alpha);
    else if (decor === "body") paintBody(x, y, r, alpha);
    context.globalAlpha = 1;
  };

  /**
   * 雪球层（design §6 R1：积雪之后、中近景雪之前）。
   *
   * 先画没叠在别的球上的，再画叠着的：雪人的头才压得住身体。
   */
  const drawBalls = (world: World): void => {
    const { balls } = world;
    for (let i = 0; i < world.ballCount; i++) {
      const ball = balls[i];
      if (ball.belowId === null)
        paintBall(ball.x, ball.y, ball.r, ball.rot, ball.decor, 1);
    }
    for (let i = 0; i < world.ballCount; i++) {
      const ball = balls[i];
      if (ball.belowId !== null) {
        paintBall(ball.x, ball.y, ball.r, ball.rot, ball.decor, 1);
      }
    }
    context.globalAlpha = 1;
  };

  /** 滚新球的预览球：半透明 + 虚线圈，松手才落定（design §8）。 */
  const drawRollPreview = (world: World): void => {
    const roll = world.roll;
    if (!roll.active) return;
    paintBall(
      roll.x,
      roll.y,
      roll.r,
      roll.rot,
      "none",
      ROLL_PREVIEW_ALPHA,
      true,
    );
    context.globalAlpha = 0.9;
    context.strokeStyle = currentPalette.pileEdge;
    context.lineWidth = 1.2;
    context.setLineDash([...ROLL_PREVIEW_DASH]);
    context.beginPath();
    context.arc(roll.x, roll.y, roll.r, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;
  };

  return {
    draw(world: World): void {
      if (cssWidth <= 0 || cssHeight <= 0) return;
      animationTime = world.time;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, cssWidth, cssHeight);
      stepDust(world);

      const flakeTextures = ensureTextures();
      if (flakeTextures !== null) {
        drawFlakeGroup(world, GROUP_FAR, flakeTextures);
      }
      // 整体绘制的层一律用不透明：drawFlakeGroup 已还原，这里再挡一道，
      // 免得以后新增的层（P4 挂件与礼花）重蹈积雪闪烁的覆辙
      context.globalAlpha = 1;
      drawPiles(world);
      drawHanging(world);
      drawBalls(world);
      drawRollPreview(world);
      if (flakeTextures !== null) {
        drawFlakeGroup(world, GROUP_NEAR, flakeTextures);
        drawFlakeGroup(world, GROUP_CLUMP, flakeTextures);
      }
      drawDust();
      drawBursts(world);
      context.globalAlpha = 1;
    },

    resize(nextWidth, nextHeight, devicePixelRatio, quality): void {
      const size = resolveBackingStore(
        nextWidth,
        nextHeight,
        devicePixelRatio,
        quality,
      );
      cssWidth = nextWidth;
      cssHeight = nextHeight;
      scale = size.scale;
      // 赋同值也会重置位图，必须比较后再写
      if (canvas.width !== size.width) canvas.width = size.width;
      if (canvas.height !== size.height) canvas.height = size.height;
      // 贴图与积雪缓存都按 scale 自校验（ensureTextures / stale 判定），
      // 这里不再无条件丢弃：窗口拖拽缩放时 resize 每帧触发，
      // 重建三层雪花贴图（216 个圆）才是那次实测里最贵的一笔。
    },

    setPalette(nextPalette: SnowPalette): void {
      currentPalette = nextPalette;
      paletteStamp++;
      dropTextures();
      dropPileCaches();
    },

    dispose(): void {
      dropTextures();
      dropPileCaches();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}
