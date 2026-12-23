/**
 * 数值夹取。
 *
 * design §3 的 core 清单里没有这个文件，但 clamp 在 pile / particles / balls /
 * burst / world 五处都要用，复制五遍不如抽一次。
 */
export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}
