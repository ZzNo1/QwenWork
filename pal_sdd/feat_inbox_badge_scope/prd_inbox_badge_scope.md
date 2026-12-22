# PRD：通知红点未读口径修复（邮件 ACL 待处理排除）

> **改哪里**：`src/qwenpaw/app/inbox_store.py`、`src/qwenpaw/app/routers/console.py`、`console/src/api/modules/console.ts`、`console/src/cpd/components/ChatSidebar/index.tsx`
> **验收怎么判**：只有 ACL-pending 邮件未读时侧栏红点不亮；删除全部可见未读后红点在一个轮询周期内熄灭；普通未读消息与待审批仍能点亮
> **参照哪份规范**：`console/src/cpd/docs/vibe-coding-guide.md` v1.4、`AGENTS.md` §0/§3.2/§4.1

## 1. 为什么做

用户在收件箱里**删除**全部可见未读消息后，侧栏通知钮红点仍然常亮，等待 6s 轮询也不消失；而点击「全部已读」可以让红点消失。

已确认根因：侧栏统计的未读包含**收件箱列表刻意隐藏的邮件 ACL 待审批事件**（`source_type="mail"`、`payload.acl_status="pending"`），这类事件不能被“删除消息”移除，只有批准/拒绝发件人或“全部已读”才会置读。

用户裁决（2026-11-22）：**邮件 ACL 待处理不计入通知红点**。

## 2. 范围

**做**

- 后端 `/console/inbox/events` 新增可选参数 `exclude_acl_pending`（默认 `false`）。
- 侧栏未读查询传 `exclude_acl_pending: true`，并显式传 `source_types: [...PUSH_MESSAGE_SOURCES]` 对齐收件箱口径。
- 后端 store 单测、前端 API 查询串测试、侧栏调用断言。
- 本文档与 acceptance 记录。

**不做（明确禁止顺手改）**

- 不改收件箱页 tab 徽标（`useInboxData` 的 `summary.pushMessages.unread` 仍包含 ACL-pending）。
- 不改 6s 轮询、删除逻辑、`markAllMessagesAsRead`、审批链路、OS 通知轮询、旧侧栏 `layouts/Sidebar.tsx`。
- 不改红点语义（`unreadCount > 0 || hasPendingApprovals` 保持原样）。
- 不加 tooltip、不改删除失败提示（另立任务）。

## 3. 验收判据（可观察）

1. 仅存在 `acl_status=pending` 的邮件未读时，侧栏通知钮**无**红点。
2. 新增一条普通未读（cron / heartbeat / memory / skill_autoupdate / 普通 mail）后，侧栏红点在一个轮询周期内亮起。
3. 在收件箱删除全部可见未读后，侧栏红点在一个轮询周期内熄灭，且后续轮询不再复亮。
4. 存在待审批（`pending_approvals` 非空）时红点仍亮（不受本次影响）。
5. 收件箱页的消息 tab 徽标行为保持不变（可能仍比侧栏多出 ACL-pending 数量，属本次刻意范围边界）。

## 4. 文档裁剪说明

按 `rules/sdd-four-docs-per-feature.md` 裁剪：**裁掉 `test_*.md`**，原因：本次改动为单点参数透传，测试矩阵并入 `design_inbox_badge_scope.md` §7；`acceptance_inbox_badge_scope.md` 保留为实施后的验收记录模板。
