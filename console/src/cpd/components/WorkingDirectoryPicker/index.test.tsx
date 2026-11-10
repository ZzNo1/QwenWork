// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionProjectDirsSnapshot } from "@/features/project-directory/loadSessionProjectDirs";
import type { FilesWorkspaceScope } from "@/features/files-workspace/filesWorkspaceScope";
import WorkingDirectoryPicker from "./index";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  load: vi.fn(),
  notify: vi.fn(),
  setPending: vi.fn(),
  create: vi.fn(),
  importLocal: vi.fn(),
  uploadZip: vi.fn(),
  pickLocalDirectory: vi.fn(),
  prepareFolderImport: vi.fn(),
  buildFolderZip: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
  messageWarning: vi.fn(),
  messageLoading: vi.fn(() => vi.fn()),
  sessions: [] as Array<{
    id: string;
    realId?: string;
    projectDir?: string | null;
    projectDirSource?: string | null;
    projectDirLabel?: string | null;
  }>,
}));

vi.mock("@/api/modules/projectDirectory", () => ({
  projectDirectoryApi: {
    list: mocks.list,
    create: mocks.create,
    importLocal: mocks.importLocal,
    uploadZip: mocks.uploadZip,
  },
}));

vi.mock("@/cpd/utils/localDirectoryPicker", () => ({
  pickLocalDirectory: mocks.pickLocalDirectory,
}));

vi.mock("@/stores/sessionListStore", () => ({
  useSessionListStore: (
    selector?: (state: { sessions: typeof mocks.sessions }) => unknown,
  ) => {
    const state = { sessions: mocks.sessions };
    return selector ? selector(state) : state;
  },
}));

vi.mock("@/cpd/utils/folderImport", () => ({
  prepareFolderImport: mocks.prepareFolderImport,
  buildFolderZip: mocks.buildFolderZip,
}));

vi.mock("@/hooks/useAppMessage", () => ({
  useAppMessage: () => ({
    message: {
      success: mocks.messageSuccess,
      error: mocks.messageError,
      warning: mocks.messageWarning,
      loading: mocks.messageLoading,
    },
  }),
}));

vi.mock("@/features/project-directory/loadSessionProjectDirs", () => ({
  loadSessionProjectDirs: mocks.load,
}));

vi.mock("@/features/project-directory/pendingProjectDirectory", () => ({
  setPendingProjectDirectory: mocks.setPending,
}));

vi.mock("@/features/project-directory/projectDirectoryChangeEvent", () => ({
  notifyProjectDirectoryChanged: mocks.notify,
}));

const translations: Record<string, string> = {
  "cpd.workingDirectoryPicker.defaultWorkspace": "默认工作目录",
  "cpd.workingDirectoryPicker.searchPlaceholder": "搜索名称或路径",
  "cpd.workingDirectoryPicker.emptyDirectories": "暂无已配置工作目录",
  "cpd.workingDirectoryPicker.emptySearchResults": "未找到匹配的工作目录",
  "cpd.workingDirectoryPicker.listLoadFailed": "工作目录列表加载失败",
  "cpd.workingDirectoryPicker.currentLoadFailed": "当前工作目录加载失败",
  "cpd.workingDirectoryPicker.retry": "重试",
  "cpd.workingDirectoryPicker.newDirectory": "新建工作目录",
  "cpd.workingDirectoryPicker.openLocalDirectory": "打开本地文件夹",
  "cpd.workingDirectoryPicker.openLocalSuccess": "已切换到所选工作目录",
  "cpd.workingDirectoryPicker.clearDirectory": "默认工作目录",
  "cpd.workingDirectoryPicker.lockedHint":
    "当前会话已锁定工作目录，无法切换。如需使用其他工作目录，请新建会话。",
  "cpd.workingDirectoryPicker.importing": "正在复制文件夹，请稍候",
  "cpd.workingDirectoryPicker.importSuccess": "本地文件夹导入成功",
  "cpd.workingDirectoryPicker.importFailed": "本地文件夹导入失败",
  "cpd.workingDirectoryPicker.emptyFolder": "文件夹为空或未包含可导入文件",
  "cpd.workingDirectoryPicker.duplicateDirectoryName":
    "已存在同名工作目录，请更换名称或直接在列表中选择",
  "cpd.workingDirectoryPicker.newDirectoryTitle": "新建工作目录",
  "cpd.workingDirectoryPicker.newDirectoryHint": "将在智能体工作目录下创建",
  "cpd.workingDirectoryPicker.directoryNamePlaceholder": "请输入工作目录名称",
  "cpd.workingDirectoryPicker.emptyDirectoryName": "工作目录名称不能为空",
  "cpd.workingDirectoryPicker.createFailed": "工作目录创建失败",
  "cpd.workingDirectoryPicker.createSuccess": "工作目录创建成功",
  "common.cancel": "取消",
  "common.create": "创建",
};

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => translations[key] ?? key,
  }),
}));

type SessionScope = Extract<FilesWorkspaceScope, { kind: "session" }>;

function queryItem(path: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-path="${path}"]`);
}

function getItem(path: string): HTMLElement {
  const element = queryItem(path);
  if (!element) throw new Error(`缺少目录项：${path}`);
  return element;
}

async function findItem(path: string): Promise<HTMLElement> {
  await waitFor(() => expect(queryItem(path)).not.toBeNull());
  return getItem(path);
}

const scope: SessionScope = {
  kind: "session",
  agentId: "agent-a",
  sessionId: "new",
};

const qwenPaw = {
  path: "/team/a/QwenPaw",
  name: "QwenPaw",
  is_git: true,
  is_active: false,
};

const workBuddy = {
  path: "/team/b/WorkBuddy",
  name: "WorkBuddy",
  is_git: true,
  is_active: true,
};

function makeSnapshot(
  source: "session" | "agent" = "session",
): SessionProjectDirsSnapshot {
  const directory = source === "session" ? qwenPaw : workBuddy;
  return {
    dirs: [
      {
        path: directory.path,
        label: null,
        exists: true,
        nested_with: null,
        is_workspace: false,
      },
    ],
    source,
    agentProjectDir: source === "agent" ? directory.path : null,
  };
}

describe("WorkingDirectoryPicker M1", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sessions = [];
    mocks.load.mockResolvedValue(makeSnapshot());
    mocks.list.mockResolvedValue([qwenPaw, workBuddy]);
    mocks.pickLocalDirectory.mockResolvedValue({ canceled: true });
    mocks.prepareFolderImport.mockReturnValue(null);
    mocks.buildFolderZip.mockResolvedValue(
      new File(["zip"], "demo.zip", { type: "application/zip" }),
    );
    mocks.uploadZip.mockResolvedValue({
      path: "/team/demo",
      name: "demo",
    });
    mocks.importLocal.mockResolvedValue({
      path: "/team/demo",
      name: "demo",
    });
  });

  it("列表仅展示目录与名称，不产生勾选态或默认角标", async () => {
    render(<WorkingDirectoryPicker scope={scope} />);

    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));

    const primaryDirectory = await findItem(qwenPaw.path);
    const defaultDirectory = getItem(workBuddy.path);
    expect(primaryDirectory).not.toHaveAttribute("aria-pressed");
    expect(defaultDirectory).not.toHaveAttribute("aria-pressed");
    expect(primaryDirectory.querySelectorAll("svg")).toHaveLength(1);
    expect(within(defaultDirectory).queryByText("默认")).toBeNull();
  });

  it("未绑定时显示默认工作目录，agent 默认项不显示选中态", async () => {
    mocks.load.mockResolvedValue(makeSnapshot("agent"));
    render(<WorkingDirectoryPicker scope={scope} />);

    fireEvent.click(
      await screen.findByRole("button", { name: "默认工作目录" }),
    );

    expect(await findItem(qwenPaw.path)).not.toHaveAttribute("aria-pressed");
    expect(getItem(workBuddy.path)).not.toHaveAttribute("aria-pressed");
  });

  it("chat 目录接口尚未返回时用会话列表 projectDir 兜底显示", async () => {
    mocks.load.mockResolvedValue(makeSnapshot("agent"));
    mocks.sessions = [
      {
        id: "chat-docs",
        realId: "chat-docs",
        projectDir: "/team/docs",
        projectDirSource: "session",
      },
    ];
    const lockedScope: SessionScope = {
      ...scope,
      sessionId: "chat-docs",
      chatId: "chat-docs",
    };

    render(<WorkingDirectoryPicker scope={lockedScope} />);

    expect(
      await screen.findByRole("button", { name: "docs" }),
    ).toBeInTheDocument();
  });

  it("列表选择只写 pending，并发送 Files 与 pending 双广播", async () => {
    const pendingChanged = vi.fn();
    window.addEventListener(
      "qwenpaw:pending-project-dir-changed",
      pendingChanged,
    );
    render(<WorkingDirectoryPicker scope={scope} />);

    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));
    fireEvent.click(await findItem(workBuddy.path));

    expect(mocks.setPending).toHaveBeenCalledWith("agent-a", "new", [
      { path: workBuddy.path, label: null },
    ]);
    expect(mocks.notify).toHaveBeenCalledWith(scope);
    expect(pendingChanged).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(2));
    window.removeEventListener(
      "qwenpaw:pending-project-dir-changed",
      pendingChanged,
    );
  });

  it("默认工作目录会清除 pending 并双广播", async () => {
    const pendingChanged = vi.fn();
    window.addEventListener(
      "qwenpaw:pending-project-dir-changed",
      pendingChanged,
    );
    render(<WorkingDirectoryPicker scope={scope} />);

    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "默认工作目录" }),
    );

    expect(mocks.setPending).toHaveBeenCalledWith("agent-a", "new", null);
    expect(mocks.notify).toHaveBeenCalledWith(scope);
    expect(pendingChanged).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(2));
    window.removeEventListener(
      "qwenpaw:pending-project-dir-changed",
      pendingChanged,
    );
  });

  it("锁定态整体禁用，tooltip 展示完整路径与提示且没有写调用", async () => {
    const lockedScope: SessionScope = { ...scope, chatId: "chat-1" };
    mocks.load.mockResolvedValue(makeSnapshot());
    render(<WorkingDirectoryPicker scope={lockedScope} />);

    const trigger = await screen.findByRole("button", { name: "QwenPaw" });
    await waitFor(() => expect(trigger).toBeDisabled());
    fireEvent.click(trigger);
    expect(mocks.list).not.toHaveBeenCalled();

    const anchor = trigger.parentElement;
    if (!anchor) throw new Error("缺少锁定触发器 hover 容器");
    fireEvent.mouseOver(anchor);
    expect(await screen.findByText(qwenPaw.path)).toBeInTheDocument();
    expect(
      screen.getByText(
        "当前会话已锁定工作目录，无法切换。如需使用其他工作目录，请新建会话。",
      ),
    ).toBeInTheDocument();
    expect(mocks.setPending).not.toHaveBeenCalled();
  });

  it("compact 形态仅显示图标并保留可访问名称", async () => {
    render(<WorkingDirectoryPicker compact scope={scope} />);

    const trigger = await screen.findByRole("button", { name: "QwenPaw" });
    expect(trigger).toHaveAttribute("title", "QwenPaw");
    expect(trigger.textContent).toBe("");
  });

  it("搜索同时过滤名称和路径，底部操作区不受搜索影响", async () => {
    render(<WorkingDirectoryPicker scope={scope} />);
    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));
    const search = await screen.findByPlaceholderText("搜索名称或路径");

    fireEvent.change(search, { target: { value: "workbuddy" } });
    expect(queryItem(qwenPaw.path)).toBeNull();
    expect(getItem(workBuddy.path)).toBeInTheDocument();

    fireEvent.change(search, { target: { value: "/team/a" } });
    expect(getItem(qwenPaw.path)).toBeInTheDocument();
    expect(queryItem(workBuddy.path)).toBeNull();

    fireEvent.change(search, { target: { value: "missing" } });
    expect(screen.getByText("未找到匹配的工作目录")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "新建工作目录" })).toBeEnabled();
    expect(
      screen.getByRole("button", {
        name: /打开本地文件夹/,
      }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: "默认工作目录" })).toBeEnabled();
  });

  it("响应侧栏 pending 广播并重读当前目录", async () => {
    render(<WorkingDirectoryPicker scope={scope} />);
    await waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(1));

    act(() => {
      window.dispatchEvent(new Event("qwenpaw:pending-project-dir-changed"));
    });

    await waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(2));
  });

  it("新建入口打开名称弹窗", async () => {
    render(<WorkingDirectoryPicker scope={scope} />);
    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));
    const newButton = await screen.findByRole("button", {
      name: "新建工作目录",
    });
    await waitFor(() => expect(newButton).toBeEnabled());
    fireEvent.click(newButton);

    expect(
      await screen.findByPlaceholderText("请输入工作目录名称"),
    ).toBeInTheDocument();
  });

  it("新建成功后绑定 pending 并提示成功", async () => {
    mocks.create.mockResolvedValue({ path: "/team/fresh", name: "fresh" });

    render(<WorkingDirectoryPicker scope={scope} />);
    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));
    const newButton = await screen.findByRole("button", {
      name: "新建工作目录",
    });
    await waitFor(() => expect(newButton).toBeEnabled());
    fireEvent.click(newButton);
    fireEvent.change(await screen.findByPlaceholderText("请输入工作目录名称"), {
      target: { value: "fresh" },
    });
    fireEvent.click(screen.getByRole("button", { name: /创\s*建/ }));

    await waitFor(() => {
      expect(mocks.create).toHaveBeenCalledWith("fresh", false);
      expect(mocks.setPending).toHaveBeenCalledWith("agent-a", "new", [
        { path: "/team/fresh", label: null },
      ]);
    });
    expect(mocks.messageSuccess).toHaveBeenCalledWith("工作目录创建成功");
  });

  it("浏览器文件夹过滤后上传 zip，并以 activate=false 绑定", async () => {
    const file = new File(["x"], "app.ts");
    const prepared = {
      name: "demo",
      entries: [{ path: "src/app.ts", file }],
    };
    mocks.pickLocalDirectory.mockResolvedValue({
      canceled: false,
      mode: "files",
      name: "demo",
      files: [file],
    });
    mocks.prepareFolderImport.mockReturnValue(prepared);

    render(<WorkingDirectoryPicker scope={scope} />);
    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));
    const openButton = await screen.findByRole("button", {
      name: /打开本地文件夹/,
    });
    await waitFor(() => expect(openButton).toBeEnabled());
    fireEvent.click(openButton);

    await waitFor(() => {
      expect(mocks.uploadZip).toHaveBeenCalledWith(
        expect.any(File),
        "demo",
        false,
      );
    });
    expect(mocks.buildFolderZip).toHaveBeenCalledWith(prepared);
    expect(mocks.setPending).toHaveBeenCalledWith("agent-a", "new", [
      { path: "/team/demo", label: null },
    ]);
    expect(mocks.messageSuccess).toHaveBeenCalledWith("本地文件夹导入成功");
  });

  it("等待原生目录框期间保持“打开本地文件夹”话术", async () => {
    let resolvePick!: (value: { canceled: true }) => void;
    mocks.pickLocalDirectory.mockReturnValue(
      new Promise((resolve) => {
        resolvePick = resolve;
      }),
    );

    render(<WorkingDirectoryPicker scope={scope} />);
    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));
    const openButton = await screen.findByRole("button", {
      name: /打开本地文件夹/,
    });
    await waitFor(() => expect(openButton).toBeEnabled());
    fireEvent.click(openButton);

    await waitFor(() => expect(openButton).toBeDisabled());
    expect(openButton).toHaveTextContent("打开本地文件夹");
    expect(
      screen.queryByText("正在复制文件夹，请稍候"),
    ).not.toBeInTheDocument();

    resolvePick({ canceled: true });
    await waitFor(() => expect(openButton).toBeEnabled());
  });

  it("原生路径直接绑定原目录，不复制也不显示复制提示", async () => {
    mocks.pickLocalDirectory.mockResolvedValue({
      canceled: false,
      mode: "path",
      path: "/home/demo",
      name: "demo",
    });

    render(<WorkingDirectoryPicker scope={scope} />);
    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));
    const openButton = await screen.findByRole("button", {
      name: /打开本地文件夹/,
    });
    await waitFor(() => expect(openButton).toBeEnabled());
    expect(
      screen.queryByText("浏览器模式会将目录复制到智能体工作空间"),
    ).not.toBeInTheDocument();
    fireEvent.click(openButton);

    await waitFor(() => {
      expect(mocks.setPending).toHaveBeenCalledWith("agent-a", "new", [
        { path: "/home/demo", label: null },
      ]);
    });
    expect(mocks.importLocal).not.toHaveBeenCalled();
    expect(mocks.uploadZip).not.toHaveBeenCalled();
    expect(mocks.messageSuccess).toHaveBeenCalledWith("已切换到所选工作目录");
  });

  it("兼容侧栏历史目录，即使 /list 为空也能展示", async () => {
    mocks.list.mockResolvedValue([]);
    mocks.load.mockResolvedValue(makeSnapshot());
    mocks.sessions = [
      {
        id: "legacy-1",
        projectDir: "/legacy/WorkBuddy",
        projectDirSource: "session",
        projectDirLabel: "WorkBuddy",
      },
    ];

    render(<WorkingDirectoryPicker scope={scope} />);
    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));

    expect(await findItem(qwenPaw.path)).toBeInTheDocument();
    expect(await findItem("/legacy/WorkBuddy")).toBeInTheDocument();
  });

  it("顺序以 /list 为准，选中历史目录后不会重排", async () => {
    mocks.sessions = [
      {
        id: "legacy-2",
        projectDir: "/legacy/Zeta",
        projectDirSource: "session",
        projectDirLabel: "Zeta",
      },
      {
        id: "legacy-1",
        projectDir: "/legacy/Alpha",
        projectDirSource: "session",
        projectDirLabel: "Alpha",
      },
    ];

    render(<WorkingDirectoryPicker scope={scope} />);
    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));
    await findItem("/legacy/Alpha");

    const readOrder = () =>
      Array.from(document.querySelectorAll<HTMLElement>("[data-path]")).map(
        (element) => element.dataset.path,
      );

    const before = readOrder();
    expect(before).toEqual([
      qwenPaw.path,
      workBuddy.path,
      "/legacy/Alpha",
      "/legacy/Zeta",
    ]);

    fireEvent.click(getItem("/legacy/Alpha"));
    await waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(2));
    fireEvent.click(await screen.findByRole("button", { name: "Alpha" }));
    await findItem("/legacy/Alpha");

    expect(readOrder()).toEqual(before);
  });

  it("空文件夹或全过滤时拦截并提示", async () => {
    mocks.pickLocalDirectory.mockResolvedValue({
      canceled: false,
      mode: "files",
      name: "empty",
      files: [],
    });
    mocks.prepareFolderImport.mockReturnValue(null);

    render(<WorkingDirectoryPicker scope={scope} />);
    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));
    const openButton = await screen.findByRole("button", {
      name: /打开本地文件夹/,
    });
    await waitFor(() => expect(openButton).toBeEnabled());
    fireEvent.click(openButton);

    await waitFor(() => {
      expect(mocks.messageWarning).toHaveBeenCalledWith(
        "文件夹为空或未包含可导入文件",
      );
    });
    expect(mocks.uploadZip).not.toHaveBeenCalled();
    expect(mocks.buildFolderZip).not.toHaveBeenCalled();
  });

  it("浏览器复制导入重名在发起请求前被拦截", async () => {
    const file = new File(["x"], "app.ts");
    mocks.pickLocalDirectory.mockResolvedValue({
      canceled: false,
      mode: "files",
      name: "qwenpaw",
      files: [file],
    });
    mocks.prepareFolderImport.mockReturnValue({
      name: "qwenpaw",
      entries: [{ path: "src/app.ts", file }],
    });

    render(<WorkingDirectoryPicker scope={scope} />);
    fireEvent.click(await screen.findByRole("button", { name: "QwenPaw" }));
    const openButton = await screen.findByRole("button", {
      name: /打开本地文件夹/,
    });
    await waitFor(() => expect(openButton).toBeEnabled());
    fireEvent.click(openButton);

    await waitFor(() => {
      expect(mocks.messageWarning).toHaveBeenCalledWith(
        "已存在同名工作目录，请更换名称或直接在列表中选择",
      );
    });
    expect(mocks.uploadZip).not.toHaveBeenCalled();
  });
});
