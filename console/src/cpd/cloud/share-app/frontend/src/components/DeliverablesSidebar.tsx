// QwenPal 分享对话页 — 成果物面板（右侧悬浮）
// 展示分享中所有上传文件，点击触发预览弹窗，支持下载全部。
import { useState } from "react";
import { DownloadIcon } from "@animateicons/react/lucide";
import type { FileIndexItem } from "../types";
import { classifyFile } from "../utils/fileType";
import {
  formatFileSize,
  getFileVisual,
  getFileIcon,
  getExtTag,
} from "../utils/fileIcons";
import { FilePreviewModal } from "./Modal";
import "./DeliverablesSidebar.css";

interface DeliverablesSidebarProps {
  files: FileIndexItem[];
  token: string;
}

export function DeliverablesSidebar({
  files,
  token,
}: DeliverablesSidebarProps) {
  const [previewFile, setPreviewFile] = useState<FileIndexItem | null>(null);

  // 始终渲染面板：即使无文件也展示「会话成果物」空态，保持右侧占位与整体居中。
  // （08-24 用户验收：无文件也放开展示更和谐）
  const safe = files ?? [];
  const totalSize = safe.reduce((sum, f) => sum + (f.file_size || 0), 0);
  const isEmpty = safe.length === 0;

  return (
    <>
      <aside className="deliverables-panel">
        <div className="deliverables-header">
          <div className="deliverables-title-group">
            <span className="deliverables-title">会话成果物</span>
            <span className="deliverables-badge">{safe.length}</span>
          </div>
          {isEmpty ? null : (
            <a
              className="deliverables-download-all"
              href={`/api/v1/share/public/shares/${token}/files/archive`}
              download
              title="下载全部"
            >
              <DownloadIcon size={16} />
            </a>
          )}
        </div>
        {isEmpty ? (
          <div className="deliverables-empty">暂无文件</div>
        ) : (
          <>
            <div className="deliverables-list">
              {safe.map((file) => (
                <FileRow
                  key={file.file_hash}
                  file={file}
                  onClick={() => setPreviewFile(file)}
                />
              ))}
            </div>
            <div className="deliverables-footer">
              {safe.length} 个文件 · {formatFileSize(totalSize)}
            </div>
          </>
        )}
      </aside>
      {previewFile ? (
        <FilePreviewModal
          file={previewFile}
          onClose={() => setPreviewFile(null)}
        />
      ) : null}
    </>
  );
}

function FileRow({
  file,
  onClick,
}: {
  file: FileIndexItem;
  onClick: () => void;
}) {
  const kind = classifyFile(file.content_type, file.original_name);
  const visual = getFileVisual(kind, file.original_name);
  const TypeIcon = getFileIcon(kind);
  return (
    <button type="button" className="file-row" onClick={onClick}>
      <span className="file-row-icon" style={{ background: visual.color }}>
        <TypeIcon size={14} color="#fff" isAnimated={false} />
      </span>
      <span className="file-row-name" title={file.original_name}>
        {file.original_name}
      </span>
      <span
        className="file-row-tag"
        style={{ background: visual.bg, color: visual.text }}
      >
        {getExtTag(file.original_name, visual.label)}
      </span>
    </button>
  );
}
