# HANDOVER — 定时任务页面工作流（2026-11-23 ~ 2026-11-26）

> **新会话接手入口**：先读 `.workbuddy/memory/MEMORY.md` 的「定时任务页工作流」小节，
> 再读本文档。本文档自包含：现状、未提交改动、代码地图、环境陷阱、下一步。
> 最后更新：2026-11-26 17:30（ZzNo1）

---

## 0. 现状一句话

定时任务页面共五轮问题修复：前四轮（弹窗下拉点击失效 / 关闭无反馈 / 滚轮保存失效 /
重开显示 00 00 / 横向滚动条）**已提交**；第五轮「任务类型 ↔ 消息内容/请求内容联动重构」
**已实施并验证、尚未提交**。剩余动作：人工验收 → 提交（注意 locales 混入他人改动）。

## 1. 时间线与提交状态

| 轮次 | 问题 | 根因一句话 | 文档 | 提交 |
|---|---|---|---|---|
| 11-23① | 弹窗内下拉点选项选不中、菜单自动收 | antd v5 Modal 根节点 `pointer-events:none`，SettingsDrawer 把弹层挂在其下 → 点击热区穿透 | `pal_sdd/feat_cron_drawer_popup_fixes/` | `397213876` |
| 11-23② | 编辑态校验报错时点关闭无反馈 | `close()`→`flush()` 校验失败静默返回 false | 同上 | `397213876` + `d02edeaa5`(index.tsx) |
| 11-23③ | 滚轮改时间关闭不生效 + 横竖双滚动条 | 提交只依赖 `scrollend`（桌面壳 WebView 不触发）；`.duration` 负边距溢出 2px | 同上 | `397213876` |
| 11-23④ | 改成 03:15 重开显示 00 00 | 挂载零布局时初始 `scrollTo` 被忽略且不再对齐（视觉停在 0，表单值其实正确） | 同上 | `397213876` |
| 11-26⑤ | agent 切 JSON 模式显示 [object Object]；死字段 | `handleSubmit` 浅拷贝共享引用原地改写表单 store；模式切换降级丢 JSON；示例文案注入；按 task_type 只消费一侧字段 | `pal_sdd/feat_cron_task_type_linkage/` | **未提交** |

## 2. 当前未提交改动（11-26，5 纯 + 2 混合）

```
console/src/pages/Control/CronJobs/index.tsx                          +6   （request 浅拷贝，修 [object Object]）
console/src/pages/Control/CronJobs/components/JobDrawer.tsx           ±117 （按 task_type 条件渲染两字段）
console/src/pages/Control/CronJobs/components/JobDrawer.test.tsx      +3   （适配 1 用例）
console/src/pages/Control/CronJobs/components/RequestInput.tsx        ±40  （模式切换重写）
console/src/pages/Control/CronJobs/components/RequestInput.test.tsx   ±84  （9 用例重写）
console/src/locales/zh.json、en.json                                  ⚠ 混合：本次 +2 key，同 hunk 含他人删除 sidebar.sessionCanceled
```

`pal_sdd/feat_cron_task_type_linkage/`、`pal_sdd/feat_cron_drawer_popup_fixes/` 均未入库。

**提交建议**：
- 纯文件直接 `git add`；locales 二选一：a) `git add -p`（同 hunk 拆不开，会连带 sessionCanceled
  删除，需在 message 注明）b) 等侧边栏任务一起提交（推荐）。
- message：`fix(console): 修复定时任务请求内容模式切换状态污染与任务类型字段联动`。

## 3. 环境与工具事实（都是踩过的坑）

- dev server：`http://localhost:5888/cron-jobs`（用户可能自行重启/关停，先 `curl -s -o /dev/null -w "%{http_code}"` 探活）。
- Playwright：用 `E:/Users/17109/miniforge3/python.exe`（playwright 1.62 已装）+ `channel="msedge"`
  （chromium 下载会被沙箱 SIGTERM）。无头可跑，`page.on("request")` 抓 PUT 载荷。
- 设计库类名前缀是 `qwenpaw-`（`@agentscope-ai/design` 定制了 antd 前缀，antd 5.29.3）；
  两字按钮自动加空格（「创 建」「取 消」）；表格首行是隐藏 `table-measure-row`；
  **点任务名单元格**才打开编辑（点行无效）。
- Modal 根节点默认 `pointer-events:none`（弹层挂载其下会继承失灵）。
- **`aria-valuenow` 只反映 props，不代表视觉位置**——视觉真值看 `scrollTop`
  和「中心行文本」（`scrollTop + clientHeight/2` 找最近 `[data-value]` 行）。
- 本机 autocrlf 检出 CRLF → prettier 会对整文件误报，判定需 LF 归一化：
  `python -c "import sys;sys.stdout.buffer.write(open(f,'rb').read().replace(b'\r\n',b'\n'))" | npx prettier --check --stdin-filepath <f>`
- 工作区常有多个并行任务的混改，**禁止 git stash**（11-23 差点把他人改动卷进栈）。
- vitest 并发跑多目录偶发 "Errors 1 error"（unhandled rejection 噪音），分目录复跑即消。

## 4. 代码地图（本次相关）

| 位置 | 职责与关键点 |
|---|---|
| `pages/Control/CronJobs/index.tsx` | 列表/日历。`handleCreate`（resetFields+默认值）、`handleEdit`（**先 resetFields 再 setFieldsValue**，request.input 从对象 stringify 成字符串）、`handleSubmit`（**agent 分支先浅拷贝 request** 再 JSON.parse 回写/删字段；text 分支 `delete request`）、`handleUseTemplate` |
| `components/JobDrawer.tsx` | 编辑/新建弹窗。Tabs 四页均 `forceRender`；内容 tab 按 `task_type` 条件渲染 **text→消息内容 / agent→请求内容**（Form.Item 卸载注销校验、`preserve` 默认保值）；编辑态 `useAutoSave`（1s 防抖、关闭/切 tab flush）；`close()` 校验失败时 `focusFirstError`（切 tab+滚动+warning） |
| `components/RequestInput.tsx` | 请求内容双模式。表单里始终存 **JSON 字符串**；文本模式每次输入 `emit(wrapText(text))`；初始/外部重置：空值→JSON 模式（骨架 placeholder）、可无损解包→文本模式、否则 JSON；`toggleMode`：json→text 无法无损解包时**阻止 + message.warning**（`cpd.cronDrawer.cannotSwitchToText`），text→json 只从当前文本派生、空文本保持空 |
| `components/interaction/DurationWheel.tsx` | 执行时间滚轮。提交三路：`scrollend` + `scroll` 120ms 防抖 + pointerup；`ResizeObserver` 在恢复布局后按 `(count+value)*72` 重定位（ROW_HEIGHT=72） |
| `components/interaction/SettingsDrawer.tsx` + `SettingsDrawer.module.less` | 弹窗壳（10 个抽屉共用）。`getPopupContainer` 挂 `[role=dialog]`；`.editor` 已加 `pointer-events:auto`（勿删） |
| 后端契约 | `src/qwenpaw/app/crons/executor.py:139` text 任务只读 `job.text`；`:178` agent 任务 `assert job.request` 且只读 request；`PUT /api/cron/jobs/{id}` **全量替换**（`app/crons/api.py`） |

## 5. 数据契约

- `request.input`：表单存 JSON 字符串 → 提交 `JSON.parse` 成消息数组
  `[{role:"user",content:[{type:"text",text:"..."}]}]` → 读库时 `handleEdit` stringify 回字符串。
- `text`：agent 载荷**保留**（评审决定 Q3，后端忽略，便于切回 text 不丢内容）。
- 已知脏数据：用户任务「工作日科技新闻早报」为 text 类型但库里残留 request（无害，
  executor 不读；下次编辑保存自然不带）。

## 6. 验证命令

```bash
cd console
npx eslint <改动文件> && npx tsc -b --noEmit
npx vitest run src/pages/Control/CronJobs        # 159 用例
```

浏览器人工验收清单（给用户）：
1. 编辑 agent 任务 → 请求内容切 JSON 模式 → 静置 2s（自动保存往返）→ 不出现
   `[object Object]`、无「JSON格式无效」。
2. 粘贴多消息复杂 JSON → 点「文本模式」→ 应被**阻止**并弹提示，内容不丢。
3. agent 态看不到「消息内容」、text 态看不到「请求内容」；来回切换数据不丢。
4. 新建任务（默认 agent）→ 请求内容默认 JSON 模式 + 骨架 placeholder。

## 7. 遗留 / 下一步

1. **等用户人工验收 11-26 联动改动**，通过后按 §2 提交。
2. 可选优化（未立项）：`cronJobs.requestTextExample` 文案 key 已无引用（保留，避免
   八语言不一致）；弹窗内容滚动时弹层不跟随（SettingsDrawer 挂载策略）；编辑弹窗
   首屏 tab 可能与 `activeTab` 重置存在一帧闪烁。
3. 与侧边栏任务协调 locales（`sidebar.sessionCanceled` 删除归属）。

## 8. 关键教训（写给下一个 AI）

- 修 UI bug 先确立「视觉真值」的观测方式，再谈断言；别拿 aria 属性当视觉。
- 组件挂载/隐藏时零布局 → `scrollTo`/测量无效；用 `ResizeObserver` 在恢复布局后补做。
- `form.getFieldsValue()` 是浅拷贝：嵌套对象与 store 共享引用，**改写前必须拷贝**。
- 设计库的类名前缀、按钮空格、隐藏行会让选择器失灵——先 DOM 探测再写 Playwright 断言。
- 每次断言前重新取状态：同一任务可能已被用户/其他会话操作改写。
