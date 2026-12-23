// Phase 3.2b — message bubble (user / assistant)
import type { FileIndexItem, ShareMessage } from "../types";
import { MessageContent } from "./MessageContent";
import styles from "../styles/share.module.css";
import cpdLogo from "../assets/CPD.jpg";

interface MessageBubbleProps {
  message: ShareMessage;
  fileIndex: FileIndexItem[];
  token: string;
}

export function MessageBubble({
  message,
  fileIndex,
  token,
}: MessageBubbleProps) {
  const isUser = message.role === "user";

  // 用户消息：保留浅紫气泡样式（右对齐）
  if (isUser) {
    return (
      <div className={`${styles.bubble} ${styles.bubbleUser}`}>
        <div className={styles.bubbleContent}>
          <MessageContent message={message} fileIndex={fileIndex} token={token} />
        </div>
      </div>
    );
  }

  // AI 回复：不用气泡卡包裹——首行展示头像 + 应用名称，内容平铺在下方
  return (
    <div className={`${styles.bubble} ${styles.bubbleAssistant}`}>
      <div className={styles.assistantHeader}>
        <div className={styles.avatar}>
          <img className={styles.avatarImg} src={cpdLogo} alt="AI" />
        </div>
        <span className={styles.assistantName}>ClawPartnerDesktop</span>
      </div>
      <div className={styles.bubbleContent}>
        <MessageContent message={message} fileIndex={fileIndex} token={token} />
      </div>
    </div>
  );
}
