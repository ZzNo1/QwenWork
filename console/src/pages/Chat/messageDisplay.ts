/**
 * messageDisplay.ts — 消息展示分组 / 折叠语义。
 *
 * 变更记录：
 * - [WorkBuddy|2026-10-22] 原因：块级折叠耗时功能合并重构（此前任务） 概述：迁入 ACTIVITY_ITEM_TYPES / ActivitySegment / groupActivitySegments，并为 text-only 模式补 lastActivityIndex 可见性判断（本次 cpd 迁移补记留痕）
 */
import {
  AgentScopeRuntimeContentType,
  AgentScopeRuntimeMessageType,
  AgentScopeRuntimeRunStatus,
  type IAgentScopeRuntimeMessage,
} from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/types";
import type { AssistantMessageDisplayPreference } from "../../utils/chatDisplayPreference";

export type ResponseMessageDisplayMode = "all" | "text-only" | "result-only";

export function getResponseMessageDisplayMode(
  responseStatus: AgentScopeRuntimeRunStatus,
  preference: AssistantMessageDisplayPreference = "result-collapsed",
): ResponseMessageDisplayMode {
  if (preference === "expanded") return "all";
  if (preference === "process-collapsed") return "text-only";
  if (
    responseStatus === AgentScopeRuntimeRunStatus.Created ||
    responseStatus === AgentScopeRuntimeRunStatus.InProgress
  ) {
    return "text-only";
  }
  return "result-only";
}

function isAlwaysVisible(message: IAgentScopeRuntimeMessage): boolean {
  return (
    message.type === AgentScopeRuntimeMessageType.MCP_APPROVAL_REQUEST ||
    message.type === AgentScopeRuntimeMessageType.ERROR
  );
}

function isEmptyTextMessage(message: IAgentScopeRuntimeMessage): boolean {
  return (
    message.type === AgentScopeRuntimeMessageType.MESSAGE &&
    message.content.every(
      (content) =>
        content.type === AgentScopeRuntimeContentType.TEXT &&
        !content.text.trim(),
    )
  );
}

export type ResponseMessageBlock =
  | { kind: "message"; message: IAgentScopeRuntimeMessage }
  | { kind: "steps"; messages: IAgentScopeRuntimeMessage[] };

export interface CollapsedStepPresentation {
  status: "finished" | "interrupted" | "generating" | "error";
  titleKey: string;
  defaultOpen: boolean;
}

export function filterThinkingMessages(
  messages: IAgentScopeRuntimeMessage[],
  showThinking: boolean,
): IAgentScopeRuntimeMessage[] {
  if (showThinking) return messages;
  return messages.filter(
    (message) => message.type !== AgentScopeRuntimeMessageType.REASONING,
  );
}

export function getCollapsedStepRenderKey(
  firstId: string | number,
  mode: ResponseMessageDisplayMode,
  status: CollapsedStepPresentation["status"],
): string {
  return `steps-${firstId}-${mode}-${status}`;
}

export function getCollapsedStepPresentation(
  status: AgentScopeRuntimeRunStatus,
): CollapsedStepPresentation {
  if (
    status === AgentScopeRuntimeRunStatus.Created ||
    status === AgentScopeRuntimeRunStatus.InProgress
  ) {
    return {
      status: "generating",
      titleKey: "chat.messageDisplay.stepsRunning",
      defaultOpen: true,
    };
  }
  if (status === AgentScopeRuntimeRunStatus.Failed) {
    return {
      status: "error",
      titleKey: "chat.messageDisplay.stepsFailed",
      defaultOpen: false,
    };
  }
  if (
    status === AgentScopeRuntimeRunStatus.Canceled ||
    status === AgentScopeRuntimeRunStatus.Rejected
  ) {
    return {
      status: "interrupted",
      titleKey: "chat.messageDisplay.stepsCanceled",
      defaultOpen: false,
    };
  }
  return {
    status: "finished",
    titleKey: "chat.messageDisplay.stepsCompleted",
    defaultOpen: false,
  };
}

export function getCollapsedGroupStatus(
  responseStatus: AgentScopeRuntimeRunStatus,
  isActiveGroup: boolean,
): AgentScopeRuntimeRunStatus {
  if (!isActiveGroup) return AgentScopeRuntimeRunStatus.Completed;
  if (responseStatus === AgentScopeRuntimeRunStatus.Created) {
    return AgentScopeRuntimeRunStatus.InProgress;
  }
  return responseStatus;
}

/** Find the latest step group that has no following assistant text. */
export function findActiveStepBlockIndex(
  blocks: ResponseMessageBlock[],
): number {
  for (let index = blocks.length - 1; index >= 0; index -= 1) {
    const block = blocks[index];
    if (block.kind === "steps") return index;
    if (block.message.type === AgentScopeRuntimeMessageType.MESSAGE) return -1;
  }
  return -1;
}

export function findLastStepBlockIndex(blocks: ResponseMessageBlock[]): number {
  for (let index = blocks.length - 1; index >= 0; index -= 1) {
    if (blocks[index].kind === "steps") return index;
  }
  return -1;
}

export function countCollapsedSteps(
  messages: IAgentScopeRuntimeMessage[],
): number {
  return messages.filter(
    (message) => message.type !== AgentScopeRuntimeMessageType.MESSAGE,
  ).length;
}

/** Message types that belong to the collapsible activity group. */
export const ACTIVITY_ITEM_TYPES: ReadonlySet<string> = new Set([
  "reasoning",
  "plugin_call",
  "plugin_call_output",
  "tool_call",
  "tool_call_output",
  "function_call",
  "function_call_output",
  "component_call",
  "component_call_output",
  "mcp_call",
  "mcp_call_output",
]);

export type ActivitySegment<T> =
  | { kind: "activity"; items: T[] }
  | { kind: "single"; item: T };

/**
 * Split an ordered item list into segments of consecutive activity items
 * and pass-through single items. HEARTBEAT items are dropped (vendor
 * renders null for them). A MESSAGE item folds into the current group
 * while a later activity item exists (intermediate ReAct output); the
 * MESSAGE after the LAST activity item is the formal answer and stays a
 * standalone segment. ERROR / MCP approval requests break groups.
 */
export function groupActivitySegments<T extends { type?: string }>(
  items: T[],
): Array<ActivitySegment<T>> {
  // First pass: index of the last activity item. MESSAGE items before
  // it are intermediate outputs (more activity follows), so they must
  // not terminate the ongoing group.
  let lastActivityIdx = -1;
  for (let i = 0; i < items.length; i++) {
    const type = items[i]?.type;
    if (type && ACTIVITY_ITEM_TYPES.has(type)) lastActivityIdx = i;
  }

  const segments: Array<ActivitySegment<T>> = [];
  let current: T[] | null = null;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item?.type === "heartbeat") continue;
    if (item?.type && ACTIVITY_ITEM_TYPES.has(item.type)) {
      if (!current) {
        current = [];
        segments.push({ kind: "activity", items: current });
      }
      current.push(item);
    } else if (item?.type === "message" && i < lastActivityIdx && current) {
      // Intermediate model output between tool calls: fold it into the
      // open group. ``current`` is null for a MESSAGE that precedes
      // every activity item (preamble text) or follows a group-breaking
      // single item — those stay standalone.
      current.push(item);
    } else {
      current = null;
      segments.push({ kind: "single", item });
    }
  }
  return segments;
}

/** Group collapsed runs in their original position between visible messages. */
export function groupResponseMessages(
  messages: IAgentScopeRuntimeMessage[],
  mode: ResponseMessageDisplayMode,
): ResponseMessageBlock[] {
  const displayMessages = messages.filter(
    (message) => !isEmptyTextMessage(message),
  );

  if (mode === "all") {
    return displayMessages
      .filter(
        (message) => message.type !== AgentScopeRuntimeMessageType.HEARTBEAT,
      )
      .map((message) => ({ kind: "message", message }));
  }

  let lastMessageIndex = -1;
  if (mode === "result-only") {
    for (let index = displayMessages.length - 1; index >= 0; index -= 1) {
      if (
        displayMessages[index].type === AgentScopeRuntimeMessageType.MESSAGE
      ) {
        lastMessageIndex = index;
        break;
      }
    }
  }

  // text-only: a MESSAGE followed by more activity items is an
  // intermediate ReAct output — it must fold into the surrounding steps
  // block instead of breaking the group mid-stream (multi-step turns
  // stay ONE collapsible unit). Only a MESSAGE after the LAST activity
  // item is the formal answer and stays visible.
  let lastActivityIndex = -1;
  if (mode === "text-only") {
    for (let index = displayMessages.length - 1; index >= 0; index -= 1) {
      const type = displayMessages[index]?.type;
      if (type && ACTIVITY_ITEM_TYPES.has(type)) {
        lastActivityIndex = index;
        break;
      }
    }
  }

  const blocks: ResponseMessageBlock[] = [];
  let collapsedRun: IAgentScopeRuntimeMessage[] = [];
  const flushCollapsedRun = () => {
    if (!collapsedRun.length) return;
    blocks.push({ kind: "steps", messages: collapsedRun });
    collapsedRun = [];
  };

  displayMessages.forEach((message, index) => {
    if (message.type === AgentScopeRuntimeMessageType.HEARTBEAT) return;
    const visible =
      isAlwaysVisible(message) ||
      (mode === "text-only" &&
        message.type === AgentScopeRuntimeMessageType.MESSAGE &&
        index > lastActivityIndex) ||
      (mode === "result-only" && index === lastMessageIndex);

    if (visible) {
      flushCollapsedRun();
      blocks.push({ kind: "message", message });
    } else {
      collapsedRun.push(message);
    }
  });
  flushCollapsedRun();
  return blocks;
}
