import React, { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Markdown, DefaultCards } from "@agentscope-ai/chat";
import { Avatar } from "antd";
import {
  useShareModeStore,
  type ShareRound,
} from "@/cpd/stores/shareModeStore";
import { groupActivitySegments } from "@/pages/Chat/messageDisplay";
import {
  extractBlockDurationsFromCards,
  extractTurnDurationFromResponse,
} from "@/cpd/pages/Chat/BlockDuration/blockDurations";
import ShareActivityGroup, {
  extractTextFromContent,
} from "../ShareActivityGroup";
import ShareFileSection from "./ShareFileSection";
import styles from "./index.module.less";

// 来自 SDK AgentScopeRuntimeMessageType 枚举（types.js:17-36）。
// 分享视图只展示 AI 正式回复，剔除中间过程块。采用黑名单避免误隐藏未知类型。
const ASSISTANT_MIDDLE_BLOCK_TYPES = new Set<string>([
  "reasoning",
  "plugin_call",
  "plugin_call_output",
  "tool_call",
  "tool_call_output",
  "function_call",
  "function_call_output",
  "component_call",
  "component_call_output",
  "mcp_list_tools",
  "mcp_approval_request",
  "mcp_approval_response",
  "mcp_call",
  "mcp_call_output",
  "heartbeat",
  "error",
]);

interface OutputItem {
  id?: string;
  type?: string;
  content?: unknown;
}

type Round = ShareRound;
type WebUIMsg = NonNullable<ShareRound["userMsg"]>;

// 提取消息的后端真实 id（32 位 hex / legacy _qwenpaw_msg_id）。未落盘的
// 临时 user card（sessionApi.patchLastUserMessage 补出）没有该字段，返回 null。
function getPersistedRoundId(msg: WebUIMsg): string | null {
  const cardData = msg.cards?.[0]?.data as
    | {
        _qwenpaw_msg_id?: string;
        input?: Array<{ metadata?: { original_id?: string } | null }>;
        output?: Array<{ metadata?: { original_id?: string } | null }>;
      }
    | undefined;
  const raw =
    cardData?._qwenpaw_msg_id ??
    cardData?.input?.[0]?.metadata?.original_id ??
    cardData?.output?.[0]?.metadata?.original_id;
  return raw ? raw.replace(/_\d+$/, "") : null;
}

// 提取 user 消息的稳定轮 id：与 ShareModeStore.selectedRoundIds /
// ShareChannelBar.allRoundIds 的口径保持一致。优先级：
//   1. cardData._qwenpaw_msg_id（历史遗留注入点，保留兼容）
//   2. cardData.input[0].metadata.original_id / output[0].metadata.original_id
//      —— 后端会话历史序列化（chats/utils.py）把真实 Msg.id（32 位 hex）
//      放在 metadata.original_id；外层 Message.id 是 schemas.py 每次转换
//      随机生成的 uuid4，不能用作 round id
//   3. msg.id（SDK uuid，仅 live 消息兜底；与后端 Msg.id 不匹配时后端会
//      拒绝创建分享，不会静默分享整个会话）
// 这样 scrollIntoView 的 data-round-id 与 querySelector 选择器能匹配上，
// 传给后端的 message_ids 也能与后端 Msg.id 精确匹配。
//
// 注意：AgentScope Runtime SDK 的 message id 带 content-block 索引后缀
// （形如 "9093bdf79ce04f23b7b0fb41e1116204_0"），这里去掉 "_N" 后缀。
export function pickRoundId(msg: WebUIMsg, fallback: string): string {
  const persisted = getPersistedRoundId(msg);
  if (persisted) return persisted;
  return String(msg.id ?? fallback).replace(/_\d+$/, "");
}

// 0b：判断轮次是否已落盘（user/assistant 至少一条带后端真实 id）。
// 未落盘的轮次（generating 中或 flush 未完成）后端按 id 必然匹配不到，
// 进入分享模式时直接排除，避免静默缺失或严格校验 400。
export function isPersistedRound(round: Round): boolean {
  const msg = round.userMsg ?? round.assistantMsg;
  return msg ? getPersistedRoundId(msg as WebUIMsg) !== null : false;
}

export function buildRounds(messages: WebUIMsg[]): Round[] {
  const result: Round[] = [];
  for (const msg of messages) {
    if (msg.role === "user") {
      result.push({
        id: pickRoundId(msg, String(result.length)),
        userMsg: msg,
      });
    } else if (msg.role === "assistant") {
      const last = result[result.length - 1];
      if (last && !last.assistantMsg) {
        last.assistantMsg = msg;
      } else {
        result.push({
          id: pickRoundId(msg, String(result.length)),
          assistantMsg: msg,
        });
      }
    }
  }
  return result;
}

// 提取单条消息的内容数组。
// user 消息内容位于 card.data.input[]，assistant 消息内容位于 card.data.output[]。
// 协议层见 SDK AgentScopeRuntimeMessageType（types.js）。
function getOutput(msg?: WebUIMsg): OutputItem[] {
  if (!msg) return [];
  for (const card of msg.cards ?? []) {
    const d = card.data as { output?: unknown; input?: unknown } | undefined;
    if (!d) continue;
    // assistant 优先取 output（正式回复），user 取 input；二者只可能命中其一。
    if (Array.isArray(d.output)) return d.output as OutputItem[];
    if (Array.isArray(d.input)) return d.input as OutputItem[];
  }
  return [];
}

// 需求 1（share-optimization）：分享模式暂不放开思考/工具调用链折叠块，
// 只展示每轮最终结果（user 消息 + assistant 正式 MESSAGE 块）。待
// 「消息折叠块 + 耗时统计合并重构」（openspec/changes/block-duration-merge/）
// 任务完成后再决定是否放开（改回 true 即可）。
const SHOW_ACTIVITY_GROUP = false;

// 渲染单条消息的所有 output 项：连续的 ReAct 中间块（思考/工具调用链）
// 由 ShareActivityGroup 折叠为一个可展开的耗时块（当前按需求 1 隐藏，
// 见 SHOW_ACTIVITY_GROUP），其余块走原有渲染分支。
function renderMessageContent(msg?: WebUIMsg): React.ReactNode {
  if (!msg) return null;
  const output = getOutput(msg);
  if (!output.length) return null;

  // 耗时来自后端持久化元数据（历史消息自带），不依赖 live SSE。
  const durationMap = extractBlockDurationsFromCards([
    msg as Parameters<typeof extractBlockDurationsFromCards>[0][number],
  ]);
  const turnWall = extractTurnDurationFromResponse({ output });

  const nodes: React.ReactNode[] = [];
  groupActivitySegments(output).forEach((seg, segIdx) => {
    if (seg.kind === "activity") {
      if (!SHOW_ACTIVITY_GROUP) return; // 需求 1：暂隐藏思考/工具调用链折叠块
      nodes.push(
        <ShareActivityGroup
          key={`activity-${segIdx}`}
          items={seg.items}
          durationMap={durationMap}
          turnWallDuration={turnWall}
        />,
      );
      return;
    }
    const item = seg.item;
    const i = segIdx;
    const type = (item.type ?? "").toLowerCase();
    if (ASSISTANT_MIDDLE_BLOCK_TYPES.has(type)) return; // 兜底过滤中间块

    if (type === "message") {
      const text = extractTextFromContent(item.content);
      if (text) {
        nodes.push(<Markdown key={item.id ?? i} content={text} />);
      }
    } else if (["files", "images", "videos", "audios", "file"].includes(type)) {
      const CardComp = (
        DefaultCards as unknown as Record<
          string,
          React.ComponentType<Record<string, unknown>>
        >
      )[type];
      if (CardComp) {
        try {
          nodes.push(
            <div key={item.id ?? i} className={styles.cardWrapper}>
              <CardComp {...(item as Record<string, unknown>)} />
            </div>,
          );
        } catch {
          /* fallback to text */
        }
      }
    } else {
      // 未知类型：尝试从 content 提取文本渲染
      const text = extractTextFromContent(item.content);
      if (text) {
        nodes.push(<Markdown key={item.id ?? i} content={text} />);
      }
    }
  });

  return nodes.length ? <>{nodes}</> : null;
}

interface ShareConversationListProps {
  /** 后端真实 chat_id，供会话末尾的文件区块拉取产物/消息内文件。 */
  chatId: string | null;
}

const ShareConversationList: React.FC<ShareConversationListProps> = ({
  chatId,
}) => {
  const {
    selectedRoundIds,
    toggleRound,
    isShareMode,
    rounds,
    entryRoundId,
    compacted,
  } = useShareModeStore();
  const { t } = useTranslation();
  // user 气泡背景：与 SDK 的 colorPrimaryBg 对齐，改用 accent 软底令牌，
  // 换主题色/暗色时与聊天模式同步（此前写死 #e0deff，换色后两处会不一致）。
  const userBubbleStyle = useMemo<React.CSSProperties>(
    () => ({ background: "var(--app-accent-soft)" }),
    [],
  );

  // 进入分享模式时，滚动到 entryRoundId 对应的轮次，使其顶部对齐滚动容器顶部。
  // 仅 isShareMode 从 false -> true 时触发一次，避免后续勾选切换造成误滚动。
  const lastScrolledRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isShareMode) {
      lastScrolledRef.current = null;
      return;
    }
    const targetId = entryRoundId ?? selectedRoundIds[0];
    if (!targetId) return;
    if (lastScrolledRef.current === targetId) return;
    lastScrolledRef.current = targetId;

    let cancelled = false;
    let retryCount = 0;
    const MAX_RETRIES = 5;

    const tryScroll = () => {
      if (cancelled) return;
      const el = document.querySelector<HTMLElement>(
        `[data-round-id="${CSS.escape(targetId)}"]`,
      );
      if (!el) {
        // 元素尚未 mount —— 重试
        if (retryCount++ < MAX_RETRIES) {
          setTimeout(tryScroll, 100);
        }
        return;
      }
      // 滚动容器是 .chatMessagesArea（CSS module 编译后 class 名会带哈希，
      // 用 [class*='chatMessagesArea'] 匹配）。
      const container = el.closest<HTMLElement>(
        "[class*='chatMessagesArea']",
      ) as HTMLElement | null;
      if (!container) {
        el.scrollIntoView({ behavior: "auto", block: "start" });
        return;
      }

      // 1. 先重置 scrollTop=0，消除聊天模式残留的滚动位置
      container.scrollTop = 0;
      // 2. 强制 reflow，让浏览器基于 scrollTop=0 重新计算布局
      void container.offsetHeight;

      // 3. 在 scrollTop=0 的基准下，元素顶部到容器顶部的距离就是目标 scrollTop。
      //    再减去分享标题栏高度（60px），使目标轮次停在标题栏下方而非被遮挡。
      //    64px header 留 4px 视觉间距 → 60px。
      const SHARE_HEADER_OFFSET = 60;
      const containerRect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const targetScrollTop = Math.max(
        0,
        elRect.top - containerRect.top - SHARE_HEADER_OFFSET,
      );

      container.scrollTop = targetScrollTop;
    };

    // 用 setTimeout 而非 requestAnimationFrame：Markdown 等组件可能需要
    // 更多时间完成渲染和布局，100ms 延迟更可靠。
    const timer = setTimeout(tryScroll, 100);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isShareMode, entryRoundId, selectedRoundIds]);

  if (!rounds.length) {
    return <div className={styles.empty}>暂无对话内容</div>;
  }

  return (
    <div className={styles.list}>
      {compacted && (
        <div className={styles.compactedNotice} role="status">
          {/* [WorkBuddy|2026-10-24] 原因：R1 i18n 命名空间残留修复 概述：share.compactedNotice → cpd.share.compactedNotice */}
          {t(
            "cpd.share.compactedNotice",
            "该会话的上下文已压缩，这里只显示最近可见的对话；更早的内容不会出现在本次分享中。",
          )}
        </div>
      )}
      {rounds.map((round) => {
        const selected = selectedRoundIds.includes(round.id);
        return (
          <div
            key={round.id}
            data-round-id={round.id}
            className={`${styles.roundBlock} ${
              selected ? styles.roundSelected : ""
            }`}
          >
            <div className={styles.shareCheckboxWrap}>
              <input
                type="checkbox"
                className={styles.shareCheckbox}
                checked={selected}
                onChange={() => toggleRound(round.id)}
              />
            </div>
            <div className={styles.roundInner}>
              {/* 用户消息 */}
              <div className={`${styles.bubble} ${styles.bubbleUser}`}>
                <div className={styles.bubbleContent} style={userBubbleStyle}>
                  {renderMessageContent(round.userMsg)}
                </div>
              </div>
              {/* AI 回复 */}
              <div className={`${styles.bubble} ${styles.bubbleAssistant}`}>
                <div className={styles.avatarWrap}>
                  <Avatar src="/qwenpaw.png" size={36} />
                </div>
                <div className={styles.bubbleContent}>
                  {renderMessageContent(round.assistantMsg)}
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* 会话末尾：文件产物 / 消息内文件，带勾选框决定是否上传分享 */}
      <ShareFileSection chatId={chatId} />
    </div>
  );
};

export default ShareConversationList;
