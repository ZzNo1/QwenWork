# 版本差异对比能力 验收

## 环境

| 项 | 值 |
|---|---|
| 仓库 | `E:\AI\github\QwenPaw`（remote `origin` = agentscope-ai/QwenPaw，完整历史非浅克隆） |
| 工具链 | Python 3.13.12、git 2.55.0、Windows PowerShell 5 |
| 对比样本 | `v2.2.2.post1` → `v2.3.0` |
| 采集时间 | 2026-12-03 |

## 逐条对照 PRD

| 编号 | 验收项 | 结论 | 证据 |
|---|---|---|---|
| A1 | 任意两个 tag 可比 | 通过 | 已验证 tag→tag；ref 解析同时支持分支与 commit |
| A2 | 功能能追到代码 | 通过 | 105 条功能条目，每条含 PR 与主要改动文件，如"Piccolo 本地决策模型"→ #8463 #8573 → `src/qwenpaw/local_models/llamacpp.py` |
| A3 | 重点模块可深挖 | 通过 | `console/src/pages/Chat/index.tsx` 74 个变更块 +350/-306，含实际增删行样本 |
| A4 | 噪音可控 | 通过 | 修复前 `locales/en.json` 霸榜，修复后主要文件为 `src/qwenpaw/local_models/*` 等真实改动 |
| A5 | 异常可读 | 通过 | 非法 ref 退出码 2 并提示 `--list` |
| A6 | 不改工作区 | 通过 | 全程 `git diff` 对 ref，未 checkout |

## 交付物

| 路径 | 说明 |
|---|---|
| `tools/version_diff/collect.py` | 采集脚本（标准库，无依赖） |
| `pal_sdd/feat_version_diff/report_v2.2.2.post1__v2.3.0.md` | 首份实际对比报告 |
| `pal_sdd/feat_version_diff/report_v2.2.2__v2.3.1-beta.2.md` | 跨大版本 + 预发布版对比（验证发布说明回退） |
| `pal_sdd/feat_version_diff/data/.gitignore` | 采集产物不入库 |

## 遗留项

| # | 问题 | 影响 | 责任 | 期限 |
|---|---|---|---|---|
| 1 | beta/post 版本无官方发布说明 | 已缓解：自动回退到区间内最近一份官方说明，并单列其后增量提交；增量部分仍只能靠 commit 归纳 | 使用方 | 已实现回退 |
| 2 | 超大版本未做耗时基线 | 无 | 使用方 | 首次遇到再评估 |
| 3 | 语义结论仍需人工/AI 补全 | 脚本不产出"为什么改" | 设计如此 | 不修 |

## 备注

- 未修改 QwenPaw 任何核心文件，未触碰 `cpd/`；新增文件全部在 `tools/` 与 `pal_sdd/feat_version_diff/`。
- `teamai` CLI 在本机不可用，TeamAI 同步流程未能执行。
