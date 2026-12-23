// QwenPal 分享对话页 — 代码 / Markdown / HTML / 文本 弹窗内容
// fetch preview_url → 按 kind 渲染（代码高亮 / markdown / sandbox iframe / 纯文本）。
import { useEffect, useState } from "react";
import { CheckIcon, CopyIcon } from "@animateicons/react/lucide";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import type { FileIndexItem } from "../types";
import type { PreviewKind } from "../utils/fileType";
import { MarkdownRenderer } from "./MarkdownRenderer";
import "./modal/modal.css";

interface CodeContentProps {
  file: FileIndexItem;
  kind: PreviewKind;
}

const LANG_MAP: Record<string, string> = {
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  tsx: "tsx",
  jsx: "jsx",
  py: "python",
  json: "json",
  yml: "yaml",
  yaml: "yaml",
  xml: "xml",
  css: "css",
  scss: "scss",
  less: "less",
  sh: "bash",
  bash: "bash",
  ps1: "powershell",
  bat: "batch",
  sql: "sql",
  java: "java",
  c: "c",
  cpp: "cpp",
  cs: "csharp",
  go: "go",
  rs: "rust",
  rb: "ruby",
  php: "php",
  swift: "swift",
  kt: "kotlin",
  r: "r",
  dart: "dart",
  vue: "vue",
  proto: "protobuf",
};

function extOf(filename: string): string {
  return (filename || "").toLowerCase().split(".").pop() || "";
}

export function CodeContent({ file, kind }: CodeContentProps) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetch(file.preview_url)
      .then((resp) => {
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return resp.text();
      })
      .then((body) => {
        if (!cancelled) {
          setText(body);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(String(err));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [file.preview_url]);

  if (loading) {
    return <div className="modal-body-text">加载中…</div>;
  }

  if (error) {
    return <div className="modal-body-text">预览失败：{error}</div>;
  }

  if (kind === "markdown") {
    return (
      <div className="modal-body-text markdown-body">
        <MarkdownRenderer content={text} />
      </div>
    );
  }

  if (kind === "html") {
    return (
      <div className="modal-body-pdf">
        {/* 公网分享的 HTML 不可信：sandbox="" 给 iframe 不透明 origin、
            禁脚本/表单，杜绝其访问父页 cookie/storage 或执行脚本。
            切勿加 allow-same-origin（会与父页同源）或 allow-scripts。 */}
        <iframe
          srcDoc={text}
          sandbox=""
          title={file.original_name}
        />
      </div>
    );
  }

  const lang = LANG_MAP[extOf(file.original_name)] || "text";

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // 忽略剪贴板不可用
    }
  }

  return (
    <div className="modal-body-code">
      <div className="code-tabbar">
        <span className="code-tab-filename">{file.original_name}</span>
        <span className="code-lang-dot" />
        <button
          type="button"
          className="code-copy-btn"
          onClick={copyCode}
          title={copied ? "已复制" : "复制代码"}
        >
          {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
        </button>
      </div>
      <div className="code-scroll">
        <SyntaxHighlighter
          language={lang}
          style={oneDark}
          customStyle={{
            margin: 0,
            background: "transparent",
            fontSize: "13px",
            lineHeight: "1.7",
          }}
        >
          {text}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}
