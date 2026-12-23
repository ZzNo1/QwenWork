/**
 * 挂件串（灯笼 / 彩灯）：摆动 + 逐件点亮 + 呼吸（design §19.1）。
 *
 * 只存「挂点 + 相位 + 速度」，摆角与亮度由 stepHanging 算好写进 item，
 * render 直接读字段，不再自己推导时间（INV4：draw 只读 world）。
 */
import {
  GRIP_SAFE_WIDTH,
  HANGING_BREATH_AMP,
  HANGING_BREATH_BASE,
  HANGING_FADE,
  HANGING_LIGHT_INTERVAL,
  HANGING_MAX_ITEMS,
  HANGING_MAX_STRINGS,
  HANGING_SPEED_MAX,
  HANGING_SPEED_MIN,
  HANGING_SWING_AMP,
  HANGING_SWING_DECAY,
  HANGING_SWING_FREQ,
  TAU,
} from "./config";
import { clamp } from "./math";
import { findPile } from "./pile";
import { randomRange } from "./rng";
import type { HangingItem, HangingString, World } from "./types";

function createItem(): HangingItem {
  return {
    x: 0,
    y: 0,
    hungAt: 0,
    phase: 0,
    speed: 0,
    index: 0,
    swing: 0,
    glow: 0,
  };
}

function createString(): HangingString {
  const items: HangingItem[] = [];
  for (let i = 0; i < HANGING_MAX_ITEMS; i++) items.push(createItem());
  return { active: false, surfaceId: "", texture: "bulb", items, count: 0 };
}

export function createHanging(): HangingString[] {
  const strings: HangingString[] = [];
  for (let i = 0; i < HANGING_MAX_STRINGS; i++) strings.push(createString());
  return strings;
}

/**
 * 按当前 pile 几何重排挂件坐标（不重摇随机数）。
 * 窗口缩放 / 侧栏开合 / sender 位移后调用，避免灯笼停在旧位置悬空。
 */
export function layoutHanging(world: World, surfaceId: string): void {
  const pile = findPile(world, surfaceId);
  if (pile === null) return;
  for (let s = 0; s < world.hanging.length; s++) {
    const string = world.hanging[s];
    if (!string.active || string.surfaceId !== surfaceId) continue;
    const itemCount = string.count;
    const leftCount = Math.ceil(itemCount / 2);
    const halfSpan = Math.max(1, pile.width / 2 - GRIP_SAFE_WIDTH / 2);
    const spacing = halfSpan / leftCount;
    const center = pile.left + pile.width / 2;
    for (let i = 0; i < itemCount; i++) {
      const item = string.items[i];
      item.x =
        i < leftCount
          ? pile.left + spacing * (i + 0.5)
          : center + GRIP_SAFE_WIDTH / 2 + spacing * (i - leftCount + 0.5);
      item.y = pile.top;
    }
  }
}

/**
 * 沿表面顶边挂一串：数量固定、间距随宽度自适应，中心留出握把安全宽度
 * （决策 13 / design §18.4）。
 *
 * 布局是「左右两半各自均匀分布」，而不是整条等分后挖掉中心——后者在窄发送框上
 * 会出现挂件压住握把的列（test F7）。
 */
export function attachHanging(
  world: World,
  surfaceId: string,
  count: number,
  texture: "lantern" | "bulb" = "bulb",
): boolean {
  const pile = findPile(world, surfaceId);
  if (pile === null) return false;
  let string: HangingString | null = null;
  for (let i = 0; i < world.hanging.length; i++) {
    if (!world.hanging[i].active) {
      string = world.hanging[i];
      break;
    }
  }
  if (string === null) return false;

  const itemCount = clamp(Math.floor(count), 1, HANGING_MAX_ITEMS);
  string.active = true;
  string.surfaceId = surfaceId;
  string.texture = texture;
  string.count = itemCount;
  for (let i = 0; i < itemCount; i++) {
    const item = string.items[i];
    item.hungAt = world.time;
    item.phase = randomRange(world.rng, 0, TAU);
    item.speed = randomRange(world.rng, HANGING_SPEED_MIN, HANGING_SPEED_MAX);
    item.index = i;
    item.swing = 0;
    item.glow = 0;
  }
  layoutHanging(world, surfaceId);
  return true;
}

export function detachHanging(world: World, surfaceId: string): void {
  for (let i = 0; i < world.hanging.length; i++) {
    const string = world.hanging[i];
    if (string.surfaceId === surfaceId) {
      string.active = false;
      string.count = 0;
    }
  }
}

export function stepHanging(world: World): void {
  for (let s = 0; s < world.hanging.length; s++) {
    const string = world.hanging[s];
    if (!string.active) continue;
    for (let i = 0; i < string.count; i++) {
      const item = string.items[i];
      const tau = world.time - item.hungAt;
      item.swing =
        HANGING_SWING_AMP *
        Math.exp(-HANGING_SWING_DECAY * tau) *
        Math.sin(HANGING_SWING_FREQ * tau);
      const fadeIn = clamp(
        (tau - item.index * HANGING_LIGHT_INTERVAL) / HANGING_FADE,
        0,
        1,
      );
      const breath =
        HANGING_BREATH_BASE +
        HANGING_BREATH_AMP * Math.sin(world.time * item.speed + item.phase);
      item.glow = fadeIn * breath;
    }
  }
}
