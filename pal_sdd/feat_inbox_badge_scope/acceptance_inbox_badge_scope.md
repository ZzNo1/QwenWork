# 验收记录：通知红点未读口径修复（邮件 ACL 待处理排除）

> 状态：**实施中**（2026-11-23 开工，审批已登记；2026-11-24 按用户裁决扩展至收件箱「消息」徽标）
> 关联：`prd_inbox_badge_scope.md`、`design_inbox_badge_scope.md`

## 1. 直改核心审批（Step 0，未获审批不得开工）

| 项 | 内容 |
|---|---|
| 审批人（杨严兵 / 焦笑 / 杨洋 任一人） | 杨洋 |
| 审批时间 | 2026-11-23 |
| 审批方式（口头 / 文字 / 邮件） | 文字（会话中明确回复"已获杨洋审批，开始实施"） |
| 核心文件清单 | `src/qwenpaw/app/inbox_store.py`、`src/qwenpaw/app/routers/console.py` |
| 改动量 | 约 +10 行生产代码，无删除 |
| 影响范围 | `/console/inbox/events` 新增默认关闭的可选参数；仅侧栏传 `true` |
| 回归范围 | 收件箱列表/删除/全部已读、审批链路、OS 通知、旧侧栏 |

## 2. 实际改动文件

| 文件 | 改动摘要 | 行数 |
|---|---|---|
| `src/qwenpaw/app/inbox_store.py` | `query_events` 新增 `exclude_acl_pending` 参数，在 `unread_count` 统计前按 `payload.acl_status` 过滤，默认关闭 | +13 |
| `src/qwenpaw/app/routers/console.py` | `/console/inbox/events` 新增 `exclude_acl_pending` Query 参数并透传 | +9 |
| `console/src/api/modules/console.ts` | `getInboxEvents` 参数类型与查询串透传 `exclude_acl_pending` | +6 |
| `console/src/cpd/components/ChatSidebar/index.tsx` | 未读查询限定 `source_types: [...PUSH_MESSAGE_SOURCES]` 并传 `exclude_acl_pending: true`；新增 import | +12 / -1 |
| `tests/unit/app/inbox/test_inbox_store.py` | 新增 `test_query_events_excludes_acl_pending`（含默认行为兼容断言） | +51 |
| `console/src/api/modules/console.test.ts` | 新增 `getInboxEvents forwards exclude_acl_pending` 查询串测试 | +11 |
| `console/src/cpd/components/ChatSidebar/index.test.tsx` | 新增侧栏调用参数断言用例（2026-11-23） | +18 |
| `console/src/pages/Inbox/hooks/useInboxData.ts` | 收件箱查询补 `exclude_acl_pending: true`；删除计数改为 setState 前算、仅移除成功项、失败回拉；单条已读加去重与失败回拉 | +79 / -48 |
| `console/src/pages/Inbox/hooks/useInboxData.test.ts` | 新增：查询参数断言、删除即时扣减、删除失败保留、已读去重 | +53 |

生产代码合计约 +40 行（含四要素注释），无删除；与设计预估（+10 行核心逻辑）一致，差额为注释与测试。

## 3. 门禁结果

| 检查 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 后端单测 | `python -m pytest tests/unit/app/inbox/test_inbox_store.py -q`（QP 环境） | 通过 | 27 passed in 4.68s |
| 黑盒格式 | `black --line-length=79 --check`（QP 环境） | 通过 | 3 files would be left unchanged |
| Flake8 | `flake8 --extend-ignore=E203`（按 `.pre-commit-config.yaml` 项目参数） | 通过 | 0 问题（E203 为项目明确忽略项） |
| 前端单测 | `npx vitest run src/api/modules/console.test.ts src/cpd/components/ChatSidebar/index.test.tsx` | 通过 | 19 passed（含新增 2 例） |
| ESLint | `npx eslint src/cpd/components/ChatSidebar/index.tsx src/api/modules/console.ts` | 通过 | 0 问题 |
| 类型检查 | `npx tsc -b --noEmit` | 通过 | 0 错误 |
| Prettier | `npx prettier --check ...`（4 个改动文件） | 通过 | 首轮 2 个文件报格式问题，已 `--write` 修复后复检全部通过；修复后重跑 `console.test.ts` 8 passed |
| 构建 | `npm run build`（console） | 通过 | `dist/index.html` 完整产出（11:32:10），入口 10 个资源引用 0 缺失，494 个 .br 压缩产物生成 |
| 收件箱 hook 单测（2026-11-24 追加） | `npx vitest run src/pages/Inbox/hooks/useInboxData.test.ts` | 通过 | 23 passed（含删除即时扣减 / 删除失败保留 / 已读去重 3 例） |
| 收件箱页面测试（2026-11-24 追加） | `npx vitest run src/pages/Inbox/index.test.tsx` | 通过 | 13 passed |
| ESLint / Prettier（2026-11-24 追加） | 对 `useInboxData.ts` 与其测试 | 通过 | 0 问题 / 格式一致 |

## 4. 手动验证

| # | 场景 | 结果 | 备注 |
|---|---|---|---|
| 1 | 仅 ACL-pending 邮件未读 → 侧栏无红点 | 待人工验证 | |
| 2 | 普通未读 → 红点亮起 | 待人工验证 | |
| 3 | 删除全部可见未读 → 红点熄灭且不复发 | 待人工验证 | 本次修复的目标场景 |
| 4 | 待审批 → 红点仍亮 | 待人工验证 | |
| 5 | 收件箱「消息」徽标：只剩 ACL-pending 时不再计数（2026-11-24 扩展） | 待人工验证 | 与侧栏同口径；「全部已读」此时置灰，隐藏项由邮件访问控制抽屉处理 | |
| 6 | OS 通知 / 旧侧栏行为不变 | 待人工验证 | 不传新参数，默认关闭 |
| 7 | 按 Agent/来源筛选后删除全部可见未读 | 待人工验证 | 徽标可能仍 >0（全局计数，其他筛选下仍有未读）；点「全部已读」应归零 |
| 8 | 断网/后端异常时删除一条消息 | 待人工验证 | 条目保留、成功提示按实际成功数计；恢复后重试可删除 |

## 5. 对照 PRD 的结论

| 验收判据 | 结论 | 证据 |
|---|---|---|
| 1. ACL-pending 不计入侧栏红点 | 待人工验证 | 单测层面：`test_query_events_excludes_acl_pending` 锁定 exclude 后 pending 邮件不计入 total/unread |
| 2. 普通未读仍点亮 | 待人工验证 | 单测层面：cron 事件不被排除，仍计入 |
| 3. 删除后红点熄灭 | 待人工验证 | 依赖场景 1，删除可见消息后无隐藏未读 → 红点熄灭 |
| 4. 待审批仍点亮 | 待人工验证 | `hasPendingApprovals` 逻辑未改动 |
| 5. 消息未读不统计 ACL-pending 邮件（侧栏 + 收件箱徽标） | 待人工验证 | 单测层面：`useInboxData.test.ts` 锁定查询带 `exclude_acl_pending: true` |

## 6. 遗留项

| 项 | 理由 | 责任人 | 期限 |
|---|---|---|---|
| OS 桌面角标仍含 ACL-pending（检视 #1） | 用户确认不使用 OS 桌面模式，本轮不动 `useOsNotifyPoller.ts`；普通布局不受影响 | — | 关闭，不跟踪 |
| 前后端过滤条件不等价（检视 #2） | 2026-11-24 裁决「仅 ACL-pending 邮件不计未读」；当前唯一写入点为 mail，行为一致。若未来非 mail 来源写 `acl_status`，需同步两侧条件 | 后续维护者 | 触发时处理 |

## 7. 独立检视

- 首轮（2026-11-23）：五类必查全部「无发现」，1 条建议项（过滤未限定 mail 来源）已修正并复检通过。
- 第二轮（2026-11-24，用户复核请求）：主链路无 P0/P1；2 条一般项分别为 OS 轮询同源缺口与前后端条件不等价，均已按用户裁决处置（前者关闭，后者扩展收件箱口径）。详见 `review_inbox_badge_scope.md`。

## 8. 签署

- 实施人 / 日期：AI Agent（ZzNo1 记名） / 2026-11-23（2026-11-24 追加收件箱徽标同口径）
- 检视者 / 日期（独立上下文，按 `rules/pre-commit-independent-review.md`）：独立 subagent / 2026-11-23
- 人类放行人 / 日期：待用户手动验证 §4 六个场景后签署
