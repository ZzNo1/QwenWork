// Phase 3.2b — message content dispatcher
// Iterates a message's content[] blocks:
//   text → MarkdownRenderer
//   data → resolve share://files/{hash}/{name} → FileCard
//   activity (consecutive runs) → collapsed ActivityGroupView（当前按需求 1
//   隐藏，见 SHOW_ACTIVITY_GROUPS；SSR fallback 不渲染消息明细，无
//   hydration 不一致问题）
import type { ActivityBlock, FileIndexItem, ShareMessage } from "../types";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { FileCard } from "./FileCard";
import { ActivityGroupView } from "./ActivityGroupView";
import { parseShareUrl } from "../utils/filePlaceholder";

// 需求 1（share-optimization）：分享页暂不放开思考/工具调用链折叠块，
// 只展示每轮最终结果。待「消息折叠块 + 耗时统计合并重构」
// （openspec/changes/block-duration-merge/）完成后再决定是否放开
// （改回 true 即可）。注意：这只影响展示层，上传数据仍含脱敏 activity
// 块（sanitize.py 的迭代二设计），可随时恢复。
const SHOW_ACTIVITY_GROUPS = false;

interface MessageContentProps {
  message: ShareMessage;
  fileIndex: FileIndexItem[];
  token: string;
}

export function MessageContent({
  message,
  fileIndex,
  token,
}: MessageContentProps) {
  // 先把连续 activity 块聚合成组，再统一渲染。
  type Segment =
    | { kind: "activity"; items: ActivityBlock[] }
    | { kind: "block"; block: ShareMessage["content"][number] };
  const segments: Segment[] = [];
  for (const block of message.content) {
    if (block.type === "activity") {
      const last = segments[segments.length - 1];
      if (last && last.kind === "activity") {
        last.items.push(block);
      } else {
        segments.push({ kind: "activity", items: [block] });
      }
    } else {
      segments.push({ kind: "block", block });
    }
  }

  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.kind === "activity") {
          if (!SHOW_ACTIVITY_GROUPS) return null; // 需求 1：暂隐藏折叠块
          return <ActivityGroupView key={idx} items={seg.items} />;
        }
        const block = seg.block;
        if (block.type === "text") {
          return (
            <div key={idx} className="markdown-body">
              <MarkdownRenderer content={block.text} />
            </div>
          );
        }

        if (block.type === "data") {
          const parsed = parseShareUrl(block.source?.url ?? "");
          const file = parsed
            ? fileIndex.find((f) => f.file_hash === parsed.hash)
            : undefined;
          if (file) {
            return <FileCard key={idx} file={file} token={token} />;
          }
          // Placeholder could not be resolved to a file — show fallback link
          return (
            <div key={idx} className="share-file-unresolved">
              [附件: {parsed?.name ?? "未知文件"}]
            </div>
          );
        }

        // Unknown block type — skip
        return null;
      })}
    </>
  );
}
