/**
 * 分区标题吸顶判定（R46，2026-11-13）。
 *
 * 背景：react-window v1 的虚拟行以绝对定位渲染，CSS `position: sticky`
 * 对其不生效——标题吸附只能由「滚动偏移 + 行偏移量表 → 浮层」实现。
 * 本模块只做纯计算（不碰 DOM），临界切换、压顶位移等判定单独可测：
 * - `headers` 由 ChatSessionList 按行高前缀和预计算（O(n)），查询 O(log n)；
 * - 返回 null 表示不展示浮层（真实标题仍在流内可见，避免同屏双份）；
 * - 下一个标题进入顶部 `headerHeight` 窗口时，`translateY` 取负值把当前
 *   标题向上顶走，切换瞬间两者内容同位，视觉零跳变。
 */

export interface HeaderAnchor {
  /** 标题行在虚拟列表中的索引 */
  index: number;
  /** 标题行顶相对列表内容原点的偏移（px） */
  top: number;
}

export interface StickyHeaderState {
  /** 当前应吸顶的标题行索引 */
  index: number;
  /** 浮层竖向位移；被下一个标题压顶时为负值 */
  translateY: number;
}

/**
 * @param headers 标题行锚点（按 top 升序，来自行高前缀和）
 * @param scrollOffset 虚拟列表滚动偏移
 * @param headerHeight 标题行高（压顶判定窗口与浮层高度）
 */
export function resolveStickyHeader(
  headers: readonly HeaderAnchor[],
  scrollOffset: number,
  headerHeight: number,
): StickyHeaderState | null {
  if (headers.length === 0) return null;
  if (scrollOffset <= 0) return null;

  // 最后一个 top <= scrollOffset 的标题 = 视口顶部所在分区的标题
  let lo = 0;
  let hi = headers.length - 1;
  let activePos = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (headers[mid].top <= scrollOffset) {
      activePos = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (activePos < 0) return null;

  const active = headers[activePos];
  // 真实标题恰好停在顶部（未滚出）：保持流内渲染，不叠浮层
  if (active.top >= scrollOffset) return null;

  let translateY = 0;
  const next = headers[activePos + 1];
  if (next) {
    const nextTop = next.top - scrollOffset;
    if (nextTop < headerHeight) translateY = nextTop - headerHeight;
  }
  return { index: active.index, translateY };
}
