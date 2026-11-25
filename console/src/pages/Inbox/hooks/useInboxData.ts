import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import api from "../../../api";
import type { InboxEvent } from "../../../api/modules/console";
import { useAgentStore } from "../../../stores/agentStore";
import {
  DEFAULT_AGENT_ID,
  getAgentDisplayName,
} from "../../../utils/agentDisplayName";
import {
  INBOX_EVENT_QUERY_LIMIT,
  PUSH_MESSAGE_SOURCES,
  isPushMessageEvent,
} from "../../../utils/inboxEvents";
import type { HarvestInstance, InboxSummary, PushMessage } from "../types";

const PUSH_POLLING_INTERVAL_MS = 6000;

/**
 * [ZzNo1|2026-11-11] 原因：侧栏通知红点原先只靠 6s 轮询刷新，处理完未读后更新滞后
 * 概述：标记已读 / 删除消息后派发 `qwenpaw:inbox-read`（detail.all 表示全部已读），
 * ChatSidebar 监听后立即重拉未读状态；未挂载监听时该事件无副作用。
 */
function notifyInboxRead(all: boolean) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("qwenpaw:inbox-read", { detail: { all } }),
  );
}

/**
 * [ZzNo1|2026-11-12] 原因：红点的「出现」原先只靠侧栏自己的 6s 轮询，收件箱页已经看到
 * 新消息时侧栏未必同步亮起 概述：轮询到未读数增长时派发 `qwenpaw:inbox-unread`，
 * ChatSidebar 监听后立即重拉（不传数量，以服务端为准）；页面未打开时无人派发，无副作用。
 */
function notifyInboxUnread() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("qwenpaw:inbox-unread"));
}

const MOCK_HARVESTS: HarvestInstance[] = [];

const mapPriority = (text: string): "low" | "normal" | "high" | "urgent" => {
  if (text.includes("❌") || text.toLowerCase().includes("error")) {
    return "high";
  }
  return "normal";
};

const stripExecutionTimeText = (text: string): string =>
  text.replace(/\s*duration=\d+ms\.?/gi, "").trim();

const getHeartbeatSummary = (
  status: string | undefined,
  t: TFunction,
): string => {
  const normalizedStatus = (status || "").toLowerCase();
  if (normalizedStatus === "success") {
    return t("inbox.heartbeatSuccess");
  }
  if (normalizedStatus === "timeout") {
    return t("inbox.heartbeatTimeout");
  }
  if (normalizedStatus === "cancelled") {
    return t("inbox.heartbeatCancelled");
  }
  return t("inbox.heartbeatFailed");
};

const getSkillAutoSyncSummary = (event: InboxEvent, t: TFunction): string => {
  const payload = (event.payload || {}) as {
    synced?: { skill?: string; agents?: string[] }[];
    failed?: { skill?: string; agents?: string[] }[];
  };
  const parts: string[] = [];
  for (const item of payload.synced || []) {
    parts.push(
      t("inbox.skillAutoSynced", {
        skill: item.skill,
        agents: (item.agents || []).join(", "),
      }),
    );
  }
  for (const item of payload.failed || []) {
    parts.push(
      t("inbox.skillAutoSyncFailed", {
        skill: item.skill,
        agents: (item.agents || []).join(", "),
      }),
    );
  }
  return parts.join("; ") || event.body;
};

const getBuiltinAutoUpdateSummary = (
  event: InboxEvent,
  t: TFunction,
): string => {
  const payload = (event.payload || {}) as {
    pool_updated?: {
      skill?: string;
      from_version?: string;
      to_version?: string;
    }[];
    pool_failed?: { skill?: string }[];
    synced?: { skill?: string; agents?: string[] }[];
    sync_failed?: { skill?: string; agents?: string[] }[];
  };
  const parts: string[] = [];
  for (const item of payload.pool_updated || []) {
    parts.push(
      t("inbox.skillBuiltinUpdated", {
        skill: item.skill,
        from: item.from_version || "-",
        to: item.to_version || "-",
      }),
    );
  }
  for (const item of payload.pool_failed || []) {
    parts.push(t("inbox.skillBuiltinUpdateFailed", { skill: item.skill }));
  }
  for (const item of payload.synced || []) {
    parts.push(
      t("inbox.skillBuiltinSynced", {
        skill: item.skill,
        agents: (item.agents || []).join(", "),
      }),
    );
  }
  for (const item of payload.sync_failed || []) {
    parts.push(
      t("inbox.skillBuiltinSyncFailed", {
        skill: item.skill,
        agents: (item.agents || []).join(", "),
      }),
    );
  }
  return parts.join("; ") || event.body;
};

const isBuiltinAutoUpdateEvent = (event: InboxEvent): boolean => {
  if (event.event_type !== "auto_update") return false;
  const payload = (event.payload || {}) as Record<string, unknown>;
  // Before the naming split, Auto Sync events were also stored as
  // `auto_update`. Their payload only had `synced` / `failed`, so keep those
  // historical messages displayed as Auto Sync.
  return (
    "pool_updated" in payload ||
    "pool_failed" in payload ||
    "sync_failed" in payload
  );
};

const getChannelType = (sourceType: string): PushMessage["channelType"] => {
  switch (sourceType) {
    case "heartbeat":
      return "heartbeat";
    case "memory":
      return "memory";
    case "cron":
      return "wechat";
    case "skill_autoupdate":
      return "skill";
    default:
      return "email";
  }
};

const getChannelName = (event: InboxEvent, t: TFunction): string => {
  switch (event.source_type) {
    case "heartbeat":
      return "Heartbeat";
    case "memory":
      return "Memory";
    case "cron":
      return "Cron";
    case "skill_autoupdate":
      return isBuiltinAutoUpdateEvent(event)
        ? t("skillPool.builtinAutoUpdate")
        : t("skillPool.autoSync");
    case "mail":
      return "Mail";
    default:
      return "System";
  }
};

const mapEventToPushMessage = (
  event: InboxEvent,
  resolveAgentName: (agentId: string) => string,
  t: TFunction,
): PushMessage => {
  const isSkillAutomation = event.source_type === "skill_autoupdate";
  const isBuiltinUpdate = isSkillAutomation && isBuiltinAutoUpdateEvent(event);
  let title = event.title;
  let content = stripExecutionTimeText(event.body);
  if (event.source_type === "heartbeat") {
    content = getHeartbeatSummary(event.status, t);
  } else if (isBuiltinUpdate) {
    title = t("inbox.skillBuiltinAutoUpdateTitle");
    content = getBuiltinAutoUpdateSummary(event, t);
  } else if (isSkillAutomation) {
    title = t("inbox.skillAutoSyncTitle");
    content = getSkillAutoSyncSummary(event, t);
  }

  return {
    id: event.id,
    channelType: getChannelType(event.source_type),
    channelName: getChannelName(event, t),
    title,
    content,
    sender: {
      userId: event.agent_id || "default",
      username: isSkillAutomation
        ? t("inbox.skillPoolSender")
        : resolveAgentName(event.agent_id || DEFAULT_AGENT_ID),
    },
    createdAt: new Date((event.created_at || Date.now() / 1000) * 1000),
    read: Boolean(event.read),
    metadata: {
      priority:
        event.severity === "error" || event.status === "error"
          ? "high"
          : mapPriority(event.body),
      sourceType: event.source_type,
      sourceId: event.source_id,
      eventType: event.event_type,
      status: event.status,
      severity: event.severity,
      trigger:
        typeof event.payload?.trigger === "string"
          ? (event.payload.trigger as string)
          : undefined,
      agentId: event.agent_id,
      payload:
        event.payload && typeof event.payload === "object"
          ? event.payload
          : undefined,
    },
  };
};

export const useInboxData = () => {
  const { t } = useTranslation();
  const agents = useAgentStore((state) => state.agents);
  const agentsById = useMemo(
    () => new Map(agents.map((agent) => [agent.id, agent])),
    [agents],
  );
  const resolveAgentName = useCallback(
    (agentId: string) => {
      const normalizedId = agentId || DEFAULT_AGENT_ID;
      const agent = agentsById.get(normalizedId);
      if (agent) {
        return getAgentDisplayName(agent, t);
      }
      if (normalizedId === DEFAULT_AGENT_ID) {
        return t("agent.defaultDisplayName");
      }
      return normalizedId;
    },
    [agentsById, t],
  );
  const resolveAgentNameRef = useRef(resolveAgentName);
  resolveAgentNameRef.current = resolveAgentName;
  const tRef = useRef(t);
  tRef.current = t;
  const [summary, setSummary] = useState<InboxSummary>({
    approvals: { total: 0, urgent: 0 },
    pushMessages: { total: 0, unread: 0 },
    harvests: {
      total: MOCK_HARVESTS.length,
      active: MOCK_HARVESTS.filter((h) => h.status === "active").length,
    },
  });
  const [pushMessages, setPushMessages] = useState<PushMessage[]>([]);
  const pushMessagesRef = useRef(pushMessages);
  pushMessagesRef.current = pushMessages;
  /** 上一轮轮询看到的未读数：仅用于识别「增长」以通知侧栏，null 表示首轮基线 */
  const lastUnreadCountRef = useRef<number | null>(null);
  const [harvests] = useState<HarvestInstance[]>(MOCK_HARVESTS);

  const loadPushMessages = useCallback(async () => {
    try {
      // [ZzNo1|2026-11-24] 原因：收件箱「消息」徽标与侧栏红点需同口径——
      // 待审批邮件通知在列表中被刻意隐藏，若仍计入 unread，删完可见未读后
      // 徽标/「全部已读」可用态会按隐藏项重亮（用户裁决：仅 ACL-pending
      // 邮件不计未读，2026-11-24）概述：查询补 exclude_acl_pending，
      // 服务端 unread_count / total 不再含待审批邮件通知；列表侧过滤不变。
      const res = await api.getInboxEvents({
        limit: INBOX_EVENT_QUERY_LIMIT,
        source_types: [...PUSH_MESSAGE_SOURCES],
        exclude_acl_pending: true,
      });
      const events = [...(res?.events || [])].filter(
        (event) =>
          isPushMessageEvent(event) &&
          // Pending-approval mail events are handled in the mail access
          // control drawer; keep them out of the push message list.
          (event.payload as Record<string, unknown> | undefined)?.acl_status !==
            "pending",
      );
      events.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
      const nextItems: PushMessage[] = events.map((event) =>
        mapEventToPushMessage(event, resolveAgentNameRef.current, tRef.current),
      );
      setPushMessages(nextItems);
      const nextUnread =
        res?.unread_count ?? nextItems.filter((m) => !m.read).length;
      setSummary((prev) => ({
        ...prev,
        pushMessages: {
          total: res?.total ?? nextItems.length,
          unread: nextUnread,
        },
      }));
      // 未读数增长 = 这一轮发现了新消息（2026-11-12）：通知侧栏立即点亮红点；
      // 首轮只建立基线，避免挂载瞬间多打一次无意义的刷新
      if (
        lastUnreadCountRef.current !== null &&
        nextUnread > lastUnreadCountRef.current
      ) {
        notifyInboxUnread();
      }
      lastUnreadCountRef.current = nextUnread;
    } catch (error) {
      console.error("Failed to fetch push inbox data", error);
    }
  }, []);

  useEffect(() => {
    void loadPushMessages();

    let timer: number | null = null;

    const startPolling = () => {
      if (timer) return;
      timer = window.setInterval(() => {
        void loadPushMessages();
      }, PUSH_POLLING_INTERVAL_MS);
    };

    const stopPolling = () => {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void loadPushMessages();
        startPolling();
      } else {
        stopPolling();
      }
    };

    if (document.visibilityState === "visible") {
      startPolling();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadPushMessages]);

  const markMessageAsRead = useCallback(
    (messageId: string) => {
      const target = pushMessagesRef.current.find(
        (message) => message.id === messageId,
      );
      // [ZzNo1|2026-11-24] 闭环防护：已读消息重复点击不再扣减，避免本地
      // unread 与后端分叉（等下一轮轮询才能纠正）
      if (!target || target.read) return;
      void api.markInboxRead({ event_ids: [messageId] }).catch(() => {
        // 标记失败时回拉服务端，避免"看起来已读、红点却还在"
        void loadPushMessages();
      });
      // 红点即时联动（2026-11-11）：单条已读只递减，不等轮询
      notifyInboxRead(false);
      setPushMessages((prev) =>
        prev.map((message) =>
          message.id === messageId ? { ...message, read: true } : message,
        ),
      );
      setSummary((prev) => ({
        ...prev,
        pushMessages: {
          ...prev.pushMessages,
          unread: Math.max(prev.pushMessages.unread - 1, 0),
        },
      }));
    },
    [loadPushMessages],
  );

  const markAllMessagesAsRead = useCallback(async (): Promise<number> => {
    const unreadIds = pushMessagesRef.current
      .filter((message) => !message.read)
      .map((m) => m.id);
    // Always call the backend — there may be unread events hidden from the
    // local list (e.g. ACL pending notifications filtered client-side).
    await api.markInboxRead({ all: true });
    // 红点即时联动（2026-11-11）：全部已读 → 侧栏立即清零并重拉
    notifyInboxRead(true);
    setPushMessages((prev) =>
      prev.map((message) =>
        message.read ? message : { ...message, read: true },
      ),
    );
    setSummary((prev) => ({
      ...prev,
      pushMessages: {
        ...prev.pushMessages,
        unread: 0,
      },
    }));
    return unreadIds.length;
  }, []);

  const deleteMessages = useCallback(
    async (messageIds: string[]) => {
      const ids = Array.from(
        new Set(messageIds.map((id) => id.trim()).filter(Boolean)),
      );
      if (!ids.length) return 0;
      const results = await Promise.allSettled(
        ids.map((id) => api.deleteInboxEvent(id)),
      );
      // [ZzNo1|2026-11-24] 原因：原实现把 deleted/unreadDeleted 写在
      // setPushMessages 的 updater 里再交给 setSummary，React 不保证
      // updater 先执行——删除后徽标会停在旧值（实测 total 2 / unread 1
      // 不变），只能等下一轮 6s 轮询。概述：改为 setState 前从 ref 一次
      // 算出数量；只移除成功删除的项，失败项保留并立即回拉校准。
      const deletedIds = new Set<string>();
      results.forEach((result, index) => {
        if (result.status === "fulfilled") deletedIds.add(ids[index]);
      });
      const removed = pushMessagesRef.current.filter((message) =>
        deletedIds.has(message.id),
      );
      const unreadDeleted = removed.filter((message) => !message.read).length;
      if (deletedIds.size > 0) {
        setPushMessages((prev) =>
          prev.filter((message) => !deletedIds.has(message.id)),
        );
        setSummary((prev) => ({
          ...prev,
          pushMessages: {
            total: Math.max(prev.pushMessages.total - removed.length, 0),
            unread: Math.max(prev.pushMessages.unread - unreadDeleted, 0),
          },
        }));
      }
      // 删除可能带走未读（2026-11-11）：同样触发红点刷新
      notifyInboxRead(false);
      if (deletedIds.size < ids.length) {
        // 404（事件已不存在）与网络失败都会走这里；回拉一次，以服务端为准
        void loadPushMessages();
      }
      return removed.length;
    },
    [loadPushMessages],
  );

  const deleteMessage = useCallback(
    (messageId: string) => {
      void deleteMessages([messageId]);
    },
    [deleteMessages],
  );

  const triggerHarvest = useCallback((harvestId: string) => {
    console.info("triggerHarvest", harvestId);
  }, []);

  return {
    summary,
    pushMessages,
    harvests,
    markMessageAsRead,
    markAllMessagesAsRead,
    deleteMessage,
    deleteMessages,
    triggerHarvest,
    refreshPushMessages: loadPushMessages,
  };
};
