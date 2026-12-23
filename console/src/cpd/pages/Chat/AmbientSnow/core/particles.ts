/**
 * 飘雪粒子：三层视差、阵风、横向循环、落地沉积。
 *
 * design §3 的 core 清单漏了这个子系统，但积雪的雪从哪来、落多少、怎么沉积全靠它，
 * 且 test A7 / A8 / A18 / A20 都直接依赖，所以补成独立模块。
 *
 * 全部粒子来自对象池：step 里只换位、不新建对象（INV3）。
 */
import {
  CLUMP_AIR_DRAG,
  CLUMP_ALPHA,
  CLUMP_DEPOSIT,
  CLUMP_MAX,
  CLUMP_OUT_MARGIN,
  CLUMP_SIZE,
  DEPOSIT_GAIN,
  DEPOSIT_MIN_HEIGHT,
  DEPOSIT_SIZE_RATIO,
  GRAVITY,
  LAYER_CUMULATIVE,
  PARTICLE_COUNT_LIGHT,
  PARTICLE_COUNT_STANDARD,
  PARTICLE_IN_FRONT_CHANCE,
  PARTICLE_LAYERS,
  PARTICLE_POOL_CAPACITY,
  PARTICLE_WRAP_MARGIN,
  SPAWN_ABOVE_MAX,
  SPAWN_ABOVE_MIN,
  SPAWN_PRIMED_MARGIN,
  SWAY_FREQ_MAX,
  SWAY_FREQ_MIN,
  TAU,
  WIND_TERMS,
} from "./config";
import { addSnow, columnAt, crossedSurface, surfaceY } from "./pile";
import { randomRange } from "./rng";
import type {
  Particle,
  ParticlePool,
  Pile,
  QualityLevel,
  World,
} from "./types";

function createParticle(): Particle {
  return {
    x: 0,
    y: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    size: 0,
    alpha: 0,
    swayFreq: 0,
    swayAmp: 0,
    phase: 0,
    windFactor: 0,
    layer: 0,
    inFront: false,
    isClump: false,
    gold: false,
  };
}

export function createParticlePool(): ParticlePool {
  const items: Particle[] = [];
  for (let i = 0; i < PARTICLE_POOL_CAPACITY; i++) items.push(createParticle());
  return { items, count: 0, flakeCount: 0, clumpCount: 0, primed: false };
}

/**
 * 目标粒子数 = 档位基准（轻 90 / 标准 180，决策 7）。
 *
 * 这是**未注入 pack 时**的默认口径；生产路径由宿主把 pack 的 count 注入
 * `World.particleTarget`（P4a），调密度改 winter 包的 `particle.count` 即可。
 *
 * design §12 另给了「按面积 min(320, max(60, area/9000))」的口径，在 1200×600 的
 * 典型聊天区算出 80，与决策 7 的 180 冲突，而 A20 又要求降档后粒子数必须下降。
 * 三者无法同时满足，这里取档位基准，理由：
 * ① 决策 7 是拍板过的默认体验，§12 的性能预算也是按 180 粒子定的；
 * ② 面积公式在目标用户群（1080p 聊天区）永远只会把标准档压到 80，达不到设计意图；
 * ③ 面积公式因此未实现（常量已删），若将来要按面积限流，作为独立需求补。
 */
export function particleTargetCount(level: QualityLevel): number {
  return level === "standard" ? PARTICLE_COUNT_STANDARD : PARTICLE_COUNT_LIGHT;
}

/** 阵风：三项正弦叠加。 */
export function windAt(time: number): number {
  let wind = 0;
  for (let i = 0; i < WIND_TERMS.length; i++) {
    const term = WIND_TERMS[i];
    wind += term.amplitude * Math.sin(time * term.frequency + term.phase);
  }
  return wind;
}

/** 换位删除：把末尾粒子挪进空位，被删对象留在池尾复用。 */
function recycleAt(pool: ParticlePool, index: number): void {
  const last = pool.count - 1;
  const removed = pool.items[index];
  if (removed.isClump) pool.clumpCount--;
  else pool.flakeCount--;
  pool.items[index] = pool.items[last];
  pool.items[last] = removed;
  pool.count--;
}

function recycleOneFlake(pool: ParticlePool): boolean {
  for (let i = pool.count - 1; i >= 0; i--) {
    if (!pool.items[i].isClump) {
      recycleAt(pool, i);
      return true;
    }
  }
  return false;
}

/** 铺一片雪花。层分配 40/28/32（test A7）。池满时返回 false。 */
export function spawnFlake(world: World): boolean {
  const pool = world.particles;
  if (pool.count >= PARTICLE_POOL_CAPACITY) return false;
  const particle = pool.items[pool.count];
  const roll = world.rng.next();
  const layer =
    roll < LAYER_CUMULATIVE[0] ? 0 : roll < LAYER_CUMULATIVE[1] ? 1 : 2;
  const spec = PARTICLE_LAYERS[layer];
  particle.layer = layer;
  particle.size = randomRange(world.rng, spec.size[0], spec.size[1]);
  particle.alpha = randomRange(world.rng, spec.alpha[0], spec.alpha[1]);
  particle.vy = randomRange(world.rng, spec.speed[0], spec.speed[1]);
  particle.swayAmp = randomRange(world.rng, spec.sway[0], spec.sway[1]);
  particle.swayFreq = randomRange(world.rng, SWAY_FREQ_MIN, SWAY_FREQ_MAX);
  particle.phase = randomRange(world.rng, 0, TAU);
  particle.windFactor = spec.wind;
  particle.x = randomRange(world.rng, 0, world.width);
  particle.y = pool.primed
    ? -randomRange(world.rng, SPAWN_ABOVE_MIN, SPAWN_ABOVE_MAX)
    : randomRange(world.rng, -SPAWN_PRIMED_MARGIN, world.height);
  particle.prevY = particle.y;
  particle.vx = 0;
  particle.isClump = false;
  particle.inFront = layer === 0 && world.rng.next() < PARTICLE_IN_FRONT_CHANCE;
  // 只在 pack 开了金色亮片时才多摇一次：默认 0 不消耗随机数，A 组确定性不变
  particle.gold = world.goldChance > 0 && world.rng.next() < world.goldChance;
  pool.count++;
  pool.flakeCount++;
  return true;
}

/** 雪块：掀雪 / 落地溅起的碎雪，受重力且会沉积。 */
export function spawnClump(
  world: World,
  x: number,
  y: number,
  vx: number,
  vy: number,
): boolean {
  const pool = world.particles;
  if (pool.count >= PARTICLE_POOL_CAPACITY || pool.clumpCount >= CLUMP_MAX) {
    return false;
  }
  const particle = pool.items[pool.count];
  particle.x = x;
  particle.y = y;
  particle.prevY = y;
  particle.vx = vx;
  particle.vy = vy;
  particle.size = randomRange(world.rng, CLUMP_SIZE[0], CLUMP_SIZE[1]);
  particle.alpha = CLUMP_ALPHA;
  particle.layer = 2;
  particle.isClump = true;
  particle.inFront = true;
  particle.gold = false;
  particle.swayAmp = 0;
  particle.swayFreq = 0;
  particle.phase = 0;
  particle.windFactor = 0;
  pool.count++;
  pool.clumpCount++;
  return true;
}

/**
 * 这颗粒子这一步是否会落在某个表面上；inFront 的粒子永远返回 null（test A8）。
 * step 与测试共用这一个判定，避免两处各写一遍「穿越雪面」的逻辑。
 */
export function findDepositPile(world: World, particle: Particle): Pile | null {
  if (particle.inFront && !particle.isClump) return null;
  for (let i = 0; i < world.piles.length; i++) {
    const pile = world.piles[i];
    if (particle.x < pile.left || particle.x > pile.left + pile.width) continue;
    const column = columnAt(pile, particle.x);
    if (!crossedSurface(particle.prevY, particle.y, surfaceY(pile, column))) {
      continue;
    }
    return pile;
  }
  return null;
}

function deposit(world: World, particle: Particle, amount: number): boolean {
  const pile = findDepositPile(world, particle);
  if (pile === null) return false;
  addSnow(pile, columnAt(pile, particle.x), amount);
  return true;
}

function stepClump(
  world: World,
  particle: Particle,
  index: number,
  dt: number,
): void {
  particle.vy += GRAVITY * dt;
  particle.vx *= Math.max(0, 1 - CLUMP_AIR_DRAG * dt);
  particle.x += particle.vx * dt;
  particle.y += particle.vy * dt;
  if (
    particle.y > world.height + CLUMP_OUT_MARGIN ||
    particle.x < -CLUMP_OUT_MARGIN ||
    particle.x > world.width + CLUMP_OUT_MARGIN
  ) {
    recycleAt(world.particles, index);
    return;
  }
  if (deposit(world, particle, CLUMP_DEPOSIT)) {
    recycleAt(world.particles, index);
  }
}

/** 一片雪花落定后贡献的高度。 */
export function flakeDepositAmount(particle: Particle): number {
  return (
    Math.max(DEPOSIT_MIN_HEIGHT, particle.size * DEPOSIT_SIZE_RATIO) *
    DEPOSIT_GAIN
  );
}

export function stepParticles(world: World, dt: number): void {
  const pool = world.particles;
  // pack 注入了按档位粒子数就用它；null（core 单测）回落默认值
  const target =
    world.particleTarget === null
      ? particleTargetCount(world.quality)
      : world.particleTarget[world.quality];
  while (pool.flakeCount < target && spawnFlake(world)) {
    // 铺到目标数为止；池满时 spawnFlake 返回 false 自然收手
  }
  while (pool.flakeCount > target && recycleOneFlake(pool)) {
    // 降档时把多出来的雪花收掉
  }
  pool.primed = true;

  const wind = windAt(world.time);
  for (let i = pool.count - 1; i >= 0; i--) {
    const particle = pool.items[i];
    particle.prevY = particle.y;
    if (particle.isClump) {
      stepClump(world, particle, i, dt);
      continue;
    }
    const sway =
      Math.sin(world.time * particle.swayFreq + particle.phase) *
      particle.swayAmp;
    particle.x += (wind * particle.windFactor + sway) * dt;
    particle.y += particle.vy * dt;
    if (particle.x < -PARTICLE_WRAP_MARGIN) {
      particle.x = world.width + PARTICLE_WRAP_MARGIN;
    } else if (particle.x > world.width + PARTICLE_WRAP_MARGIN) {
      particle.x = -PARTICLE_WRAP_MARGIN;
    }
    if (deposit(world, particle, flakeDepositAmount(particle))) {
      recycleAt(pool, i);
      continue;
    }
    if (particle.y > world.height + PARTICLE_WRAP_MARGIN) {
      recycleAt(pool, i);
    }
  }
}

export function clearParticles(world: World): void {
  const pool = world.particles;
  pool.count = 0;
  pool.flakeCount = 0;
  pool.clumpCount = 0;
  pool.primed = false;
}
