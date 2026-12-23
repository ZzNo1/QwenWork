// Phase 3.2b — round pairing (user + assistant)
// Mirrors buildRounds in ShareConversationList/index.tsx, adapted to the
// flat ShareMessage shape ({id, role, content: [...]}).

import type { ShareMessage } from "../types";

export interface Round {
  id: string;
  userMsg?: ShareMessage;
  assistantMsg?: ShareMessage;
}

export function buildRounds(messages: ShareMessage[]): Round[] {
  const result: Round[] = [];
  for (const msg of messages) {
    if (msg.role === "user") {
      result.push({ id: msg.id, userMsg: msg });
    } else if (msg.role === "assistant") {
      const last = result[result.length - 1];
      if (last && !last.assistantMsg) {
        last.assistantMsg = msg;
      } else {
        result.push({ id: msg.id, assistantMsg: msg });
      }
    } else {
      // system / other roles: render as a standalone round
      result.push({ id: msg.id, userMsg: msg });
    }
  }
  return result;
}

/** Extract plain text from a message's content blocks (for fallback). */
export function extractTextFromContent(message: ShareMessage): string {
  return message.content
    .map((block) => {
      if (block.type === "text") return block.text;
      if (block.type === "data") {
        // file placeholder → keep a readable marker
        return `[文件: ${block.source.url.split("/").pop() ?? ""}]`;
      }
      return "";
    })
    .filter(Boolean)
    .join("\n");
}
