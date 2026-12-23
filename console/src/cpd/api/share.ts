import { request } from "@/api/request";

/**
 * Frontend API client for the conversation-sharing feature.
 *
 * All routes are agent-scoped:
 *   POST   /api/agents/{agentId}/shares
 *   GET    /api/agents/{agentId}/shares/limits
 *   POST   /api/agents/{agentId}/shares/files-preview
 *   GET    /api/agents/{agentId}/shares
 *   GET    /api/agents/{agentId}/shares/{recordId}
 *   DELETE /api/agents/{agentId}/shares/{recordId}
 *   POST   /api/agents/{agentId}/shares/{recordId}/retry   (SL-3)
 *   POST   /api/agents/{agentId}/shares/{recordId}/abort   (SC-4)
 */

export type ShareStatus = "active" | "cancelled" | "failed" | "uploading";

export interface CreateShareRequest {
  chat_id: string;
  message_ids?: string[];
  exclude_file_keys?: string[];
  expires_in_seconds?: number;
  include_file_paths?: string[];
}

export interface CreateShareResponse {
  record_id: string;
  share_token: string;
  share_url: string;
  status: ShareStatus;
  /** 非致命问题（如用户勾选的成果物被丢弃），创建成功但需提示用户。 */
  warnings?: string[];
  /** 本次分享的排查编号，可同时用于本地与云端日志检索。 */
  trace_id?: string;
  /** 源会话已压缩，本次只包含最近可见上下文。 */
  compacted?: boolean;
}

export interface ShareLimits {
  max_single_file_bytes: number;
  max_total_file_bytes: number;
  max_file_count: number;
  max_message_count: number;
  max_payload_bytes: number;
}

/** 与本地 share/limits.py 保持一致，接口失败时用于前端兜底展示。 */
export const DEFAULT_SHARE_LIMITS: ShareLimits = {
  max_single_file_bytes: 20 * 1024 * 1024,
  max_total_file_bytes: 50 * 1024 * 1024,
  max_file_count: 50,
  max_message_count: 2000,
  max_payload_bytes: 8 * 1024 * 1024,
};

export interface ShareInfo {
  record_id: string;
  chat_id: string;
  session_id: string;
  share_token: string | null;
  share_url: string | null;
  status: ShareStatus;
  message_count: number;
  file_count: number;
  error_message?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ShareListResponse {
  shares: ShareInfo[];
}

export interface FileItem {
  key: string;
  message_id: string;
  filename: string;
  size: number;
}

/** A generated file (会话产物) extracted from successful file-tool calls. */
export interface ArtifactItem {
  path: string;
  filename: string;
  size: number;
  message_id?: string;
  tool_name?: string;
}

export interface FilePreviewResponse {
  file_items: FileItem[];
  artifact_items?: ArtifactItem[];
  /** 源会话已压缩，当前只剩最近可见上下文。 */
  compacted?: boolean;
}

/**
 * 文件产物（按路径去重）。
 * [WorkBuddy|2026-10-22] 原因：分享功能迁入 cpd 隔离区 概述：自存量 api/modules/chat.ts 迁入（分享预览专用）
 */
export interface FileTrackerProduct {
  file_path: string;
  first_op: string;
  last_op: string;
  session_id: string;
  first_at: number;
  last_at: number;
  size?: number;
}

/** 单次文件变更操作。 */
export interface FileTrackerChange {
  file_path: string;
  op: string;
  session_id: string;
  timestamp: number;
  add_lines: number;
  del_lines: number;
  size?: number;
}

/** 会话级文件产物 / 变更汇总。 */
export interface FileSummaryResponse {
  products: FileTrackerProduct[];
  changes: FileTrackerChange[];
}

export const shareApi = {
  createShare: (agentId: string, body: CreateShareRequest) =>
    request<CreateShareResponse>(`/agents/${agentId}/shares`, {
      method: "POST",
      body: JSON.stringify(body),
      // Uploads run synchronously in the local backend; the default 30s
      // timeout would abort legitimate shares on slower disks/networks.
      timeout: 180000,
    }),

  getLimits: (agentId: string) =>
    request<ShareLimits>(`/agents/${agentId}/shares/limits`),

  previewFiles: (agentId: string, body: CreateShareRequest) =>
    request<FilePreviewResponse>(`/agents/${agentId}/shares/files-preview`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  listShares: (agentId: string, chatId?: string) => {
    const query = chatId ? `?chat_id=${encodeURIComponent(chatId)}` : "";
    return request<ShareListResponse>(`/agents/${agentId}/shares${query}`);
  },

  getShare: (agentId: string, recordId: string) =>
    request<ShareInfo>(
      `/agents/${agentId}/shares/${encodeURIComponent(recordId)}`,
    ),

  deleteShare: (agentId: string, recordId: string) =>
    request<void>(`/agents/${agentId}/shares/${encodeURIComponent(recordId)}`, {
      method: "DELETE",
    }),

  retryShare: (agentId: string, recordId: string) =>
    request<ShareInfo>(
      `/agents/${agentId}/shares/${encodeURIComponent(recordId)}/retry`,
      {
        method: "POST",
      },
    ),

  abortShare: (agentId: string, recordId: string) =>
    request<ShareInfo>(
      `/agents/${agentId}/shares/${encodeURIComponent(recordId)}/abort`,
      {
        method: "POST",
      },
    ),

  /**
   * 会话文件产物 / 变更汇总（分享预览的成果物面板数据源）。
   * NOTE: 入参当前为 **chat UUID**（`ChatSpec.id`），后端会解析为裸 session id；
   * 后端也直接接受裸 session id（`/chat/<sessionId>` 的值）作为快速路径，
   * 重启后 chat 注册表尚未解析完成时依然可用。
   */
  getFileSummary: (chatId: string) =>
    request<FileSummaryResponse>(
      `/chats/${encodeURIComponent(chatId)}/file-summary`,
    ),
};
