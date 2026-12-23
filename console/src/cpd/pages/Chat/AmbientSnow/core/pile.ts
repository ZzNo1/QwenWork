/**
 * 一维高度图：容量、基线、扩散、塌落、宽度重采样。
 *
 * 全部函数只吃 Pile / Surface，不碰 DOM；重采样是事件驱动的（resize / 抽屉开合），
 * 不在动画循环里跑。
 */
import {
  PILE_CAP_EDGE_SPAN,
  PILE_CAP_RADIUS_SPAN,
  PILE_COLUMN_WIDTH,
  PILE_RELAX_RATIO,
  PILE_RELAX_THRESHOLD,
  PILE_RESAMPLE_EPSILON,
  PILE_SPREAD_REACH,
  PILE_SPREAD_WEIGHTS,
} from "./config";
import { clamp } from "./math";
import type { Pile, Surface, World } from "./types";

/** 圆角处容器顶边相对 top 的下沉量（沿圆弧）。 */
function cornerDrop(radius: number, edge: number): number {
  if (radius <= 0 || edge >= radius) return 0;
  const offset = radius - edge;
  return radius - Math.sqrt(Math.max(0, radius * radius - offset * offset));
}

/** 该列的积雪容量：两端衰减；圆角处没有支撑，额外变薄。 */
function capacityAt(maxHeight: number, radius: number, edge: number): number {
  const taper = Math.min(1, edge / (maxHeight * PILE_CAP_EDGE_SPAN));
  let capacity = maxHeight * Math.sqrt(taper);
  const radiusSpan = radius * PILE_CAP_RADIUS_SPAN;
  if (radius > 0 && edge < radiusSpan) {
    capacity *= 0.5 + 0.5 * (edge / radiusSpan);
  }
  return capacity;
}

/** 列中心到最近一端的距离。 */
function edgeDistance(pile: Pile, column: number): number {
  return Math.min(column + 0.5, pile.n - column - 0.5) * pile.colWidth;
}

/**
 * 写回 Float32Array 之前先量化。
 *
 * h / caps 都是 Float32Array：直接拿 float64 的计算结果和读回来的 float32 值比较，
 * 永远「不相等」，于是 dirty 永远不会收敛（A4）、塌落每帧都在空转。
 */
function quantize(value: number): number {
  return Math.fround(value);
}

function rebuildBaseY(pile: Pile): void {
  for (let i = 0; i < pile.n; i++) {
    pile.baseY[i] = pile.top + cornerDrop(pile.radius, edgeDistance(pile, i));
  }
}

/** 重建容量并把超限的高度夹回去。caps 只在这里和 resamplePile 里改动（INV2）。 */
function rebuildCaps(pile: Pile): void {
  for (let i = 0; i < pile.n; i++) {
    pile.caps[i] = capacityAt(
      pile.maxHeight,
      pile.radius,
      edgeDistance(pile, i),
    );
    if (pile.h[i] > pile.caps[i]) pile.h[i] = pile.caps[i];
  }
}

export function createPile(surface: Surface): Pile {
  const width = Math.max(1, surface.width);
  const n = Math.max(1, Math.ceil(width / PILE_COLUMN_WIDTH));
  const pile: Pile = {
    surfaceId: surface.id,
    left: surface.left,
    top: surface.top,
    width,
    radius: Math.max(0, surface.radius),
    maxHeight: surface.maxHeight,
    n,
    colWidth: width / n,
    h: new Float32Array(n),
    caps: new Float32Array(n),
    baseY: new Float32Array(n),
    dirty: false,
    version: 0,
  };
  rebuildCaps(pile);
  rebuildBaseY(pile);
  return pile;
}

export function columnAt(pile: Pile, x: number): number {
  return clamp(Math.floor((x - pile.left) / pile.colWidth), 0, pile.n - 1);
}

export function columnCenterX(pile: Pile, column: number): number {
  return pile.left + (column + 0.5) * pile.colWidth;
}

/** 该列雪面的 y（容器顶边减去积雪高度）。 */
export function surfaceY(pile: Pile, column: number): number {
  return pile.baseY[column] - pile.h[column];
}

export function surfaceYAt(pile: Pile, x: number): number {
  return surfaceY(pile, columnAt(pile, x));
}

/**
 * 扫掠落地判定（design §5 P2）：上一帧底边在雪面之上、这一帧到了雪面之下。
 * 只认「穿越」，不认「已经在下面」——否则球会被从雪面下方吸上来（test A6）。
 */
export function crossedSurface(
  prevBottom: number,
  bottom: number,
  surfaceYValue: number,
): boolean {
  return prevBottom <= surfaceYValue && bottom >= surfaceYValue;
}

/** 雪花落定：按 11 列权重扩散，不越 caps（design §5 P3）。 */
export function addSnow(pile: Pile, column: number, amount: number): void {
  let changed = false;
  for (let offset = -PILE_SPREAD_REACH; offset <= PILE_SPREAD_REACH; offset++) {
    const i = column + offset;
    if (i < 0 || i >= pile.n) continue;
    const next = quantize(
      Math.min(
        pile.caps[i],
        pile.h[i] + amount * PILE_SPREAD_WEIGHTS[Math.abs(offset)],
      ),
    );
    if (next !== pile.h[i]) {
      pile.h[i] = next;
      changed = true;
    }
  }
  if (!changed) return;
  pile.dirty = true;
  pile.version++;
}

/** 单列直接加高（splat / 误触归还），不扩散、不越 caps。 */
export function addHeight(pile: Pile, column: number, amount: number): void {
  if (column < 0 || column >= pile.n) return;
  const next = quantize(Math.min(pile.caps[column], pile.h[column] + amount));
  if (next === pile.h[column]) return;
  pile.h[column] = next;
  pile.dirty = true;
  pile.version++;
}

/**
 * 塌落：相邻列高差超过阈值时推 30% 溢出量（design §5 P4）。
 * 本次没有任何列被改动时 dirty 置 false，调用方即可停止迭代（test A4）。
 */
export function relaxPile(pile: Pile): void {
  let changed = false;
  for (let i = 0; i < pile.n - 1; i++) {
    const delta = pile.h[i] - pile.h[i + 1];
    const excess = Math.abs(delta) - PILE_RELAX_THRESHOLD;
    if (excess <= 0) continue;
    const move = excess * PILE_RELAX_RATIO * (delta > 0 ? 1 : -1);
    const nextLeft = quantize(clamp(pile.h[i] - move, 0, pile.caps[i]));
    const nextRight = quantize(
      clamp(pile.h[i + 1] + move, 0, pile.caps[i + 1]),
    );
    if (nextLeft !== pile.h[i] || nextRight !== pile.h[i + 1]) {
      pile.h[i] = nextLeft;
      pile.h[i + 1] = nextRight;
      changed = true;
    }
  }
  pile.dirty = changed;
  if (changed) pile.version++;
}

export function clearPile(pile: Pile): void {
  pile.h.fill(0);
  pile.dirty = false;
  pile.version++;
}

/** 积雪总体积 = Σ 高度 × 列宽。test A5 / A11 / A18 的「雪量」口径。 */
export function pileVolume(pile: Pile): number {
  let sum = 0;
  for (let i = 0; i < pile.n; i++) sum += pile.h[i];
  return sum * pile.colWidth;
}

/**
 * 宽度变化时的重采样：把旧高度图按面积积分搬进新几何，雪量守恒（test A5）。
 *
 * demo 的做法是「每个新列取一个旧列」，缩窄时会丢掉约 1/3 的雪，达不到 A5 的
 * 15% 误差线，所以这里改为按比例缩放 + 面积积分：缩放后的旧列区间与新列的
 * 重叠长度决定它分到多少体积。
 */
export function resamplePile(pile: Pile, surface: Surface): void {
  const oldN = pile.n;
  const oldHeights = pile.h;
  const oldColWidth = pile.colWidth;
  const oldWidth = pile.width;

  const width = Math.max(1, surface.width);
  const n = Math.max(1, Math.ceil(width / PILE_COLUMN_WIDTH));
  pile.left = surface.left;
  pile.top = surface.top;
  pile.width = width;
  pile.radius = Math.max(0, surface.radius);
  pile.maxHeight = surface.maxHeight;
  pile.n = n;
  pile.colWidth = width / n;
  pile.h = new Float32Array(n);
  pile.caps = new Float32Array(n);
  pile.baseY = new Float32Array(n);
  rebuildCaps(pile);
  rebuildBaseY(pile);

  const scale = width / oldWidth;
  const volumePerHeight = scale * pile.colWidth;
  for (let j = 0; j < oldN; j++) {
    const height = oldHeights[j];
    if (height <= 0) continue;
    const start = j * oldColWidth * scale;
    const end = (j + 1) * oldColWidth * scale;
    let column = Math.floor(start / pile.colWidth);
    let cursor = start;
    while (cursor < end && column < n) {
      const cellEnd = Math.min(end, (column + 1) * pile.colWidth);
      const overlap = cellEnd - cursor;
      const next = pile.h[column] + (height * overlap) / volumePerHeight;
      pile.h[column] = Math.min(pile.caps[column], next);
      cursor = cellEnd;
      column++;
    }
  }
  pile.dirty = true;
  pile.version++;
}

/**
 * 把 pile 对齐到宿主最新采样的几何。
 *
 * 位置变化只重算 baseY（caps 不动，INV2）；宽度变化走体积守恒重采样；
 * 圆角 / 高度上限变化才重建 caps。宿主每帧调用一次，属于「事件驱动采样」而非
 * 动画循环内的布局读取。
 */
export function syncPileGeometry(pile: Pile, surface: Surface): void {
  const width = Math.max(1, surface.width);
  if (Math.abs(width - pile.width) > PILE_RESAMPLE_EPSILON) {
    resamplePile(pile, surface);
    return;
  }
  const shapeChanged =
    surface.radius !== pile.radius || surface.maxHeight !== pile.maxHeight;
  pile.left = surface.left;
  pile.top = surface.top;
  if (shapeChanged) {
    pile.radius = Math.max(0, surface.radius);
    pile.maxHeight = surface.maxHeight;
    rebuildCaps(pile);
    pile.dirty = true;
    pile.version++;
  }
  rebuildBaseY(pile);
}

export function findPile(world: World, surfaceId: string | null): Pile | null {
  if (surfaceId === null) return null;
  for (let i = 0; i < world.piles.length; i++) {
    if (world.piles[i].surfaceId === surfaceId) return world.piles[i];
  }
  return null;
}
