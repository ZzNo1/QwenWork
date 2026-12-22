# 提交前独立检视记录：通知红点未读口径修复

- 检视者：独立 subagent（general-purpose，新上下文，未获作者方案说明）　检视时间：2026-11-23
- 检视范围：7 个改动文件的 git diff（+119/-1 行，diff 约 226 行）
- 提供的材料：git diff 指令、7 个改动文件路径、检视范围排除清单（工作区其他任务的未提交改动）、3 份规范指引
  （logging-quality / code-craft-and-readability / cpd-extension-over-core-edit）

## 检视过程

检视者独立核对了 `query_events` 全函数、`get_inbox_events` 路由、`loadUnreadState`
全函数、`PUSH_MESSAGE_SOURCES` 定义及既有序列化逻辑。

## 五类必查结论

| # | 类别 | 结论 |
|---|---|---|
| 1 | 性能 | 无发现。新增过滤为纯内存 O(n) 推导，与既有过滤一致；`_load_events` 每次全量读文件为既有模式，非本次引入。 |
| 2 | 未处理异常 | 无发现。`isinstance(payload, dict)` 已防御非 dict payload；前端 `catch {}` 吞异常为既有代码，本次未触碰。 |
| 3 | 资源泄漏 | 无发现。锁使用与既有模式一致（过滤在锁外，纯内存操作无需持锁）；定时器/监听器解绑为既有正确代码。 |
| 4 | 阻塞与卡顿 | 无发现。过滤在事件循环内但无 IO、无正则回溯。 |
| 5 | 日志 | 无发现。无新增日志、无 print/console.log 残留。 |

## 发现项

| # | 严重度 | 位置 | 发现 | 处理 |
|---|---|---|---|---|
| 1 | 建议 | `src/qwenpaw/app/inbox_store.py:139-147`（修正前） | 过滤只检查 `payload.acl_status == "pending"`，不限定 `source_type == "mail"`，与参数描述（pending **mail-ACL**）及测试意图不完全对齐；未来其他来源若 payload 恰含该字段会被意外排除 | **已修**：过滤条件加 `source_type == "mail"`，并在测试中补「非 mail 来源带 acl_status=pending 不被排除」断言（cron 事件计数从 3→4/3，锁定语义） |

## 顺带检查

- 无越界改动：7 个文件内全部改动均围绕本特性（ChatSidebar 同步加 `source_types` 限源属口径对齐的一部分）。
- 注释符合「原因+概述」四要素格式，改动人写 git 账号名（ZzNo1）。
- 三处测试与实现匹配，含默认关闭的向后兼容断言。

## 复检

已修项复检：修正后重跑 `pytest tests/unit/app/inbox/test_inbox_store.py -q`（27 passed）、
`black --check`（unchanged）、`flake8 --extend-ignore=E203`（0 问题）——通过。

## 遗留

无。

---

# 第二轮检视（用户复核请求，2026-11-24）

- 检视者：独立 subagent（general-purpose，新上下文）+ 主代理逐条源码复核
- 检视范围：当前工作区 7 个改动文件（`inbox_store.py` / `routers/console.py` / `test_inbox_store.py` /
  `console.ts` / `console.test.ts` / `ChatSidebar/index.tsx` / `ChatSidebar/index.test.tsx`）的 diff
- 结论：**主链路正确，无 P0/P1**。默认 False 向后兼容；分页/计数顺序正确；无异常、泄漏、阻塞、日志问题。

## 发现项

| # | 严重度 | 位置 | 发现 | 建议 |
|---|---|---|---|---|
| 1 | 一般（范围外同源） | `console/src/os/useOsNotifyPoller.ts:28-34`、`console/src/os/osNotifyStore.ts:84` | OS 轮询同样查 unread 但未传 `exclude_acl_pending`，并把 `inbox.unread_count` 作为 `inboxCount` 喂给 `Dock` / `MenuBar`（`Dock.tsx:66` 角标 = approval + inbox）。OS 桌面模式下仍会复现「删完可见未读、角标不灭」 | 设计文档 §8 #5 明确本次不动该文件。建议单开小任务：poller 加同一参数 + 单测；否则作为 TD 登记 |
| 2 | 建议 | `src/qwenpaw/app/inbox_store.py:139-147` vs `console/src/pages/Inbox/hooks/useInboxData.ts:291-298` | 前后端过滤条件不等价：后端 `source_type=="mail" && acl_status=="pending"`，页面只判 `acl_status=="pending"`（来源已在 `isPushMessageEvent` 限为 5 类）。当前唯一写入点是 `mail/monitor.py:2105`，两者行为一致；若未来非 mail 来源写该字段，页面隐藏而红点计数 → 幽灵红点回归 | 二选一统一：把页面条件也加上 `source_type==="mail"`，或在两处加「仅 mail 写此字段」交叉注释锁定 |
| 3 | 建议 | `console/src/utils/inboxEvents.ts` | `PUSH_MESSAGE_SOURCES` 已成为事实上的「红点来源白名单」；后端新增来源若忘记同步，该来源事件在收件箱与红点同时不可见 | 在常量处注明与后端 writers（cron / heartbeat / memory / mail / skills）的对应关系 |
| 4 | 建议 | 三处测试 | ①侧栏用例用 `arrayContaining(["mail","cron"])`，漏掉其余三项仍通过；②后端无用例覆盖 `limit`/`offset` 与 `exclude_acl_pending` 组合（当前无调用方同时使用）；③`console.test.ts` 未测 `source_types + exclude_acl_pending` 组合的完整 query | ①改 `toEqual([...PUSH_MESSAGE_SOURCES])`；②可后续补一条组合用例 |
| 5 | 说明（已裁决） | `console/src/pages/Inbox/hooks/useInboxData.ts:304-312`、`pages/Inbox/index.tsx:407/485` | 收件箱 tab 徽标仍含 ACL-pending：只剩隐藏项时，侧栏红点灭、tab 仍显示未读、`全部已读` 仍可用。设计文档 D2 有意保留（保证隐藏项可被清掉），属范围边界，非缺陷 | 验收记录保留此边界；若用户再报「删完还有未读」，按此结论解释或另立需求 |

## 门禁

- 前端：`vitest run src/api/modules/console.test.ts src/cpd/components/ChatSidebar/index.test.tsx` → **2 文件 19 用例通过**
- 后端：本机当前解释器无 pytest（`No module named pytest`），未复跑；沿用首轮 27 passed 记录

## 遗留

- 发现 1 需产品/范围裁决（是否纳入本轮）；发现 2–4 为可选加固，均不阻塞当前合入。

## 处置结论（2026-11-24，用户裁决）

| 发现 | 结论 |
|---|---|
| #1 OS 轮询同源缺口 | **关闭**：用户确认不使用 OS 桌面模式；`useOsNotifyPoller.ts` 仅在 `DesktopOS` 挂载，普通布局不引入，本轮不改。 |
| #2 前后端过滤条件不等价 | **按用户裁决收口**：「消息未读不统计 mail（ACL-pending）」。已在 `useInboxData.ts` 查询补 `exclude_acl_pending: true`，侧栏与收件箱「消息」徽标同口径；`markAllMessagesAsRead` 未动。新增 `useInboxData.test.ts` 参数断言。 |
| #3 白名单漂移 | 记录为维护提示，暂不代码化。 |
| #4 测试加固 | 仅补充了 #2 相关用例；`arrayContaining` 等弱断言保留（不阻塞）。 |

复检：`useInboxData.test.ts` 21 passed、`Inbox/index.test.tsx` 13 passed、eslint / prettier 通过。

---

# 闭环审计（2026-11-24，展示 → 已读 → 删除 → 轮询）

范围：`useInboxData` / `Inbox/index.tsx` / `PushMessageCard` / `ChatSidebar` 未读轮询。

| # | 严重度 | 位置 | 发现 | 处理 |
|---|---|---|---|---|
| 1 | 严重（已修） | `useInboxData.ts` `deleteMessages` | `deleted`/`unreadDeleted` 在 `setPushMessages` 的 updater 内累加，随后被 `setSummary` 读取。React 不保证 updater 先执行——实测删除 1 条未读后 `summary` 仍为 `{total:2, unread:1}`，徽标/「全部已读」状态最长滞后 6s | 改为 setState 前从 `pushMessagesRef.current` 计算；新增即时扣减断言 |
| 2 | 一般（已修） | `useInboxData.ts` `deleteMessages` | `Promise.allSettled` 后无论成败都把全部 id 从本地移除；网络/5xx 时消息"看起来删了、其实还在"，下轮轮询复活，红点不灭且无提示 | 只移除 fulfilled 项；失败项保留并立即回拉校准；新增失败保留用例 |
| 3 | 一般（已修） | `useInboxData.ts` `markMessageAsRead` | 标记已读为 fire-and-forget，无 catch；重复触发会对已读消息再扣减，本地与后端分叉 | 加"仅未读才执行"守卫 + 失败回拉；新增去重用例 |
| 4 | 说明（不改） | `Inbox/index.tsx` 筛选 / 分页 | Agent/来源筛选为客户端过滤，徽标为全局计数；筛选后删完可见项不会归零；每页 5 条、批量全选仅当前页 | 既有全局语义；闭环出口是「全部已读」（`{all:true}`，跨筛选/跨页）。已写入 design §11 |
| 5 | 说明（不改） | `useMailPendingCount` | 邮件关闭后仍每 6s 请求 `/mail-access-control/pending/all`，返回空列表、无报错；ACL 按钮仍渲染但无红点 | 功能不受影响；如需隐藏按钮另加开关 |

门禁：`useInboxData.test.ts` 23 passed · `Inbox/index.test.tsx` 13 passed · eslint 0 · prettier ✓ · `tsc -b --noEmit` ✓。
