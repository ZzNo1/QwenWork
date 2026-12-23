// Phase 3.2b — Markdown renderer
// react-markdown + remark-gfm + remark-math + rehype-katex.
// Custom `code` component routes mermaid → MermaidCodeBlock,
// block code → react-syntax-highlighter (Prism oneDark, matches main app),
// inline code → plain <code>.
import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { MermaidCodeBlock } from "./MermaidCodeBlock";

function extractText(children: ReactNode): string {
  if (typeof children === "string") return children;
  if (typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(extractText).join("");
  if (children && typeof children === "object" && "props" in children) {
    return extractText((children as { props: { children?: ReactNode } }).props.children);
  }
  return "";
}

/** Strip HTML comments (e.g. `<!-- ... -->`) from markdown source.
 *
 * react-markdown escapes them to `&lt;!-- ... --&gt;` and emits them
 * as raw HTML, which the browser renders as visible text. Removing them
 * client-side avoids the visual artefact without changing server-side
 * sanitization (which the main app also depends on).
 */
function stripHtmlComments(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, "");
}

interface MarkdownRendererProps {
  content: string;
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const cleaned = stripHtmlComments(content);
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[rehypeKatex]}
      components={{
        code({ className, children, ...props }) {
          const match = /language-(\w+)/.exec(className || "");
          const lang = match?.[1] || "";
          const codeText = extractText(children).replace(/\n$/, "");

          // Block code (has language-xxx class): mermaid diagram
          if (match && lang === "mermaid") {
            if (codeText.trim()) {
              return <MermaidCodeBlock chart={codeText} />;
            }
            return null;
          }

          // Block code: syntax highlight (Prism oneDark, matches main app)
          if (match) {
            return (
              <SyntaxHighlighter
                language={lang || "text"}
                style={oneDark}
                customStyle={{
                  margin: 0,
                  borderRadius: "6px",
                  fontSize: "13px",
                  lineHeight: "1.6",
                }}
              >
                {codeText}
              </SyntaxHighlighter>
            );
          }

          // Inline code (no language-xxx class)
          return (
            <code className={className} {...props}>
              {children}
            </code>
          );
        },
      }}
    >
      {cleaned}
    </ReactMarkdown>
  );
}
