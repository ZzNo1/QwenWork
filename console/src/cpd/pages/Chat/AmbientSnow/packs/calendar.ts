import type { PackActiveWindow } from "./types";

/**
 * 元旦窗口：12-25 ~ 01-03（跨年）。
 * P4b 的 newYear 包用它；P4a 只声明窗口，不注册包。
 */
export const NEW_YEAR_WINDOW: PackActiveWindow = {
  kind: "range",
  from: "12-25",
  to: "01-03",
};

/** "MM-DD" → 可直接比较的整数（月 × 100 + 日） */
function monthDay(value: string): number {
  return Number(value.slice(0, 2)) * 100 + Number(value.slice(3, 5));
}

/** 本地日期 "YYYY-MM-DD"（农历节日逐年漂移，必须带年份） */
function fullDate(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * 今天是否落在窗口内。
 *
 * `range` 按月日比较，支持跨年（from > to，如 12-25 ~ 01-03）；`days` 用于
 * 农历节日，必须是 `YYYY-MM-DD`：春节日期逐年漂移，只写月日会在非节日年份误命中。
 * 日期表随 P4b 的 springFestival 包一起补（2026–2030）。
 */
export function isInWindow(now: Date, window: PackActiveWindow): boolean {
  if (window.kind === "days") {
    return window.days.includes(fullDate(now));
  }
  const today = (now.getMonth() + 1) * 100 + now.getDate();
  const from = monthDay(window.from);
  const to = monthDay(window.to);
  return from <= to
    ? today >= from && today <= to
    : today >= from || today <= to;
}
