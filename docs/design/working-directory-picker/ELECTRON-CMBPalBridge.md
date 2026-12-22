# Electron 壳接入说明 · CMBPalBridge.selectDirectory

> 适用：Electron 30.5.1（Windows / UOS），JavaScript / CommonJS
> 渲染侧契约：`window.CMBPalBridge.selectDirectory(): Promise<{ canceled: true } | { canceled: false; path: string }>`
> 关联设计：[PLAN.md](./PLAN.md) §10.9、[PROGRESS.md](./PROGRESS.md) v1.7.2
> 维护：ZzNo1 · 2026-11-06

本文档只描述 **Electron 壳侧** 需要补的代码。QwenPaw 渲染侧已经完成：桥存在时优先调用，返回绝对路径后直接绑定为当前会话工作目录，不复制目录、不调用后端 `import-local`。

壳里已经通过 `contextBridge.exposeInMainWorld("CMBPalBridge", {...})` 暴露了对象，**只需在同一个对象里追加 `selectDirectory`**，不要第二次 expose。

---

## 1. 契约

### 1.1 渲染侧调用方式

```js
const result = await window.CMBPalBridge?.selectDirectory();
// 取消：{ canceled: true }
// 选中：{ canceled: false, path: "C:\\work\\demo" } 或 { canceled: false, path: "/home/user/demo" }
```

- `path` 必须是**原生绝对路径**：Windows 保留 `C:\...` / UNC `\\server\share\...`；UOS/Linux 返回 `/home/...`。
- 不要返回 `file://` URL，不要做分隔符转换，不要 `toLowerCase()`，不要只返回目录名。
- 用户取消、路径为空、对话框异常时返回 `{ canceled: true }`；其他异常可以直接 reject，渲染侧会提示错误。
- 该方法只负责“选路径”，不负责创建目录、不负责复制内容、不负责把路径写入后端。

### 1.2 调用链路

```text
Renderer (QwenPaw 页面)
  window.CMBPalBridge.selectDirectory()
        │  ipcRenderer.invoke("cmbpal:select-directory")
        ▼
Preload (contextBridge)
        │
        ▼
Main (ipcMain.handle) → dialog.showOpenDialog({ properties: ["openDirectory"] })
```

渲染进程默认 `contextIsolation: true`、`nodeIntegration: false`，不能直接访问 `dialog`。必须由 **main 进程** 打开系统对话框，再通过 **preload + contextBridge** 暴露给页面。

---

## 2. JavaScript 实现

以下路径按常见 Electron 工程组织，按实际目录调整。

### 2.1 Main 进程：目录选择 handler

`src/main/cmpal-directory.js`

```js
const { BrowserWindow, dialog, ipcMain } = require("electron");
const path = require("node:path");

const SELECT_DIRECTORY_CHANNEL = "cmbpal:select-directory";

/**
 * [ZzNo1|2026-11-06] 原因：渲染进程不能直接打开系统目录框
 * 概述：main 进程统一处理目录选择并返回绝对路径
 */
function registerCmpalDirectoryDialog() {
  ipcMain.handle(SELECT_DIRECTORY_CHANNEL, async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    const options = {
      title: "选择工作目录",
      properties: ["openDirectory"],
      // 可选：默认打开用户主目录
      // defaultPath: require("electron").app.getPath("home"),
    };

    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);

    const selected = result.filePaths[0];
    if (result.canceled || !selected) {
      return { canceled: true };
    }

    // Windows / UOS 都返回原生绝对路径；只做防御校验，不做分隔符转换。
    if (!path.isAbsolute(selected)) {
      return { canceled: true };
    }

    return { canceled: false, path: selected };
  });
}

module.exports = {
  registerCmpalDirectoryDialog,
  SELECT_DIRECTORY_CHANNEL,
};
```

### 2.2 Main 进程：注册

`src/main/index.js`

```js
const { app } = require("electron");
const { registerCmpalDirectoryDialog } = require("./cmpal-directory");

app.whenReady().then(() => {
  registerCmpalDirectoryDialog();
  // createWindow() ...
});
```

只注册一次；如果壳里已有 `app.whenReady()`，把 `registerCmpalDirectoryDialog()` 放进去即可。

`properties` 只放 `openDirectory`，不要加 `promptToCreate` / `createDirectory`（前者是 Windows 行为、后者偏 macOS，跨平台语义不一致）。

### 2.3 Preload：追加到现有 CMBPalBridge

`src/preload/index.js`

```js
const { contextBridge, ipcRenderer } = require("electron");

const SELECT_DIRECTORY_CHANNEL = "cmbpal:select-directory";

// 壳里已有的桥对象，保留原方法，只追加 selectDirectory
const cmbPalBridge = {
  // ...已有方法，例如 saveFile: (...) => ipcRenderer.invoke(...)
  selectDirectory: () => ipcRenderer.invoke(SELECT_DIRECTORY_CHANNEL),
};

// 只调用一次；如果已有同一 key 的 expose，请合并到那里
contextBridge.exposeInMainWorld("CMBPalBridge", cmbPalBridge);
```

要点：

- **不要**再写第二个 `contextBridge.exposeInMainWorld("CMBPalBridge", ...)`；同一个 key 重复暴露会覆盖或报错。
- 只暴露 `selectDirectory`，不要暴露通用 `invoke(channel, payload)`。
- `ipcRenderer.invoke` 在 Electron 30.5.1 的 preload 中可用；`sandbox: true` 也可以，`electron` 模块在 preload 内仍可用。
- 渲染进程的 `window.CMBPalBridge` 需在 `webPreferences.preload` 指向该 preload 后才存在。

### 2.4 BrowserWindow 配置

确保 preload 与隔离配置正确：

```js
const win = new BrowserWindow({
  webPreferences: {
    preload: path.join(__dirname, "../preload/index.js"),
    contextIsolation: true,
    nodeIntegration: false,
    // sandbox: true, // 可选；不影响 main 进程 dialog
  },
});
```

---

## 3. Windows / UOS 兼容要点

### 3.1 Windows

- `dialog.showOpenDialog` 返回 `C:\work\demo`；UNC 路径返回 `\\server\share\demo`，两者都直接透传。
- 不要做字符串替换；不要 `toLowerCase()`，Windows 路径大小写敏感场景由后端处理。
- 中文、空格、长路径（>260 字符）原样返回；不要截断。
- `properties` 不要加 `promptToCreate`（会改变“目录不存在时”的行为）。
- 如果壳启用 `asar`，dialog 不受影响。

### 3.2 UOS / Linux

- `dialog.showOpenDialog` 返回 `/home/user/...`；原样透传，不要转 `file://`。
- 不要调用 `xdg-open` / `shell.openPath` 打开目录；这里只选路径。
- UOS 的文件选择器可能走 Deepin/GTK 或 XDG portal；Electron 30.5.1 的 `dialog` 两种都兼容。
- 不要加 `createDirectory` 属性（偏 macOS 语义），也不要假设目录已存在。
- `defaultPath` 如使用 `app.getPath("home")`，UOS 会落到用户主目录。

### 3.3 两个平台共同点

- 返回的都是**绝对路径**，前端用 `[\\/]` 取最后一段作为目录名。
- 不要把路径写入 localStorage 后再 `decodeURI`；桥接路径是明文，不是 URL。
- 路径只作为会话工作目录传给 QwenPaw 后端；后端用 `pathlib.Path` 统一处理。

---

## 4. 安全建议

1. `contextIsolation: true`、`nodeIntegration: false` 保持不变；只通过 preload 暴露白名单方法。
2. `ipcMain.handle` 只接受固定通道名 `cmbpal:select-directory`；不要暴露通用 IPC。
3. 不需要在 main 里校验目录内容；只校验返回值是非空绝对路径。
4. 不要把 `dialog` 暴露成 `window.dialog`；只暴露 `selectDirectory`。
5. 如果壳是多窗口，使用 `BrowserWindow.fromWebContents(event.sender)` 作为父窗口，保证对话框模态归属正确。
6. 异常直接 reject，渲染侧会走统一错误提示；不要静默返回假路径。

---

## 5. 联调验收清单

- [ ] 点击“打开本地文件夹”，弹出系统原生目录选择框（Windows / UOS 各一次）。
- [ ] 取消：控件不变，不产生目录、不写后端。
- [ ] 选择目录：控件触发器显示该目录最后一级名称。
- [ ] 再次打开选择器面板，列表中出现该目录选项。
- [ ] 发送首条消息后：`chat` 元数据的 `session_project_dirs[0].path` 等于所选绝对路径；Agent 工具在该目录内读写。
- [ ] 重启壳后，该会话仍显示原目录（来自会话历史，而非 `/list`）。
- [ ] 选择中文/空格路径、Windows 反斜杠路径、UOS 正斜杠路径均正常。
- [ ] 桥不存在（例如纯浏览器）时自动回落浏览器复制流程，不报错。

---

## 6. 常见问题

| 现象 | 排查 |
|---|---|
| `window.CMBPalBridge` 为 undefined | preload 路径错误 / `webPreferences.preload` 未配置 / 页面在 preload 生效前加载 |
| 点击无反应 | main 未注册 `ipcMain.handle`；或通道名与 preload 不一致 |
| 返回 `{ canceled: true }` 但用户已选择 | `filePaths` 为空 / `path.isAbsolute` 失败 / 对话框被其他窗口遮挡 |
| 路径变成 `file://` | 壳侧做了 URL 转换；应原样返回绝对路径 |
| UOS 弹不出对话框 | 检查是否运行在无桌面会话 / 缺少 GTK/portal；Electron 30.5.1 请使用 main 进程 `dialog`，不要用 `shell` 代替 |
| 对话框不是模态 | 没有把父窗口传给 `showOpenDialog`；用 `BrowserWindow.fromWebContents(event.sender)` |

---

## 7. 渲染侧现状（供壳侧对照）

- 桥优先级：`window.CMBPalBridge` → `window.qwenpawDesktop`（旧桥名兼容）→ Tauri `plugin-dialog` → 浏览器 `webkitdirectory` 复制兜底。
- 原生路径不会进入 `coding_projects/`，也不会调用 `/import-local`；它先进入 session pending，首条消息后写入 `request_context.session_project_dirs`。
- 选择器列表由「`/list` 托管目录 + 当前 pending + 历史会话目录」合并；外部路径通过 pending / 历史出现在列表中。
- 相关代码：`console/src/cpd/utils/localDirectoryPicker.ts`、`console/src/cpd/components/WorkingDirectoryPicker/`。
