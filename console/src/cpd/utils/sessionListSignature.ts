import type { ExtendedChatSession } from "@/layouts/useSidebarSessionListData";

/**
 * 会话列表内容签名（性能优化，2026-11-05 用户反馈大数据量动画卡顿）。
 *
 * 背景：会话列表 3s 轮询每次都写入**新对象数组**（内容可能完全没变），
 * 引用全变会导致下游 memo 链（resolvedSessions → sortedSessions →
 * effectiveSessions → attention Set → dirGroups/flatRows → rowData）全部失效，
 * 可视区全部行重渲染——数据量越大主线程尖峰越长，悬浮滚动 / 折叠动画
 * 周期性掉帧。消费侧以本签名为判据做引用稳定化：签名相同则沿用旧数组引用。
 *
 * 字段范围：覆盖侧栏 UI 消费的会话字段——行渲染（名称/置顶/归档/执行中/
 * 状态/异常终态/渠道/日期）、dir 视图分组（目录三字段）、排序（更新时间）、
 * 完成态 attention（lastFinishedAt）、路由与匹配（id/realId/rootSessionId）。
 * ⚠️ 未来 UI 新增消费字段时必须同步补进签名，否则内容变化会被稳定化吞掉。
 *
 * 顺序敏感：数组顺序变化视为内容变化（保守放行一次重渲染）。
 * 用 JSON.stringify 组装保证无分隔符碰撞。
 */
export function buildSessionListSignature(
  sessions: readonly ExtendedChatSession[],
): string {
  let signature = "";
  for (const session of sessions) {
    signature += JSON.stringify([
      session.id,
      session.realId ?? null,
      session.rootSessionId ?? null,
      session.name,
      session.pinned ?? false,
      session.archived ?? false,
      session.generating ?? false,
      session.status ?? null,
      session.lastTurnOutcome ?? null,
      session.channel ?? null,
      session.updatedAt ?? null,
      session.createdAt ?? null,
      session.lastFinishedAt ?? null,
      session.projectDir ?? null,
      session.projectDirSource ?? null,
      session.projectDirLabel ?? null,
    ]);
  }
  return signature;
}
