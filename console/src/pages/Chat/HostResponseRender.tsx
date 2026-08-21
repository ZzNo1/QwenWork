/**
 * pages/Chat/HostResponseRender.tsx — host clone of the vendor's
 * DefaultResponseRender (Response/Card.js) with activity-group collapsing.
 *
 * Consecutive REASONING / tool-family items from `mergeToolMessages` are
 * aggregated into `<ActivityGroup>` (collapsible: live spinner + ticking
 * elapsed while working, "Completed · elapsed" header once done). MESSAGE,
 * ERROR and MCP approval items render through the vendor components
 * unchanged.
 *
 * Deep imports mirror HostBubbles.tsx; if the SDK reorganizes its internal
 * paths, update the import statements below.
 */
import React, { useMemo } from "react";
import { Avatar, Flex } from "antd";
import { Bubble } from "@agentscope-ai/chat";
import VendorResponseBuilder from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Builder";
import VendorMessageOriginal from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Message";
import VendorToolOriginal from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Tool";
import VendorReasoningOriginal from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Reasoning";
import VendorErrorOriginal from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Error";
import VendorActionsOriginal from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Actions";
import { useChatAnywhereOptions } from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Context/ChatAnywhereOptionsContext";
import { groupActivitySegments } from "./activityGrouping";
import { ActivityGroup } from "./components/ActivityGroup";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyProps = any;

const VendorMessage = VendorMessageOriginal as React.ComponentType<AnyProps>;
const VendorTool = VendorToolOriginal as React.ComponentType<AnyProps>;
const VendorReasoning =
  VendorReasoningOriginal as React.ComponentType<AnyProps>;
const VendorError = VendorErrorOriginal as React.ComponentType<AnyProps>;
const VendorActions = VendorActionsOriginal as React.ComponentType<AnyProps>;

const TOOL_RENDER_TYPES = new Set([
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

function renderSingleItem(item: AnyProps): React.ReactNode {
  switch (item?.type) {
    case "message":
      return <VendorMessage data={item} key={item.id} />;
    case "mcp_approval_request":
      return <VendorTool data={item} isApproval key={item.id} />;
    case "reasoning":
      return <VendorReasoning data={item} key={item.id} />;
    case "error":
      return <VendorError data={item} key={item.id} />;
    case "heartbeat":
      return null;
    default:
      if (item?.type && TOOL_RENDER_TYPES.has(item.type)) {
        return <VendorTool data={item} key={item.id} />;
      }
      console.warn(`[WIP] Unknown message type: ${item?.type}`);
      return null;
  }
}

export default function HostResponseRender(props: {
  data: AnyProps;
  isLast?: boolean;
  contentPrepend?: React.ReactNode;
  contentAppend?: React.ReactNode;
}) {
  const avatar = useChatAnywhereOptions((v: AnyProps) => v?.welcome?.avatar);
  const nick = useChatAnywhereOptions((v: AnyProps) => v?.welcome?.nick);

  const messages = useMemo(
    () => VendorResponseBuilder.mergeToolMessages(props.data.output),
    [props.data.output],
  );
  const segments = useMemo(
    () => groupActivitySegments(messages ?? []),
    [messages],
  );

  // Response-level lifecycle for the activity groups: `generating` while
  // the turn streams; `settled` on hard terminal states (failed/canceled)
  // so groups finalize even without a formal answer.
  const rawStatus = props.data?.status;
  const statusValue =
    typeof rawStatus === "string"
      ? rawStatus
      : (rawStatus?.value as string | undefined);
  const generating = VendorResponseBuilder.maybeGenerating(props.data);
  const settled = statusValue === "failed" || statusValue === "canceled";

  if (
    !(messages !== null && messages !== undefined && messages.length) &&
    VendorResponseBuilder.maybeGenerating(props.data)
  ) {
    return <Bubble.Spin />;
  }

  return (
    <>
      {avatar && (
        <Flex align="center" gap={8} style={{ marginBottom: 8 }}>
          <Avatar src={avatar} />
          {nick && <span>{nick}</span>}
        </Flex>
      )}
      {props.contentPrepend ?? null}
      {segments.map((segment, index) =>
        segment.kind === "activity" ? (
          <ActivityGroup
            key={`activity-${props.data?.id ?? "r"}-${index}`}
            items={segment.items}
            generating={generating}
            settled={settled}
            hasFollowingContent={index < segments.length - 1}
          />
        ) : (
          <React.Fragment key={segment.item?.id ?? `single-${index}`}>
            {renderSingleItem(segment.item)}
          </React.Fragment>
        ),
      )}
      {props.data.error && <VendorError data={props.data.error} />}
      {props.contentAppend ?? null}
      <VendorActions {...props} />
    </>
  );
}
