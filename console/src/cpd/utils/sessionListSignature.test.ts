/**
 * buildSessionListSignature 单测：引用稳定化的正确性判据。
 * - 内容相同（不同对象引用）→ 签名相同（稳定化命中）
 * - 任一 UI 消费字段变化 → 签名不同（正常放行重渲染）
 * - 顺序变化 → 签名不同（保守放行）
 */
import { describe, expect, it } from "vitest";
import type { ExtendedChatSession } from "@/layouts/useSidebarSessionListData";
import { buildSessionListSignature } from "./sessionListSignature";

const makeSession = (
  id: string,
  extra: Partial<ExtendedChatSession> = {},
): ExtendedChatSession =>
  ({
    id,
    name: `Session ${id}`,
    updatedAt: "2026-11-05T10:00:00Z",
    pinned: false,
    archived: false,
    ...extra,
  }) as ExtendedChatSession;

describe("buildSessionListSignature", () => {
  it("内容相同但对象引用不同 → 签名相同（轮询空转可被稳定化吸收）", () => {
    const a = [makeSession("s1"), makeSession("s2", { pinned: true })];
    // 模拟轮询：新数组 + 全新对象，内容一致
    const b = [makeSession("s1"), makeSession("s2", { pinned: true })];
    expect(buildSessionListSignature(b)).toBe(buildSessionListSignature(a));
  });

  it("空列表签名为空串（与初始哨兵一致）", () => {
    expect(buildSessionListSignature([])).toBe("");
  });

  it.each([
    ["name", { name: "Renamed" }],
    ["pinned", { pinned: true }],
    ["archived", { archived: true }],
    ["generating", { generating: true }],
    ["status", { status: "running" }],
    ["lastTurnOutcome", { lastTurnOutcome: "failed" }],
    ["channel", { channel: "wecom" }],
    ["updatedAt", { updatedAt: "2026-11-05T12:00:00Z" }],
    ["lastFinishedAt", { lastFinishedAt: "2026-11-05T11:00:00Z" }],
    ["projectDir", { projectDir: "/work/proj-a" }],
    ["projectDirSource", { projectDirSource: "session" }],
    ["projectDirLabel", { projectDirLabel: "Proj A" }],
    ["rootSessionId", { rootSessionId: "chat-root" }],
  ])("字段 %s 变化 → 签名不同", (_field, extra) => {
    const base = [makeSession("s1")];
    const changed = [makeSession("s1", extra as Partial<ExtendedChatSession>)];
    expect(buildSessionListSignature(changed)).not.toBe(
      buildSessionListSignature(base),
    );
  });

  it("realId 补齐（本地 id 迁移为后端 UUID）→ 签名不同", () => {
    const base = [makeSession("s1")];
    const changed = [makeSession("s1", { realId: "uuid-1" })];
    expect(buildSessionListSignature(changed)).not.toBe(
      buildSessionListSignature(base),
    );
  });

  it("顺序变化 → 签名不同（保守放行一次重渲染）", () => {
    const a = [makeSession("s1"), makeSession("s2")];
    const reordered = [makeSession("s2"), makeSession("s1")];
    expect(buildSessionListSignature(reordered)).not.toBe(
      buildSessionListSignature(a),
    );
  });

  it("新增会话 → 签名不同", () => {
    const a = [makeSession("s1")];
    const appended = [makeSession("s1"), makeSession("s2")];
    expect(buildSessionListSignature(appended)).not.toBe(
      buildSessionListSignature(a),
    );
  });
});
