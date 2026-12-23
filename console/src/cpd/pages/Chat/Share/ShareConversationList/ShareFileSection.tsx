import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FileText } from "lucide-react";
import {
  shareApi,
  DEFAULT_SHARE_LIMITS,
  type ArtifactItem,
  type FileItem,
  type FileTrackerProduct,
} from "@/cpd/api/share";
import { useAgentStore } from "@/stores/agentStore";
import { useShareModeStore } from "@/cpd/stores/shareModeStore";
import { formatSize } from "@/cpd/utils/formatSize";
import styles from "./ShareFileSection.module.less";

interface ShareFileSectionProps {
  /** 后端真实 chat_id（父组件已完成 session → chat 映射）。 */
  chatId: string | null;
}

const pathKey = (path: string): string =>
  path.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

/** Compare Windows/POSIX paths that may differ only by slash or case. */
const samePath = (a: string, b: string): boolean => pathKey(a) === pathKey(b);

const fileNameOf = (path: string): string =>
  path.replace(/\\/g, "/").split("/").pop() || path;

/**
 * 会话内容末尾的文件区块（仅分享模式）。
 *
 * 位置与聊天模式的产物卡片一致——挂在最后一轮对话之后，只是每个文件多了
 * 一个复选框：
 *   - 会话产物（file-tracker products）：会话级，默认**不**勾选（opt-in），
 *     勾选后经 include_file_paths 上传云端；
 *   - 消息内文件（所选轮次里的附件）：默认勾选，取消勾选写入 exclude_file_keys。
 */
const ShareFileSection: React.FC<ShareFileSectionProps> = ({ chatId }) => {
  const { t } = useTranslation();
  const { selectedAgent } = useAgentStore();
  const {
    selectedRoundIds,
    excludedFileKeys,
    includedArtifactPaths,
    toggleFileKey,
    toggleArtifactPath,
    limits,
    setFileSelectionStats,
    setCompacted,
  } = useShareModeStore();

  const limitInfo = limits ?? DEFAULT_SHARE_LIMITS;
  const singleLimit = limitInfo.max_single_file_bytes;

  const [products, setProducts] = useState<FileTrackerProduct[]>([]);
  const [artifactItems, setArtifactItems] = useState<ArtifactItem[]>([]);
  const [fileItems, setFileItems] = useState<FileItem[]>([]);

  // 会话产物：会话级，与轮次选择无关。
  useEffect(() => {
    let cancelled = false;
    const loadProducts = async () => {
      if (!chatId) {
        setProducts([]);
        return;
      }
      try {
        const data = await shareApi.getFileSummary(chatId);
        if (!cancelled) setProducts(data.products ?? []);
      } catch (err) {
        console.error("getFileSummary failed", err);
        if (!cancelled) setProducts([]);
      }
    };
    void loadProducts();
    return () => {
      cancelled = true;
    };
  }, [chatId]);

  // 会话产物兜底：file-tracker 可能为空，但消息里的 write_file/edit_file
  // 调用已经生成了文件。后端从工具调用结果中提取绝对路径，和聊天页
  // ResponseArtifactList 使用同一事实来源。
  useEffect(() => {
    let cancelled = false;
    const loadArtifacts = async () => {
      if (!chatId) {
        setArtifactItems([]);
        setCompacted(false);
        return;
      }
      try {
        const resp = await shareApi.previewFiles(selectedAgent, {
          chat_id: chatId,
        });
        if (!cancelled) {
          setArtifactItems(resp.artifact_items ?? []);
          setCompacted(Boolean(resp.compacted));
        }
      } catch (err) {
        console.error("previewFiles (artifacts) failed", err);
        if (!cancelled) {
          setArtifactItems([]);
          setCompacted(false);
        }
      }
    };
    void loadArtifacts();
    return () => {
      cancelled = true;
    };
  }, [chatId, selectedAgent, setCompacted]);

  // 消息内文件：跟随所选轮次变化。
  useEffect(() => {
    let cancelled = false;
    const loadFiles = async () => {
      if (!chatId || selectedRoundIds.length === 0) {
        setFileItems([]);
        return;
      }
      try {
        const resp = await shareApi.previewFiles(selectedAgent, {
          chat_id: chatId,
          message_ids: selectedRoundIds,
        });
        if (!cancelled) setFileItems(resp.file_items);
      } catch (err) {
        console.error("previewFiles failed", err);
        if (!cancelled) setFileItems([]);
      }
    };
    void loadFiles();
    return () => {
      cancelled = true;
    };
  }, [chatId, selectedRoundIds, selectedAgent]);

  const displayArtifacts = useMemo(() => {
    const merged = new Map<
      string,
      { path: string; name: string; size: number }
    >();
    products.forEach((p) => {
      merged.set(pathKey(p.file_path), {
        path: p.file_path,
        name: fileNameOf(p.file_path),
        size: p.size ?? 0,
      });
    });
    artifactItems.forEach((a) => {
      const key = pathKey(a.path);
      const existing = merged.get(key);
      if (!existing) {
        merged.set(key, {
          path: a.path,
          name: a.filename || fileNameOf(a.path),
          size: a.size,
        });
      } else if (!existing.size && a.size) {
        merged.set(key, { ...existing, size: a.size });
      }
    });
    return Array.from(merged.values());
  }, [products, artifactItems]);

  // 汇总当前选中文件的总大小与超限数量，供底部渠道栏禁用/提示。
  useEffect(() => {
    let total = 0;
    let oversized = 0;
    displayArtifacts.forEach((a) => {
      if (!includedArtifactPaths.some((p) => samePath(p, a.path))) return;
      total += a.size;
      if (a.size > singleLimit) oversized += 1;
    });
    fileItems.forEach((f) => {
      if (excludedFileKeys.includes(f.key)) return;
      total += f.size;
      if (f.size > singleLimit) oversized += 1;
    });
    setFileSelectionStats(total, oversized);
  }, [
    displayArtifacts,
    fileItems,
    includedArtifactPaths,
    excludedFileKeys,
    singleLimit,
    setFileSelectionStats,
  ]);

  if (!displayArtifacts.length && !fileItems.length) return null;

  return (
    <div className={styles.fileSection}>
      {displayArtifacts.length > 0 && (
        <div className={styles.group}>
          <div className={styles.groupTitle}>
            {t("cpd.share.sectionArtifacts", "会话产物")}
            <span className={styles.groupHint}>
              {/* [WorkBuddy|2026-10-24] 原因：R1 i18n 命名空间残留修复 概述：share.limitHint → cpd.share.limitHint */}
              {t("cpd.share.limitHint", "单文件 ≤ {{single}}，总 ≤ {{total}}", {
                single: formatSize(singleLimit),
                total: formatSize(limitInfo.max_total_file_bytes),
              })}
            </span>
          </div>
          <div className={styles.cards}>
            {displayArtifacts.map((a) => {
              const selectedPath = includedArtifactPaths.find((p) =>
                samePath(p, a.path),
              );
              const included = Boolean(selectedPath);
              const oversized = a.size > singleLimit;
              const sizeLabel = a.size > 0 ? formatSize(a.size) : "";
              return (
                <label
                  key={a.path}
                  className={`${styles.fileCard} ${
                    included ? styles.fileCardActive : ""
                  } ${oversized ? styles.fileCardOversized : ""}`}
                  title={a.path}
                >
                  <input
                    type="checkbox"
                    className={styles.fileCheckbox}
                    checked={included}
                    disabled={oversized && !included}
                    onChange={() => toggleArtifactPath(selectedPath ?? a.path)}
                  />
                  <i className={styles.fileIconBadge} aria-hidden="true">
                    <FileText size={18} />
                  </i>
                  <span className={styles.fileDetails}>
                    <strong>{a.name}</strong>
                    <small title={a.path}>
                      {sizeLabel ? `${sizeLabel} · ` : ""}
                      {a.path}
                    </small>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {fileItems.length > 0 && (
        <div className={styles.group}>
          <div className={styles.groupTitle}>
            {t("cpd.share.sectionMessageFiles", "消息内文件")}
          </div>
          <div className={styles.cards}>
            {fileItems.map((f) => {
              const included = !excludedFileKeys.includes(f.key);
              const oversized = f.size > singleLimit;
              return (
                <label
                  key={f.key}
                  className={`${styles.fileCard} ${
                    included ? styles.fileCardActive : ""
                  } ${oversized ? styles.fileCardOversized : ""}`}
                  title={f.filename}
                >
                  <input
                    type="checkbox"
                    className={styles.fileCheckbox}
                    checked={included}
                    onChange={() => toggleFileKey(f.key)}
                  />
                  <i className={styles.fileIconBadge} aria-hidden="true">
                    <FileText size={18} />
                  </i>
                  <span className={styles.fileDetails}>
                    <strong>{f.filename}</strong>
                    <small>
                      {formatSize(f.size)}
                      {oversized
                        ? ` · ${t("cpd.share.fileTooLarge", "超过单文件上限")}`
                        : ""}
                    </small>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default ShareFileSection;
