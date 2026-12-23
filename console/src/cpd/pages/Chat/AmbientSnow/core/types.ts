/**
 * 氛围层模拟核心的数据模型。
 *
 * 全部坐标都是「画布局部 CSS px」：宿主在采样时把 DOM 几何换算成 Surface 传进来，
 * core 内部不读 DOM、不碰画布、不取系统时间（INV3），因此可以在 jsdom 下用固定帧
 * 做确定性断言。
 */
import type { Rng } from "./rng";

/** 可积雪的表面。本期只有发送框顶边（design §4）。 */
export interface Surface {
  id: string;
  left: number;
  top: number;
  width: number;
  /** 左上圆角半径 */
  radius: number;
  /** 积雪高度上限 */
  maxHeight: number;
  /**
   * 拖拽握把挖槽。只有 design §18.2 的 Plan B 才启用；EX1 叠放实验结论出来前
   * core 不消费这个字段（Plan A 下画布 z-index < 20，握把天然浮在雪层之上）。
   */
  notch: { x: number; width: number; depth: number } | null;
}

/** 一维高度图（把雪降维成每列一个高度）。 */
export interface Pile {
  surfaceId: string;
  left: number;
  top: number;
  width: number;
  radius: number;
  maxHeight: number;
  /** 列数 */
  n: number;
  /** 单列宽度 = width / n */
  colWidth: number;
  /** 每列当前积雪高度 */
  h: Float32Array;
  /** 每列容量上限：两端衰减 + 圆角减半。只在重建 / notch 变化时改动（INV2） */
  caps: Float32Array;
  /** 每列容器顶边的真实 y（圆角处向下弯） */
  baseY: Float32Array;
  /** 是否有列在上一步被改动；塌落收敛后置 false 即停止迭代（design §5 P4） */
  dirty: boolean;
  /**
   * 高度图内容版本号：任何改动高度的操作都会自增。
   *
   * 渲染层的积雪离屏缓存靠它判断失效 —— `dirty` 不能用：它在每步末尾被
   * relaxPile 消费掉，渲染时读到的永远是 false。
   */
  version: number;
}

export type BallState =
  | "idle"
  | "dragging"
  | "stacked"
  | "falling"
  | "settling";
export type BallDecor = "none" | "body" | "head";

export interface Ball {
  /** 池槽位编号，创建时固定；belowId / drag 靠它引用，不受换位删除影响 */
  id: number;
  state: BallState;
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  rot: number;
  /** 只存 id 不存对象引用（design §11 缺陷 2）；null 表示不在任何表面上 */
  surfaceId: string | null;
  belowId: number | null;
  decor: BallDecor;
  /** settling 计时 */
  settleT: number;
  /** settling 起点 y（落地瞬间的 y），用于缓出落到雪面 */
  settleFromY: number;
  /** 上一帧 y，扫掠落地判定用 */
  prevY: number;
}

export interface Particle {
  x: number;
  y: number;
  prevY: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  swayFreq: number;
  swayAmp: number;
  phase: number;
  windFactor: number;
  /** 0 远景 / 1 中景 / 2 近景 */
  layer: number;
  /** 远景里有一部分粒子画在雪层前面，且永不沉积（test A8） */
  inFront: boolean;
  /** 雪块：掀雪 / 落地溅起的碎雪，受重力且会沉积 */
  isClump: boolean;
  /** 金色亮片（元旦偶发 / 春节金箔）；贴图与白雪不同 */
  gold: boolean;
}

/** 粒子对象池。items 一次分配满，之后只换位不新建（INV3）。 */
export interface ParticlePool {
  items: Particle[];
  /** 活跃区间 [0, count) */
  count: number;
  flakeCount: number;
  clumpCount: number;
  /** 首帧铺满全屏后置 true，之后只在屏幕上方生成 */
  primed: boolean;
}

/** 滚新雪球时的预览球：松手才落定（design §8）。 */
export interface RollPreview {
  active: boolean;
  surfaceId: string;
  x: number;
  y: number;
  r: number;
  area: number;
  /** 累计吃掉的雪（高度和） */
  collected: number;
  /** 累计拖动距离 */
  moved: number;
  startX: number;
  startY: number;
  rot: number;
  dir: number;
  /** 被推不动的球顶回来过：此时半径长不大，但拖动距离够就算数 */
  blocked: boolean;
}

export interface DragState {
  ballId: number | null;
  offX: number;
  offY: number;
  velX: number;
  velY: number;
}

/**
 * 宿主每帧传入的指针快照。core 只在 step 里读它，不订阅任何事件，
 * 这样「与消息数无关」「零订阅」两条承诺都不会被指针监听打破。
 */
export interface PointerInput {
  x: number;
  y: number;
  isDown: boolean;
  /** 触屏默认不滚球也不抓球，避免与滚动冲突（design §8） */
  isTouch: boolean;
  /** 宿主判定命中排除项（拖拽手柄 / 手柄拖拽中 / 表单控件）→ 不接管 */
  blocked: boolean;
}

export interface HangingItem {
  x: number;
  y: number;
  /** 挂上时刻（世界时间） */
  hungAt: number;
  phase: number;
  speed: number;
  index: number;
  /** 当前摆角，由 stepHanging 写入，render 只读 */
  swing: number;
  /** 当前亮度 0..1，由 stepHanging 写入 */
  glow: number;
}

export interface HangingString {
  active: boolean;
  surfaceId: string;
  /** 挂什么：彩灯（元旦）/ 红灯笼（春节） */
  texture: "lantern" | "bulb";
  items: HangingItem[];
  count: number;
}

export type BurstKind = "cannon" | "firework";

export interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  life: number;
  maxLife: number;
  size: number;
  colorIndex: number;
  /** 延迟生效（礼花二次微粒子 0.35s 后才炸） */
  delay: number;
}

export interface Burst {
  active: boolean;
  kind: BurstKind;
  age: number;
  x: number;
  y: number;
  items: BurstParticle[];
  count: number;
}

export type QualityLevel = "light" | "standard";

/** 各强度档的基准粒子数（由 pack 注入） */
export interface ParticleTarget {
  light: number;
  standard: number;
}

export interface World {
  width: number;
  height: number;
  /** 模拟时间（秒）。只由固定步长累加，不读系统时钟 */
  time: number;
  /** 固定步长累加器 */
  acc: number;
  paused: boolean;
  /** releaseWorld 之后置 true，step 变 no-op */
  released: boolean;
  quality: QualityLevel;
  /**
   * 各强度档的基准粒子数。生产路径由宿主从 pack 注入；null 表示未注入
   * （core 单测），回落到 config 的默认值。
   */
  particleTarget: ParticleTarget | null;
  /** 金色亮片占比 0..1（pack 注入；0 时 spawnFlake 不多摇随机数，A 组确定性不变） */
  goldChance: number;
  /** 挂件数量（pack 注入；0 = 不挂） */
  hangingCount: number;
  /** 挂件类型：彩灯 / 红灯笼 */
  hangingTexture: "lantern" | "bulb";
  rng: Rng;
  piles: Pile[];
  particles: ParticlePool;
  balls: Ball[];
  /** 活跃区间 [0, ballCount) */
  ballCount: number;
  roll: RollPreview;
  drag: DragState;
  pointer: PointerInput;
  pointerWasDown: boolean;
  hanging: HangingString[];
  bursts: Burst[];
  /** 堆成雪人时放哪种爆发；null = 不放（winter 包） */
  snowmanBurst: BurstKind | null;
}
