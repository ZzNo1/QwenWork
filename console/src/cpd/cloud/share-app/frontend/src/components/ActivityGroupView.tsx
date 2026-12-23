// 云端查看页 — 脱敏 ReAct 活动块折叠渲染（与 console 分享模式同语义）。
// 连续的 activity 块由 MessageContent 聚合后传入，默认折叠。
import { useState } from "react";
import { ChevronRightIcon } from "@animateicons/react/lucide";
import type { ActivityBlock } from "../types";
import { MarkdownRenderer } from "./MarkdownRenderer";
import "./ActivityGroupView.css";

interface ActivityGroupViewProps {
  items: ActivityBlock[];
}

function kindLabel(kind: ActivityBlock["kind"]): string {
  if (kind === "thinking") return "思考";
  if (kind === "tool_call") return "调用";
  return "结果";
}

export function ActivityGroupView({ items }: ActivityGroupViewProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="activity-group">
      <button
        type="button"
        className="activity-group-header"
        onClick={() => setExpanded((v) => !v)}
      >
        <span
          className={`activity-group-arrow${expanded ? " activity-group-arrow-open" : ""}`}
        >
          <ChevronRightIcon size={14} isAnimated={false} />
        </span>
        <span className="activity-group-title">思考与工具调用</span>
        <span className="activity-group-steps">{items.length} 步</span>
      </button>
      {expanded ? (
        <div className="activity-group-content">
          {items.map((item, idx) => (
            <div className="activity-entry" key={idx}>
              <div className="activity-entry-head">
                <span className="activity-entry-kind">
                  {kindLabel(item.kind)}
                </span>
                <span className="activity-entry-name" title={item.title}>
                  {item.title}
                </span>
              </div>
              {item.text ? (
                item.kind === "thinking" ? (
                  <div className="activity-entry-markdown markdown-body">
                    <MarkdownRenderer content={item.text} />
                  </div>
                ) : (
                  <pre className="activity-entry-pre">{item.text}</pre>
                )
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
