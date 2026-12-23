// QwenPal 分享对话页 — 文件预览弹窗外壳
// 统一弹窗：遮罩 + 头部（文件名 + 下载/关闭）+ 内容区按 fileType 路由。
import { useEffect } from "react";
import { DownloadIcon, XIcon } from "@animateicons/react/lucide";
import type { FileIndexItem } from "../types";
import { classifyFile } from "../utils/fileType";
import { formatFileSize, getFileVisual } from "../utils/fileIcons";
import { CodeContent } from "./CodeContent";
import { DocxContent } from "./DocxContent";
import "./modal/modal.css";

interface FilePreviewModalProps {
  file: FileIndexItem;
  onClose: () => void;
}

export function FilePreviewModal({ file, onClose }: FilePreviewModalProps) {
  const kind = classifyFile(file.content_type, file.original_name);
  // inline URL = download_url + "?inline=true"（后端 302 inline）
  const inlineUrl = `${file.download_url}?inline=true`;

  // ESC 关闭 + body scroll lock
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  function renderBody() {
    switch (kind) {
      case "image":
        return (
          <div className="modal-body-image">
            <img src={inlineUrl} alt={file.original_name} />
          </div>
        );
      case "pdf":
        return (
          <div className="modal-body-pdf">
            <iframe src={inlineUrl} title={file.original_name} />
          </div>
        );
      case "audio":
      case "video":
        return (
          <div className="modal-body-media">
            {kind === "audio" ? (
              <audio controls src={inlineUrl} />
            ) : (
              <video controls src={inlineUrl} />
            )}
          </div>
        );
      case "code":
      case "markdown":
      case "html":
      case "text":
        return <CodeContent file={file} kind={kind} />;
      case "docx":
        return <DocxContent file={file} />;
      case "xlsx":
      case "pptx":
      case "download":
      default:
        return <OfficePlaceholder file={file} kind={kind} />;
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal-header">
          <div className="modal-title" title={file.original_name}>
            {file.original_name}
          </div>
          <div className="modal-actions">
            <a
              className="modal-icon-btn"
              href={file.download_url}
              download={file.original_name}
              title="下载"
            >
              <DownloadIcon size={16} />
            </a>
            <button
              type="button"
              className="modal-icon-btn"
              onClick={onClose}
              title="关闭"
            >
              <XIcon size={16} />
            </button>
          </div>
        </div>
        <div className="modal-body">{renderBody()}</div>
      </div>
    </div>
  );
}

/** Office（xlsx/pptx）与未知类型的文档占位卡 + 下载兜底 */
function OfficePlaceholder({
  file,
  kind,
}: {
  file: FileIndexItem;
  kind: string;
}) {
  const visual = getFileVisual(kind as never, file.original_name);
  const size = formatFileSize(file.file_size);
  return (
    <div className="modal-body-doc">
      <div className="doc-page">
        <div className="doc-page-title">{file.original_name}</div>
        <div className="doc-page-meta">
          QwenPal 分享 · {size || "未知大小"}
        </div>
        <div className="doc-page-divider" />
        <div className="doc-page-lines">
          <div className="doc-page-line" />
          <div className="doc-page-line doc-page-line--short" />
          <div className="doc-page-line" />
          <div className="doc-page-line doc-page-line--short" />
        </div>
        <div className="doc-page-footer">
          {visual.label} 文件暂不支持在线预览，请下载后查看
        </div>
      </div>
    </div>
  );
}
