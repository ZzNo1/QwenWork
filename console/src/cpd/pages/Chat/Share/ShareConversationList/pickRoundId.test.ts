import { describe, expect, it } from "vitest";
import { buildRounds, isPersistedRound, pickRoundId } from "./index";

/**
 * 需求 4 修复回归测试：pickRoundId 必须解析出能与后端 Msg.id（32 hex）
 * 匹配的 round id。真实 Msg.id 的来源是后端会话历史序列化放在
 * metadata.original_id 的字段（外层 Message.id 是每次转换随机生成的
 * uuid4，不能用作 round id —— 否则后端按 Msg.id 过滤失败，拒绝创建）。
 */

const BACKEND_MSG_ID = "a36b987d19d34107841258f703e25694";

function sessionUserMsg(originalId: string, id = "random-uuid4-id") {
  return {
    id,
    role: "user",
    cards: [
      {
        code: "AgentScopeRuntimeRequestCard",
        data: {
          input: [
            {
              role: "user",
              type: "message",
              content: [{ type: "text", text: "hi" }],
              metadata: { original_id: originalId, original_name: "user" },
            },
          ],
        },
      },
    ],
  };
}

function sessionAssistantMsg(originalId: string, id = "response-card-id") {
  return {
    id,
    role: "assistant",
    cards: [
      {
        code: "AgentScopeRuntimeResponseCard",
        data: {
          output: [
            {
              role: "assistant",
              type: "message",
              content: [{ type: "text", text: "reply" }],
              metadata: { original_id: originalId, original_name: "agent" },
            },
          ],
        },
      },
    ],
  };
}

describe("pickRoundId", () => {
  it("prefers metadata.original_id from the session history user card", () => {
    const msg = sessionUserMsg(BACKEND_MSG_ID);
    expect(pickRoundId(msg as never, "0")).toBe(BACKEND_MSG_ID);
  });

  it("keeps _qwenpaw_msg_id as the highest-priority legacy source", () => {
    const msg = {
      ...sessionUserMsg(BACKEND_MSG_ID),
      cards: [
        {
          code: "AgentScopeRuntimeRequestCard",
          data: {
            _qwenpaw_msg_id: "legacy123hex",
            input: [{ metadata: { original_id: BACKEND_MSG_ID } }],
          },
        },
      ],
    };
    expect(pickRoundId(msg as never, "0")).toBe("legacy123hex");
  });

  it("resolves assistant response cards via output metadata", () => {
    const msg = sessionAssistantMsg("17104ec2ef7540d2bdde9bf68d2276ed");
    expect(pickRoundId(msg as never, "0")).toBe(
      "17104ec2ef7540d2bdde9bf68d2276ed",
    );
  });

  it("strips the SDK content-block index suffix on fallback", () => {
    const sdkMsg = { id: "9093bdf79ce04f23b7b0fb41e1116204_0", role: "user" };
    expect(pickRoundId(sdkMsg as never, "0")).toBe(
      "9093bdf79ce04f23b7b0fb41e1116204",
    );
  });
});

describe("buildRounds", () => {
  it("pairs user + assistant and derives ids from original_id", () => {
    const rounds = buildRounds([
      sessionUserMsg("u1hex32") as never,
      sessionAssistantMsg("a1hex32") as never,
      sessionUserMsg("u2hex32") as never,
    ]);
    expect(rounds.map((r) => r.id)).toEqual(["u1hex32", "u2hex32"]);
    expect(rounds[0].assistantMsg).toBeDefined();
    expect(rounds[1].assistantMsg).toBeUndefined();
  });
});

describe("isPersistedRound", () => {
  it("keeps history-backed rounds", () => {
    const round = {
      id: BACKEND_MSG_ID,
      userMsg: sessionUserMsg(BACKEND_MSG_ID) as never,
    };
    expect(isPersistedRound(round)).toBe(true);
  });

  it("drops a pending user card without backend metadata", () => {
    const pendingUser = {
      id: "generated-uuid",
      role: "user",
      cards: [
        {
          code: "AgentScopeRuntimeRequestCard",
          data: {
            input: [
              {
                role: "user",
                type: "message",
                content: [{ type: "text", text: "pending" }],
                metadata: null,
              },
            ],
          },
        },
      ],
    };
    const round = { id: "generated-uuid", userMsg: pendingUser as never };
    expect(isPersistedRound(round)).toBe(false);
  });

  it("filters pending rounds out of buildRounds output", () => {
    const pendingUser = {
      id: "generated-uuid",
      role: "user",
      cards: [
        {
          code: "AgentScopeRuntimeRequestCard",
          data: { input: [{ metadata: null }] },
        },
      ],
    };
    const rounds = buildRounds([
      sessionUserMsg("u1hex32") as never,
      pendingUser as never,
    ]);
    expect(rounds.filter(isPersistedRound).map((r) => r.id)).toEqual([
      "u1hex32",
    ]);
  });
});
