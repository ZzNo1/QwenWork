// Phase 3.2b — message list (round pairing + rendering)
import type { FileIndexItem, ShareMessage } from "../types";
import { buildRounds } from "../utils/rounds";
import { MessageBubble } from "./MessageBubble";
import styles from "../styles/share.module.css";

interface MessageListProps {
  messages: ShareMessage[];
  fileIndex: FileIndexItem[];
  token: string;
}

export function MessageList({ messages, fileIndex, token }: MessageListProps) {
  const rounds = buildRounds(messages);

  if (rounds.length === 0) {
    return (
      <div className={styles.list}>
        <div className={styles.filesOnlyNotice}>
          该分享仅包含文件成果物，可在右侧「会话成果物」面板查看与下载。
        </div>
      </div>
    );
  }

  return (
    <div className={styles.list}>
      {rounds.map((round) => (
        <div key={round.id} className={styles.roundBlock}>
          <div className={styles.roundInner}>
            {round.userMsg ? (
              <MessageBubble
                message={round.userMsg}
                fileIndex={fileIndex}
                token={token}
              />
            ) : null}
            {round.assistantMsg ? (
              <MessageBubble
                message={round.assistantMsg}
                fileIndex={fileIndex}
                token={token}
              />
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
