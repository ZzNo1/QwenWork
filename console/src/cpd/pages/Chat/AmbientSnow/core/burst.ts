/**
 * 爆发（礼炮 / 礼花）：一次性粒子（design §19.2）。
 *
 * 同时最多 3 组、总粒子 240（3 × 80 槽位），超出时丢弃最旧的一组。
 * 粒子全部来自预分配槽位，step 内不新建对象（INV3）。
 */
import {
  BURST_COLORS,
  BURST_GROUP_CAPACITY,
  BURST_MAX_GROUPS,
  BURST_SIZE,
  CANNON_ANGLE_MAX,
  CANNON_ANGLE_MIN,
  CANNON_GRAVITY,
  CANNON_LIFE,
  CANNON_PER_CORNER,
  CANNON_SPEED,
  CANNON_SPIN,
  FIREWORK_GRAVITY,
  FIREWORK_LIFE,
  FIREWORK_MAIN_COUNT,
  FIREWORK_SECONDARY_DELAY,
  FIREWORK_SECONDARY_LIFE,
  FIREWORK_SECONDARY_SPEED,
  FIREWORK_SPEED,
  TAU,
} from "./config";
import { randomRange } from "./rng";
import type { Burst, BurstKind, BurstParticle, World } from "./types";

function createParticle(): BurstParticle {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    rot: 0,
    spin: 0,
    life: 0,
    maxLife: 0,
    size: 0,
    colorIndex: 0,
    delay: 0,
  };
}

function createBurst(): Burst {
  const items: BurstParticle[] = [];
  for (let i = 0; i < BURST_GROUP_CAPACITY; i++) items.push(createParticle());
  return { active: false, kind: "cannon", age: 0, x: 0, y: 0, items, count: 0 };
}

export function createBursts(): Burst[] {
  const bursts: Burst[] = [];
  for (let i = 0; i < BURST_MAX_GROUPS; i++) bursts.push(createBurst());
  return bursts;
}

function claimSlot(world: World): Burst {
  let oldest = world.bursts[0];
  for (let i = 0; i < world.bursts.length; i++) {
    const burst = world.bursts[i];
    if (!burst.active) return burst;
    if (burst.age > oldest.age) oldest = burst;
  }
  // 三组都在跑：丢弃最旧的一组（design §19.2）
  oldest.count = 0;
  return oldest;
}

/**
 * 礼炮：画布底部两角向上扇形喷射（design §19.2）。x / y 传的是触发点，
 * 礼炮不看它——形态固定在两角；礼花才用触发点做炸心。
 */
function fillCannon(world: World, burst: Burst): void {
  for (let side = 0; side < 2; side++) {
    const originX = side === 0 ? 0 : world.width;
    const direction = side === 0 ? 1 : -1;
    for (let i = 0; i < CANNON_PER_CORNER; i++) {
      if (burst.count >= BURST_GROUP_CAPACITY) return;
      const item = burst.items[burst.count];
      const ratio = (i + 0.5) / CANNON_PER_CORNER;
      const angle =
        CANNON_ANGLE_MIN + (CANNON_ANGLE_MAX - CANNON_ANGLE_MIN) * ratio;
      const speed = randomRange(world.rng, CANNON_SPEED[0], CANNON_SPEED[1]);
      item.x = originX;
      item.y = world.height;
      item.vx = direction * speed * Math.cos(angle);
      item.vy = -speed * Math.sin(angle);
      item.rot = 0;
      item.spin = randomRange(world.rng, CANNON_SPIN[0], CANNON_SPIN[1]);
      item.life = 0;
      item.maxLife = randomRange(world.rng, CANNON_LIFE[0], CANNON_LIFE[1]);
      item.size = randomRange(world.rng, BURST_SIZE[0], BURST_SIZE[1]);
      item.colorIndex = Math.floor(world.rng.next() * BURST_COLORS);
      item.delay = 0;
      burst.count++;
    }
  }
}

/** 礼花：空中一点径向炸开，0.35s 后二次微粒子再爆一轮。 */
function fillFirework(world: World, burst: Burst): void {
  const mainCount = Math.round(
    randomRange(world.rng, FIREWORK_MAIN_COUNT[0], FIREWORK_MAIN_COUNT[1]),
  );
  for (let i = 0; i < mainCount; i++) {
    if (burst.count >= BURST_GROUP_CAPACITY) return;
    const item = burst.items[burst.count];
    const angle = (TAU * i) / mainCount;
    const speed = randomRange(world.rng, FIREWORK_SPEED[0], FIREWORK_SPEED[1]);
    item.x = burst.x;
    item.y = burst.y;
    item.vx = speed * Math.cos(angle);
    item.vy = speed * Math.sin(angle);
    item.rot = 0;
    item.spin = randomRange(world.rng, CANNON_SPIN[0], CANNON_SPIN[1]);
    item.life = 0;
    item.maxLife = randomRange(world.rng, FIREWORK_LIFE[0], FIREWORK_LIFE[1]);
    item.size = randomRange(world.rng, BURST_SIZE[0], BURST_SIZE[1]);
    item.colorIndex = Math.floor(world.rng.next() * BURST_COLORS);
    item.delay = 0;
    burst.count++;
  }
  for (let i = 0; i < mainCount; i++) {
    if (burst.count >= BURST_GROUP_CAPACITY) return;
    const item = burst.items[burst.count];
    const angle = (TAU * (i + 0.5)) / mainCount;
    const speed = randomRange(
      world.rng,
      FIREWORK_SECONDARY_SPEED[0],
      FIREWORK_SECONDARY_SPEED[1],
    );
    item.x = burst.x;
    item.y = burst.y;
    item.vx = speed * Math.cos(angle);
    item.vy = speed * Math.sin(angle);
    item.rot = 0;
    item.spin = randomRange(world.rng, CANNON_SPIN[0], CANNON_SPIN[1]);
    item.life = 0;
    item.maxLife = randomRange(
      world.rng,
      FIREWORK_SECONDARY_LIFE[0],
      FIREWORK_SECONDARY_LIFE[1],
    );
    item.size = randomRange(world.rng, BURST_SIZE[0], BURST_SIZE[1]);
    item.colorIndex = Math.floor(world.rng.next() * BURST_COLORS);
    item.delay = FIREWORK_SECONDARY_DELAY;
    burst.count++;
  }
}

export function spawnBurst(
  world: World,
  kind: BurstKind,
  x: number,
  y: number,
): boolean {
  const burst = claimSlot(world);
  burst.active = true;
  burst.kind = kind;
  burst.age = 0;
  burst.x = x;
  burst.y = y;
  burst.count = 0;
  if (kind === "cannon") fillCannon(world, burst);
  else fillFirework(world, burst);
  return burst.count > 0;
}

export function stepBursts(world: World, dt: number): void {
  for (let i = 0; i < world.bursts.length; i++) {
    const burst = world.bursts[i];
    if (!burst.active) continue;
    burst.age += dt;
    const gravity = burst.kind === "cannon" ? CANNON_GRAVITY : FIREWORK_GRAVITY;
    for (let k = burst.count - 1; k >= 0; k--) {
      const item = burst.items[k];
      if (item.delay > 0) {
        item.delay -= dt;
        if (item.delay > 0) continue;
      }
      item.life += dt;
      if (item.life >= item.maxLife) {
        const last = burst.count - 1;
        burst.items[k] = burst.items[last];
        burst.items[last] = item;
        burst.count--;
        continue;
      }
      item.vy += gravity * dt;
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.rot += item.spin * dt;
    }
    if (burst.count === 0) burst.active = false;
  }
}

export function clearBursts(world: World): void {
  for (let i = 0; i < world.bursts.length; i++) {
    world.bursts[i].active = false;
    world.bursts[i].count = 0;
  }
}
