import { useEffect, useState } from "react";
import { featureFlagsApi } from "@/api/modules/featureFlags";

/**
 * 设置中心功能开关（2026-11-09 用户裁决）。
 *
 * 模型菜单可见性由后端 `enabled` 控制：true 显示 / false 隐藏。
 * 请求失败、超时或响应缺少字段时一律**默认展示**（catch → true），
 * 保证后端接口未就绪 / 网络异常时功能不缺失（用户指定）。
 */
export function useModelsMenuEnabled(): boolean {
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    let cancelled = false;
    featureFlagsApi
      .getModelsEnabled()
      .then((response) => {
        if (!cancelled) setEnabled(response?.enabled !== false);
      })
      .catch(() => {
        // 接口不可用 → 保持默认展示
        if (!cancelled) setEnabled(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return enabled;
}
