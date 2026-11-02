/**
 * 积分余额接口（前端直连网关；后端暂未实现，按用户给定的 URL 约定调用）。
 *
 * - 完整地址：`{BASE}/gw/mgr/open-api/platform/points/account/balance?userId={id}`
 * - `userId` 暂固定为 80010344（后续接入真实登录态后替换为当前用户）
 * - 任何失败（网络 / 跨域 / 非 2xx / 解析失败 / 超时）都由调用方兜底为 0
 */
const POINTS_API_BASE = "http://open-assistant-hub-gateway.paasoa.cmbchina.cn";

/** 暂定用户 ID（用户裁决 2026-10-30：先写死，后端接入登录态后替换） */
const POINTS_USER_ID = "80010344";

/** 请求超时（ms）：网关不可达时避免按钮长时间转圈 */
const REQUEST_TIMEOUT_MS = 8000;

export const POINTS_BALANCE_URL =
  `${POINTS_API_BASE}/gw/mgr/open-api/platform/points/account/balance` +
  `?userId=${POINTS_USER_ID}`;

/** 余额字段常见的几种命名，按顺序取第一个可解析值（后端契约未定，先做兼容） */
const BALANCE_KEYS = [
  "balance",
  "points",
  "pointBalance",
  "point_balance",
  "total",
] as const;

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/** 从响应体中提取余额；先看顶层字段，再递归一层 `data` / `result` */
function extractBalance(payload: unknown): number {
  const direct = toFiniteNumber(payload);
  if (direct !== null) return direct;
  if (!payload || typeof payload !== "object") return 0;

  const record = payload as Record<string, unknown>;
  for (const key of BALANCE_KEYS) {
    const value = toFiniteNumber(record[key]);
    if (value !== null) return value;
  }
  for (const key of ["data", "result"] as const) {
    const nested = record[key];
    if (nested && typeof nested === "object") {
      const nestedBalance = extractBalance(nested);
      if (nestedBalance !== 0) return nestedBalance;
    }
  }
  return 0;
}

/** 拉取积分余额；成功返回数值，失败抛错（由 UI 兜底为 0） */
export async function fetchPointsBalance(): Promise<number> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(POINTS_BALANCE_URL, {
      method: "GET",
      headers: { Accept: "application/json" },
      credentials: "omit",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`points balance request failed: HTTP ${response.status}`);
    }
    const payload: unknown = await response.json();
    return extractBalance(payload);
  } finally {
    window.clearTimeout(timer);
  }
}
