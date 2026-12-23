// Phase 3.2b — Mermaid diagram renderer
// Ported from console/src/components/MermaidCodeBlock/MermaidCodeBlock.tsx.
// 安全加固（2026-11-18）：securityLevel 由 "loose" 改 "strict"，并对渲染
// 出的 SVG 再经 DOMPurify 消毒——公网分享的 mermaid 语法不可信，loose 会
// 允许点击事件/自定义函数从而嵌入 script/foreignObject。
import { useEffect, useState } from "react";
import mermaid from "mermaid";
import DOMPurify from "dompurify";
import "./MermaidCodeBlock.css";

let mermaidInitialized = false;
let idCounter = 0;

function ensureMermaidInit() {
  if (mermaidInitialized) return;
  mermaid.initialize({
    startOnLoad: false,
    theme: "neutral",
    securityLevel: "strict",
  });
  mermaidInitialized = true;
}

interface MermaidCodeBlockProps {
  chart: string;
}

export function MermaidCodeBlock({ chart }: MermaidCodeBlockProps) {
  const trimmedChart = chart.trim();
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [isRendering, setIsRendering] = useState<boolean>(!!trimmedChart);

  useEffect(() => {
    if (!trimmedChart) {
      setSvg("");
      setError("");
      setIsRendering(false);
      return;
    }

    ensureMermaidInit();

    let cancelled = false;
    const id = `mermaid-${Date.now()}-${idCounter++}`;
    setSvg("");
    setError("");
    setIsRendering(true);

    mermaid
      .render(id, trimmedChart)
      .then(({ svg: rendered }) => {
        if (!cancelled) {
          // strict 之外再加一层：消毒 SVG（svg/svgFilters profile），
          // 兜住 mermaid 内置消毒可能漏掉的向量。
          setSvg(
            DOMPurify.sanitize(rendered, {
              USE_PROFILES: { svg: true, svgFilters: true },
            }),
          );
          setError("");
          setIsRendering(false);
        }
      })
      .catch((renderError) => {
        if (!cancelled) {
          setError(String(renderError));
          setSvg("");
          setIsRendering(false);
        }
        const orphan = document.getElementById("d" + id);
        orphan?.remove();
      });

    return () => {
      cancelled = true;
    };
  }, [trimmedChart]);

  if (error) {
    return (
      <pre className="mermaid-error">
        <code>{chart}</code>
      </pre>
    );
  }

  return (
    <div className={`mermaid-diagram${isRendering ? " is-loading" : ""}`}>
      {isRendering ? (
        <div className="mermaid-placeholder" aria-hidden="true">
          Loading diagram…
        </div>
      ) : null}
      {svg ? (
        <div
          className="mermaid-content"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : null}
    </div>
  );
}
