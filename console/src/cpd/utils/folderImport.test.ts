import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  buildFolderZip,
  prepareFolderImport,
  shouldSkipFolderPath,
} from "./folderImport";

function makeFile(relativePath: string, content = "x"): File {
  const name = relativePath.split("/").pop() ?? "file";
  const file = new File([content], name);
  Object.defineProperty(file, "webkitRelativePath", {
    configurable: true,
    value: relativePath,
  });
  return file;
}

describe("folderImport", () => {
  it("过滤构建产物并去掉顶层文件夹前缀", () => {
    const prepared = prepareFolderImport([
      makeFile("demo/src/app.py"),
      makeFile("demo/node_modules/dep.js"),
      makeFile("demo/README.md"),
    ]);

    expect(prepared?.name).toBe("demo");
    expect(prepared?.entries.map((entry) => entry.path)).toEqual([
      "src/app.py",
      "README.md",
    ]);
  });

  it("空文件夹或全被过滤时返回 null", () => {
    expect(prepareFolderImport([])).toBeNull();
    expect(
      prepareFolderImport([makeFile("demo/node_modules/dep.js")]),
    ).toBeNull();
  });

  it("构建产物判断覆盖任意层级且大小写不敏感", () => {
    expect(shouldSkipFolderPath("demo/Node_Modules/x.js")).toBe(true);
    expect(shouldSkipFolderPath("demo/src/app.ts")).toBe(false);
  });

  it("zip 内容直接位于目标目录下，不再嵌套顶层文件夹", async () => {
    const prepared = prepareFolderImport([
      makeFile("demo/src/app.py", "print(1)"),
      makeFile("demo/README.md", "hi"),
    ]);
    if (!prepared) throw new Error("测试数据应可导入");

    const zipFile = await buildFolderZip(prepared);
    const zip = await JSZip.loadAsync(await zipFile.arrayBuffer());

    expect(zipFile.name).toBe("demo.zip");
    expect(Object.keys(zip.files).sort()).toEqual(
      ["README.md", "src/", "src/app.py"].sort(),
    );
    await expect(zip.file("src/app.py")?.async("string")).resolves.toBe(
      "print(1)",
    );
  });
});
