// QwenPal 分享对话页 — .docx 弹窗内容（mammoth.js 解析为 HTML 渲染）
// mammoth 动态 import：仅在点开 .docx Modal 时加载，避免进入主 bundle。
import { useEffect, useState } from "react";
import DOMPurify from "dompurify";
import type { FileIndexItem } from "../types";
import "./modal/modal.css";

interface DocxContentProps {
  file: FileIndexItem;
}

export function DocxContent({ file }: DocxContentProps) {
  const [html, setHtml] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    async function load() {
      try {
        const resp = await fetch(file.download_url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const buf = await resp.arrayBuffer();
        // 懒加载：首次点开 docx 才拉取 mammoth
        const mammoth = await import("mammoth");
        const result = await mammoth.convertToHtml({ arrayBuffer: buf });
        if (!cancelled) {
          // 公网 .docx 内容不可信：mammoth 转出的 HTML 可能含 script/on*
          // 属性/javascript: 链接，直接渲染即 XSS。先经 DOMPurify 消毒，
          // 存入 state 的即为安全 HTML，渲染层无需再判。
          setHtml(DOMPurify.sanitize(result.value));
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(String(err));
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [file.download_url]);

  if (loading) {
    return <div className="modal-body-text">解析文档中…</div>;
  }

  if (error) {
    return <div className="modal-body-text">预览失败：{error}</div>;
  }

  return (
    <div
      className="modal-body-text markdown-body docx-content"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
