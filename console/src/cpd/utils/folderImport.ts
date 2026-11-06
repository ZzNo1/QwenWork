import type { PreparedFolderImport } from "@/cpd/types/workingDirectory";

/** 与后端 import-local 的构建产物过滤语义保持一致。 */
const SKIPPED_SEGMENTS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  "__pycache__",
  ".cache",
  ".venv",
  "venv",
  ".mypy_cache",
  ".tox",
]);

function pathSegments(path: string): string[] {
  return path.split(/[\\/]/).filter(Boolean);
}

export function shouldSkipFolderPath(path: string): boolean {
  return pathSegments(path).some((segment) =>
    SKIPPED_SEGMENTS.has(segment.toLowerCase()),
  );
}

function topLevelFolderName(relativePath: string): string | null {
  return pathSegments(relativePath)[0] ?? null;
}

/** 去掉 webkitRelativePath 的顶层文件夹，避免解压后多套一层同名目录。 */
function pathWithinFolder(relativePath: string, folderName: string): string {
  const segments = pathSegments(relativePath);
  if (segments[0] === folderName) segments.shift();
  return segments.join("/");
}

/** 过滤空目录/构建产物；没有可导入文件时返回 null。 */
export function prepareFolderImport(
  files: File[],
): PreparedFolderImport | null {
  const usable = files.filter(
    (file) =>
      !!file.webkitRelativePath &&
      !shouldSkipFolderPath(file.webkitRelativePath),
  );
  const name = usable[0]
    ? topLevelFolderName(usable[0].webkitRelativePath)
    : null;
  if (!name) return null;

  const entries = usable
    .map((file) => ({
      path: pathWithinFolder(file.webkitRelativePath, name),
      file,
    }))
    .filter((entry) => entry.path.length > 0);
  if (entries.length === 0) return null;

  return { name, entries };
}

/** 将已过滤目录打包为 zip；内容直接落在 coding_projects/<name>/ 下。 */
export async function buildFolderZip(
  prepared: PreparedFolderImport,
): Promise<File> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const entry of prepared.entries) {
    zip.file(entry.path, entry.file);
  }
  const blob = await zip.generateAsync({ type: "blob" });
  return new File([blob], `${prepared.name}.zip`, {
    type: "application/zip",
  });
}
