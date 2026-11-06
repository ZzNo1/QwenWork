// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import NewDirectoryModal from "./NewDirectoryModal";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
}));

vi.mock("@/api/modules/projectDirectory", () => ({
  projectDirectoryApi: { create: mocks.create },
}));

const translations: Record<string, string> = {
  "common.cancel": "取消",
  "common.create": "创建",
  "cpd.workingDirectoryPicker.newDirectoryTitle": "新建工作目录",
  "cpd.workingDirectoryPicker.newDirectoryHint": "将在智能体工作目录下创建",
  "cpd.workingDirectoryPicker.directoryNamePlaceholder": "请输入工作目录名称",
  "cpd.workingDirectoryPicker.emptyDirectoryName": "工作目录名称不能为空",
  "cpd.workingDirectoryPicker.duplicateDirectoryName":
    "已存在同名工作目录，请更换名称或直接在列表中选择",
  "cpd.workingDirectoryPicker.createFailed": "工作目录创建失败",
};

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => translations[key] ?? key,
  }),
}));

describe("NewDirectoryModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("拒绝空名称", () => {
    render(
      <NewDirectoryModal
        existingNames={[]}
        onCancel={vi.fn()}
        onCreated={vi.fn()}
        open
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /创\s*建/ }));

    expect(screen.getByRole("alert")).toHaveTextContent("工作目录名称不能为空");
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("按大小写不敏感预检重名并中止请求", () => {
    render(
      <NewDirectoryModal
        existingNames={["QwenPaw"]}
        onCancel={vi.fn()}
        onCreated={vi.fn()}
        open
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("请输入工作目录名称"), {
      target: { value: "qwenpaw" },
    });
    fireEvent.click(screen.getByRole("button", { name: /创\s*建/ }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "已存在同名工作目录，请更换名称或直接在列表中选择",
    );
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("trim 名称后以 activate=false 创建并回传结果", async () => {
    const created = { path: "/team/demo", name: "demo" };
    mocks.create.mockResolvedValue(created);
    const onCreated = vi.fn();
    render(
      <NewDirectoryModal
        existingNames={[]}
        onCancel={vi.fn()}
        onCreated={onCreated}
        open
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("请输入工作目录名称"), {
      target: { value: "  demo  " },
    });
    fireEvent.click(screen.getByRole("button", { name: /创\s*建/ }));

    await waitFor(() => {
      expect(mocks.create).toHaveBeenCalledWith("demo", false);
      expect(onCreated).toHaveBeenCalledWith(created);
    });
  });

  it("创建失败时展示可感知错误", async () => {
    mocks.create.mockRejectedValue(new Error("name invalid"));
    render(
      <NewDirectoryModal
        existingNames={[]}
        onCancel={vi.fn()}
        onCreated={vi.fn()}
        open
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("请输入工作目录名称"), {
      target: { value: "demo" },
    });
    fireEvent.click(screen.getByRole("button", { name: /创\s*建/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("name invalid");
  });
});
