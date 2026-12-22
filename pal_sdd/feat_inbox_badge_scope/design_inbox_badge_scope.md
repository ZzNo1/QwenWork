# 实施清单：通知红点未读口径修复（邮件 ACL 待处理排除）

> 状态：**待实施**（方案已确认，未写代码）
> 适用对象：接手本任务的新会话 / 工程师
> 阅读顺序：本文件 §1–§4 → §5 实施清单 → §6–§10 验证与交付

---

## 1. 一句话目标

让侧栏通知钮红点只统计“可操作未读消息”，**排除邮件 ACL 待审批事件**；后端通过一个默认关闭的可选参数实现，其他调用方零感知。

## 2. 现象与用户裁决

**现象**：收件箱里把可见的未读消息全部删除后，侧栏通知钮红点仍然常亮；等 6s 轮询也不消失。点「全部已读」则红点消失。

**用户裁决（2026-11-22）**：邮件 ACL 待处理**不计入**通知红点；由收件箱的邮件访问控制抽屉承担这类待办。

**已完成的前置调查结论**：这不是事件断链。删除会派发 `qwenpaw:inbox-read`，侧栏会立即重拉；6s 轮询也无条件运行。问题是两边“未读”的定义不同。

## 3. 根因证据（实施前抽查这两处即可）

| # | 事实 | 位置 |
|---|---|---|
| 1 | 收件箱列表只取 5 类来源，并**额外丢弃** `payload.acl_status === "pending"` 的邮件事件 | `console/src/pages/Inbox/hooks/useInboxData.ts` L287–298 |
| 2 | 侧栏未读查询**无任何来源/状态过滤** | `console/src/cpd/components/ChatSidebar/index.tsx` L230 |
| 3 | 后端 `unread_count` 按过滤后的全量事件实时统计 | `src/qwenpaw/app/inbox_store.py` L111–140 |
| 4 | ACL-pending 邮件事件由邮件监控写入（`read=false`） | `src/qwenpaw/app/mail/monitor.py` L2098–2108 |
| 5 | 「全部已读」调后端 `{all:true}`，会把**每一条**事件置读（含隐藏项）；代码注释明确承认存在“hidden unread events” | `console/src/pages/Inbox/hooks/useInboxData.ts` L384–392；`src/qwenpaw/app/inbox_store.py` L158–167 |
| 6 | 通知钮红点 = 未读 **或** 待审批 | `console/src/cpd/components/ChatSidebar/SidebarFoot.tsx` L61 |

**结论**：删除只能移除列表可见事件；ACL-pending 邮件事件看不见、删不掉，却一直计入侧栏未读。

补充事实：旧侧栏 `console/src/layouts/Sidebar.tsx` L362–365 也是同样的无过滤查询，这是**沿用的设计缺口**，不是 cpd 侧栏引入的回归；修复只落在 cpd 侧栏，旧侧栏保持原样（它不传新参数即行为不变）。

## 4. 关键决策（不得偏离）

| 决策 | 内容 |
|---|---|
| D1 | 新增后端参数，默认 `false`，保持所有既有调用方行为不变 |
| D2 | 侧栏与收件箱「消息」徽标**都**传 `exclude_acl_pending=true`（2026-11-24 用户裁决扩展；原「仅侧栏」作废）：待审批邮件通知在两侧都不计未读 |
| D3 | 侧栏同时显式传 `source_types: [...PUSH_MESSAGE_SOURCES]`，与收件箱列表同源；当前 5 个写入方都在名单内，**本次行为无变化**，仅防止未来新增来源造成幽灵红点 |
| D4 | 红点仍保留 `hasPendingApprovals` 语义，不做拆分 |
| D5 | 不动 6s 轮询、删除、全部已读、审批、OS 通知、旧侧栏 |

### 4.1 为什么不用其他方案（避免新会话重新发明）

- **不在前端拉 200 条自行过滤**：每 6s 的请求会从 1 条事件放大到最多 200 条，且超过 200 条时计数不精确；后端一个默认关闭的参数更便宜也更准。
- **不改收件箱页 tab 徽标**：~~其 unread 同时驱动「全部已读」按钮的禁用态；若一并排除 ACL-pending，会让“只剩隐藏待办”时按钮变灰，属于额外行为变更，本次不做。~~ **2026-11-24 已被用户裁决取代**：邮件不参与消息未读统计，两侧同口径；代价是“只剩 ACL-pending”时「全部已读」按钮不可用，隐藏项由邮件访问控制抽屉（批准/拒绝）负责清理。
- **不拆分红点**：`hasNotice = unread || approvals` 是既有产品语义，拆分视觉需要单独评审，不在本次修复范围。

## 5. 实施清单（按顺序执行）

### Step 0｜审批门（必须先做）

本任务需要修改两个后端核心文件：

- `src/qwenpaw/app/inbox_store.py`
- `src/qwenpaw/app/routers/console.py`

按 `AGENTS.md` §4.1 第 4 路：开工前必须向用户确认已获得**杨严兵 / 焦笑 / 杨洋**任一人同意，并在 `acceptance_inbox_badge_scope.md` 登记（审批人 / 时间 / 方式 / 文件清单 / 改动量 / 影响范围）。

**未登记审批前，不得修改后端文件。** 用户说“实现这个功能”不等于批准直改核心。

### Step 1｜后端 store：新增过滤参数

文件：`src/qwenpaw/app/inbox_store.py`，函数 `query_events`（L111–140）。

1. 在 `unread_only: bool = False,` 之后加参数：

```python
    exclude_acl_pending: bool = False,
```

2. 在 `agent_id` 过滤之后、`unread_count = ...` **之前**插入：

```python
    # [ZzNo1|2026-11-22] 原因：侧栏红点需排除收件箱刻意隐藏的
    # ACL-pending 邮件事件；概述：在计数前按 payload.acl_status 过滤，
    # 默认关闭以保证既有调用方行为不变。
    if exclude_acl_pending:
        events = [
            event
            for event in events
            if not (
                isinstance(event.get("payload"), dict)
                and event["payload"].get("acl_status") == "pending"
            )
        ]
```

3. 不要改 `unread_count` 与分页的既有顺序；不要动 `total` 语义。

**为什么放在这里**：`unread_count`、`total`、`page` 都基于同一个 `events` 列表，过滤必须发生在三者之前，否则数字与页内容会再次分叉。

### Step 2｜后端路由：透传参数

文件：`src/qwenpaw/app/routers/console.py`，`get_inbox_events`（L776–803）。

1. 在 `unread_only: bool = Query(False),` 之后加：

```python
    # [ZzNo1|2026-11-22] 原因：前端需按“可操作未读”口径统计；
    # 概述：新增默认关闭的 exclude_acl_pending 并透传 query_events。
    exclude_acl_pending: bool = Query(
        False,
        description=(
            "Exclude pending mail-ACL notifications from counts and page"
        ),
    ),
```

2. 在 `await query_events(...)` 调用中加一行：

```python
        exclude_acl_pending=exclude_acl_pending,
```

**不要**把默认值改成 `True`——OS 通知轮询与旧侧栏不传该参数，默认必须保持兼容。

### Step 3｜前端 API：透传字段

文件：`console/src/api/modules/console.ts`，`getInboxEvents`（L70–98）。

1. 参数类型里 `unread_only?: boolean;` 之后加：

```ts
    // [ZzNo1|2026-11-22] 原因：侧栏需排除 ACL-pending 邮件未读；
    // 概述：透传可选参数，不传时后端行为不变。
    exclude_acl_pending?: boolean;
```

2. 在 `unread_only` 的 `query.set` 之后加：

```ts
    if (params?.exclude_acl_pending !== undefined) {
      query.set("exclude_acl_pending", String(params.exclude_acl_pending));
    }
```

**保持追加顺序在最后**，现有测试断言的是完整查询串。

### Step 4｜侧栏：改未读查询

文件：`console/src/cpd/components/ChatSidebar/index.tsx`。

1. 顶部新增 import：

```ts
import { PUSH_MESSAGE_SOURCES } from "@/utils/inboxEvents";
```

2. `loadUnreadState` 内的 `api.getInboxEvents(...)`（L230）改为：

```ts
        api.getInboxEvents({
          unread_only: true,
          limit: 1,
          source_types: [...PUSH_MESSAGE_SOURCES],
          exclude_acl_pending: true,
        }),
```

3. 在调用上方补四要素注释（改动人写 git 账号名，禁止写工具/产品名）：

```ts
        // [ZzNo1|2026-11-22] 原因：侧栏未读统计包含收件箱刻意隐藏的
        // ACL-pending 邮件事件，删除可见消息后红点无法熄灭；口径需与
        // 收件箱可操作列表对齐。概述：限定 PUSH_MESSAGE_SOURCES 并让
        // 后端排除 acl_status=pending 的邮件事件。
```

**不要**改 `setUnreadCount(...)` 的取值逻辑，也不要动 `hasPendingApprovals`。

### Step 5｜测试：后端 store

文件：`tests/unit/app/inbox/test_inbox_store.py`（沿用现有 `inbox_path` fixture 与真实文件 IO）。

在 `test_query_events_total_respects_unread_filter` 之后新增：

```python
@pytest.mark.asyncio
async def test_query_events_excludes_acl_pending(inbox_path: Path):
    """``exclude_acl_pending`` drops pending mail-ACL notifications from
    both the page and the counts; the default keeps them."""
    await inbox_store.append_event(
        agent_id="a",
        source_type="mail",
        source_id="mail-1",
        event_type="acl_pending",
        status="warning",
        title="Sender pending",
        body="b",
        payload={"acl_status": "pending", "uid": "1"},
    )
    await inbox_store.append_event(
        agent_id="a",
        source_type="mail",
        source_id="mail-2",
        event_type="auto_handled",
        status="success",
        title="Handled",
        body="b",
        payload={"acl_status": "approved"},
    )
    await inbox_store.append_event(
        agent_id="a",
        source_type="cron",
        source_id="job-1",
        event_type="dispatch",
        status="success",
        title="Job",
        body="b",
    )

    # Default: pending ACL mail still counts (backward compatible).
    _, total_all, unread_all = await inbox_store.query_events(
        unread_only=True,
    )
    assert (total_all, unread_all) == (3, 3)

    events, total, unread_count = await inbox_store.query_events(
        unread_only=True,
        exclude_acl_pending=True,
    )
    assert (total, unread_count) == (2, 2)
    assert all(
        (event.get("payload") or {}).get("acl_status") != "pending"
        for event in events
    )
```

说明：`append_event` 默认 `read=False`，无需额外置读；本用例同时锁定“默认行为不变”。

### Step 6｜测试：前端 API 查询串

文件：`console/src/api/modules/console.test.ts`。

新增一例（不要改现有 `getInboxEvents builds ordered query string...` 的断言）：

```ts
  it("getInboxEvents forwards exclude_acl_pending", async () => {
    vi.mocked(request).mockResolvedValue({ events: [] });
    await consoleApi.getInboxEvents({
      unread_only: true,
      exclude_acl_pending: true,
    });
    expect(request).toHaveBeenCalledWith(
      "/console/inbox/events?unread_only=true&exclude_acl_pending=true",
    );
  });
```

### Step 7｜测试：侧栏调用断言

文件：`console/src/cpd/components/ChatSidebar/index.test.tsx`。

新增一例（`api.getInboxEvents` 已在文件顶部 mock）：

```ts
  it("未读查询排除 ACL-pending 邮件并对齐来源口径（2026-11-22）", async () => {
    renderWithProviders(<ChatSidebar selectedKey="core.chat" />);

    await waitFor(() =>
      expect(api.getInboxEvents).toHaveBeenCalledWith(
        expect.objectContaining({
          unread_only: true,
          exclude_acl_pending: true,
          source_types: expect.arrayContaining(["mail", "cron"]),
        }),
      ),
    );
  });
```

若该文件的 `beforeEach` 会清空 mock 调用记录，把断言放在 `renderWithProviders` 之后即可；不要修改其他用例的 mock 返回值。

## 6. 门禁与验收

### 6.1 后端

```bash
python -m pytest tests/unit/app/inbox/test_inbox_store.py -q
```

已知环境注意：QP conda 环境若缺 `pytest-asyncio`，async 用例会报
`async def functions are not natively supported`；先 `pip install "pytest-asyncio>=0.23.0"` 再跑（这是既有环境缺口，不是代码问题）。

格式化：`black --line-length=79` 改动的两个 py 文件；`flake8` 同文件。

### 6.2 前端（`console/` 目录）

```bash
npx vitest run src/api/modules/console.test.ts src/cpd/components/ChatSidebar/index.test.tsx
npx eslint src/cpd/components/ChatSidebar/index.tsx src/api/modules/console.ts
npx tsc -b --noEmit
npx prettier --check "src/cpd/components/ChatSidebar/index.tsx" "src/api/modules/console.ts" "src/api/modules/console.test.ts" "src/cpd/components/ChatSidebar/index.test.tsx"
```

Review Gate 另跑 `npm run build`（按项目规则）。

### 6.3 手动验证（必须逐条执行并记录）

| # | 场景 | 期望 |
|---|---|---|
| 1 | 仅存在 ACL-pending 邮件未读 | 侧栏无红点 |
| 2 | 追加一条普通未读（cron/mail 正常事件） | 红点在一个轮询周期内亮起 |
| 3 | 删除全部可见未读 | 红点在一个轮询周期内熄灭，不复发 |
| 4 | 存在待审批 | 红点仍亮（审批语义未变） |
| 5 | 收件箱消息 tab | 徽标行为与改动前一致（可仍含 ACL-pending，属范围边界） |
| 6 | OS 通知 / 旧侧栏 | 行为不变（不传新参数） |

## 7. 影响面与风险

| 项 | 评估 |
|---|---|
| 改动文件 | 后端 2（核心）+ 前端 2（1 个 cpd 组件、1 个 API 模块）+ 测试 2 |
| 代码量 | 生产代码约 +10 行，无删除 |
| 默认行为 | `exclude_acl_pending=false`，所有既有调用方完全不变 |
| 列表/删除/已读 | 零改动 |
| 侧栏红点 | 只在“存在 ACL-pending 邮件未读”时由亮变不亮，其余不变 |
| 性能 | 查询仍为 `limit=1`；只多一次内存过滤 |
| 风险 | 低；主要风险是忘记审批或误改默认值 |
| 回滚 | 侧栏调用去掉 `exclude_acl_pending: true` 即恢复旧行为；或整体 revert |

## 8. 明确禁止事项（防偏差）

1. 不得把后端默认值改为 `true`。
2. 收件箱页 `useInboxData` 只允许给查询补 `exclude_acl_pending: true`（2026-11-24 用户裁决）；不得改 `markAllMessagesAsRead`，也不得改变 unread 的其他计算路径。
3. 不得改 `SidebarFoot` 的 `hasNotice` 逻辑或拆分红点。
4. 不得顺手改 6s 轮询、删除失败处理、`qwenpaw:inbox-read` 事件。
5. 不得修改 `layouts/Sidebar.tsx`、`os/useOsNotifyPoller.ts`。
6. 不得在没有审批登记的情况下改后端核心文件。

## 9. 交付物

- 代码：按 §5 的 Step 1–7（Step 6 收件箱页已按 2026-11-24 裁决补齐）。
- 文档：`acceptance_inbox_badge_scope.md` 填写审批记录、改动清单、门禁结果、手动验证结果、遗留项。
- 提交：按 Conventional Commits，cpd 改动与核心接线分开 commit；message 带任务号（如有）。

## 10. 决策变更记录

| 日期 | 变更 | 依据 |
|---|---|---|
| 2026-11-24 | D2 扩展：收件箱「消息」徽标也传 `exclude_acl_pending=true`，与侧栏同口径（原「仅侧栏」作废） | 用户裁决“消息未读不统计 mail（ACL-pending）” |
| 2026-11-24 | 关闭检视发现 #1（OS 轮询同源缺口）：不使用 OS 桌面模式，本轮不动 `useOsNotifyPoller.ts` | 用户指示 |
| 2026-11-24 | 闭环加固：`deleteMessages` 计数改为 setState 前从 ref 计算（原写法依赖 updater 时序，实测删除后徽标不扣减）；只移除成功删除项，失败项保留并立即回拉；`markMessageAsRead` 增加已读去重与失败回拉 | 闭环审计实测（见 review §闭环审计） |

## 11. 闭环边界（2026-11-24 审计结论，非缺陷）

| 场景 | 行为 | 说明 |
|---|---|---|
| 侧栏红点 / 收件箱徽标为**全局**计数 | 按 Agent / 来源筛选后删除可见消息，计数不一定归零 | 全局口径为既有设计；闭环出口是「全部已读」（`{all:true}`，跨筛选/跨页/含未加载项） |
| 列表每页 5 条，批量全选只选当前页 | 只删当前页不会清空其他页未读 | 同上，用「全部已读」收敛 |
| 删除失败（网络/5xx） | 条目保留、立即回拉服务端校准 | 不再静默消失；页面成功提示按实际成功数计 |
| 邮件功能关闭 | ACL 按钮仍渲染（`pendingCount=0`，无红点），`useMailPendingCount` 每 6s 请求返回空列表 | 无报错、不影响消息闭环；若需隐藏按钮需另加开关（本次不做） |
