// QwenPal 分享对话页 — 主视图（页头 + 状态分发 + 成果物面板）
import { ArrowRightIcon, SparklesIcon } from "@animateicons/react/lucide";
import type { ShareData } from "../types";
import { MessageList } from "./MessageList";
import { DeliverablesSidebar } from "./DeliverablesSidebar";
import styles from "../styles/share.module.css";
import "./ShareView.css";
import cpdLogo from "../assets/CPD.jpg";

/** ClawPartnerDesktop 推广 CTA 链接，后续替换为真实官网地址 */
const PROMO_CTA_URL = "#";

interface ShareViewProps {
  data: ShareData;
}

/** 把 ISO 时间戳格式化为「YYYY年MM月DD日」 */
function formatDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}年${m}月${day}日`;
}

export function ShareView({ data }: ShareViewProps) {
  const status = data.status ?? "active";

  if (status === "expired") {
    return <div className={styles.notice}>该分享已过期，无法访问。</div>;
  }

  if (status === "pending") {
    return <div className={styles.notice}>分享内容正在上传中，请稍后刷新。</div>;
  }

  if (status === "failed") {
    return <div className={styles.notice}>分享创建失败，请重新发起分享。</div>;
  }

  return (
    <div className="share-page">
      {/* ClawPartnerDesktop 推广横幅 */}
      <div className="promo-banner">
        <div className="promo-banner-inner">
          <div className="promo-banner-left">
            <img className="promo-banner-icon" src={cpdLogo} alt="" />
            <div className="promo-banner-texts">
              <span className="promo-banner-brand">ClawPartnerDesktop</span>
              <span className="promo-banner-slogan">深度融合内网生态，打造安全可控的本地专属业务数字伙伴</span>
            </div>
          </div>
          <a
            href={PROMO_CTA_URL}
            className="promo-banner-cta"
            target="_blank"
            rel="noopener noreferrer"
          >
            前往官网了解
            <span className="promo-banner-cta-arrow">
              <ArrowRightIcon size={14} />
            </span>
          </a>
        </div>
      </div>
      <div className="share-layout">
        <main className="share-card">
          <header className="share-header">
            <div className="share-header-top">
              <h1 className="share-title">{data.title || "会话分享"}</h1>
            </div>
            <div className="share-meta">
              {data.message_count > 0
                ? `${data.message_count} 条消息`
                : "仅文件分享"}
              {data.created_at ? ` · 分享于 ${formatDate(data.created_at)}` : ""}
              <span className="share-ai-badge">
                <span className="share-ai-badge-icon">
                  <SparklesIcon size={12} />
                </span>
                AI 生成
              </span>
            </div>
          </header>
          <div className="share-divider" />
          <MessageList
            messages={data.messages}
            fileIndex={data.file_index}
            token={data.share_token}
          />
        </main>
        <DeliverablesSidebar
          files={data.file_index}
          token={data.share_token}
        />
      </div>
    </div>
  );
}
