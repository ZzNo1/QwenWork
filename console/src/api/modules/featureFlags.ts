import { request } from "../request";

/**
 * 功能开关接口（2026-11-09 新增，用户裁决：模型菜单由后端 enabled 控制）。
 *
 * 后端接口：`GET /api/models/ui-enable` → `{ enabled: true | false }`
 * （`getApiUrl` 自动拼接 `/api` 前缀，与 `/models/*` 系列接口一致）。
 * 调用方 `useModelsMenuEnabled` 对请求失败 / 字段缺失做「默认展示」兜底，
 * 因此接口未就绪或网络异常时不影响使用。
 */
const MODELS_UI_ENABLE_PATH = "/models/ui-enable";

export interface FeatureToggleResponse {
  /** true 显示 / false 隐藏 */
  enabled: boolean;
}

export const featureFlagsApi = {
  /** 模型菜单开关：GET → { enabled: boolean } */
  getModelsEnabled: () => request<FeatureToggleResponse>(MODELS_UI_ENABLE_PATH),
};
