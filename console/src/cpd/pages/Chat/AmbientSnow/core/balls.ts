/**
 * 雪球：5 态状态机、取雪守恒、推挤链、堆叠、坠落 splat。
 *
 * 状态机只有一处 switch（design §4），球只存 surfaceId 不存 pile 引用（INV1）。
 * 全部对象来自池，step 内不新建对象（INV3）。
 */
import { spawnBurst } from "./burst";
import {
  BALL_GRAB_REACH,
  BALL_GRAB_UPPER_RATIO,
  BALL_MAX_RADIUS,
  BALL_OUT_MARGIN,
  BALL_POOL_CAPACITY,
  BALL_RELEASE_MAX_SPEED,
  BALL_REST_LIFT,
  BALL_ROLL_MIN_GROWTH,
  BALL_ROLL_MIN_MOVE,
  BALL_STACK_GAP,
  BALL_START_RADIUS,
  GRAVITY,
  PUSH_AREA_GAIN,
  PUSH_EDGE_FLING,
  PUSH_EDGE_MARGIN,
  PUSH_EDGE_TOLERANCE,
  PUSH_GAIN,
  PUSH_TAKE_RATIO,
  RELEASE_SPEED_RATIO,
  ROLL_AREA_GAIN,
  ROLL_BAND_ABOVE,
  ROLL_BAND_BELOW,
  ROLL_DROP_HEIGHT,
  ROLL_FOOTPRINT,
  ROLL_MIN_SNOW,
  ROLL_MIN_STEP,
  ROLL_REFUND_COLUMNS,
  ROLL_REFUND_HALF,
  ROLL_TAKE_RATIO,
  ROLL_TAKE_REACH,
  SETTLE_CLUMPS,
  SETTLE_DURATION,
  SPLAT_AREA_RATIO,
  SPLAT_CLUMP_BASE,
  SPLAT_CLUMP_MAX,
  SPLAT_CLUMP_PER_RADIUS,
  SPLAT_HALF_WIDTH,
  SPLAT_WEIGHTS,
  SPLAT_WEIGHT_SUM,
  STACK_BREAK_JITTER,
  STACK_BREAK_VY_MAX,
  STACK_BREAK_VY_MIN,
  STACK_DX_LOWER,
  STACK_DX_UPPER,
  STACK_DY_SLACK,
  STACK_MAX,
} from "./config";
import { clamp } from "./math";
import { spawnClump } from "./particles";
import {
  addHeight,
  columnAt,
  crossedSurface,
  findPile,
  surfaceY,
  surfaceYAt,
} from "./pile";
import { randomRange } from "./rng";
import type { Ball, Pile, World } from "./types";

export function createBallPool(): Ball[] {
  const balls: Ball[] = [];
  for (let i = 0; i < BALL_POOL_CAPACITY; i++) {
    balls.push({
      id: i,
      state: "idle",
      x: 0,
      y: 0,
      r: BALL_START_RADIUS,
      vx: 0,
      vy: 0,
      rot: 0,
      surfaceId: null,
      belowId: null,
      decor: "none",
      settleT: 0,
      settleFromY: 0,
      prevY: 0,
    });
  }
  return balls;
}

function resetBall(ball: Ball): void {
  ball.state = "idle";
  ball.x = 0;
  ball.y = 0;
  ball.r = BALL_START_RADIUS;
  ball.vx = 0;
  ball.vy = 0;
  ball.rot = 0;
  ball.surfaceId = null;
  ball.belowId = null;
  ball.decor = "none";
  ball.settleT = 0;
  ball.settleFromY = 0;
  ball.prevY = 0;
}

/** 池满时淘汰最老的「没在拖拽、没装饰」的球（design 未规定，沿用参照实现口径）。 */
function evictOldestBall(world: World): boolean {
  for (let i = 0; i < world.ballCount; i++) {
    const ball = world.balls[i];
    if (ball.state === "dragging" || ball.decor !== "none") continue;
    removeBallAt(world, i);
    return true;
  }
  return false;
}

export function spawnBall(world: World): Ball | null {
  if (world.ballCount >= BALL_POOL_CAPACITY && !evictOldestBall(world)) {
    return null;
  }
  const ball = world.balls[world.ballCount];
  world.ballCount++;
  resetBall(ball);
  return ball;
}

function removeBallAt(world: World, index: number): void {
  const last = world.ballCount - 1;
  const removed = world.balls[index];
  if (world.drag.ballId === removed.id) world.drag.ballId = null;
  world.balls[index] = world.balls[last];
  world.balls[last] = removed;
  world.ballCount--;
}

export function findBallById(world: World, id: number | null): Ball | null {
  if (id === null) return null;
  for (let i = 0; i < world.ballCount; i++) {
    if (world.balls[i].id === id) return world.balls[i];
  }
  return null;
}

/** 压在 ball 头顶的那个球。 */
export function ballAbove(world: World, ball: Ball): Ball | null {
  for (let i = 0; i < world.ballCount; i++) {
    if (world.balls[i].belowId === ball.id) return world.balls[i];
  }
  return null;
}

export function baseOf(world: World, ball: Ball): Ball {
  let current = ball;
  for (let guard = 0; guard < BALL_POOL_CAPACITY; guard++) {
    const below = findBallById(world, current.belowId);
    if (below === null) return current;
    current = below;
  }
  return current;
}

/** 从 ball 往上数栈长（含自己）。 */
export function stackLength(world: World, ball: Ball): number {
  let length = 1;
  let current = ball;
  for (let guard = 0; guard < BALL_POOL_CAPACITY; guard++) {
    const above = ballAbove(world, current);
    if (above === null) return length;
    length++;
    current = above;
  }
  return length;
}

function stackHasDecor(world: World, base: Ball): boolean {
  let current: Ball | null = base;
  for (let guard = 0; guard < BALL_POOL_CAPACITY; guard++) {
    if (current === null) return false;
    if (current.decor !== "none") return true;
    current = ballAbove(world, current);
  }
  return false;
}

/**
 * 堆叠命中判定（design §5 P7，test A13 的 ±1px 边界）：
 * dx < r下 × 0.95 + r上 × 0.35 且 0 < dy < r下 + r上 + 30。
 */
export function isStackHit(
  upperX: number,
  upperY: number,
  upperR: number,
  lowerX: number,
  lowerY: number,
  lowerR: number,
): boolean {
  const dx = Math.abs(upperX - lowerX);
  const dy = lowerY - upperY;
  return (
    dx < lowerR * STACK_DX_LOWER + upperR * STACK_DX_UPPER &&
    dy > 0 &&
    dy < lowerR + upperR + STACK_DY_SLACK
  );
}

/** 找可以叠上去的球：顶上没球、整栈不到 3 层、且几何命中。 */
export function findStackTarget(world: World, ball: Ball): Ball | null {
  for (let i = 0; i < world.ballCount; i++) {
    const other = world.balls[i];
    if (other === ball) continue;
    if (other.state === "falling" || other.state === "dragging") continue;
    if (ballAbove(world, other) !== null) continue;
    if (stackLength(world, baseOf(world, other)) >= STACK_MAX) continue;
    if (isStackHit(ball.x, ball.y, ball.r, other.x, other.y, other.r)) {
      return other;
    }
  }
  return null;
}

/** 离开表面：不允许悬空（design §4 末行）。 */
export function dropBall(ball: Ball, vx: number, vy: number): void {
  ball.state = "falling";
  ball.surfaceId = null;
  ball.belowId = null;
  ball.decor = "none";
  ball.vx = vx;
  ball.vy = vy;
  ball.prevY = ball.y;
}

/** 表面被清空 / 消失时，把站在它上面的球全部赶下去。 */
export function dropBallsOnPile(world: World, surfaceId: string): void {
  for (let i = 0; i < world.ballCount; i++) {
    const ball = world.balls[i];
    if (ball.surfaceId !== surfaceId) continue;
    if (ball.state === "dragging" || ball.state === "falling") continue;
    dropBall(ball, ball.vx, 0);
  }
}

/** 几何变化（宽度重采样 / 顶边移动）后把球夹回表面范围内，避免悬在容器外。 */
export function clampBallsToPiles(world: World): void {
  for (let i = 0; i < world.ballCount; i++) {
    const ball = world.balls[i];
    if (ball.state !== "idle" && ball.state !== "settling") continue;
    const pile = findPile(world, ball.surfaceId);
    if (pile === null) continue;
    const minX = pile.left + ball.r * PUSH_EDGE_MARGIN;
    const maxX = pile.left + pile.width - ball.r * PUSH_EDGE_MARGIN;
    if (ball.x < minX) ball.x = minX;
    else if (ball.x > maxX) ball.x = maxX;
  }
}

/* ------------------------------------------------------------ 指针命中 */

/** 只抓上半部：贴雪面按下应被视为「滚新球」（design §8）。 */
export function hitTestBall(world: World, x: number, y: number): Ball | null {
  for (let i = world.ballCount - 1; i >= 0; i--) {
    const ball = world.balls[i];
    if (ball.state === "falling") continue;
    if (Math.hypot(x - ball.x, y - ball.y) > ball.r + BALL_GRAB_REACH) continue;
    if (y <= ball.y + ball.r * BALL_GRAB_UPPER_RATIO) return ball;
  }
  return null;
}

/**
 * 可滚区域：容器顶边上方 16~4px 的 12px 带（与拖拽手柄条带零重叠），
 * 且该列雪厚 ≥ 1.5。
 */
export function hitTestRollBand(
  world: World,
  x: number,
  y: number,
): Pile | null {
  for (let i = 0; i < world.piles.length; i++) {
    const pile = world.piles[i];
    if (x < pile.left || x > pile.left + pile.width) continue;
    if (y < pile.top - ROLL_BAND_ABOVE || y > pile.top - ROLL_BAND_BELOW) {
      continue;
    }
    if (pile.h[columnAt(pile, x)] < ROLL_MIN_SNOW) continue;
    return pile;
  }
  return null;
}

/* -------------------------------------------------------------- 滚新雪球 */

export function beginRoll(
  world: World,
  pile: Pile,
  x: number,
  y: number,
): boolean {
  if (world.roll.active || world.drag.ballId !== null) return false;
  const column = columnAt(pile, x);
  if (pile.h[column] < ROLL_MIN_SNOW) return false;
  const roll = world.roll;
  roll.active = true;
  roll.surfaceId = pile.surfaceId;
  roll.x = x;
  roll.r = BALL_START_RADIUS;
  roll.area = Math.PI * BALL_START_RADIUS * BALL_START_RADIUS;
  roll.y = surfaceY(pile, column) - roll.r * BALL_REST_LIFT;
  roll.collected = 0;
  roll.moved = 0;
  roll.startX = x;
  roll.startY = y;
  roll.rot = 0;
  roll.dir = 1;
  roll.blocked = false;
  return true;
}

function isPushable(world: World, ball: Ball, pile: Pile): boolean {
  return (
    ball.state === "idle" &&
    ball.surfaceId === pile.surfaceId &&
    ball.decor === "none" &&
    ball.belowId === null &&
    ballAbove(world, ball) === null
  );
}

/**
 * 把一个球推到 targetX：被推着走的球只吃很少的雪（gain 远小于 1），
 * 推出容器边界则改为坠落（design §5 P6 / test A12）。
 */
function rollBall(ball: Ball, pile: Pile, targetX: number, gain: number): void {
  const moved = targetX - ball.x;
  if (Math.abs(moved) < ROLL_MIN_STEP) return;
  const from = Math.min(ball.x, targetX) - ball.r * ROLL_FOOTPRINT;
  const to = Math.max(ball.x, targetX) + ball.r * ROLL_FOOTPRINT;
  let first = columnAt(pile, from);
  let last = columnAt(pile, to);
  if (first > last) {
    const swap = first;
    first = last;
    last = swap;
  }
  const ratio = PUSH_TAKE_RATIO * gain;
  const frac = Math.min(
    ratio,
    (ratio * Math.abs(moved)) / (ROLL_TAKE_REACH * ball.r),
  );
  let collected = 0;
  for (let c = first; c <= last; c++) {
    const take = pile.h[c] * frac;
    pile.h[c] -= take;
    collected += take;
  }
  if (collected > 0) pile.dirty = true;
  const area =
    Math.PI * ball.r * ball.r +
    collected * pile.colWidth * PUSH_AREA_GAIN * gain;
  ball.r = Math.min(BALL_MAX_RADIUS, Math.sqrt(area / Math.PI));

  const minX = pile.left + ball.r * PUSH_EDGE_MARGIN;
  const maxX = pile.left + pile.width - ball.r * PUSH_EDGE_MARGIN;
  if (
    targetX < minX - PUSH_EDGE_TOLERANCE ||
    targetX > maxX + PUSH_EDGE_TOLERANCE
  ) {
    dropBall(ball, Math.sign(moved) * PUSH_EDGE_FLING, 0);
    return;
  }
  ball.x = clamp(targetX, minX, maxX);
  ball.y = surfaceYAt(pile, ball.x) - ball.r * BALL_REST_LIFT;
  ball.rot -= moved / ball.r;
  ball.prevY = ball.y;
}

/**
 * 推挤链（design §5 P6）：先挤开已经重叠的球，再沿滚动方向连锁推到刚好相切。
 * 参照实现用 filter + sort，这里改成反复找「最近的、且真的贴上了」的球，
 * 结果等价但不分配数组（INV3）。
 */
function pushChain(
  world: World,
  pusherX: number,
  pusherR: number,
  pile: Pile,
  dir: number,
): void {
  for (let i = 0; i < world.ballCount; i++) {
    const other = world.balls[i];
    if (!isPushable(world, other, pile)) continue;
    const need = pusherR + other.r;
    if (Math.abs(other.x - pusherX) >= need) continue;
    const side = (other.x - pusherX) * dir < 0 ? -1 : 1;
    rollBall(other, pile, pusherX + side * need, PUSH_GAIN);
  }

  let cursorX = pusherX;
  let cursorR = pusherR;
  for (let guard = 0; guard < BALL_POOL_CAPACITY; guard++) {
    let nearest: Ball | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < world.ballCount; i++) {
      const other = world.balls[i];
      if (!isPushable(world, other, pile)) continue;
      const ahead = (other.x - cursorX) * dir;
      if (ahead <= 0 || ahead >= nearestDistance) continue;
      nearest = other;
      nearestDistance = ahead;
    }
    if (nearest === null) return;
    const contactX = cursorX + dir * (cursorR + nearest.r);
    if ((contactX - nearest.x) * dir <= 0) return;
    rollBall(nearest, pile, contactX, PUSH_GAIN);
    if (nearest.state !== "idle") return;
    cursorX = nearest.x;
    cursorR = nearest.r;
  }
}

/** 推完之后仍与预览球重叠的球（雪人 / 已堆叠 / 顶到边缘推不动）把预览球挡回来。 */
function settleAgainst(
  world: World,
  rollX: number,
  rollR: number,
  pile: Pile,
  dir: number,
): number {
  let x = rollX;
  for (let i = 0; i < world.ballCount; i++) {
    const other = world.balls[i];
    if (other.state !== "idle" && other.state !== "stacked") continue;
    if (other.surfaceId !== pile.surfaceId) continue;
    const need = rollR + other.r;
    const ahead = (other.x - x) * dir;
    if (ahead > 0 && ahead < need) x = other.x - dir * need;
  }
  return x;
}

export function moveRoll(world: World, pointerX: number): void {
  const roll = world.roll;
  if (!roll.active) return;
  const pile = findPile(world, roll.surfaceId);
  if (pile === null) {
    endRoll(world);
    return;
  }
  const nextX = clamp(pointerX, pile.left + 2, pile.left + pile.width - 2);
  const dx = nextX - roll.x;
  if (Math.abs(dx) < ROLL_MIN_STEP) return;
  const dir = dx > 0 ? 1 : -1;
  roll.dir = dir;
  roll.moved += Math.abs(dx);

  const from = Math.min(roll.x, nextX) - roll.r * ROLL_FOOTPRINT;
  const to = Math.max(roll.x, nextX) + roll.r * ROLL_FOOTPRINT;
  let first = columnAt(pile, from);
  let last = columnAt(pile, to);
  if (first > last) {
    const swap = first;
    first = last;
    last = swap;
  }
  const frac = Math.min(
    ROLL_TAKE_RATIO,
    (ROLL_TAKE_RATIO * Math.abs(dx)) / (ROLL_TAKE_REACH * roll.r),
  );
  let got = 0;
  for (let c = first; c <= last; c++) {
    const take = pile.h[c] * frac;
    pile.h[c] -= take;
    got += take;
  }
  if (got > 0) pile.dirty = true;
  roll.collected += got;
  roll.area += got * pile.colWidth * ROLL_AREA_GAIN;
  roll.r = Math.min(BALL_MAX_RADIUS, Math.sqrt(roll.area / Math.PI));
  roll.x = nextX;
  roll.y = surfaceYAt(pile, nextX) - roll.r * BALL_REST_LIFT;
  roll.rot -= dx / roll.r;

  pushChain(world, roll.x, roll.r, pile, dir);
  const blockedX = settleAgainst(world, roll.x, roll.r, pile, dir);
  if (blockedX !== roll.x) {
    roll.x = blockedX;
    roll.y = surfaceYAt(pile, blockedX) - roll.r * BALL_REST_LIFT;
    roll.blocked = true;
  }
}

/** 松手：拖动不足或球没长起来都算误触，吃掉的雪原样还回去（design §8）。 */
export function endRoll(world: World): void {
  const roll = world.roll;
  if (!roll.active) return;
  roll.active = false;
  const pile = findPile(world, roll.surfaceId);
  if (pile === null) return;

  const tooSmall =
    roll.r < BALL_START_RADIUS + BALL_ROLL_MIN_GROWTH && !roll.blocked;
  if (roll.moved < BALL_ROLL_MIN_MOVE || tooSmall) {
    const column = columnAt(pile, roll.x);
    const per = roll.collected / ROLL_REFUND_COLUMNS;
    for (let offset = -ROLL_REFUND_HALF; offset <= ROLL_REFUND_HALF; offset++) {
      addHeight(pile, column + offset, per);
    }
    return;
  }

  const ball = spawnBall(world);
  if (ball === null) return;
  ball.state = "settling";
  ball.surfaceId = pile.surfaceId;
  ball.x = roll.x;
  ball.r = roll.r;
  ball.rot = roll.rot;
  ball.y = surfaceYAt(pile, roll.x) - ball.r * BALL_REST_LIFT;
  ball.settleT = 0;
  ball.settleFromY = ball.y - ball.r * ROLL_DROP_HEIGHT;
  ball.prevY = ball.settleFromY;
}

/* ---------------------------------------------------------------- 抓球 */

export function grabBall(
  world: World,
  ball: Ball,
  pointerX: number,
  pointerY: number,
): boolean {
  if (world.drag.ballId !== null) return false;

  let above = ballAbove(world, ball);
  while (above !== null) {
    const next = ballAbove(world, above);
    dropBall(
      above,
      randomRange(world.rng, -STACK_BREAK_JITTER, STACK_BREAK_JITTER),
      randomRange(world.rng, STACK_BREAK_VY_MIN, STACK_BREAK_VY_MAX),
    );
    above = next;
  }
  clearStackDecor(world, baseOf(world, ball));

  ball.state = "dragging";
  ball.surfaceId = null;
  ball.belowId = null;
  ball.decor = "none";
  ball.vx = 0;
  ball.vy = 0;
  ball.settleT = 0;

  const drag = world.drag;
  drag.ballId = ball.id;
  drag.offX = ball.x - pointerX;
  drag.offY = ball.y - pointerY;
  drag.velX = 0;
  drag.velY = 0;
  return true;
}

function clearStackDecor(world: World, base: Ball): void {
  let current: Ball | null = base;
  for (let guard = 0; guard < BALL_POOL_CAPACITY; guard++) {
    if (current === null) return;
    current.decor = "none";
    current = ballAbove(world, current);
  }
}

function makeSnowman(world: World, head: Ball): void {
  const body = findBallById(world, head.belowId);
  head.decor = "head";
  if (body !== null) body.decor = "body";
  if (world.snowmanBurst !== null) {
    spawnBurst(world, world.snowmanBurst, head.x, head.y - head.r);
  }
}

/** 松手：命中堆叠目标就叠上去（三层成雪人），否则带着初速坠落（design §4）。 */
export function releaseDraggedBall(world: World): void {
  const drag = world.drag;
  const ball = findBallById(world, drag.ballId);
  drag.ballId = null;
  if (ball === null) return;

  const target = findStackTarget(world, ball);
  if (target !== null) {
    ball.state = "stacked";
    ball.belowId = target.id;
    ball.surfaceId = target.surfaceId;
    ball.x = target.x;
    ball.y = target.y - target.r - ball.r * BALL_STACK_GAP;
    ball.vx = 0;
    ball.vy = 0;
    ball.prevY = ball.y;
    const base = baseOf(world, ball);
    if (stackLength(world, base) >= STACK_MAX && !stackHasDecor(world, base)) {
      makeSnowman(world, ball);
    }
    return;
  }
  dropBall(
    ball,
    clamp(
      drag.velX * RELEASE_SPEED_RATIO,
      -BALL_RELEASE_MAX_SPEED,
      BALL_RELEASE_MAX_SPEED,
    ),
    clamp(
      drag.velY * RELEASE_SPEED_RATIO,
      -BALL_RELEASE_MAX_SPEED,
      BALL_RELEASE_MAX_SPEED,
    ),
  );
}

/* ---------------------------------------------------------------- 步进 */

function splat(world: World, ball: Ball, pile: Pile): void {
  const column = columnAt(pile, ball.x);
  const snow = (Math.PI * ball.r * ball.r * SPLAT_AREA_RATIO) / pile.colWidth;
  for (let offset = -SPLAT_HALF_WIDTH; offset <= SPLAT_HALF_WIDTH; offset++) {
    addHeight(
      pile,
      column + offset,
      (snow * SPLAT_WEIGHTS[offset + SPLAT_HALF_WIDTH]) / SPLAT_WEIGHT_SUM,
    );
  }
  const clumps = Math.min(
    SPLAT_CLUMP_MAX,
    Math.floor(ball.r * SPLAT_CLUMP_PER_RADIUS) + SPLAT_CLUMP_BASE,
  );
  for (let k = 0; k < clumps; k++) {
    spawnClump(
      world,
      ball.x + randomRange(world.rng, -ball.r, ball.r),
      ball.y,
      randomRange(world.rng, -110, 110),
      randomRange(world.rng, -190, -40),
    );
  }
}

function landBall(ball: Ball, pile: Pile): void {
  ball.state = "settling";
  ball.surfaceId = pile.surfaceId;
  ball.settleT = 0;
  ball.settleFromY = ball.y;
  ball.vx = 0;
  ball.vy = 0;
  ball.belowId = null;
}

function followPointer(world: World, ball: Ball, dt: number): void {
  const drag = world.drag;
  const targetX = world.pointer.x + drag.offX;
  const targetY = world.pointer.y + drag.offY;
  const safeDt = dt > 1e-3 ? dt : 1e-3;
  drag.velX = (targetX - ball.x) / safeDt;
  drag.velY = (targetY - ball.y) / safeDt;
  ball.rot -= (targetX - ball.x) / ball.r;
  ball.x = targetX;
  ball.y = targetY;
  ball.prevY = ball.y;
}

function followBelow(world: World, ball: Ball): void {
  const below = findBallById(world, ball.belowId);
  if (
    below === null ||
    below.state === "falling" ||
    below.state === "dragging" ||
    below.surfaceId === null
  ) {
    const inherited = below === null ? 0 : below.vx;
    dropBall(
      ball,
      inherited +
        randomRange(world.rng, -STACK_BREAK_JITTER, STACK_BREAK_JITTER),
      randomRange(world.rng, 0, STACK_BREAK_JITTER),
    );
    return;
  }
  ball.x = below.x;
  ball.y = below.y - below.r - ball.r * BALL_STACK_GAP;
  ball.surfaceId = below.surfaceId;
  ball.prevY = ball.y;
}

function stepSettling(world: World, ball: Ball, dt: number): void {
  const pile = findPile(world, ball.surfaceId);
  if (pile === null) {
    dropBall(ball, 0, 0);
    return;
  }
  ball.settleT += dt;
  const restY = surfaceYAt(pile, ball.x) - ball.r * BALL_REST_LIFT;
  const progress = Math.min(1, ball.settleT / SETTLE_DURATION);
  const eased = 1 - (1 - progress) ** 3;
  ball.y = ball.settleFromY + (restY - ball.settleFromY) * eased;
  ball.prevY = ball.y;
  if (progress < 1) return;
  ball.y = restY;
  ball.state = "idle";
  for (let k = 0; k < SETTLE_CLUMPS; k++) {
    spawnClump(
      world,
      ball.x + randomRange(world.rng, -ball.r, ball.r),
      ball.y + ball.r * 0.8,
      randomRange(world.rng, -100, 100),
      randomRange(world.rng, -170, -40),
    );
  }
}

/** 返回 true 表示这颗球已彻底离开画布、可以跳过本帧剩余处理。 */
function stepFalling(
  world: World,
  ball: Ball,
  index: number,
  dt: number,
): boolean {
  ball.prevY = ball.y;
  ball.vy += GRAVITY * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.rot -= (ball.vx * dt) / ball.r;

  if (ball.vy > 0) {
    const prevBottom = ball.prevY + ball.r;
    const bottom = ball.y + ball.r;
    for (let i = 0; i < world.piles.length; i++) {
      const pile = world.piles[i];
      if (ball.x < pile.left || ball.x > pile.left + pile.width) continue;
      const column = columnAt(pile, ball.x);
      if (!crossedSurface(prevBottom, bottom, surfaceY(pile, column))) continue;
      splat(world, ball, pile);
      landBall(ball, pile);
      return false;
    }
  }
  if (
    ball.y > world.height + BALL_OUT_MARGIN ||
    ball.x < -BALL_OUT_MARGIN ||
    ball.x > world.width + BALL_OUT_MARGIN
  ) {
    removeBallAt(world, index);
    return true;
  }
  return false;
}

function restOnPile(world: World, ball: Ball): void {
  const pile = findPile(world, ball.surfaceId);
  if (pile === null) {
    dropBall(ball, 0, 0);
    return;
  }
  ball.y = surfaceYAt(pile, ball.x) - ball.r * BALL_REST_LIFT;
  ball.prevY = ball.y;
}

export function stepBalls(world: World, dt: number): void {
  for (let i = world.ballCount - 1; i >= 0; i--) {
    const ball = world.balls[i];
    switch (ball.state) {
      case "dragging":
        followPointer(world, ball, dt);
        break;
      case "stacked":
        followBelow(world, ball);
        break;
      case "settling":
        stepSettling(world, ball, dt);
        break;
      case "falling":
        if (stepFalling(world, ball, i, dt)) continue;
        break;
      case "idle":
        restOnPile(world, ball);
        break;
    }
  }
}
