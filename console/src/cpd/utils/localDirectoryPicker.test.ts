// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pickLocalDirectory } from "./localDirectoryPicker";

const mocks = vi.hoisted(() => ({
  isDesktopTauriRuntime: vi.fn(() => false),
  open: vi.fn(),
}));

vi.mock("@/utils/openExternalLink", () => ({
  isDesktopTauriRuntime: mocks.isDesktopTauriRuntime,
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: mocks.open,
}));

function makeFile(relativePath: string): File {
  const name = relativePath.split("/").pop() ?? "file";
  const file = new File(["x"], name);
  Object.defineProperty(file, "webkitRelativePath", {
    configurable: true,
    value: relativePath,
  });
  return file;
}

function browserInput(): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>(
    "input[webkitdirectory]",
  );
  if (!input) throw new Error("浏览器目录输入框未创建");
  return input;
}

describe("localDirectoryPicker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isDesktopTauriRuntime.mockReturnValue(false);
    delete window.CMBPalBridge;
    delete window.qwenpawDesktop;
  });

  afterEach(() => {
    delete window.CMBPalBridge;
    delete window.qwenpawDesktop;
    for (const input of document.querySelectorAll("input[webkitdirectory]")) {
      input.remove();
    }
  });

  it("Electron 桥存在时优先返回绝对路径", async () => {
    const selectDirectory = vi.fn().mockResolvedValue({
      canceled: false,
      path: "C:\\work\\demo",
    });
    window.CMBPalBridge = { selectDirectory };

    await expect(pickLocalDirectory()).resolves.toEqual({
      canceled: false,
      mode: "path",
      path: "C:\\work\\demo",
      name: "demo",
    });
    expect(selectDirectory).toHaveBeenCalledTimes(1);
    expect(
      document.querySelector("input[webkitdirectory]"),
    ).not.toBeInTheDocument();
  });

  it("Electron 桥在 UOS/Linux 下按 / 解析目录名", async () => {
    window.CMBPalBridge = {
      selectDirectory: vi.fn().mockResolvedValue({
        canceled: false,
        path: "/home/user/work/demo",
      }),
    };

    await expect(pickLocalDirectory()).resolves.toEqual({
      canceled: false,
      mode: "path",
      path: "/home/user/work/demo",
      name: "demo",
    });
  });

  it("旧桥名 qwenpawDesktop 仍然兼容", async () => {
    window.qwenpawDesktop = {
      selectDirectory: vi.fn().mockResolvedValue({
        canceled: false,
        path: "/legacy/demo",
      }),
    };

    await expect(pickLocalDirectory()).resolves.toEqual({
      canceled: false,
      mode: "path",
      path: "/legacy/demo",
      name: "demo",
    });
  });

  it("桥接取消时返回 canceled", async () => {
    window.CMBPalBridge = {
      selectDirectory: vi.fn().mockResolvedValue({ canceled: true }),
    };

    await expect(pickLocalDirectory()).resolves.toEqual({ canceled: true });
  });

  it("桥接返回空路径时按取消处理", async () => {
    window.CMBPalBridge = {
      selectDirectory: vi
        .fn()
        .mockResolvedValue({ canceled: false, path: "  " }),
    };

    await expect(pickLocalDirectory()).resolves.toEqual({ canceled: true });
  });

  it("Tauri 桌面端使用原生目录框并返回绝对路径", async () => {
    mocks.isDesktopTauriRuntime.mockReturnValue(true);
    mocks.open.mockResolvedValue("D:\\work\\demo");

    await expect(pickLocalDirectory()).resolves.toEqual({
      canceled: false,
      mode: "path",
      path: "D:\\work\\demo",
      name: "demo",
    });
    expect(mocks.open).toHaveBeenCalledWith({
      directory: true,
      multiple: false,
    });
    expect(
      document.querySelector("input[webkitdirectory]"),
    ).not.toBeInTheDocument();
  });

  it("桥不存在时走 webkitdirectory 并返回文件集合", async () => {
    const pending = pickLocalDirectory();
    const input = browserInput();
    const file = makeFile("demo/src/app.ts");
    Object.defineProperty(input, "files", {
      configurable: true,
      value: [file],
    });

    input.dispatchEvent(new Event("change"));

    await expect(pending).resolves.toEqual({
      canceled: false,
      mode: "files",
      name: "demo",
      files: [file],
    });
    expect(
      document.querySelector("input[webkitdirectory]"),
    ).not.toBeInTheDocument();
  });

  it("浏览器取消事件静默返回 canceled", async () => {
    const pending = pickLocalDirectory();
    browserInput().dispatchEvent(new Event("cancel"));

    await expect(pending).resolves.toEqual({ canceled: true });
  });
});
