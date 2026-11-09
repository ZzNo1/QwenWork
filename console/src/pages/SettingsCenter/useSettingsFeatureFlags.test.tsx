// @vitest-environment jsdom
/**
 * 模型菜单功能开关（2026-11-09 用户裁决）：
 * 接口 enabled=true 显示 / false 隐藏；请求失败或响应缺字段一律默认展示。
 */
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useModelsMenuEnabled } from "./useSettingsFeatureFlags";
import { featureFlagsApi } from "@/api/modules/featureFlags";

vi.mock("@/api/modules/featureFlags", () => ({
  featureFlagsApi: { getModelsEnabled: vi.fn() },
}));

const getModelsEnabled = vi.mocked(featureFlagsApi.getModelsEnabled);

describe("useModelsMenuEnabled", () => {
  beforeEach(() => {
    getModelsEnabled.mockReset();
  });

  it("enabled=true → 展示", async () => {
    getModelsEnabled.mockResolvedValue({ enabled: true });
    const { result } = renderHook(() => useModelsMenuEnabled());

    await waitFor(() => expect(result.current).toBe(true));
  });

  it("enabled=false → 隐藏", async () => {
    getModelsEnabled.mockResolvedValue({ enabled: false });
    const { result } = renderHook(() => useModelsMenuEnabled());

    await waitFor(() => expect(result.current).toBe(false));
  });

  it("请求失败 → 默认展示（catch 兜底 true）", async () => {
    getModelsEnabled.mockRejectedValue(new Error("network unreachable"));
    const { result } = renderHook(() => useModelsMenuEnabled());

    expect(result.current).toBe(true);
    await waitFor(() => expect(getModelsEnabled).toHaveBeenCalledTimes(1));
    expect(result.current).toBe(true);
  });

  it("响应缺少 enabled 字段 → 默认展示", async () => {
    getModelsEnabled.mockResolvedValue({} as { enabled: boolean });
    const { result } = renderHook(() => useModelsMenuEnabled());

    await waitFor(() => expect(getModelsEnabled).toHaveBeenCalledTimes(1));
    expect(result.current).toBe(true);
  });
});
