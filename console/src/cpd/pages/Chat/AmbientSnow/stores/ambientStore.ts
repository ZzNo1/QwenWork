import { create } from "zustand";

import type {
  AmbientIntensity,
  AmbientPreference,
} from "../hooks/useAmbientPreference";
import type { AmbientPackId } from "../packs/types";

interface AmbientState extends AmbientPreference {
  /** 是否已从 localStorage 灌过初值；未灌之前不覆盖，避免多组件挂载互相冲掉 */
  hydrated: boolean;
  /**
   * 手动打开的次数。宿主在 rAF 里比较它来触发 toggleOn 礼花（design §19.2），
   * 走计数器而不是回调，是为了不引入 React 重渲染。
   */
  manualOpenSeq: number;
  hydrate(preference: AmbientPreference): void;
  setEnabled(enabled: boolean, manual: boolean): void;
  setIntensity(intensity: AmbientIntensity): void;
  setPackOverride(pack: AmbientPackId | null): void;
}

/**
 * 氛围层开关状态（跨组件共享）。
 *
 * 持久化不在这里做：由 `useAmbientPreference` 统一读写 localStorage，
 * 这样「内存真源」与「落盘」只有一条路径。
 */
export const useAmbientStore = create<AmbientState>((set) => ({
  enabled: false,
  intensity: "light",
  packOverride: null,
  hydrated: false,
  manualOpenSeq: 0,

  hydrate: (preference) =>
    set((state) =>
      state.hydrated ? state : { ...preference, hydrated: true },
    ),

  setEnabled: (enabled, manual) =>
    set((state) => ({
      enabled,
      manualOpenSeq:
        manual && enabled ? state.manualOpenSeq + 1 : state.manualOpenSeq,
    })),

  setIntensity: (intensity) => set({ intensity }),

  setPackOverride: (packOverride) => set({ packOverride }),
}));
