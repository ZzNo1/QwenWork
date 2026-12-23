/**
 * pages/Chat/HostBubbles.tsx — host-side response renderer for CoPaw-specific
 * Markdown, media download, artifact, and plugin behavior.
 *
 * Why wrappers:
 * - We register HostResponseCard into options.cards so the SDK Cards
 *   dispatcher invokes it instead of the vendor default.
 * - The wrapper itself subscribes to the chat extension registry via hooks,
 *   so it re-renders when plugins register/dispose — no need to rebuild the
 *   parent useMemo (and avoid re-mounting bubbles on every plugin change).
 *
 * SDK 1.2 integrations use the public request.render/prepend/append seam.
 * HostRequestCard retains the original vendor-card wrapper for callers that
 * register it directly; do not also configure the same public request slots.
 * Vendor response primitives remain private dependencies because CoPaw
 * replaces individual Markdown/media/tool rendering rather than only framing
 * the default response bubble.
 *
 * 变更记录：
 * - [WorkBuddy|2026-10-22] 原因：块级折叠耗时功能合并重构（此前任务） 概述：DefaultHostResponseCard 组装 timing 事实（generating/settled/settleAtMs/turnWallDurationMs/resolveDurationKeys），并修正 card 级 duration-key 解析（本次 cpd 迁移补记留痕）
 */
import React, {
  useDeferredValue,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import VendorRequestCard from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Request/Card";
import AgentScopeRuntimeResponseBuilder from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Builder";
import ResponseActions from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Actions";
import ResponseError from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Error";
import ResponseReasoning from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Reasoning";
import ResponseTool from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Tool";
import {
  AgentScopeRuntimeContentType,
  AgentScopeRuntimeMessageType,
  AgentScopeRuntimeRunStatus,
  Bubble,
  DefaultCards,
  Markdown,
  type IAgentScopeRuntimeMessage,
  type IAgentScopeRuntimeResponse,
} from "@agentscope-ai/chat";
import { useChatAnywhereOptions } from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Context/ChatAnywhereOptionsContext";
import { Avatar, Flex } from "antd";
import { useTranslation } from "react-i18next";
import { renderableCodeComponents } from "../../components/RenderableCodeBlock";
import { useEffectiveFontSize } from "@/contexts/FontSizeContext";
import {
  useChatScalarSnapshot,
  useChatListSnapshot,
} from "../../plugins/registry/useChatExtensions";
import { ChatScalar, ChatList } from "../../plugins/registry/slotKeys";
import { PluginSlotBoundary } from "../../plugins/registry/PluginSlotBoundary";
import type {
  ChatRequestData,
  ChatResponseData,
} from "../../plugins/registry/types";
import { DownloadableAudios } from "../../components/Chat/MediaDownload";
import { ToolCallTurnBoundary } from "./turnEndedProvider";
import ResponseArtifactList from "../../features/files-workspace/ResponseArtifactList";
import { isToolLikeResponseMessageType } from "./responseMessageTypes";
import {
  countCollapsedSteps,
  filterThinkingMessages,
  findActiveStepBlockIndex,
  findLastStepBlockIndex,
  getCollapsedGroupStatus,
  getCollapsedStepPresentation,
  getCollapsedStepRenderKey,
  getResponseMessageDisplayMode,
  groupResponseMessages,
} from "./messageDisplay";
import styles from "./HostBubbles.module.less";
import LazyAccordion from "./LazyAccordion";
// [WorkBuddy|2026-10-22] 原因：块级折叠耗时功能迁入 cpd 隔离区 概述：blockDurations import 改指向 @/cpd（接线点，调用逻辑零改动）
import {
  durationKeysForItem,
  extractTurnDurationFromResponse,
} from "@/cpd/pages/Chat/BlockDuration/blockDurations";
import {
  getAssistantMessageDisplayPreference,
  getShowThinkingPreference,
  subscribeChatDisplayPreference,
  type AssistantMessageDisplayPreference,
} from "../../utils/chatDisplayPreference";

function sortByOrder<T extends { item: { order?: number } }>(arr: T[]): T[] {
  return arr
    .slice()
    .sort((a, b) => (a.item.order ?? 100) - (b.item.order ?? 100));
}

function DeferredMarkdown({
  content,
  cursor,
}: {
  content: string;
  cursor: boolean;
}) {
  // Parsing Markdown, code fences, and diagrams is substantially more
  // expensive than appending stream text. A deferred value lets React skip
  // obsolete intermediate parses while keeping input and scrolling responsive.
  const deferredContent = useDeferredValue(content);
  const baseFontSize = useEffectiveFontSize();

  return (
    <Markdown
      baseFontSize={baseFontSize}
      components={renderableCodeComponents}
      content={deferredContent}
      cursor={cursor}
    />
  );
}

const HostMessage = React.memo(function HostMessage({
  data,
}: {
  data: IAgentScopeRuntimeMessage;
}) {
  const replaceMediaURL = useChatAnywhereOptions(
    (options) => options.api?.replaceMediaURL,
  );
  const onFileCardClick = useChatAnywhereOptions(
    (options) => options.api?.onFileCardClick,
  );
  const formatMediaURL = (url?: string) =>
    url ? replaceMediaURL?.(url) || url : url;
  const baseFontSize = useEffectiveFontSize();

  if (!data.content?.length) return null;

  return (
    <>
      {data.content.map((item, index) => {
        switch (item.type) {
          case AgentScopeRuntimeContentType.TEXT:
            return (
              <DeferredMarkdown
                key={index}
                content={item.text}
                cursor={item.status === AgentScopeRuntimeRunStatus.InProgress}
              />
            );
          case AgentScopeRuntimeContentType.REFUSAL:
            return (
              <Markdown
                key={index}
                content={item.refusal}
                raw
                baseFontSize={baseFontSize}
              />
            );
          case AgentScopeRuntimeContentType.IMAGE:
            return (
              <DefaultCards.Images
                key={index}
                data={[{ url: formatMediaURL(item.image_url) }]}
              />
            );
          case AgentScopeRuntimeContentType.VIDEO:
            return (
              <DefaultCards.Videos
                key={index}
                data={[
                  {
                    poster: formatMediaURL(item.video_poster),
                    src: formatMediaURL(item.video_url) || "",
                  },
                ]}
              />
            );
          case AgentScopeRuntimeContentType.FILE:
            return (
              <DefaultCards.Files
                key={index}
                data={[
                  {
                    name: item.file_name || item.fileName || item.file_id,
                    size: item.file_size,
                    url: formatMediaURL(item.file_url),
                  },
                ]}
                onClick={onFileCardClick}
              />
            );
          case AgentScopeRuntimeContentType.AUDIO:
            return (
              <DownloadableAudios
                key={index}
                data={[
                  { src: formatMediaURL(item.audio_url || item.data) || "" },
                ]}
              />
            );
          default:
            return <div key={index}>{JSON.stringify(item)}</div>;
        }
      })}
    </>
  );
});

function renderResponseMessage(item: IAgentScopeRuntimeMessage) {
  if (isToolLikeResponseMessageType(item.type)) {
    return <ResponseTool key={item.id} data={item} />;
  }
  switch (item.type) {
    case AgentScopeRuntimeMessageType.MESSAGE:
      return <HostMessage key={item.id} data={item} />;
    case AgentScopeRuntimeMessageType.MCP_APPROVAL_REQUEST:
      return <ResponseTool key={item.id} data={item} isApproval />;
    case AgentScopeRuntimeMessageType.REASONING:
      return <ResponseReasoning key={item.id} data={item} />;
    case AgentScopeRuntimeMessageType.ERROR:
      return <ResponseError key={item.id} data={item} />;
    case AgentScopeRuntimeMessageType.HEARTBEAT:
      return null;
    default:
      console.warn(`[WIP] Unknown message type: ${item.type}`);
      return null;
  }
}

function DefaultHostResponseCard({
  data,
  messageId,
  isLast,
  contentPrepend,
  contentAppend,
}: {
  data: IAgentScopeRuntimeResponse;
  messageId: string;
  isLast?: boolean;
  contentPrepend?: React.ReactNode;
  contentAppend?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const avatar = useChatAnywhereOptions((options) => options.welcome?.avatar);
  const nick = useChatAnywhereOptions((options) => options.welcome?.nick);
  const nickNode =
    typeof nick === "string" || React.isValidElement(nick) ? nick : null;
  const mergedMessages = useMemo(
    () => AgentScopeRuntimeResponseBuilder.mergeToolMessages(data.output),
    [data.output],
  );
  const showThinking = useSyncExternalStore(
    subscribeChatDisplayPreference,
    getShowThinkingPreference,
    () => true,
  );
  const messages = useMemo(
    () => filterThinkingMessages(mergedMessages, showThinking),
    [mergedMessages, showThinking],
  );
  const assistantDisplayPreference =
    useSyncExternalStore<AssistantMessageDisplayPreference>(
      subscribeChatDisplayPreference,
      getAssistantMessageDisplayPreference,
      () => "result-collapsed",
    );
  const messageDisplayMode = getResponseMessageDisplayMode(
    data.status,
    assistantDisplayPreference,
  );
  const messageBlocks = useMemo(
    () => groupResponseMessages(messages, messageDisplayMode),
    [messageDisplayMode, messages],
  );
  const activeStepBlockIndex = findActiveStepBlockIndex(messageBlocks);
  const statusStepBlockIndex =
    messageDisplayMode === "text-only"
      ? activeStepBlockIndex
      : findLastStepBlockIndex(messageBlocks);

  // Activity-timing facts for the collapsible steps group. The group is
  // ONE timing unit across the whole response (multi-step ReAct turns
  // stay latched through transient generating dips); see
  // activityTiming.ts for the state machine.
  const generating = AgentScopeRuntimeResponseBuilder.maybeGenerating(data);
  // ``Completed`` is an absolute terminal state in this runtime (the
  // backend never resumes a completed response, and reconnect replay
  // only attaches to still-active runs), so it finalizes the activity
  // group too — otherwise a turn that ends without a formal MESSAGE
  // would spin for the 5s grace period before collapsing.
  const settled =
    data.status === AgentScopeRuntimeRunStatus.Completed ||
    data.status === AgentScopeRuntimeRunStatus.Failed ||
    data.status === AgentScopeRuntimeRunStatus.Canceled;
  // Wall-clock moment this response settled (stream → terminal status),
  // captured once at the observed transition. The steps accordion
  // REMOUNTS at that very render (its key embeds the display mode +
  // status, both flip on settle), so the timing hook cannot observe
  // working → finalized in place — it needs this timestamp to freeze
  // the live clock across the remount (see activityTiming.ts). History
  // replay mounts straight into the settled state: no transition, no
  // timestamp, and the hook falls back to the persisted values.
  const settleClockRef = useRef<{ settled: boolean; at: number | null } | null>(
    null,
  );
  if (settleClockRef.current === null) {
    settleClockRef.current = { settled, at: null };
  } else if (settleClockRef.current.settled !== settled) {
    settleClockRef.current = {
      settled,
      at: settled ? Date.now() : settleClockRef.current.at,
    };
  }
  const settleAtMs = settleClockRef.current.at;
  const turnWallDurationMs = useMemo(
    () => extractTurnDurationFromResponse(data),
    [data.output],
  );
  // Card-level duration-key resolution for reasoning items. The
  // occurrence counter is scoped to the WHOLE response card (not per
  // steps block): thinking blocks split across groups by interleaved
  // text must keep incrementing their ``#n`` suffix, and explicit
  // ``metadata.duration_key`` entries (history converter) resolve 1:1.
  const resolveDurationKeys = useMemo(() => {
    const occurrenceByItem = new Map<unknown, number>();
    const counts: Record<string, number> = {};
    for (const m of messages) {
      if (m?.type === AgentScopeRuntimeMessageType.REASONING) {
        const originalId = (m as { metadata?: { original_id?: unknown } })
          ?.metadata?.original_id;
        if (originalId) {
          const oid = String(originalId);
          occurrenceByItem.set(m, counts[oid] ?? 0);
          counts[oid] = (counts[oid] ?? 0) + 1;
        }
      }
    }
    return (item: unknown): string[] =>
      durationKeysForItem(item, occurrenceByItem.get(item) ?? 0);
  }, [messages]);

  if (
    !messages.length &&
    AgentScopeRuntimeResponseBuilder.maybeGenerating(data)
  ) {
    return <Bubble.Spin />;
  }

  return (
    <>
      {avatar ? (
        <Flex align="center" gap={8} style={{ marginBottom: 8 }}>
          <Avatar src={avatar} />
          {nickNode ? <span>{nickNode}</span> : null}
        </Flex>
      ) : null}
      {contentPrepend}
      {messageBlocks.map((block, index) => {
        if (block.kind === "message") {
          return renderResponseMessage(block.message);
        }

        const groupStatus = getCollapsedGroupStatus(
          data.status,
          index === statusStepBlockIndex,
        );
        const presentation = getCollapsedStepPresentation(groupStatus);
        const firstId = block.messages[0]?.id ?? index;
        const stepCount = countCollapsedSteps(block.messages);
        if (stepCount === 0) {
          return (
            <React.Fragment key={`messages-${firstId}`}>
              {block.messages.map(renderResponseMessage)}
            </React.Fragment>
          );
        }
        return (
          <LazyAccordion
            className={styles.collapsedSteps}
            key={getCollapsedStepRenderKey(
              firstId,
              messageDisplayMode,
              presentation.status,
            )}
            status={presentation.status}
            title={t(presentation.titleKey, {
              count: stepCount,
            })}
            defaultOpen={presentation.defaultOpen}
            timing={{
              items: block.messages,
              activityGroupKey: String(firstId),
              generating,
              settled,
              hasFollowingContent: index < messageBlocks.length - 1,
              hasFollowingError: messageBlocks
                .slice(index + 1)
                .some(
                  (b) =>
                    b.kind === "message" &&
                    b.message.type === AgentScopeRuntimeMessageType.ERROR,
                ),
              responseStatus: data.status,
              turnWallDurationMs,
              settleAtMs,
              resolveDurationKeys,
            }}
            renderChildren={() => (
              <>{block.messages.map(renderResponseMessage)}</>
            )}
          />
        );
      })}
      {data.error ? <ResponseError data={data.error} /> : null}
      {!messages.length && data.status === "canceled" ? (
        <Bubble.Interrupted title={t("chat.turnCanceled")} />
      ) : null}
      {contentAppend}
      {AgentScopeRuntimeResponseBuilder.maybeDone(data) ? (
        <ResponseArtifactList messages={messages} />
      ) : null}
      <ResponseActions data={data} messageId={messageId} isLast={isLast} />
    </>
  );
}

function HostRequestCardContent(props: { data: ChatRequestData }) {
  const extScalar = useChatScalarSnapshot();
  const extLists = useChatListSnapshot();

  const renderEntry = extScalar[ChatScalar.requestRender];
  const renderFn = renderEntry?.value;
  const prependList = sortByOrder(extLists[ChatList.requestPrepend]);
  const appendList = sortByOrder(extLists[ChatList.requestAppend]);

  // prepend/append routed through vendor's contentPrepend/contentAppend
  // slot so actions stay last. Mirrors HostResponseCard.
  const contentPrepend =
    prependList.length === 0 ? null : (
      <>
        {prependList.map((e) => (
          <PluginSlotBoundary
            key={e.item.id}
            slot={ChatList.requestPrepend}
            pluginId={e.pluginId}
          >
            {e.item.render({ data: props.data })}
          </PluginSlotBoundary>
        ))}
      </>
    );
  const contentAppend =
    appendList.length === 0 ? null : (
      <>
        {appendList.map((e) => (
          <PluginSlotBoundary
            key={e.item.id}
            slot={ChatList.requestAppend}
            pluginId={e.pluginId}
          >
            {e.item.render({ data: props.data })}
          </PluginSlotBoundary>
        ))}
      </>
    );

  const fallback = () => (
    <VendorRequestCard
      data={
        props.data as unknown as React.ComponentProps<
          typeof VendorRequestCard
        >["data"]
      }
      contentPrepend={contentPrepend}
      contentAppend={contentAppend}
    />
  );

  if (renderFn) {
    return (
      <PluginSlotBoundary
        slot={ChatScalar.requestRender}
        pluginId={renderEntry!.pluginId}
        fallback={fallback()}
      >
        {renderFn({ data: props.data, fallback })}
      </PluginSlotBoundary>
    );
  }
  return fallback();
}

const MemoizedHostRequestCard = React.memo(HostRequestCardContent);

export function HostRequestCard(props: { data: ChatRequestData }) {
  return <MemoizedHostRequestCard {...props} />;
}

function HostResponseCardContent(props: {
  id: string;
  data: ChatResponseData;
  isLast?: boolean;
}) {
  const extScalar = useChatScalarSnapshot();
  const extLists = useChatListSnapshot();

  const renderEntry = extScalar[ChatScalar.responseRender];
  const renderFn = renderEntry?.value;
  const prependList = sortByOrder(extLists[ChatList.responsePrepend]);
  const appendList = sortByOrder(extLists[ChatList.responseAppend]);

  // prepend/append are routed through vendor's contentPrepend/contentAppend
  // slot so they land BETWEEN messages and Actions — actions always last.
  // Vendor change: see Response/Card.js DefaultResponseRender, which now
  // reads props.contentPrepend / props.contentAppend.
  const contentPrepend =
    prependList.length === 0 ? null : (
      <>
        {prependList.map((e) => (
          <PluginSlotBoundary
            key={e.item.id}
            slot={ChatList.responsePrepend}
            pluginId={e.pluginId}
          >
            {e.item.render({ data: props.data, isLast: props.isLast })}
          </PluginSlotBoundary>
        ))}
      </>
    );
  const contentAppend =
    appendList.length === 0 ? null : (
      <>
        {appendList.map((e) => (
          <PluginSlotBoundary
            key={e.item.id}
            slot={ChatList.responseAppend}
            pluginId={e.pluginId}
          >
            {e.item.render({ data: props.data, isLast: props.isLast })}
          </PluginSlotBoundary>
        ))}
      </>
    );

  const fallback = () => (
    <DefaultHostResponseCard
      data={props.data as unknown as IAgentScopeRuntimeResponse}
      messageId={props.id}
      isLast={props.isLast}
      contentPrepend={contentPrepend}
      contentAppend={contentAppend}
    />
  );

  if (renderFn) {
    return (
      <PluginSlotBoundary
        slot={ChatScalar.responseRender}
        pluginId={renderEntry!.pluginId}
        fallback={fallback()}
      >
        {renderFn({
          data: props.data,
          isLast: props.isLast,
          fallback,
        })}
      </PluginSlotBoundary>
    );
  }
  return fallback();
}

const MemoizedHostResponseCard = React.memo(HostResponseCardContent);

export function HostResponseCard(props: {
  id: string;
  data: ChatResponseData;
  isLast?: boolean;
}) {
  // Tool cards cannot tell a running call from one whose turn was interrupted
  // because both lack a result message. Wrapping the whole card publishes the
  // turn state without re-rendering its body: the memoized content bails out
  // on unchanged props.
  return (
    <ToolCallTurnBoundary
      data={props.data as unknown as IAgentScopeRuntimeResponse}
    >
      <MemoizedHostResponseCard {...props} />
    </ToolCallTurnBoundary>
  );
}
