/**
 * ShareActivityGroup — 分享模式下的 ReAct 思考/工具链折叠块（纯展示版）。
 *
 * 与聊天模式的区别：不依赖 useBlockDurationStore（live SSE）
 * 与 vendor SDK 的 Reasoning/Tool 组件（Provider 外曾崩溃），耗时完全来自
 * 后端持久化元数据（qwenpaw_block_durations / qwenpaw_turn_duration），
 * 内容用 Markdown + 行式工具条目渲染。默认折叠，点击展开。
 *
 * 计时语义与聊天模式同源（useActivityTiming 静态模式：generating=false /
 * settled=true，durations 经 staticDurations 直传，不经 zustand）。
 */
import React, { useState } from "react";
import {
  CaretRightOutlined,
  MessageOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import { Markdown } from "@agentscope-ai/chat";
import { useActivityTiming } from "@/cpd/pages/Chat/BlockDuration/activityTiming";
import { countCollapsedSteps } from "@/pages/Chat/messageDisplay";
import ActivityElapsed from "@/cpd/pages/Chat/BlockDuration/ActivityElapsed";
import styles from "./index.module.less";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ShareActivityItem = any;

/** 协议层 content 的文本提取（兼容数组/裸字符串/单层对象）。 */
export function extractTextFromContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((seg) => {
        if (typeof seg === "string") return seg;
        if (seg && typeof seg === "object") {
          const obj = seg as Record<string, unknown>;
          if (typeof obj.text === "string") return obj.text;
        }
        return "";
      })
      .filter((s) => s.length > 0)
      .join("\n\n");
  }
  if (content && typeof content === "object") {
    const obj = content as Record<string, unknown>;
    if (typeof obj.text === "string") return obj.text;
  }
  return "";
}

function toolNameOf(item: ShareActivityItem): string {
  for (const seg of item?.content ?? []) {
    const name = seg?.data?.name;
    if (typeof name === "string" && name) return name;
  }
  return item?.type ?? "tool";
}

function isToolOutput(type: string): boolean {
  return (
    type.endsWith("_output") || type === "tool_result" || type === "output"
  );
}

export const ShareActivityGroup: React.FC<{
  items: ShareActivityItem[];
  /** 持久化的单块耗时表（key → ms），来自 extractBlockDurationsFromCards。 */
  durationMap?: Record<string, number>;
  /** 持久化的整轮墙钟耗时（ms），优先于单块求和。 */
  turnWallDuration?: number | null;
}> = ({ items, durationMap, turnWallDuration }) => {
  const [expanded, setExpanded] = useState(false);

  const timing = useActivityTiming({
    items,
    generating: false,
    settled: true,
    hasFollowingContent: true,
    turnWallDurationMs: turnWallDuration ?? null,
    staticDurations: durationMap,
  });

  // Same counting rule as the chat accordion (HostBubbles →
  // countCollapsedSteps): intermediate MESSAGE items fold into the group
  // as "中间输出" entries but are NOT steps, so a turn shows the same
  // number here as it does in normal mode.
  const stepCount = countCollapsedSteps(items);

  return (
    <div className={styles.activityGroup}>
      <div
        className={styles.header}
        role="button"
        tabIndex={0}
        onClick={() => setExpanded((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setExpanded((v) => !v);
          }
        }}
      >
        <CaretRightOutlined
          className={`${styles.arrow} ${expanded ? styles.arrowOpen : ""}`}
        />
        <span className={styles.title}>思考与工具调用</span>
        <span className={styles.steps}>{stepCount} 步</span>
        {timing.elapsed !== null && (
          <span className={styles.elapsed}>
            <ActivityElapsed timing={timing} />
          </span>
        )}
      </div>
      {expanded && (
        <div className={styles.content}>
          {items.map((item, i) => {
            const type = String(item?.type ?? "");
            if (type === "reasoning" || type === "message") {
              const text = extractTextFromContent(item?.content);
              if (!text) return null;
              return (
                <div key={item?.id ?? i} className={styles.entry}>
                  <div className={styles.entryHead}>
                    <MessageOutlined className={styles.entryIcon} />
                    <span>{type === "reasoning" ? "思考" : "中间输出"}</span>
                  </div>
                  <div className={styles.entryBody}>
                    <Markdown content={text} />
                  </div>
                </div>
              );
            }
            const name = toolNameOf(item);
            return (
              <div key={item?.id ?? i} className={styles.entry}>
                <div className={styles.entryHead}>
                  <ToolOutlined className={styles.entryIcon} />
                  <span className={styles.entryName} title={name}>
                    {name}
                  </span>
                  <span className={styles.entryKind}>
                    {isToolOutput(type) ? "结果" : "调用"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ShareActivityGroup;
