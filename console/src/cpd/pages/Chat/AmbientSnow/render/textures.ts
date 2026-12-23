/**
 * 贴图预生成（design §6 R2，v3.3 雪效真实感修订，v3.8 雪花形态）。
 *
 * 雪花（中 / 近景层）= **六枝枝状雪花**，由 6 条主枝 + 侧枝 + 中心雪核组成，
 * 造型与 `pal_sdd/feat_ambient_snow/evidence/snowflake/snowflake-preview.html`
 * 一致：
 * - 先垫一层偏右下的柔影（浅色主题冷蓝托出形状；深色主题为背景色，不显）；
 * - 中心一层极淡光晕，再画圆头线条主枝与尖端侧枝，最后落中心圆核；
 * - 远景层（3–6px）保留柔点：尺寸太小画枝杈会糊成一团，只当远处虚化的雪点。
 *
 * 颜色全部由 palette 传入（`--cpd-snow-flake` / `--cpd-snow-flake-shadow` 派生）。
 * 尺寸约定：alpha 降到峰值一半处的直径（半高宽）= 粒子 `size`，
 * 贴图边长 = `size` × `FLAKE_DRAW_SCALE`。
 *
 * 没有 2d 上下文时返回 null，调用方据此不启动渲染（test B1）。
 */
import type { SnowPalette } from "./palette";

/** 贴图边长（设备像素） */
export const FLAKE_TEXTURE_SIZE = 72;
/**
 * 贴图里白核占的半径比例。
 *
 * 参照实现里白核与投影几乎等大，投影只在右下露出一弯；白核太小时投影会喧宾夺主，
 * 雪花看着像一颗颗珍珠。
 */
const FLAKE_CORE_RATIO = 0.88;
/** 绘制时贴图边长 = 粒子 size × 该系数（size 是雪花半高宽直径） */
export const FLAKE_DRAW_SCALE = 2 / FLAKE_CORE_RATIO;

/**
 * 高斯衰减系数：alpha(d) = peak × exp(-FALLOFF × (d/R)²)。
 * 取 2.8 时 alpha(R/2) ≈ 0.5×peak，即半高宽正好等于本体直径。
 */
const FALLOFF = 2.8;
/** 软边圈数：越多越平滑。贴图只在主题/DPR 变化时生成一次，代价可忽略 */
const RING_COUNT = 18;
/** 远景柔点投影半径（相对核心半径）：略大于白核，只在右下露出一弯 */
const SHADOW_RADIUS_RATIO = 1;
/** 投影偏移（相对贴图边长）：偏右下一点，够托出形状又不像珠子 */
const SHADOW_OFFSET_X = 0.01;
const SHADOW_OFFSET_Y = 0.02;
/** 远景投影峰值不透明度：够托出形状，又不至于变成一团灰 */
const SHADOW_PEAK = 0.45;

/** 雪花层柔影 / 光晕（与远景同一套软斑，只是更淡） */
const FLAKE_SHADOW_RADIUS_RATIO = 0.92;
const FLAKE_SHADOW_PEAK = 0.34;
const FLAKE_HALO_RADIUS_RATIO = 0.82;
const FLAKE_HALO_PEAK = 0.18;

/** 六枝雪花几何（相对核心半径）：主枝留出中心核位置，外端 0.93 不贴边 */
const FLAKE_ARM_START = 0.12;
const FLAKE_ARM_END = 0.93;
const FLAKE_ARM_WIDTH_MID = 0.1;
const FLAKE_ARM_WIDTH_NEAR = 0.085;
const FLAKE_BRANCH_WIDTH_RATIO = 0.7;
const FLAKE_HUB_RADIUS = 0.16;
/** 中景只留尖端一对短枝；近景两对侧枝，缩小后仍能看出「雪花」而不是圆点 */
const FLAKE_MID_BRANCH = { position: 0.58, length: 0.24, spread: 0.92 };
const FLAKE_NEAR_BRANCHES = [
  { position: 0.52, length: 0.26, spread: 0.95 },
  { position: 0.76, length: 0.17, spread: 0.9 },
] as const;

/** 三层本体峰值：远景虚、近景实（粒子自身的 alpha 还会再乘一层） */
const LAYER_PEAK = [0.85, 0.95, 1] as const;
const TAU = Math.PI * 2;

export interface FlakeTextures {
  /** 远 / 中 / 近 三层各一张 */
  layers: CanvasImageSource[];
  /** 生成时的缩放，用于判断缓存是否失效 */
  scale: number;
}

function createCanvas(size: number): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

/**
 * 画一瓣软斑。
 *
 * 从最外圈往内逐圈解出该圈应加的 alpha，使 source-over 叠加后的结果
 * 正好是 `peak × exp(-FALLOFF × (d/R)²)`，而不是靠猜。
 */
function paintBlob(
  context: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  peak: number,
): void {
  // 外侧已画圈的不透明度乘积（最外圈时为 1）
  let outerOpaque = 1;
  for (let i = RING_COUNT - 1; i >= 0; i--) {
    const t = (i + 1) / RING_COUNT;
    const target = peak * Math.exp(-FALLOFF * t * t);
    const alpha = Math.min(1, Math.max(0, 1 - (1 - target) / outerOpaque));
    context.globalAlpha = alpha;
    context.fillStyle = color;
    context.beginPath();
    context.arc(cx, cy, radius * t, 0, TAU);
    context.fill();
    outerOpaque *= 1 - alpha;
  }
}

/** 远景层：柔点（3–6px 下画枝杈只会糊成一团） */
function paintSoftDot(
  context: CanvasRenderingContext2D,
  size: number,
  core: number,
  coreColor: string,
  shadowColor: string,
): void {
  const center = size / 2;
  // 投影先画、白核后画：反过来投影会盖住白核，白底上就成了一团灰
  paintBlob(
    context,
    center + size * SHADOW_OFFSET_X,
    center + size * SHADOW_OFFSET_Y,
    core * SHADOW_RADIUS_RATIO,
    shadowColor,
    SHADOW_PEAK,
  );
  paintBlob(context, center, center, core * 0.88, coreColor, LAYER_PEAK[0]);
  context.globalAlpha = 1;
}

/** 中 / 近景层：六枝枝状雪花（主枝 6 + 侧枝 + 中心核，先柔影后线条） */
function paintSnowflake(
  context: CanvasRenderingContext2D,
  size: number,
  core: number,
  coreColor: string,
  shadowColor: string,
  near: boolean,
): void {
  const center = size / 2;
  paintBlob(
    context,
    center + size * 0.011,
    center + size * 0.021,
    core * FLAKE_SHADOW_RADIUS_RATIO,
    shadowColor,
    FLAKE_SHADOW_PEAK,
  );
  paintBlob(
    context,
    center,
    center,
    core * FLAKE_HALO_RADIUS_RATIO,
    coreColor,
    FLAKE_HALO_PEAK,
  );

  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = coreColor;
  context.globalAlpha = near ? LAYER_PEAK[2] : LAYER_PEAK[1];
  const armWidth = core * (near ? FLAKE_ARM_WIDTH_NEAR : FLAKE_ARM_WIDTH_MID);
  const branchWidth = armWidth * FLAKE_BRANCH_WIDTH_RATIO;

  for (let k = 0; k < 6; k++) {
    const angle = -Math.PI / 2 + (k * Math.PI) / 3;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // 主枝
    context.lineWidth = armWidth;
    context.beginPath();
    context.moveTo(
      center + cos * core * FLAKE_ARM_START,
      center + sin * core * FLAKE_ARM_START,
    );
    context.lineTo(
      center + cos * core * FLAKE_ARM_END,
      center + sin * core * FLAKE_ARM_END,
    );
    context.stroke();

    // 侧枝：每根向两侧分叉
    const branches = near ? FLAKE_NEAR_BRANCHES : [FLAKE_MID_BRANCH];
    context.lineWidth = branchWidth;
    for (const branch of branches) {
      const bx = center + cos * core * branch.position;
      const by = center + sin * core * branch.position;
      for (const side of [-1, 1]) {
        const branchAngle = angle + side * branch.spread;
        context.beginPath();
        context.moveTo(bx, by);
        context.lineTo(
          bx + Math.cos(branchAngle) * core * branch.length,
          by + Math.sin(branchAngle) * core * branch.length,
        );
        context.stroke();
      }
    }
  }

  // 中心雪核
  context.fillStyle = coreColor;
  context.beginPath();
  context.arc(center, center, core * FLAKE_HUB_RADIUS, 0, TAU);
  context.fill();
  context.globalAlpha = 1;
}

/**
 * 生成三层雪花贴图（远景柔点 / 中景、近景六枝雪花）。
 *
 * `variant = "gold"` 用金色亮片色（元旦偶发 / 春节金箔）；缺色时回落白雪。
 */
export function createFlakeTextures(
  palette: SnowPalette,
  scale: number,
  variant: "white" | "gold" = "white",
): FlakeTextures | null {
  const coreColor =
    variant === "gold" ? palette.gold ?? palette.flake : palette.flake;
  const shadowColor =
    variant === "gold"
      ? palette.goldShadow ?? palette.flakeShadow
      : palette.flakeShadow;
  const size = Math.max(8, Math.round(FLAKE_TEXTURE_SIZE * scale));
  const layers: CanvasImageSource[] = [];

  for (let layer = 0; layer < 3; layer++) {
    const canvas = createCanvas(size);
    if (canvas === null) return null;
    const context = canvas.getContext("2d");
    if (context === null) return null;

    const center = size / 2;
    const core = center * FLAKE_CORE_RATIO;
    if (layer === 0) {
      paintSoftDot(context, size, core, coreColor, shadowColor);
    } else {
      paintSnowflake(context, size, core, coreColor, shadowColor, layer === 2);
    }
    layers.push(canvas);
  }

  return { layers, scale };
}
