/**
 * SessionSearch — 全量会话搜索浮层（PLAN 决策 12 / 13）。
 *
 * 入口（2026-11-05 用户裁决）：从顶栏迁入聊天侧栏「视图分区标题行」
 * （悬浮显形的搜索钮），组件本身与交互逻辑不变。
 *
 * 数据：`useSessionListStore`（与 ChatSidebar 同源，按当前选中智能体维度），
 * 打开时主动刷新一次（设置页等无 ChatSidebar 场景 store 可能为空或过期）。
 * 搜索：前端本地过滤，匹配「任务标题 / 工作目录」（用户裁决 2026-10-30）。
 * 交互：居中浮层 + 全屏遮罩（阻断页面其他操作并锁定 body 滚动）；
 * ↑↓ 切换、Enter 打开、Esc / 点击遮罩关闭；点击行跳转会话路由。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import dayjs from "dayjs";
import { Folder, Search } from "lucide-react";
import sessionApi from "@/pages/Chat/sessionApi";
import {
  syncSessionsGlobal,
  useSessionListStore,
  type ExtendedSession,
} from "@/stores/sessionListStore";
import { buildChatPath } from "@/utils/sessionRoute";
import styles from "./SessionSearch.module.less";

/** 本地占位会话（时间戳 + 后缀 id 且无后端真 id）不参与搜索 */
const LOCAL_PLACEHOLDER_ID = /^\d+-[a-z0-9]+$/;

interface SessionSearchProps {
  onClose: () => void;
}

export default function SessionSearch({ onClose }: SessionSearchProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const storeSessions = useSessionListStore((state) => state.sessions);

  // 打开时刷新会话列表；失败保留 store 现有数据（静默）
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const list = await sessionApi.getSessionList();
        if (!cancelled) syncSessionsGlobal(list as ExtendedSession[]);
      } catch {
        /* 保留 store 现有数据 */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 打开即聚焦搜索框
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // 遮罩期间锁定页面滚动（关闭时恢复原值）
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // 点击卡片外部（含遮罩）或按 Esc 关闭
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  /** 可搜索会话：剔除本地占位与已归档，按最近更新降序（与侧栏列表同源规则） */
  const sessions = useMemo(() => {
    return storeSessions
      .filter((session) => {
        const id = session.id ?? "";
        return !(LOCAL_PLACEHOLDER_ID.test(id) && !session.realId);
      })
      .filter((session) => !session.archived)
      .sort((a, b) => {
        const aTime = a.updatedAt ?? a.createdAt ?? "";
        const bTime = b.updatedAt ?? b.createdAt ?? "";
        return bTime.localeCompare(aTime);
      });
  }, [storeSessions]);

  const filteredSessions = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return sessions;
    return sessions.filter((session) => {
      const name = (session.name ?? "").toLowerCase();
      const dir = (session.projectDir ?? "").toLowerCase();
      const dirLabel = (session.projectDirLabel ?? "").toLowerCase();
      return (
        name.includes(keyword) ||
        dir.includes(keyword) ||
        dirLabel.includes(keyword)
      );
    });
  }, [sessions, query]);

  // 查询变化后重置高亮项
  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  // 高亮项滚动到列表可见区（jsdom 等环境无 scrollIntoView 时静默跳过）
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex, filteredSessions.length]);

  const openSession = useCallback(
    (session: ExtendedSession | undefined) => {
      if (!session) return;
      const effectiveId = sessionApi.getEffectiveSessionId(session.id);
      navigate(buildChatPath(effectiveId));
      onClose();
    },
    [navigate, onClose],
  );

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) =>
        Math.min(filteredSessions.length - 1, index + 1),
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      openSession(filteredSessions[activeIndex]);
    }
  };

  /** 日期按语言本地化（zh：M月D日；其余：dayjs 默认英文月份缩写） */
  const formatDate = (raw: string | null | undefined) => {
    if (!raw) return "";
    const date = dayjs(raw);
    if (!date.isValid()) return "";
    const isZh = (i18n.resolvedLanguage ?? i18n.language ?? "").startsWith(
      "zh",
    );
    return date.format(isZh ? "M月D日" : "MMM D");
  };

  return (
    <div className={styles.ssOverlay}>
      <div
        ref={rootRef}
        className={styles.sessionSearch}
        role="dialog"
        aria-modal="true"
        aria-label={t("cpd.sessionSearch.trigger", "Search sessions")}
      >
        <div className={styles.ssSearchRow}>
          <Search size={16} className={styles.ssSearchIcon} aria-hidden />
          <input
            ref={inputRef}
            className={styles.ssInput}
            value={query}
            placeholder={t(
              "cpd.sessionSearch.placeholder",
              "Search task titles or working directories",
            )}
            aria-label={t("cpd.sessionSearch.placeholder", "Search")}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleInputKeyDown}
          />
        </div>
        <div className={styles.ssMetaRow}>
          <span className={styles.ssMetaTitle}>
            {t("cpd.sessionSearch.allTasks", "All tasks")}
          </span>
          <span className={styles.ssKeys}>
            <kbd className={styles.ssKey}>↑</kbd>
            <kbd className={styles.ssKey}>↓</kbd>
            <span className={styles.ssKeyLabel}>
              {t("cpd.sessionSearch.keySelect", "select")}
            </span>
            <kbd className={styles.ssKey}>Enter</kbd>
            <span className={styles.ssKeyLabel}>
              {t("cpd.sessionSearch.keyOpen", "open")}
            </span>
            <span className={styles.ssCount}>
              {t("cpd.sessionSearch.count", {
                count: filteredSessions.length,
                defaultValue: "{{count}} items",
              })}
            </span>
          </span>
        </div>
        <div ref={listRef} className={styles.ssList}>
          {filteredSessions.length === 0 ? (
            <div className={styles.ssEmpty}>
              {t("cpd.sessionSearch.empty", "No matching tasks")}
            </div>
          ) : (
            filteredSessions.map((session, index) => {
              const projectDir =
                session.projectDirLabel ||
                session.projectDir ||
                t("cpd.sidebar.defaultWorkspace", "Default working directory");
              return (
                <button
                  key={session.id}
                  type="button"
                  data-index={index}
                  className={`${styles.ssRow} ${
                    index === activeIndex ? styles.ssRowActive : ""
                  }`}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => openSession(session)}
                >
                  <span className={styles.ssRowTitle}>{session.name}</span>
                  <span className={styles.ssRowMeta} title={projectDir}>
                    <Folder
                      size={12}
                      className={styles.ssRowMetaIcon}
                      aria-hidden
                    />
                    <span className={styles.ssRowMetaText}>{projectDir}</span>
                  </span>
                  <span className={styles.ssRowDate}>
                    {formatDate(session.updatedAt ?? session.createdAt)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
