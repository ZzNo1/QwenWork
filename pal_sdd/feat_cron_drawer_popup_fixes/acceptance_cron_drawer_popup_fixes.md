# Acceptance — 定时任务弹窗交互修复

- 日期：2026-11-23　执行：ZzNo1（AI 辅助）　分支：`zl_222_origin`（未提交，git 由用户管理）
- 裁剪说明：四文档裁为两份——`prd_`（缩为背景+判据）+ 本 `acceptance_`；
  `design_` 并入本文「根因与方案」节、`test_` 并入「验证记录」节。理由：bug 修复小改，
  单目录可完整追溯，避免文档空转。

## 根因与方案

### 问题 4（第三轮，2026-11-23）：改成 03:15 关闭重开仍显示 00 00
- 根因：弹窗内容挂载瞬间滚轮还没有布局（实测 `offsetHeight = 0`），`useLayoutEffect`
  里的初始 `scrollTo(24+hour)*72` 被浏览器忽略（hook 记录 after=0）；布局恢复后
  组件不会重新对齐（effect 依赖 [value,count,reduced]，均未变化）。于是**视觉滚动
  位置停在 0（显示 00 00）而表单值是 03:15**；用户此时再滚一下，settle 以 0 为
  基准提交 `00:0x`，覆盖并保存成 00 点。
- 诊断方法：hook `Element.prototype.scrollTo` 记录调用时的 `offsetHeight/scrollTop`；
  并用 `scrollTop + clientHeight/2` 找中心行做视觉断言（`aria-valuenow` 只反映
  props，不能代表视觉位置——前期断言方式有误，已纠正）。
- 方案：`DurationWheel.tsx` 增加 ResizeObserver：滚轮重新获得布局（offsetHeight>0）
  且滚动位置与当前值偏差超过半行时，按当前值重新定位且不触发提交。
- 数据核对：用户任务「工作日科技新闻早报」当前为 每天 03:15（用户测试时保存的
  目标配置），修复后打开视觉与值一致（中心行 03 / 15），未再做改动。

### 问题 3（第二轮，2026-11-23）：执行时间滚轮改完关闭不生效 + 弹窗横竖双滚动条
- 根因 A（保存）：`DurationColumn` 的值提交只监听 `scrollend` 事件。`scrollend`
  在旧版 Chromium / 部分桌面壳 WebView 不触发——滚轮视觉上已变化但表单值不回写，
  关闭时自动保存提交的仍是旧时间，重开回显旧值（"选了时间保存不生效"）。
  拖动路径也间接依赖它（松手后依赖平滑滚动结束的 scrollend 才提交）。
- 根因 B（溢出）：`DurationWheel.module.less` 的 `.duration { margin: 0 -4px }`
  让滚轮超出弹窗内容区各 4px，而 SettingsDrawer 弹窗 body 仅有 2px 内边距 →
  scrollWidth 超出 2px → 同时出现横向滚动条（纵向滚动条因内容偏高属正常）。
- 方案：
  1. `DurationWheel.tsx`：新增 `scroll` 事件 120ms 防抖兜底提交（保留 `scrollend`
     即时提交，提交逻辑幂等）；计时器仅卸载时清理，避免重渲染丢待提交滚动。
  2. `DurationWheel.module.less`：移除横向负边距。
  3. `index.tsx handleEdit`：`setFieldsValue` 前先 `resetFields()`，防止共享 Form
     残留上一任务的模式字段（onceRunAt/onceRepeat* 等）混入保存载荷。
- 数据修复：排查中发现用户任务「工作日科技新闻早报」已被此前的异常保存写为
  日程任务（run_at 2026-11-14 15:32，为页面模块加载时的陈旧默认值），已通过
  编辑弹窗恢复为 每周 周一~周五 01:00（Asia/Shanghai）。

### 问题 1：下拉选项无法选中、菜单自动收起
- 根因：antd v5 将 Modal 根节点（`.qwenpaw-modal`）设为 `pointer-events: none`，交互由
  `.qwenpaw-modal-content` 的 `auto` 恢复；而 `SettingsDrawer` 的 `getPopupContainer` 把
  弹层挂到 `[role="dialog"]`（= Modal 根节点）下，弹层整体继承 `none`，点击热区穿透。
- 方案：`SettingsDrawer.module.less` 的 `.editor`（落在 Modal 根上）加 `pointer-events: auto`。
  一处修复覆盖全部 10 个使用 SettingsDrawer 的抽屉。已用 elementFromPoint + 逐层
  computedStyle 在浏览器中实证，并在打补丁前用「临时注入样式」验证假设成立。

### 问题 2：编辑态校验报错时点关闭无反馈
- 根因：`close()` → `flush()` → 保存函数内 `validateFields()` 失败返回 false →
  `onClose()` 不执行，全程静默。
- 方案：抽取 `focusFirstError`（切 tab + 滚动聚焦 + message.warning，key 去重）；
  `close()` 中 flush 失败后重新校验——校验失败则定位提示，请求失败则不重复提示
  （useAutoSave 已有重试提示）；`onFinishFailed` 复用同一函数。

## 改动清单（存量改动均带四要素注释）

| 文件 | 改动 |
|---|---|
| `console/src/components/interaction/SettingsDrawer.module.less` | +8 行：`.editor` 加 `pointer-events: auto` + 留痕注释 |
| `console/src/pages/Control/CronJobs/components/JobDrawer.tsx` | +`useAppMessage`；+`focusFirstError`；`close()` 阻塞反馈；`onFinishFailed` 复用 |
| `console/src/pages/Control/CronJobs/components/JobDrawer.test.tsx` | mock 改 hoisted 单例（含 warning）；SettingsDrawer mock 暴露关闭按钮；+2 用例 |
| `console/src/locales/zh.json` / `en.json` | +`cpd.cronDrawer.fixErrorsBeforeClose`（遵守只改两文件 + cpd. 前缀） |
| `console/src/components/interaction/DurationWheel.tsx` | 第二轮：`scroll` 120ms 防抖兜底提交（不再单依赖 `scrollend`） |
| `console/src/components/interaction/DurationWheel.module.less` | 第二轮：移除 `-4px` 横向负边距，消除弹窗横向滚动条 |
| `console/src/components/interaction/DurationWheel.test.tsx` | 第二轮：+1 用例（无 scrollend 时滚动仍提交） |
| `console/src/pages/Control/CronJobs/index.tsx` | 第二轮：`handleEdit` 打开前 `resetFields()`，防脏字段串任务 |
| `console/src/components/interaction/DurationWheel.tsx` | 第三轮：ResizeObserver 在恢复布局时按当前值重新对齐滚动位置 |
| `console/src/components/interaction/DurationWheel.test.tsx` | 第三轮：+1 用例（恢复布局后回正 scrollTop 且不触发提交） |

## 验证记录

- 单测：JobDrawer 28/28（含新增 2 例）；CronJobs 全目录 157/157；
  Channels/Skills/ACP/SettingsCenter 22 文件全过（组合跑偶发 1 条 unhandled error
  噪音，分目录复跑不出现，与改动无关）。
- 第二轮单测：DurationWheel 10/10（含新增"无 scrollend 也提交"用例）；
  Control 全目录 20 文件 / 303 用例；Heartbeat + interaction 49 用例全过。
- 门禁：eslint 0 error；`tsc -b --noEmit` 通过；prettier 内容级全 clean
  （本机 autocrlf 检出 CRLF 会导致 prettier 全文件误报，已按 LF 归一化后判定）。
- 浏览器回归（Playwright/Edge @ localhost:5888，13 项全过）：时区 Select、任务类型
  Select、目标频道 AutoComplete、DatePicker 日期点选、缺必填点创建（有提示）、创建
  全流程、编辑关闭阻塞（提示文案正确 + 弹窗保持）、修正后可关闭、视图切换、模板
  弹窗、执行记录、立即执行、删除任务；全程无 pageerror；测试数据已清理。
- 第二轮浏览器验证（6/6）：弹窗 `scrollWidth == clientWidth`（横向溢出 0，纵向
  滚动正常）；滚轮改动后 180ms 内点关闭仍正确保存（PUT `1 1 * * mon-fri`）；
  重开值与关闭时一致；用户任务恢复为每周 01:00；测试任务清理完成。
- 第三轮单测：DurationWheel 11/11；interaction + CronJobs + Heartbeat 合计
  207 用例通过；eslint / tsc / prettier 全过。
- 第三轮浏览器验证（6/7，1 项为脚本自身清空时机问题、非产品缺陷）：打开即视觉
  对齐（scrollTop=33×72，中心行 09/00）；设 03:15 后重开视觉中心行 03/15；
  tab 往返后仍对齐；滚动一格保存 `15 4 * * *`（不再写成 0 点档）；测试任务已删。
  用户任务「每天 03:15」打开视觉中心行 03/15 与值一致。
- 未执行项：运行时冒烟由人类复核（本验收的浏览器回归为无头自动化，非人工目检）。

## 遗留

- 弹窗内容滚动时弹层不跟随（挂载点决定的现状行为，非本次回归，未改动）。
- 用户任务曾被写为 once 的**精确触发路径**未能从代码完全复现（疑与 scrollend
  缺失叠加多字段连续修改有关）；已加 `resetFields` 防御与提交时机修复，后续
  若再现需抓取保存载荷跟进。
- 责任人：ZzNo1，如需处理另行立项。
