import React, { useEffect, useState } from "react";
import {
  CopyOutlined,
  GlobalOutlined,
  ShareAltOutlined,
  CloseOutlined,
} from "@ant-design/icons";
import { message, Segmented } from "antd";
import { useTranslation } from "react-i18next";
import { useShareModeStore } from "@/cpd/stores/shareModeStore";
import { useAgentStore } from "@/stores/agentStore";
import {
  shareApi,
  DEFAULT_SHARE_LIMITS,
  type CreateShareResponse,
} from "@/cpd/api/share";
import { parseErrorDetail } from "@/utils/error";
import { formatSize } from "@/cpd/utils/formatSize";
import { copyText } from "@/pages/Chat/utils";
import styles from "./index.module.less";

interface ShareChannelBarProps {
  /** The chat_id of the currently active chat (resolved by parent). */
  chatId: string | null;
}

const ShareChannelBar: React.FC<ShareChannelBarProps> = ({ chatId }) => {
  // 从 shareModeStore 读 rounds（在 enter 时已由父组件一次性算好），避免依赖
  // SDK chatRef（WebUI unmount 后会被 React 清空，导致 allRoundIds 为空，
  // 进而 selectAll([]) 把已选 round 清掉）。
  const { t } = useTranslation();
  const {
    rounds,
    selectedRoundIds,
    excludedFileKeys,
    includedArtifactPaths,
    limits,
    selectedFileBytes,
    selectedOversizedCount,
    selectAll,
    clearAll,
    exit,
    setLimits,
  } = useShareModeStore();
  const { selectedAgent } = useAgentStore();
  const allRoundIds = rounds.map((r) => r.id);
  const limitInfo = limits ?? DEFAULT_SHARE_LIMITS;
  const overLimit =
    selectedOversizedCount > 0 ||
    selectedFileBytes > limitInfo.max_total_file_bytes;

  // Fetch server-side limits once per share-mode entry; the defaults above
  // keep the UI usable if the request fails.
  useEffect(() => {
    let cancelled = false;
    shareApi
      .getLimits(selectedAgent)
      .then((data) => {
        if (!cancelled) setLimits(data);
      })
      .catch((err) => {
        console.error("[share] getLimits failed", err);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAgent, setLimits]);

  // 分享链接有效期（秒）。默认 30 天，与云端默认 TTL 一致。
  const [expirySeconds, setExpirySeconds] = useState<number>(2592000);

  const allSelected =
    selectedRoundIds.length > 0 &&
    selectedRoundIds.length === allRoundIds.length;

  // 隐式判定：勾了产物但没选轮次 = 仅分享成果物（message_ids=[]）。
  const hasRounds = selectedRoundIds.length > 0;
  const hasArtifacts = includedArtifactPaths.length > 0;
  const canShare = (hasRounds || hasArtifacts) && !overLimit;

  const scopeHint = overLimit
    ? t("cpd.share.scopeOverLimit", "分享内容超出大小限制")
    : !hasRounds && !hasArtifacts
    ? t("cpd.share.scopeNone", "未选择分享内容")
    : hasRounds && hasArtifacts
    ? t("cpd.share.scopeRoundsFiles", "分享 {{n}} 轮对话 + {{m}} 个成果物", {
        n: selectedRoundIds.length,
        m: includedArtifactPaths.length,
      })
    : hasRounds
    ? t("cpd.share.scopeRounds", "分享 {{n}} 轮对话", {
        n: selectedRoundIds.length,
      })
    : t("cpd.share.scopeFilesOnly", "仅分享 {{m}} 个成果物", {
        m: includedArtifactPaths.length,
      });

  const handleSelectAll = () => {
    if (allSelected) {
      clearAll();
    } else {
      selectAll(allRoundIds);
    }
  };

  const createShare = async (): Promise<CreateShareResponse | null> => {
    if (!chatId || !canShare) return null;
    try {
      const resp = await shareApi.createShare(selectedAgent, {
        chat_id: chatId,
        message_ids: selectedRoundIds,
        exclude_file_keys:
          excludedFileKeys.length > 0 ? excludedFileKeys : undefined,
        expires_in_seconds: expirySeconds,
        include_file_paths:
          includedArtifactPaths.length > 0 ? includedArtifactPaths : undefined,
      });
      // 后端非致命告警（如勾选的成果物被白名单剔除）：分享已创建，但
      // 用户必须知道勾选的内容没有全部上传，否则就是"看似成功的丢失"。
      if (resp.warnings?.length) {
        message.warning(resp.warnings.join("；"));
      }
      if (resp.compacted) {
        message.warning(
          // [WorkBuddy|2026-10-24] 原因：R1 i18n 命名空间残留修复 概述：share.compactedNotice → cpd.share.compactedNotice（key 实际位于 cpd 命名空间，旧路径英文环境会回落到硬编码中文默认值）
          t(
            "cpd.share.compactedNotice",
            "该会话的上下文已压缩，这里只显示最近可见的对话；更早的内容不会出现在本次分享中。",
          ),
        );
      }
      if (resp.trace_id) {
        console.info("[share] created", { traceId: resp.trace_id });
      }
      return resp;
    } catch (err) {
      console.error("[share] createShare failed", err);
      const detail = parseErrorDetail(err) as {
        message?: string;
        code?: string;
        trace_id?: string;
        violations?: Array<{ message?: string; name?: string }>;
      } | null;
      const baseMessage =
        detail?.message || t("cpd.share.createFailed", "分享创建失败");
      const violations = Array.isArray(detail?.violations)
        ? detail.violations
            .map((v) => v.message || v.name)
            .filter((v): v is string => Boolean(v))
        : [];
      const suffix = violations.length ? `：${violations.join("；")}` : "";
      const traceSuffix = detail?.trace_id
        ? `（排查编号 ${detail.trace_id}）`
        : "";
      message.error(`${baseMessage}${suffix}${traceSuffix}`);
      return null;
    }
  };

  // 仅文件分享时，复制/招乎渠道直接给压缩包下载链接：分享页此时没有会话
  // 内容，直接下载比打开空页面更符合预期；浏览器打开仍进分享页逐文件预览。
  const archiveUrlOf = (resp: CreateShareResponse): string => {
    try {
      const u = new URL(resp.share_url);
      return (
        `${u.origin}/api/v1/share/public/shares/` +
        `${resp.share_token}/files/archive`
      );
    } catch {
      return resp.share_url;
    }
  };
  const linkFor = (resp: CreateShareResponse): string =>
    hasRounds ? resp.share_url : archiveUrlOf(resp);

  const ensureShareable = (): boolean => {
    if (overLimit) {
      message.warning(
        // [WorkBuddy|2026-10-24] 原因：R1 i18n 命名空间残留修复 概述：share.sizeExceeded → cpd.share.sizeExceeded
        t(
          "cpd.share.sizeExceeded",
          "分享内容超出大小限制（单文件不超过 {{single}}，总大小不超过 {{total}}）",
          {
            single: formatSize(limitInfo.max_single_file_bytes),
            total: formatSize(limitInfo.max_total_file_bytes),
          },
        ),
      );
      return false;
    }
    if (!hasRounds && !hasArtifacts) {
      message.warning(
        t("cpd.share.selectAtLeastOne", "请至少选择一轮对话或勾选一个成果物"),
      );
      return false;
    }
    return true;
  };

  const handleShareToZhaohu = async () => {
    if (!ensureShareable()) return;
    const resp = await createShare();
    if (resp) {
      const url = linkFor(resp);
      try {
        await copyText(url);
        message.success(
          hasRounds
            ? t(
                "cpd.share.linkCopiedZhaohu",
                "分享链接已复制，可粘贴到招乎会话",
              )
            : t(
                // [WorkBuddy|2026-10-24] 原因：R1 i18n 命名空间残留修复 概述：share.downloadLinkCopiedZhaohu → cpd.share.downloadLinkCopiedZhaohu
                "cpd.share.downloadLinkCopiedZhaohu",
                "压缩包下载链接已复制，可粘贴到招乎会话",
              ),
        );
      } catch {
        // Fallback: open in browser
        window.open(url, "_blank");
      }
    }
  };

  const handleCopyLink = async () => {
    if (!ensureShareable()) return;
    const resp = await createShare();
    if (resp) {
      try {
        await copyText(linkFor(resp));
        message.success(t("common.copied", "已复制"));
      } catch {
        message.error(t("common.copyFailed", "复制失败"));
      }
    }
  };

  const handleOpenInBrowser = async () => {
    if (!ensureShareable()) return;
    const resp = await createShare();
    if (resp) {
      window.open(resp.share_url, "_blank");
    }
  };

  return (
    <div className={styles.shareChannelBar}>
      <div className={styles.barBody}>
        {/* 单行：全选（左） + 分享渠道（中） + 有效期（右）。
            文件勾选已移到会话内容末尾的 ShareFileSection。 */}
        <div className={styles.actionRow}>
          <div className={styles.scopeCol}>
            <label className={styles.selectAll} onClick={handleSelectAll}>
              <span
                className={`${styles.checkbox} ${
                  allSelected ? styles.checked : ""
                }`}
              />
              {t("cpd.share.selectAll", "全选")}
            </label>
            <span className={styles.scopeHint}>{scopeHint}</span>
            {selectedFileBytes > 0 && (
              <span
                className={`${styles.sizeHint} ${
                  overLimit ? styles.sizeHintDanger : ""
                }`}
              >
                {t("cpd.share.fileSize", "文件 {{size}} / {{limit}}", {
                  size: formatSize(selectedFileBytes),
                  limit: formatSize(limitInfo.max_total_file_bytes),
                })}
              </span>
            )}
          </div>

          <div className={styles.channelButtons}>
            <div className={styles.channelWithLabel}>
              <button
                className={styles.channelBtn}
                onClick={handleShareToZhaohu}
                title={t("cpd.share.toZhaohu", "分享到招乎")}
                disabled={overLimit}
              >
                <ShareAltOutlined />
              </button>
              <span className={styles.channelLabel}>
                {t("cpd.share.toZhaohu", "分享到招乎")}
              </span>
            </div>

            <div className={styles.channelWithLabel}>
              <button
                className={styles.channelBtn}
                onClick={handleCopyLink}
                title={t("cpd.share.copyLink", "复制链接")}
                disabled={overLimit}
              >
                <CopyOutlined />
              </button>
              <span className={styles.channelLabel}>
                {t("cpd.share.copyLink", "复制链接")}
              </span>
            </div>

            <div className={styles.channelWithLabel}>
              <button
                className={styles.channelBtn}
                onClick={handleOpenInBrowser}
                title={t("cpd.share.openInBrowser", "浏览器打开")}
                disabled={overLimit}
              >
                <GlobalOutlined />
              </button>
              <span className={styles.channelLabel}>
                {t("cpd.share.openInBrowser", "浏览器打开")}
              </span>
            </div>
          </div>

          <div className={styles.expiryPicker}>
            <span className={styles.expiryLabel}>
              {t("cpd.share.expiry", "有效期")}
            </span>
            <Segmented
              value={expirySeconds}
              onChange={(val) => setExpirySeconds(val as number)}
              options={[
                { label: t("cpd.share.expiry7d", "7天"), value: 604800 },
                { label: t("cpd.share.expiry15d", "15天"), value: 1296000 },
                { label: t("cpd.share.expiry30d", "30天"), value: 2592000 },
              ]}
            />
          </div>
        </div>
      </div>

      <button
        className={styles.closeBtn}
        onClick={exit}
        title={t("common.cancel", "取消")}
      >
        <CloseOutlined />
      </button>
    </div>
  );
};

export default ShareChannelBar;
