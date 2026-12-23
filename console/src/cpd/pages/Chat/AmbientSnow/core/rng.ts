/**
 * 可注入的随机源。
 *
 * 默认实现是 mulberry32：内部状态只有一个 uint32，所以 world 能被完整序列化并逐位
 * 复现（test A17）。宿主/测试可以注入任何实现 Rng 的对象。
 */
export interface Rng {
  /** 返回 [0, 1) 均匀分布 */
  next(): number;
  /** 当前内部状态，用于确定性快照 */
  getState(): number;
  setState(state: number): void;
}

export function createMulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return {
    next(): number {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    getState: () => state,
    setState: (next: number) => {
      state = next >>> 0;
    },
  };
}

/** 区间均匀随机。step 热路径会调用，保持纯函数、零分配。 */
export function randomRange(rng: Rng, min: number, max: number): number {
  return min + rng.next() * (max - min);
}
