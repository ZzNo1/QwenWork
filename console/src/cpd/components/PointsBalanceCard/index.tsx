import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { RotateCw, Sparkle } from "lucide-react";
import { fetchPointsBalance } from "@/cpd/api/pointsBalance";
import { openExternalLink } from "@/utils/openExternalLink";
import styles from "./index.module.less";

/** 金额格式：千分位 + 最多两位小数（3,206.78 / 1,200） */
const BALANCE_FORMATTER = new Intl.NumberFormat("zh-CN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/**
 * 积分明细跳转地址（用户裁决 2026-11-01）：**暂留空，后续手动补充**。
 * 填值后余额数字自动变成链接、点击在新标签页打开；为空时保持纯文本、不触发跳转。
 */
const POINTS_DETAIL_URL = "";

/**
 * 积分余额卡（用户裁决 2026-10-30：设置菜单改为双卡片，本卡为第一块）。
 *
 * - 面板内容随 Popover 关闭销毁（`destroyOnHidden`），因此**每次展开菜单**
 *   都会重新挂载并触发一次余额请求；
 * - 手动点「刷新」再请求一次；请求失败（网络 / 跨域 / 非 2xx / 超时）兜底显示 0；
 * - 刷新中按钮转圈并禁用，防重复点击；卸载后丢弃迟到结果。
 */
export default function PointsBalanceCard() {
  const { t } = useTranslation();
  const [balance, setBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const value = await fetchPointsBalance();
      if (aliveRef.current) setBalance(value);
    } catch {
      // 兜底：接口未实现 / 网关异常 / 跨域失败时展示 0
      if (aliveRef.current) setBalance(0);
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className={styles.pointsCard} aria-busy={loading}>
      {/* 标题与下方菜单项图标同规格、同左缘（用户裁决 2026-11-01） */}
      <div className={styles.pointsLabelRow}>
        <Sparkle size={16} className={styles.pointsIcon} aria-hidden />
        <span className={styles.pointsLabel}>
          {t("cpd.sidebar.pointsBalance", "积分余额")}
        </span>
      </div>
      {/* 刷新钮与余额同处一行（用户裁决 2026-10-31） */}
      <div className={styles.pointsValueRow}>
        {loading ? (
          /* 查询中用骨架条代替占位符「—」（用户裁决 2026-11-01） */
          <span className={styles.pointsSkeleton} aria-hidden />
        ) : (
          <a
            className={`${styles.pointsValue} ${styles.pointsValueLink}`}
            href={POINTS_DETAIL_URL || undefined}
            target={POINTS_DETAIL_URL ? "_blank" : undefined}
            rel={POINTS_DETAIL_URL ? "noopener noreferrer" : undefined}
            aria-disabled={POINTS_DETAIL_URL ? undefined : true}
            onClick={(event) => {
              event.preventDefault();
              // 地址待补充：为空时不跳转；填值后由跨运行时工具在系统浏览器新标签打开
              if (POINTS_DETAIL_URL) openExternalLink(POINTS_DETAIL_URL);
            }}
          >
            {BALANCE_FORMATTER.format(balance)}
          </a>
        )}
        <button
          type="button"
          className={styles.pointsRefresh}
          aria-label={t("cpd.sidebar.refresh", "刷新")}
          title={t("cpd.sidebar.refresh", "刷新")}
          disabled={loading}
          onClick={() => void load()}
        >
          <RotateCw
            size={14}
            className={loading ? styles.isSpinning : undefined}
            aria-hidden
          />
        </button>
      </div>
    </div>
  );
}
