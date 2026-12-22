# PRD — 定时任务「任务类型 ↔ 消息内容/请求内容」联动修复与优化

> **改哪里**：`console/src/pages/Control/CronJobs/`（index.tsx / JobDrawer.tsx /
> components/RequestInput.tsx 及测试）
> **验收怎么判**：① agent 编辑态自动保存后弹窗内不再出现 [object Object]/校验红；
> ② 复杂 JSON 切模式不丢数据；③ 空文本切 JSON 不注入示例文案；④ agent 态无死字段
> **参照哪份规范**：AGENTS.md §3.4/§3.5、rules/code-craft-and-readability.md

## 背景

用户报障：编辑弹窗「任务类型」tab 下三字段联动混乱——agent 类型下 消息内容 为死字段；
请求内容 文本模式填写后切 JSON 模式，输入框显示 [object Object] 并报「JSON格式无效」。

- 用户期望（原话）：任务类型选 agent 时，请求内容默认 JSON 模式且不报错。
- 用户裁决：先出设计方案评审，再决定是否实施。
