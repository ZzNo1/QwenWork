/**
 * 节日 pack 的配置契约（design §9）。
 *
 * pack 是**纯数据**：只描述「一种氛围由什么组成」，不 import core 的任何运行时
 * 模块（`core/types` 只做类型引用，编译后会被擦除）。原因：宿主在主包里静态引用
 * packs 来确定开关位置与采样参数，若这里引了 `core/config`，关闭态又会把引擎模块
 * 拉回主包，design §0.6 的「关闭态引擎模块 0」就没了。
 */
import type { QualityLevel } from "../core/types";

/** 已登记的节日 id。真源在这里；偏好层只负责 localStorage 校验。 */
export type AmbientPackId = "winter" | "newYear" | "springFestival";

/**
 * 生效窗口。`range` 的 from > to 表示跨年窗口（如 12-25 ~ 01-03），按月日比较；
 * `days` 用于农历节日，必须是 `YYYY-MM-DD`（春节日期逐年漂移，只写月日会误命中）。
 */
export type PackActiveWindow =
  | { kind: "range"; from: string; to: string }
  | { kind: "days"; days: readonly string[] };

export interface PackParticleSpec {
  /**
   * 各强度档的基准粒子数。
   * design §9 只给了一个 count，但「轻 / 标准」两档必须能同时表达，
   * 拆成按档位取值，避免再引入第二个粒子数真源（design §0.7 #1）。
   */
  count: Record<QualityLevel, number>;
  /**
   * 金色亮片占比 0..1（元旦「偶发金色」、春节「金箔」）。
   * 0 = 全部白雪；core 只在 > 0 时才多摇一次随机数，A 组确定性不变。
   */
  goldChance?: number;
}

export interface PackPileSpec {
  /** 积雪高度上限（design §4：Surface.maxHeight） */
  maxHeight: number;
}

export interface PackDecorSpec {
  kind: "snowman";
  /** 堆成雪人需要几颗球；渲染消费点随 P4b 的雪人变体接（当前用 core 的 STACK_MAX） */
  stackOf: number;
}

export interface PackInteractionSpec {
  roll: boolean;
  /** 堆叠；P4b 消费。drag 关闭时堆叠不可达（叠球只能由拖拽触发） */
  stack: boolean;
  drag: boolean;
}

/**
 * 挂件串（灯笼 / 彩灯）。
 * 间距与摆动参数由 core 统一负责（要避开握把 64px，pack 不能随便改）；
 * pack 只决定「挂什么、挂几个」。
 */
export interface PackHangingSpec {
  texture: "lantern" | "bulb";
  count: number;
}

/**
 * 一次性爆发。三种触发点可以同时存在：
 * - `snowman`：堆成雪人时（春节礼炮）
 * - `midnight`：节日零点（元旦 / 春节礼花）
 * - `toggleOn`：手动打开开关时（元旦礼花）
 */
export interface PackBurstSpec {
  snowman?: "cannon" | "firework";
  midnight?: "cannon" | "firework";
  toggleOn?: "cannon" | "firework";
}

export interface AmbientPack {
  id: AmbientPackId;
  /** i18n key：cpd.ambient.pack.<id> */
  labelKey: string;
  /** 生效窗口；null = 全年兜底，只能作为回落包（见 packs/index.ts） */
  active: PackActiveWindow | null;
  particle: PackParticleSpec;
  pile: PackPileSpec;
  decor: PackDecorSpec;
  interaction: PackInteractionSpec;
  /** 性能成本标签（design §9）；供 P4b 的包选择与预算评估使用 */
  cost: "low" | "mid" | "high";
  hanging?: PackHangingSpec;
  burst?: PackBurstSpec;
}
