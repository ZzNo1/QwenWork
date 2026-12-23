import { useCallback } from "react";

import type { AmbientPackId } from "../packs/types";
import { useAmbientStore } from "../stores/ambientStore";

/** 强度两档；「关」由 enabled 表达，不做第三值，避免与开关语义重复 */
export type AmbientIntensity = "light" | "standard";

export interface AmbientPreference {
  enabled: boolean;
  intensity: AmbientIntensity;
  packOverride: AmbientPackId | null;
}

/** 偏好键（cpd 命名空间，design §9） */
const STORAGE_KEY = "cpd.ambient.v1";

const PACK_IDS: readonly AmbientPackId[] = [
  "winter",
  "newYear",
  "springFestival",
];

function isPackId(value: unknown): value is AmbientPackId {
  return PACK_IDS.includes(value as AmbientPackId);
}

/** 新用户默认：小雪；开关默认关由宿主传入的 defaultEnabled 决定 */
function defaultPreference(defaultEnabled: boolean): AmbientPreference {
  return { enabled: defaultEnabled, intensity: "light", packOverride: null };
}

/**
 * 读偏好。localStorage 不可用（隐私模式 / 配额）或内容是脏数据时，一律回落默认值，
 * 不抛错（test B7）。
 *
 * defaultEnabled 由宿主给：当前宿主传 false（首次默认关闭，用户手动开启后落盘）。
 */
export function readAmbientPreference(
  defaultEnabled: boolean,
): AmbientPreference {
  const fallback = defaultPreference(defaultEnabled);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return fallback;
    const record = parsed as Record<string, unknown>;
    return {
      enabled:
        typeof record.enabled === "boolean" ? record.enabled : fallback.enabled,
      intensity:
        record.intensity === "light" || record.intensity === "standard"
          ? record.intensity
          : fallback.intensity,
      packOverride: isPackId(record.packOverride)
        ? record.packOverride
        : fallback.packOverride,
    };
  } catch {
    return fallback;
  }
}

/** 写偏好。失败静默：偏好丢失只影响下次启动，不该打断聊天。 */
export function writeAmbientPreference(preference: AmbientPreference): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preference));
  } catch {
    // 隐私模式 / 配额已满：本次会话内状态仍然有效
  }
}

/** 把磁盘上的偏好灌进 store，幂等。宿主在挂载后调用一次。 */
export function hydrateAmbientPreference(defaultEnabled: boolean): void {
  const store = useAmbientStore.getState();
  if (store.hydrated) return;
  store.hydrate(readAmbientPreference(defaultEnabled));
}

/**
 * 自动关闭（性能超预算时由运行时调用）。
 *
 * 与开关点击的区别：manual=false，不计入手动打开，不会触发 toggleOn 礼花。
 */
export function disableAmbientPreference(): void {
  const store = useAmbientStore.getState();
  store.setEnabled(false, false);
  writeAmbientPreference({
    enabled: false,
    intensity: store.intensity,
    packOverride: store.packOverride,
  });
}

export interface AmbientPreferenceControls {
  preference: AmbientPreference;
  setEnabled(enabled: boolean): void;
  setIntensity(intensity: AmbientIntensity): void;
  setPackOverride(pack: AmbientPackId | null): void;
}

/**
 * 订阅当前偏好并提供写回磁盘的 setter。
 *
 * 开关组件用它；宿主要「不重渲染」地感知变化时，改用 `useAmbientStore.subscribe`。
 */
export function useAmbientPreference(): AmbientPreferenceControls {
  // 逐字段订阅：对象选择器每次返回新引用，会让 useSyncExternalStore 的快照永不命中
  const enabled = useAmbientStore((state) => state.enabled);
  const intensity = useAmbientStore((state) => state.intensity);
  const packOverride = useAmbientStore((state) => state.packOverride);
  const preference: AmbientPreference = { enabled, intensity, packOverride };

  const persist = useCallback(() => {
    const state = useAmbientStore.getState();
    writeAmbientPreference({
      enabled: state.enabled,
      intensity: state.intensity,
      packOverride: state.packOverride,
    });
  }, []);

  const setEnabled = useCallback(
    (enabled: boolean) => {
      // 开关是用户显式操作：manual=true，让宿主知道该放 toggleOn 礼花
      useAmbientStore.getState().setEnabled(enabled, true);
      persist();
    },
    [persist],
  );

  const setIntensity = useCallback(
    (intensity: AmbientIntensity) => {
      useAmbientStore.getState().setIntensity(intensity);
      persist();
    },
    [persist],
  );

  const setPackOverride = useCallback(
    (pack: AmbientPackId | null) => {
      useAmbientStore.getState().setPackOverride(pack);
      persist();
    },
    [persist],
  );

  return { preference, setEnabled, setIntensity, setPackOverride };
}
