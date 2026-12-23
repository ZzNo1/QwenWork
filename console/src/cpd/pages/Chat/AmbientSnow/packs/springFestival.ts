import type { AmbientPack } from "./types";

/**
 * 农历春节日期（2026–2030）。table 之外年份回落 winter（design §9 / test F5）。
 * 日期按「正月初一」记；窗口 = 除夕前 3 天 ~ 初七（初一 -4 ~ 初一 +6，共 11 天）。
 */
const LUNAR_NEW_YEAR = [
  "2026-02-17",
  "2027-02-06",
  "2028-01-26",
  "2029-02-13",
  "2030-02-03",
] as const;

function format(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** 从初一的日期展开成窗口内的每一天（用本地日历，跨月由 Date 处理） */
function festivalDays(newYearDay: string): string[] {
  const [year, month, day] = newYearDay.split("-").map(Number);
  const days: string[] = [];
  for (let offset = -4; offset <= 6; offset++) {
    days.push(format(new Date(year, month - 1, day + offset)));
  }
  return days;
}

const SPRING_FESTIVAL_DAYS: string[] = [];
for (const newYearDay of LUNAR_NEW_YEAR) {
  SPRING_FESTIVAL_DAYS.push(...festivalDays(newYearDay));
}

/**
 * 春节包（design §9：金箔 + 红灯笼串 + 礼炮 + 礼花 + 正红金边围巾）。
 *
 * **暂不注册**：特效需要一轮大优化，本次只对外提供 winter；
 * 优化完成后把本包加回 `packs/index.ts` 的 `PACKS` 即可恢复。
 *
 * 金箔用 `goldChance = 1` 把飘雪全部换成暖金色；积雪仍是雪（金箔落地后不染色）。
 * 灯笼 12 个；雪人成型放礼炮；零点放礼花。
 */
export const springFestivalPack: AmbientPack = {
  id: "springFestival",
  labelKey: "cpd.ambient.pack.springFestival",
  active: { kind: "days", days: SPRING_FESTIVAL_DAYS },
  particle: { count: { light: 90, standard: 180 }, goldChance: 1 },
  pile: { maxHeight: 14 },
  decor: { kind: "snowman", stackOf: 3 },
  interaction: { roll: true, stack: true, drag: true },
  cost: "high",
  hanging: { texture: "lantern", count: 12 },
  burst: { snowman: "cannon", midnight: "firework" },
};
