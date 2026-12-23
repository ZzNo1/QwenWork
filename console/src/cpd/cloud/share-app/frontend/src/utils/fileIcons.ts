// 文件类型 → 图标缩写 + 色标 + 中文标签
// 色值对齐 docs/share-conversation-page-style-guide.md §1.1 --file-* 变量。
import type { ComponentType } from "react";
import {
  FileCodeIcon,
  FileIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  ImageIcon,
  MusicIcon,
  VideoIcon,
} from "@animateicons/react/lucide";
import type { PreviewKind } from "./fileType";

/** animateicons  lucide 图标组件的最小 props 约定 */
export type FileIconComponent = ComponentType<{
  size?: number;
  color?: string;
  isAnimated?: boolean;
  className?: string;
}>;

export interface FileVisual {
  /** 图标缩写（MD / JS / PY / W / PDF / IMG / TXT / XLS / PPT 等） */
  abbr: string;
  /** 类型图标底色（主色） */
  color: string;
  /** 类型标签浅底 */
  bg: string;
  /** 类型标签深字 */
  text: string;
  /** 中文类型标签 */
  label: string;
}

/** 代码类文件按扩展名细分图标缩写与色标 */
function codeVisual(filename: string): Omit<FileVisual, "label"> {
  const ext = (filename || "").toLowerCase().split(".").pop() || "";
  if (ext === "py") {
    return { abbr: "PY", color: "#3B82F5", bg: "#EDF2FF", text: "#2563EB" };
  }
  if (["js", "jsx", "ts", "tsx", "mjs", "cjs"].includes(ext)) {
    return { abbr: "JS", color: "#F5A624", bg: "#FFF5E3", text: "#B45309" };
  }
  if (["css", "scss", "less"].includes(ext)) {
    return { abbr: "CSS", color: "#6366F1", bg: "#F0F5FF", text: "#6366F1" };
  }
  if (ext === "json") {
    return { abbr: "{}", color: "#6366F1", bg: "#F0F5FF", text: "#6366F1" };
  }
  return { abbr: "<>", color: "#6366F1", bg: "#F0F5FF", text: "#6366F1" };
}

export function getFileVisual(kind: PreviewKind, filename: string): FileVisual {
  switch (kind) {
    case "image":
      return { abbr: "IMG", color: "#0FBA7D", bg: "#E6FFF2", text: "#059669", label: "图片" };
    case "pdf":
      return { abbr: "PDF", color: "#F04545", bg: "#FFEDED", text: "#DC2626", label: "PDF" };
    case "audio":
      return { abbr: "AUD", color: "#0FBA7D", bg: "#E6FFF2", text: "#059669", label: "音频" };
    case "video":
      return { abbr: "VID", color: "#0FBA7D", bg: "#E6FFF2", text: "#059669", label: "视频" };
    case "markdown":
      return { abbr: "MD", color: "#9945F5", bg: "#F2EFFF", text: "#7C3AED", label: "Markdown" };
    case "html":
      return { abbr: "<>", color: "#9945F5", bg: "#F2EFFF", text: "#7C3AED", label: "HTML" };
    case "docx":
      return { abbr: "W", color: "#2663EB", bg: "#EDF2FF", text: "#2563EB", label: "Word" };
    case "xlsx":
      return { abbr: "XLS", color: "#16A34A", bg: "#E7F9EE", text: "#15803D", label: "Excel" };
    case "pptx":
      return { abbr: "PPT", color: "#F97316", bg: "#FFF1E6", text: "#C2410C", label: "PPT" };
    case "text":
      return { abbr: "TXT", color: "#64748B", bg: "#F1F5F9", text: "#475569", label: "文本" };
    case "code":
      return { ...codeVisual(filename), label: "代码" };
    case "download":
    default:
      return { abbr: "FILE", color: "#64748B", bg: "#F1F5F9", text: "#475569", label: "文件" };
  }
}

/** 文件类型 → lucide 图标组件（配色仍走 getFileVisual） */
export function getFileIcon(kind: PreviewKind): FileIconComponent {
  switch (kind) {
    case "image":
      return ImageIcon;
    case "audio":
      return MusicIcon;
    case "video":
      return VideoIcon;
    case "xlsx":
      return FileSpreadsheetIcon;
    case "html":
    case "code":
      return FileCodeIcon;
    case "pdf":
    case "markdown":
    case "docx":
    case "text":
      return FileTextIcon;
    case "download":
    default:
      return FileIcon;
  }
}

/** 文件大小格式化（B / KB / MB / GB） */
export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  let size = bytes;
  let i = 0;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(size >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

/** 成果物面板紧凑标签：大写后缀（MD/DOCX/PDF/JS/PY）；无后缀回退中文 label */
export function getExtTag(filename: string, fallbackLabel: string): string {
  const ext = (filename || "").toLowerCase().split(".").pop() || "";
  return ext ? ext.toUpperCase() : fallbackLabel;
}
