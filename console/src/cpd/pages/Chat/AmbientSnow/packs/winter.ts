import type { AmbientPack } from "./types";

/**
 * 冬日包：全年兜底（design §9 的 winter 行）。
 *
 * 数字口径：粒子数沿用决策 7 的轻 90 / 标准 180；maxHeight = 14 来自 design §4。
 * `core/config` 的 `PARTICLE_COUNT_*` 反向引用这里，保证体验参数只有一份真源
 * （design §0.7 #1）。
 */
export const winterPack: AmbientPack = {
  id: "winter",
  labelKey: "cpd.ambient.pack.winter",
  active: null,
  particle: { count: { light: 90, standard: 180 } },
  pile: { maxHeight: 14 },
  decor: { kind: "snowman", stackOf: 3 },
  interaction: { roll: true, stack: true, drag: true },
  cost: "low",
};
