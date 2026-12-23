// QwenPal 分享对话页 — 消息流内文件引用卡
// 上传文件不再 inline 展开内容，改为轻量引用卡，点击打开预览弹窗。
import { useState } from "react";
import type { FileIndexItem } from "../types";
import { classifyFile } from "../utils/fileType";
import { formatFileSize, getFileVisual, getFileIcon } from "../utils/fileIcons";
import { FilePreviewModal } from "./Modal";
import "./FileCard.css";

interface FileCardProps {
  file: FileIndexItem;
  token: string;
}

export function FileCard({ file }: FileCardProps) {
  const [open, setOpen] = useState(false);
  const kind = classifyFile(file.content_type, file.original_name);
  const visual = getFileVisual(kind, file.original_name);
  const TypeIcon = getFileIcon(kind);
  const size = formatFileSize(file.file_size);

  return (
    <>
      <button
        type="button"
        className="file-ref-card"
        onClick={() => setOpen(true)}
      >
        <span className="file-ref-icon" style={{ background: visual.color }}>
          <TypeIcon size={16} color="#fff" isAnimated={false} />
        </span>
        <span className="file-ref-meta">
          <span className="file-ref-name" title={file.original_name}>
            {file.original_name}
          </span>
          <span className="file-ref-size">
            {visual.label}
            {size ? ` · ${size}` : ""}
          </span>
        </span>
        <span className="file-ref-open">预览</span>
      </button>
      {open ? (
        <FilePreviewModal file={file} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
