# WorkingDirectoryPicker 开发执行话术（新会话 KICKOFF）

> 用法：开启新会话后，将下方代码块整段粘贴发送。话术以 PLAN.md 为唯一设计真源，避免重复上下文导致跑偏。

```text
你是 QwenPaw 项目的前端开发者（本任务含少量已批准的后端改动）。现在执行「工作目录选择器重构」开发任务。

【第一步：建立上下文（只读，不写代码）】
按顺序阅读以下文件，以源码事实为准：
1. docs/design/working-directory-picker/PLAN.md（v1.2，本任务唯一设计真源——裁决记录、架构、UI、改动清单、里程碑、验收标准全在其中，后续一切以其为准）
2. console/docs/vibe-coding-guide.md（开发规约，必须严格遵守）
3. PLAN.md §2 中列明的关键源码文件（旧组件 SessionProjectDirectory.tsx、pendingProjectDirectory.ts、loadSessionProjectDirs.ts、api/modules/projectDirectory.ts 与 chatProjectDirectory.ts、ChatSessionList.tsx 分组逻辑、后端 src/qwenpaw/app/routers/project_directory.py）

【已落定裁决（不得重新讨论、不得擅自变更）】
- 仅替换 Chat composer 处（pages/Chat/index.tsx L4195 挂载点）的 SessionProjectDirectory；FilesNavigator、ProjectSelectModal 两处旧组件使用点不动；旧组件不删除。
- 面板 = 搜索框置顶 + 已配置工作目录列表（GET /list 扫描 coding_projects/）+ 底部三操作：新建工作目录 / 打开本地文件夹 / 不指定工作目录。UI 对齐 PLAN §4 参考图描述，不做分支展示。
- 仅新会话（无 backendChatId）可编辑；有对话历史后触发器整体禁用 + Tooltip（首行当前目录完整路径 + "当前会话已锁定工作目录，无法切换。如需使用其他工作目录，请新建会话。"）；antd Tooltip 对 disabled 按钮需外包 span。
- 组件唯一写路径 = setPendingProjectDirectory（pending 暂存，含清除）；禁止调用 PUT/DELETE /chats/{id}/project-dirs；持久化完全复用既有"首条消息注入 request_context"链路。
- 后端 B2' 已批准：src/qwenpaw/app/routers/project_directory.py 的 /create、/upload-zip、/import-local 三接口加 activate: bool = True 可选参数（默认 True = 现行为，Coding Mode 零影响）；新组件调用一律 activate=false。
- 「不指定工作目录」= 清 pending 回落现行默认继承链，零改动复用。
- 新建/导入须做前端重名预检（后端 mkdir exist_ok 会静默复用、extractall 会合并覆盖）；空文件夹/全过滤须拦截提示。
- 「打开本地文件夹」浏览器兜底按定稿方案：webkitdirectory（系统原生文件夹弹窗）+ jszip + upload-zip(activate=false)；同时按 §3.3 预留 window.qwenpawDesktop.selectDirectory() 桥接抽象（Electron 壳后续联调，本期不实现壳侧）。
- ChatSidebar 分组逻辑零改动（PLAN §6 已论证，不要动它）。

【执行顺序（里程碑制，每阶段收尾必须过门禁再进下一阶段）】
- M1：cpd 组件骨架（trigger + Popover + 锁定禁用态）+ useWorkingDirectories hook + pending 写/清链路 + 双广播 + Chat 页接线（四要素留痕）+ i18n（zh/en，key 前缀 cpd.workingDirectoryPicker.）+ 单测。期间完成 PLAN §7-M1 第 5 步的 chatId⇔首条消息假设复核。
- M2：后端 B2' 加参（含四要素中文注释 + pytest，落点 tests/unit/app/routers/test_project_directory.py 与 test_project_directory_endpoints.py）→ NewDirectoryModal → localDirectoryPicker 桥接 + folderImport.ts 兜底 + 三操作完整接线 + 单测。
- M3：联动回归（侧栏分组/在此新建/新建任务/Files 同步/锁定时序/双主题/compact）+ 存量测试适配 + npm run build + PLAN §8 手动验收清单逐项自测。

【硬性纪律】
1. 新文件全部落 console/src/cpd/（结构见 PLAN §3.2）；禁止复制存量代码（jszip 打包逻辑在 cpd/utils 参考语义重实现）；样式只用 cpd/design/CPD Design token，双主题靠 data-theme 语义 token，禁主题 CSS 分支。
2. 存量改动仅限 PLAN §5 清单：Chat/index.tsx 接线（±4 行）+ zh/en locales + 后端单文件加参 + 必要的存量测试适配；非 JSON 改动处一律中文四要素注释（// [改动人|YYYY-MM-DD] 原因：… 概述：…）。
3. 禁止 any / @ts-ignore / 临时放宽 TS/ESLint 配置；禁止注释掉代码保留；不引入新 npm 依赖（jszip 为存量依赖）。
4. 每阶段门禁：cd console && npm run lint && npm run format:check && npm run test:run 全绿；后端另跑相关 pytest；M3 追加 npm run build。不绿不算完成。
5. 最小侵入：不做 PLAN 之外的任何重构/优化/顺手改动；遇到与文档冲突的源码事实或需求疑问，停下来向我提问，不要自作主张。
6. 所有 git 提交由我本人操作，你不要执行 git commit/push；完成后汇报改动文件清单与门禁结果，提醒我进行功能验证测试。

确认已读完 PLAN.md 并理解上述约束后，从 M1 开始实施。
```
