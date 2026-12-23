// Phase 3.2b — shared type definitions
// Mirrors the `__SHARE_DATA__` contract produced by services/share/router.py
// and the sanitized message shape from src/qwenpaw/app/share/sanitize.py.

export interface TextBlock {
  type: "text";
  text: string;
}

export interface DataBlock {
  type: "data";
  source: {
    // Placeholder URL: "share://files/{file_hash}/{filename}"
    url: string;
    media_type?: string;
  };
}

/** 脱敏后的 ReAct 活动块（sanitize.py 产出）：思考/工具调用/工具结果摘要。 */
export interface ActivityBlock {
  type: "activity";
  kind: "thinking" | "tool_call" | "tool_result";
  title: string;
  tool_name: string | null;
  text: string;
  duration_ms: number | null;
}

export type ContentBlock = TextBlock | DataBlock | ActivityBlock;

export interface ShareMessage {
  id: string;
  role: string; // "user" | "assistant" | "system"
  name: string;
  content: ContentBlock[];
  metadata?: Record<string, unknown>;
  created_at?: string;
  _share_redacted?: boolean;
}

export interface FileIndexItem {
  file_hash: string;
  original_name: string;
  content_type: string;
  file_size: number;
  download_url: string; // relative, e.g. /api/v1/share/public/shares/{token}/files/{hash}
  preview_url: string; // relative, .../files/{hash}/preview
}

export interface ShareData {
  share_token: string;
  title: string;
  messages: ShareMessage[];
  chat_meta: Record<string, unknown>;
  theme: string;
  created_at: string;
  message_count: number;
  file_count: number;
  file_index: FileIndexItem[];
  // Render state (added in 3.2b): "active" | "expired" | "pending"
  status?: string;
}

export type ShareMode = "active" | "expired" | "pending" | "not-found";
