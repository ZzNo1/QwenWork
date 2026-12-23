import type { AmbientPack } from "./types";

/**
 * 元旦包（design §9：雪 + 雪人 + 彩灯串 + 零点礼花 + 手动开礼花）。
 *
 * **暂不注册**：特效需要一轮大优化，本次只对外提供 winter；
 * 优化完成后把本包加回 `packs/index.ts` 的 `PACKS` 即可恢复。
 *
 * 窗口 12-25 ~ 01-03（跨年）；彩灯 12 个，间距由 core 按发送框宽度自适应并避开
 * 中心握把 64px（design §18.4）。金色亮片只是「偶发」，不是主色。
 */
export const newYearPack: AmbientPack = {
  id: "newYear",
  labelKey: "cpd.ambient.pack.newYear",
  active: { kind: "range", from: "12-25", to: "01-03" },
  particle: { count: { light: 90, standard: 180 }, goldChance: 0.08 },
  pile: { maxHeight: 14 },
  decor: { kind: "snowman", stackOf: 3 },
  interaction: { roll: true, stack: true, drag: true },
  cost: "mid",
  hanging: { texture: "bulb", count: 12 },
  burst: { midnight: "firework", toggleOn: "firework" },
};
