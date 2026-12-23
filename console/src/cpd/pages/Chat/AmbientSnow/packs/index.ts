/**
 * pack 注册表与生效判定（design §9）。
 *
 * **当前只注册 winter**：元旦 / 春节包（packs/newYear.ts、springFestival.ts）已实现，
 * 但特效还需要一轮大优化，暂不注册、不参与窗口判定、也不触发任何礼花；
 * 等优化完成后再把两个包加回 `PACKS` 即可，宿主不需要改。
 */
import { isInWindow } from "./calendar";
import type { AmbientPack, AmbientPackId } from "./types";
import { winterPack } from "./winter";

/** 当前对外生效的 pack：只有 winter 兜底。 */
export const PACKS: readonly AmbientPack[] = [winterPack];

/** 按 id 取已注册的包；未注册（含 null）返回 null。 */
export function getPack(
  id: AmbientPackId | null,
  packs: readonly AmbientPack[] = PACKS,
): AmbientPack | null {
  if (id === null) return null;
  for (const pack of packs) {
    if (pack.id === id) return pack;
  }
  return null;
}

/**
 * 当前生效的 pack：手动 override > 节日窗口 > winter 兜底（design §9）。
 *
 * override 与窗口命中的包都必须已注册；没注册就是没实现，回落 winter。
 * `packs` 供单测注入假包验证优先级，生产路径用默认注册表。
 */
export function resolveActivePack(
  now: Date,
  override: AmbientPackId | null,
  packs: readonly AmbientPack[] = PACKS,
): AmbientPack {
  const forced = getPack(override, packs);
  if (forced !== null) return forced;
  for (const pack of packs) {
    if (pack.active !== null && isInWindow(now, pack.active)) return pack;
  }
  return winterPack;
}

export { winterPack };
export type { AmbientPack, AmbientPackId } from "./types";
