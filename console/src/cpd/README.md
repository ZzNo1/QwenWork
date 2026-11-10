# cpd — 新增代码隔离区

> 本目录是 Console 前端 **vibe coding 开发规约**定义的新增代码隔离区：
> 所有新功能 / 改造功能产生的新文件统一落位于此，与存量代码解耦，保证最小侵入与版本合并低成本。
>
> **完整规约请阅读 [`console/src/cpd/docs/vibe-coding-guide.md`](docs/vibe-coding-guide.md)**（开发前必读）。

## 目录速查

| 目录          | 放什么                                                                                                                              | 命名                        |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `design/`     | **设计规约资产（非代码目录）**：`CPD Design/`（TraeWork 设计系统，样式唯一规范）+ `CARD-SPEC.md`（卡片专项规范）                    | —                           |
| `docs/`       | **开发规约文档（非代码目录）**：`vibe-coding-guide.md`（规约正文）+ `tech-debt-ledger.md`（技术债台账）+ `reviews/`（检视报告存档） | —                           |
| `components/` | 跨页面 / 跨模块共用组件（内部按功能模块 `<Module>/` 划分，参照 `src/components`）                                                   | PascalCase，`Xxx/index.tsx` |
| `pages/`      | 页面私有组件（内部按路由 / 功能模块层次划分，对应 `src/pages`）                                                                     | PascalCase                  |
| `hooks/`      | 自定义 hooks                                                                                                                        | `useXxx.ts`                 |
| `stores/`     | zustand store                                                                                                                       | `xxxStore.ts`               |
| `utils/`      | 纯工具函数                                                                                                                          | 小驼峰 `.ts`                |
| `api/`        | 后端接口封装                                                                                                                        | 小驼峰 `.ts`                |
| `types/`      | 共享类型定义                                                                                                                        | PascalCase 类型名           |
| `constants/`  | 共享常量                                                                                                                            | UPPER_SNAKE_CASE            |

## 归属三问（拿不准时按序自问）

1. 被 ≥ 2 个页面用 → `components/`；只有单页面用 → `pages/<Page>/`
2. 不是组件 → 按上表类型归位（`design/`、`docs/` 是规约资产目录，不承载代码）
3. 仍拿不准 → 先放 `pages/<Page>/` 就近服务，出现第二个使用方再上提 `components/`

## 红线提醒

- **组件与页面样式统一遵循 `design/CPD Design`（TraeWork 设计系统）token，卡片类 UI 遵循 `design/CARD-SPEC.md`，禁止自造样式值**
- 存量代码禁止 import 本目录（接线点白名单除外，见规约 §2.5）
- 本目录可以 import 存量代码，但**禁止复制存量代码**来改
- 修改存量文件必须在改动行上方加**中文四要素**注释：`// [改动人|日期] 原因：… 概述：…`——**改动人必须写 git 账号名，禁止写应用 / 工具 / 产品名称**（v1.2 裁决）
- i18n 文案只改 `src/locales/zh.json` 与 `src/locales/en.json` 两个文件，key 带 `cpd.` 前缀
- TS 校验严格遵循 console 现有配置，禁止开发期间临时关闭 / 放宽再恢复
- 自测门禁：`npm run lint` + `npm run format:check` + `npm run test:run` 全绿
- **合入前过检视关卡（规约 §7 Review Gate）**：四命令（含 `npm run build`）+ 运行时冒烟 + 两阶段检视 + 技术债统计；P0/P1 阻塞合入、须附证据，P2 登记台账（`docs/tech-debt-ledger.md`）可带债合入；**放行必须有人类检视者署名**，AI 检视报告仅为初检材料；对他人代码可手动触发独立检视（规约 §7.5，AI 检视代理用附录 E 模板）
