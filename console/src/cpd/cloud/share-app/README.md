# share-app —— 云端分享服务（cpd 隔离区）

> 本目录是「对话分享」功能的**云端前后端**独立单元，随 cpd 迁移收拢于此。
> 设计意图：console 前端 / 云端前端 / 云端后端 三段代码同属一个功能域，整体可拷贝移植；
> **当前置于本仓库内仅为联调测试方便，后续会拆分出去成为独立项目**（届时需回收 console 侧
> `tsconfig.app.json` / `eslint.config.js` / `.prettierignore` 三处 exclude 配置，见各处 ⚠️ 注释）。

## 目录结构

```
console/src/cpd/cloud/share-app/
├── frontend/     # 分享页 SPA（React 18 + Vite 6，独立 package.json / tsconfig / node_modules）
└── services/     # 云端分享服务（FastAPI + SQLAlchemy，独立 Python 包根）
    └── share/    #   路由 / 控制器 / 存储 / 安全 / 模板 / 测试
```

## 运行方式（路径已随迁移变更）

| 用途 | 命令（在项目根目录执行） |
|---|---|
| 启动云端服务 | `cd console/src/cpd/cloud/share-app && uvicorn services.share.main:app --port 8001` |
| 运行云端测试 | `cd console/src/cpd/cloud/share-app && pytest services/share/tests/ -q` |
| 构建分享页 | `cd console/src/cpd/cloud/share-app/frontend && npm run build` |
| 分享页 dev | `cd console/src/cpd/cloud/share-app/frontend && npm run dev`（5174，proxy → 8001） |

- 构建产物输出到 `../services/share/static/share-app/`（相对 frontend/），由 FastAPI `StaticFiles` 服务；
  relay 每次请求读盘，**构建后无需重启云端服务**。
- 分享页访问：`http://localhost:8001/s/{token}`（SSR 外壳 + SPA hydration）。

## 边界约定

- 本目录**可以** import 宿主 console 的存量模块；反向禁止（console 存量代码不得 import 本目录）。
- 云端与本地侧（`src/qwenpaw/app/share/`）通过 `share/schemas.py` 纯 DTO + HTTP 解耦，**零直接 import**。
- dev 工件（`share.db`、`_local_storage/`、`static/`、`*.py,cover`）由根 `.gitignore` 忽略，不随 git 迁移。
- `services/share/main.py` 是本地开发/测试入口（`tests/conftest.py`、`test_main.py` 与上方启动命令依赖），已入库；生产/内网由 relay 自身入口挂载 `share_router`，迁移时不需要拷贝它。
