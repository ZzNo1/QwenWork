/**
 * 氛围层模拟核心的全部常量（单一真源）。
 *
 * 取值来源有三处：design v3 §5/§8/§12/§16/§19、被分析过的参照实现
 * `winter-agent-v3.html`（下称 demo），以及体验层的 `packs/`（粒子数等由 pack 注入，
 * 这里的常量只是未注入时的默认值）。前两者冲突时以 design 为准，冲突点在本文件
 * 逐条写明理由，避免下一个人以为是自己抄错了。
 */
import { winterPack } from "../packs/winter";

/* ---------------------------------------------------------------- 高度图 */

export const PILE_COLUMN_WIDTH = 3;
/** 容量两端衰减的跨度 = maxHeight × 该系数 */
export const PILE_CAP_EDGE_SPAN = 2.2;
/** 圆角影响范围 = radius × 该系数；范围内容量额外变薄（test A2） */
export const PILE_CAP_RADIUS_SPAN = 1.15;
/** 宽度变化超过该值才重采样，避免亚像素抖动反复重建 */
export const PILE_RESAMPLE_EPSILON = 1.5;
/** 相邻列高差超过该值才推雪 */
export const PILE_RELAX_THRESHOLD = 1;
/** 每次把溢出量的 30% 推给邻列 */
export const PILE_RELAX_RATIO = 0.3;
/**
 * 落地扩散权重（design §5 P3）：中心 1，±1…±5 递减，共 11 列。
 * test A3 写的是「7 列」，与 design 的 11 列不一致；按 design 实现（demo 也是 11 列）。
 */
export const PILE_SPREAD_WEIGHTS = [1, 0.78, 0.52, 0.3, 0.16, 0.08] as const;
export const PILE_SPREAD_REACH = 5;

/* ------------------------------------------------------------------ 掀雪 */

/** 整片雪滑落（会话切换）：每 2 列取一列扬起雪块，随后清空 */
export const AVALANCHE_STEP = 2;
export const AVALANCHE_MIN_SNOW = 0.5;
export const AVALANCHE_FLING_RATIO = 0.5;
export const AVALANCHE_MAX_FLING = 900;
export const AVALANCHE_VX_JITTER = 40;
export const AVALANCHE_VY_MIN = -90;
export const AVALANCHE_VY_MAX = 30;

/* ------------------------------------------------------------------ 雪球 */

export const BALL_POOL_CAPACITY = 26;
export const BALL_START_RADIUS = 4;
export const BALL_MAX_RADIUS = 26;
/** 球心在雪面上方 0.72r：贴雪面按下应被视为「滚新球」而不是抓旧球 */
export const BALL_REST_LIFT = 0.72;
/** 上层球心 = 下层球心 - r下 - r上 × 该系数 */
export const BALL_STACK_GAP = 0.82;
/** 命中容差 */
export const BALL_GRAB_REACH = 1.5;
/** y ≤ 球心 + r × 该系数 才算抓球（只抓上半部） */
export const BALL_GRAB_UPPER_RATIO = 0.35;
/** 位移小于该值视为误触 */
export const BALL_ROLL_MIN_MOVE = 14;
/** 半径没长过初始值 + 该值，同样视为误触 */
export const BALL_ROLL_MIN_GROWTH = 1.2;
/** 松手初速 = 拖拽速度 × 0.5，再夹到 ±该值（design §4） */
export const RELEASE_SPEED_RATIO = 0.5;
export const BALL_RELEASE_MAX_SPEED = 600;
/** 画布外多远算彻底离开 */
export const BALL_OUT_MARGIN = 90;

/* -------------------------------------------------------------- 取雪/推挤 */

/** 滚球吃雪比例上限：frac = min(该值, 该值 × |dx| / (1.6r))（design §5 P5） */
export const ROLL_TAKE_RATIO = 0.45;
export const ROLL_TAKE_REACH = 1.6;
/** 吃掉的雪 → 球面积增量的换算系数（design §5 P5，test A11 的守恒口径） */
export const ROLL_AREA_GAIN = 0.4;
/** 吃雪时扫过的列范围 = 球心 ± r × 该系数 */
export const ROLL_FOOTPRINT = 0.8;
/** 小于该位移不处理，避免浮点噪声 */
export const ROLL_MIN_STEP = 0.5;
/** 被推着走的球只是被挤开，吃雪比例远小于滚球（design §5 P6） */
export const PUSH_TAKE_RATIO = 0.6;
export const PUSH_AREA_GAIN = 0.8;
export const PUSH_GAIN = 0.22;
/** 球不能越过容器边界：留 r × 该系数 */
export const PUSH_EDGE_MARGIN = 0.6;
/** 目标位置越过边界超过该值 → 判为「推过边界」，改为坠落（test A12） */
export const PUSH_EDGE_TOLERANCE = 0.5;
export const PUSH_EDGE_FLING = 120;
/** 误触时把吃掉的雪摊回 5 列 */
export const ROLL_REFUND_COLUMNS = 5;
export const ROLL_REFUND_HALF = 2;
/** 松手后新球从预览位置上方落下的一小段距离 */
export const ROLL_DROP_HEIGHT = 1.1;

/* ------------------------------------------------------------------ 堆叠 */

/** dx < r下 × 该系数 + r上 × 该系数（design §5 P7） */
export const STACK_DX_LOWER = 0.95;
export const STACK_DX_UPPER = 0.35;
/** 0 < dy < r下 + r上 + 该值 */
export const STACK_DY_SLACK = 30;
/** 三球封顶：第 4 球不可叠（test A14） */
export const STACK_MAX = 3;
/** 叠球失去支撑时的速度扰动 */
export const STACK_BREAK_JITTER = 50;
export const STACK_BREAK_VY_MIN = 30;
export const STACK_BREAK_VY_MAX = 90;

/* -------------------------------------------------------------- 坠落/splat */

/** design §5 P9。demo 用 1500，按 design 取 1600 */
export const GRAVITY = 1600;
/** 砸进雪面的量 = πr² × 该系数 / 列宽（design §5 P8，test A16） */
export const SPLAT_AREA_RATIO = 0.7;
/**
 * splat 5 列的分配比 3:2:1:2:3（design §5 P8），按和 11 归一。
 * demo 写的是 (3-|o|)/5，和为 1.8，总量会超标 80%，这里按 design 的归一口径实现。
 */
export const SPLAT_WEIGHTS = [3, 2, 1, 2, 3] as const;
export const SPLAT_WEIGHT_SUM = 11;
export const SPLAT_HALF_WIDTH = 2;
export const SPLAT_CLUMP_MAX = 12;
export const SPLAT_CLUMP_PER_RADIUS = 0.6;
export const SPLAT_CLUMP_BASE = 2;
/** 落定耗时（design §4：settling → t ≥ 0.2s → idle） */
export const SETTLE_DURATION = 0.2;
export const SETTLE_CLUMPS = 5;

/* -------------------------------------------------------------- 滚雪带/命中 */

/** 可滚区域：y ∈ [surfaceTop - 16, surfaceTop - 4]，与手柄 12px 条带零重叠 */
export const ROLL_BAND_ABOVE = 16;
export const ROLL_BAND_BELOW = 4;
/** 该列至少这么厚才滚得起来 */
export const ROLL_MIN_SNOW = 1.5;

/* ------------------------------------------------------------------ 粒子 */

export interface ParticleLayerSpec {
  size: readonly [number, number];
  speed: readonly [number, number];
  alpha: readonly [number, number];
  sway: readonly [number, number];
  wind: number;
}

/** 三层视差：远 / 中 / 近 */
export const PARTICLE_LAYERS: readonly ParticleLayerSpec[] = [
  {
    size: [1.5, 2.7],
    speed: [26, 48],
    alpha: [0.3, 0.5],
    sway: [5, 10],
    wind: 0.5,
  },
  {
    size: [2.7, 4.5],
    speed: [50, 82],
    alpha: [0.58, 0.8],
    sway: [9, 16],
    wind: 0.8,
  },
  {
    size: [4.5, 7.2],
    speed: [88, 130],
    alpha: [0.84, 1.0],
    sway: [14, 24],
    wind: 1.1,
  },
];
/** 层分配累积概率：40% / 28% / 32%（test A7） */
export const LAYER_CUMULATIVE = [0.4, 0.68] as const;
export const PARTICLE_IN_FRONT_CHANCE = 0.22;
export const SWAY_FREQ_MIN = 0.7;
export const SWAY_FREQ_MAX = 1.7;
export const TAU = Math.PI * 2;
/** 阵风三项叠加 */
export const WIND_TERMS = [
  { amplitude: 14, frequency: 0.11, phase: 0 },
  { amplitude: 9, frequency: 0.37, phase: 1.3 },
  { amplitude: 6, frequency: 0.9, phase: 0.4 },
] as const;
/** 横向循环的越界余量 */
export const PARTICLE_WRAP_MARGIN = 12;
export const SPAWN_ABOVE_MIN = 10;
export const SPAWN_ABOVE_MAX = 70;
export const SPAWN_PRIMED_MARGIN = 40;
/**
 * 轻 / 标准两档基准粒子数（决策 7）。
 *
 * 真源在 winter 包：生产路径由宿主把 pack 的 count 注入 WorldOptions（P4a），
 * 这两个常量只作为「未注入 pack」（core 单测）的默认值，避免两份数字漂移。
 */
export const PARTICLE_COUNT_LIGHT = winterPack.particle.count.light;
export const PARTICLE_COUNT_STANDARD = winterPack.particle.count.standard;
/** 雪块上限（demo 220；design 未给，沿用） */
export const CLUMP_MAX = 220;
export const PARTICLE_POOL_CAPACITY = PARTICLE_COUNT_STANDARD + CLUMP_MAX;
export const CLUMP_SIZE = [2.2, 4.6] as const;
export const CLUMP_ALPHA = 0.92;
export const CLUMP_AIR_DRAG = 1.2;
export const CLUMP_OUT_MARGIN = 20;
/** 一片雪花落定后贡献的高度 = max(DEPOSIT_MIN, size × 0.2) × DEPOSIT_GAIN */
export const DEPOSIT_MIN_HEIGHT = 0.5;
export const DEPOSIT_SIZE_RATIO = 0.2;
export const DEPOSIT_GAIN = 3.2;
export const CLUMP_DEPOSIT = 1.6;

/* -------------------------------------------------------------- 固定步长 */

/** design §5 P1：1/60 固定步长 + 累加器 */
export const FIXED_STEP = 1 / 60;
export const MAX_FRAME_DT = 0.05;
export const MAX_STEPS_PER_FRAME = 3;

/* ------------------------------------------------------------------ 挂件 */

export const HANGING_MAX_STRINGS = 2;
export const HANGING_MAX_ITEMS = 12;
/** 中心避让宽度（握把 56 + 左右各 4），design §18.4 */
export const GRIP_SAFE_WIDTH = 64;
/** swing = 0.9 · e^(-4τ) · sin(13τ)，1.4s 收敛（design §19.1） */
export const HANGING_SWING_AMP = 0.9;
export const HANGING_SWING_DECAY = 4;
export const HANGING_SWING_FREQ = 13;
/** 逐件点亮：第 i 件在 hungAt + i × 15ms 开始，80ms 淡入 */
export const HANGING_LIGHT_INTERVAL = 0.015;
export const HANGING_FADE = 0.08;
/** 呼吸 k = 0.75 + 0.25 · sin(t · speed + phase) */
export const HANGING_BREATH_BASE = 0.75;
export const HANGING_BREATH_AMP = 0.25;
export const HANGING_SPEED_MIN = 1.2;
export const HANGING_SPEED_MAX = 3.0;

/* ------------------------------------------------------------------ 爆发 */

export const BURST_MAX_GROUPS = 3;
/** 同时 ≤ 3 组、总粒子 ≤ 240（design §19.2），超出丢弃最旧 */
export const BURST_MAX_PARTICLES = 240;
export const BURST_GROUP_CAPACITY = BURST_MAX_PARTICLES / BURST_MAX_GROUPS;
export const CANNON_PER_CORNER = 28;
export const CANNON_SPEED = [400, 700] as const;
export const CANNON_GRAVITY = 900;
export const CANNON_LIFE = [1.2, 2.0] as const;
/** 礼炮扇形：从底角向上，角度自水平线起算 */
export const CANNON_ANGLE_MIN = 0.96;
export const CANNON_ANGLE_MAX = 1.48;
export const CANNON_SPIN = [-9, 9] as const;
export const FIREWORK_MAIN_COUNT = [24, 36] as const;
export const FIREWORK_SPEED = [180, 320] as const;
export const FIREWORK_GRAVITY = 500;
/** design §19.2 未给礼花主粒子寿命，按与礼炮同量级取 */
export const FIREWORK_LIFE = [1.0, 1.6] as const;
export const FIREWORK_SECONDARY_DELAY = 0.35;
export const FIREWORK_SECONDARY_SPEED = [60, 140] as const;
export const FIREWORK_SECONDARY_LIFE = [0.5, 0.9] as const;
export const BURST_SIZE = [2.4, 4.8] as const;
export const BURST_COLORS = 5;

/* ------------------------------------------------------------------ 降档 */

/**
 * design §12 / §16.3。test A20 写「连续 60 帧」，design 写 30 帧窗口：
 * 按 design 取 30 —— A20 在第 30 帧就已降档，断言仍成立。
 *
 * 2026-12-17 Electron 桌面端优化（design §0.13）：
 * - 限帧阈值 6 → 12ms：桌面端常见单帧 6~8ms 仍能稳 60fps，旧阈值会跳到 30fps 且
 *   原来「<3ms 才恢复」在 4~8ms 环境里永远达不成 → 永久卡顿；
 * - 过载阈值 18ms 独立出来：降到轻档后仍 >18ms 才建议关闭，不再在 9ms 就熄火；
 * - 帧率恢复改 <9ms 连续 60 帧（与 12ms 触发留 3ms 回差），强度恢复仍 <3ms×120。
 */
export const FRAME_COST_FPS_CAP_MS = 12;
export const FRAME_COST_DOWNGRADE_MS = 8;
export const FRAME_COST_OVERLOAD_MS = 18;
export const FRAME_COST_RECOVER_MS = 3;
export const FRAME_COST_PACING_RECOVER_MS = 9;
export const DOWNGRADE_STREAK_FRAMES = 30;
export const RECOVER_STREAK_FRAMES = 120;
export const PACING_RECOVER_STREAK_FRAMES = 60;
