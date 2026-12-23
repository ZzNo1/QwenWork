// Phase 3.2b — file preview classification
// Maps a file's content_type + filename to a preview kind.

export type PreviewKind =
  | "image"
  | "pdf"
  | "audio"
  | "video"
  | "markdown"
  | "html"
  | "code"
  | "text"
  | "docx"
  | "xlsx"
  | "pptx"
  | "download";

const CODE_EXTS = new Set([
  "js", "ts", "tsx", "jsx", "mjs", "cjs",
  "py", "json", "yml", "yaml", "xml", "toml", "ini",
  "css", "scss", "less",
  "sh", "bash", "zsh", "ps1", "bat",
  "sql", "java", "c", "h", "cpp", "hpp", "cs", "go", "rs", "rb",
  "php", "swift", "kt", "scala", "lua", "r", "dart", "vue", "svelte",
  "proto", "graphql", "gradle", "makefile", "dockerfile",
]);

export function classifyFile(
  contentType: string,
  filename: string,
): PreviewKind {
  const ct = (contentType || "").toLowerCase();
  const ext = (filename || "").toLowerCase().split(".").pop() || "";

  if (ct.startsWith("image/")) return "image";
  if (ct === "application/pdf" || ext === "pdf") return "pdf";
  if (ct.startsWith("audio/")) return "audio";
  if (ct.startsWith("video/")) return "video";

  if (ext === "md" || ext === "mdx" || ct.startsWith("text/markdown")) {
    return "markdown";
  }
  if (ext === "html" || ext === "htm" || ct === "text/html") {
    return "html";
  }

  // Office 文档（docx/xlsx/pptx）
  if (
    ext === "doc" || ext === "docx"
    || ct === "application/msword"
    || ct.includes("wordprocessingml")
  ) {
    return "docx";
  }
  if (
    ext === "xls" || ext === "xlsx"
    || ct.includes("spreadsheetml")
  ) {
    return "xlsx";
  }
  if (
    ext === "ppt" || ext === "pptx"
    || ct.includes("presentationml")
  ) {
    return "pptx";
  }

  if (CODE_EXTS.has(ext)) return "code";

  if (ct.startsWith("text/")) return "text";

  return "download";
}
