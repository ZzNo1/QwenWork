# 版本差异对比能力 设计

## 分层

```
采集层  tools/version_diff/collect.py     事实：commit / 文件 / diff / 发布说明
   ↓    pal_sdd/feat_version_diff/data/<base>__<target>/
分析层  AI 读结构化数据                    语义：功能归类、性能判定、影响面、风险
   ↓
交付物  pal_sdd/feat_version_diff/report_<base>__<target>.md
```

采集层只管"发生了什么"，不猜"为什么"；语义判断放在分析层，避免脚本用关键词硬判导致口径漂移。

## 数据流

1. `git fetch origin --tags --prune`：拿最新 tag。失败降级为"用已有历史继续"，不中断。
2. `resolve_ref`：按 `refs/tags/<x>` → `<x>` → `refs/remotes/origin/<x>` 依次解析。
3. `git log base..target --no-merges`：拿 commit 元信息，按 Conventional Commits 归类；无类型时用关键词兜底。
4. `git log --name-status`：单次调用建立 commit → 文件索引，避免 O(n) 次子进程。
5. `git diff --numstat / --name-status`：拿全量文件级增删与状态。
6. 发布说明：优先 `git show <target>:website/public/release-notes/<ver>.zh.md`；缺失时回落官网静态 Markdown。
7. 发布说明解析：按 `一条 bullet = 一项功能` 拆分，粗体标题只作为分组。
8. 功能映射：bullet 内的 PR 号 → commit → 文件；文件按"文档频率降权"排序。
9. `--focus`：对该路径做 `-U0` diff，输出变更块数量与实际增删样本。

## 关键设计决定

| 决定 | 理由 |
|---|---|
| 用 ref 直接 diff，不 checkout | 不污染工作区；用户可停在任意分支 |
| 发布说明优先读仓库内文件 | 版本准确、离线可用；官网仅作兜底 |
| 一条 bullet 一个功能条目 | 粗分组会把 5 个无关 PR 混成一条，无法定位代码 |
| 文件按文档频率降权 | `locales/*.json` 出现在几乎每个 PR 里，按频次排序会霸榜 |
| 热点默认只算 `prod` | 测试与 lockfile 的改动量会淹没真实热点 |
| 脚本不写最终报告 | 语义结论需分析环节判断，脚本只给骨架 |

## CLI 契约

```
collect.py [--repo PATH] [--base REF] [--target REF]
           [--focus GLOB]... [--keyword KW]...
           [--depth N] [--top N] [--hotspot-kinds LIST]
           [--no-fetch] [--no-network] [--list]
```

退出码：`0` 成功；`2` 仓库无效或 ref 不存在。

## 产物契约

| 文件 | 内容 |
|---|---|
| `meta.json` | 版本、commit 数、增删行、fetch 结果、文件类型分布 |
| `commits.json` | commit 列表（sha、分类、scope、PR 号） |
| `commit_files.json` | commit → 变更文件 |
| `file_changes.json` | 文件级增删、状态、类型（prod/test/lock/asset/docs） |
| `hotspots.json` | 模块与文件排行 |
| `pr_index.json` | PR → commit |
| `feature_map.json` | 功能条目 → PR / commit / 主要文件 |
| `focus_diff.md` | 重点模块的函数级增删样本 |
| `report_skeleton.md` | 报告骨架（表格已填，结论留空） |

## 异常态

| 场景 | 行为 |
|---|---|
| fetch 失败（离线/无权限） | 打印跳过原因，用已有历史继续 |
| ref 不存在 | 退出码 2，提示用 `--list` |
| 仓库内无该版本发布说明 | 回落官网；仍无则报告写明"未找到" |
| 功能条目匹配不到 commit | 该行 commit 数记 0，不伪造 |
| 改动范围为空 | 输出"指定范围内无改动"，不报错 |

## 边界

- 只读 `origin`，不读 fork 远程。
- 不往 QwenPaw 核心目录写任何文件；脚本位于 `tools/`，属仓库级工具而非产品代码，不受 CPD 约束。
- 采集产物由 `data/.gitignore` 排除，仅报告入库。
