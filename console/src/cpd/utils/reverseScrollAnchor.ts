/**
 * column-reverse 消息列表的自定义滚动锚定引擎。
 *
 * 背景（pal_sdd/feat_chat_scroll_anchor）：消息滚动容器是 flex
 * column-reverse（scrollTop=0 为视觉底部，负值朝历史方向），库
 * Bubble.tsx 给每个消息根节点内联 content-visibility:auto +
 * contain-intrinsic-size:auto 160px，屏外按 160px 估算、滚入视口才切换
 * 真实高度，滚动期间因此持续发生布局变化。浏览器原生 scroll anchoring
 * 在该反向布局下补偿方向语义错乱（开着 → 历史区滚动被拉回顶部；关掉 →
 * 滚动跳段 + 导航跳转失准），两者都不可接受，故用本引擎替换：
 * 禁用浏览器锚定，改用「内容底边坐标系」测量并按正确方向补偿。
 */
const DEFAULT_SCROLL_CONTAINER_SELECTOR =
  '[class*="chat-anywhere-message-list-bubble-scroll"]' +
  '[class*="bubble-list-order-desc"]';

/** 占位 div（order-desc-short）与加载哨兵（bubble-list-load-more）不参与锚定 */
const NON_MESSAGE_CLASS_PATTERN = /(order-desc-short|bubble-list-load-more)/;

/** 与库 BubbleList.checkIsAtBottom 的容差量级保持一致 */
const AT_BOTTOM_TOLERANCE_PX = 2;
/** 亚像素抖动不补偿，避免每帧空转 */
const MIN_DELTA_PX = 1;
/** 锚点视觉位置已被复位到基线的判定容差（LazyAccordion 等自补偿逻辑） */
const RESTORED_TOLERANCE_PX = 0.5;
/** 锚点远离视口视为过期（快速滚动后 cv 估算几何不可信），只重选不补偿 */
const ANCHOR_STALE_MARGIN_PX = 200;
/** 单条诊断日志携带的变更来源上限 */
const MAX_DEBUG_SOURCES = 3;
/** 顶部贴边判定容差（与底部容差同量级） */
const AT_TOP_TOLERANCE_PX = 4;
/** 单帧「顶部跟随」上限：cv 揭示的单次高度增量通常在数百 px 内；
 * 整页 loadMore 插入一次至少 10 条消息、远超该值。以该阈值区分
 * 「估算膨胀（跟随，骑在浪头上）」与「整页插入（不跟随，保持视口停留）」。
 */
const TOP_FOLLOW_MAX_STEP_PX = 400;

/** 覆盖样式标签 id：多引擎实例共享一份，引用计数归零时移除 */
const CV_OVERRIDE_STYLE_ID = "cpd-reverse-scroll-anchor-cv-override";

/**
 * 覆盖库 Bubble 根节点内联的 content-visibility:auto + 160px 估算
 * （Bubble.tsx:134-135）。屏外消息按 160px 占位、滚近才切真实高度，
 * 在 column-reverse 列表里造成上滚通胀（顶边界随揭示持续后退，永远
 * 滚不到顶）与导航跳转追移动靶（落点被膨胀推走，抖动/失准）。
 * 内联 style 只有 !important 能压制。
 *
 * 走 JS 注入而非样式文件（v3 教训，2026-12-03）：全 :global 规则放进
 * .module.less 会因空导出被 rollup tree-shake，build 产物缺失（dev
 * 正常）；普通 .less 属"新增全局样式"禁令范畴。注入式与引擎生命
 * 周期严格同步——不挂引擎（非聊天页/已回滚）则页面零额外样式。
 */
const CV_OVERRIDE_CSS =
  '[class*="chat-anywhere-message-list-bubble-scroll"]' +
  '[class*="bubble-list-order-desc"] > [data-role] {' +
  " content-visibility: visible !important; }";

/** 引擎实例引用计数：多个实例共享同一份覆盖样式 */
let cvOverrideRefCount = 0;

/** 注入覆盖样式并返回幂等释放函数（计数归零时移除 style 标签） */
function acquireCVOverrideStyle(): () => void {
  if (cvOverrideRefCount === 0) {
    const style = document.createElement("style");
    style.id = CV_OVERRIDE_STYLE_ID;
    style.textContent = CV_OVERRIDE_CSS;
    document.head.appendChild(style);
  }
  cvOverrideRefCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    cvOverrideRefCount -= 1;
    if (cvOverrideRefCount === 0) {
      document.getElementById(CV_OVERRIDE_STYLE_ID)?.remove();
    }
  };
}

export interface ReverseScrollAnchorDebugEntry {
  /** 锚点消息 id（无 id 时回退为 tag 名） */
  anchorId: string;
  /** 锚点在内容坐标系中的位移，正 = 锚点之下内容长高 */
  delta: number;
  /** 实际写入的 scrollTop 修正量（负 = 朝历史方向） */
  applied: number;
  /** 修正后的 scrollTop */
  scrollTop: number;
  /** 触发本次测量的变更来源（消息 id / 节点描述，最多 3 条） */
  sources: string[];
}

export interface ReverseScrollAnchorOptions {
  /** 滚动容器选择器，默认与 messageScroll.ts 的口径一致 */
  scrollContainerSelector?: string;
  /** 诊断回调：内网排查触发源时使用，正式环境可不传 */
  onDebug?: (entry: ReverseScrollAnchorDebugEntry) => void;
}

interface AnchorBaseline {
  el: HTMLElement | null;
  /** 锚点底边在内容坐标系中的位置（与滚动位置无关） */
  worldBottom: number;
  /** 锚点顶边相对容器顶边的视觉偏移（检测「已被其他逻辑复位」） */
  visualOffset: number;
}

const EMPTY_BASELINE: AnchorBaseline = {
  el: null,
  worldBottom: 0,
  visualOffset: 0,
};

/**
 * 元素底边在「内容底边坐标系」中的位置：内容底边 = 0，越靠历史数值越大。
 * 与滚动位置无关、只随内容布局变化，因此能区分「内容动了」与「用户滚了」。
 */
export function computeWorldBottom(
  containerRectBottom: number,
  anchorRectBottom: number,
  scrollTop: number,
): number {
  return containerRectBottom - anchorRectBottom - scrollTop;
}

/**
 * 按锚定位移写入补偿后的 scrollTop（含边界钳制）。
 * delta 为正（锚点之下内容长高）→ scrollTop 向历史方向（负值）修正，
 * 使锚点在视觉上回到原位。返回实际写入量，未写入返回 0。
 */
export function applyAnchoredScroll(
  scrollEl: HTMLElement,
  delta: number,
): number {
  const maxDistance = Math.max(
    scrollEl.scrollHeight - scrollEl.clientHeight,
    0,
  );
  const before = scrollEl.scrollTop;
  const target = Math.min(0, Math.max(-maxDistance, before - delta));
  if (target === before) return 0;
  scrollEl.scrollTop = target;
  return target - before;
}

/** desc 容器贴底判定：scrollTop=0 即视觉底部 */
export function isScrolledToBottom(scrollTop: number): boolean {
  return scrollTop >= -AT_BOTTOM_TOLERANCE_PX;
}

/** 是否为参与锚定的消息子节点（排除占位 div 与加载哨兵） */
export function isMessageChild(el: Element): el is HTMLElement {
  return (
    el instanceof HTMLElement && !NON_MESSAGE_CLASS_PATTERN.test(el.className)
  );
}

/** DOM 后继 = 视觉更旧（上方）方向的相邻消息 */
function getVisualAboveSibling(el: HTMLElement): HTMLElement | null {
  let node: Element | null = el.nextElementSibling;
  while (node && !isMessageChild(node)) {
    node = node.nextElementSibling;
  }
  return node;
}

/** DOM 前驱 = 视觉更新（下方）方向的相邻消息 */
function getVisualBelowSibling(el: HTMLElement): HTMLElement | null {
  let node: Element | null = el.previousElementSibling;
  while (node && !isMessageChild(node)) {
    node = node.previousElementSibling;
  }
  return node;
}

/**
 * 选择视口顶边的消息作为锚点。
 * 有当前锚点时从它出发双向步进（代价与滚动距离成正比，避免全列表量矩形）；
 * 没有时从 DOM 末尾（视觉最顶）向下找第一个底边越过容器顶边的消息。
 */
export function selectAnchor(
  container: HTMLElement,
  startFrom?: HTMLElement | null,
): HTMLElement | null {
  const containerTop = container.getBoundingClientRect().top;

  if (startFrom && startFrom.isConnected) {
    let anchor = startFrom;
    let rect = anchor.getBoundingClientRect();
    // 锚点已完全滚出视口上方 → 向视觉下方（更新消息）步进
    while (rect.bottom <= containerTop) {
      const below = getVisualBelowSibling(anchor);
      if (!below) break;
      anchor = below;
      rect = anchor.getBoundingClientRect();
    }
    // 视觉上方（更旧消息）仍有可见者 → 向上步进
    let above = getVisualAboveSibling(anchor);
    while (above && above.getBoundingClientRect().bottom > containerTop) {
      anchor = above;
      above = getVisualAboveSibling(anchor);
    }
    return anchor;
  }

  const children = Array.from(container.children);
  for (let index = children.length - 1; index >= 0; index -= 1) {
    const child = children[index];
    if (!isMessageChild(child)) continue;
    if (child.getBoundingClientRect().bottom > containerTop) return child;
  }
  return null;
}

export function attachReverseScrollAnchor(
  root: HTMLElement,
  options: ReverseScrollAnchorOptions = {},
): () => void {
  const selector =
    options.scrollContainerSelector ?? DEFAULT_SCROLL_CONTAINER_SELECTOR;
  const onDebug = options.onDebug;
  // 覆盖样式随引擎存活：attach 注入（首帧即为真实高度），dispose 释放
  const releaseCVOverride = acquireCVOverrideStyle();

  let container: HTMLElement | null = null;
  let anchor: AnchorBaseline = EMPTY_BASELINE;
  let frame: number | null = null;
  let scrollPending = false;
  let pendingSources: string[] = [];
  let runningFrame = false;
  let disposed = false;
  // v2 顶部跟随的帧间快照
  let wasAtTop = false;
  let lastSettledScrollTop = 0;
  let lastMaxDistance = 0;

  const observedChildren = new Set<HTMLElement>();
  // jsdom 无 ResizeObserver，测试环境降级为仅 MutationObserver 路径
  const resizeObserver =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver((entries) => {
          if (disposed) return;
          for (const entry of entries) {
            pendingSources.push(describeElement(entry.target));
          }
          // 尺寸变化发生在本帧布局之后、绘制之前：同步补偿可实现零视觉漂移
          runFrame();
        })
      : null;

  const mutationObserver = new MutationObserver((records) => {
    if (disposed) return;
    for (const record of records) {
      pendingSources.push(describeNode(record.target));
    }
    scheduleFrame();
  });

  // 消息列表随会话切换整体重建（Bubble.List 带 key），用它兜底重连
  const rootObserver = new MutationObserver(() => {
    if (disposed || (container && container.isConnected)) return;
    detachContainer();
    attachContainer();
  });

  function describeElement(el: Element): string {
    return el instanceof HTMLElement && el.id
      ? el.id
      : el.tagName.toLowerCase();
  }

  function describeNode(node: Node): string {
    return node instanceof Element ? describeElement(node) : "#text";
  }

  function scheduleFrame(): void {
    if (frame !== null || disposed) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      runFrame();
    });
  }

  function handleScroll(): void {
    scrollPending = true;
    scheduleFrame();
  }

  function isAnchorStale(el: HTMLElement, anchorEl: HTMLElement): boolean {
    const containerRect = el.getBoundingClientRect();
    const anchorRect = anchorEl.getBoundingClientRect();
    return (
      anchorRect.bottom < containerRect.top - ANCHOR_STALE_MARGIN_PX ||
      anchorRect.top > containerRect.bottom + ANCHOR_STALE_MARGIN_PX
    );
  }

  function resetBaseline(el: HTMLElement): void {
    const anchorEl = anchor.el;
    if (!anchorEl || !anchorEl.isConnected) {
      anchor = { ...EMPTY_BASELINE };
      return;
    }
    const containerRect = el.getBoundingClientRect();
    const anchorRect = anchorEl.getBoundingClientRect();
    anchor.worldBottom = computeWorldBottom(
      containerRect.bottom,
      anchorRect.bottom,
      el.scrollTop,
    );
    anchor.visualOffset = anchorRect.top - containerRect.top;
  }

  function selectAnchorAndBaseline(el: HTMLElement): void {
    const next = selectAnchor(el, anchor.el);
    if (next) {
      anchor = { ...anchor, el: next };
      resetBaseline(el);
    } else {
      anchor = { ...EMPTY_BASELINE };
    }
  }

  function syncResizeTargets(el: HTMLElement): void {
    if (!resizeObserver) return;
    const next = new Set<HTMLElement>();
    for (const child of Array.from(el.children)) {
      if (!isMessageChild(child)) continue;
      next.add(child);
      if (!observedChildren.has(child)) {
        resizeObserver.observe(child);
      }
    }
    for (const child of observedChildren) {
      if (!next.has(child)) {
        resizeObserver.unobserve(child);
      }
    }
    observedChildren.clear();
    for (const child of next) {
      observedChildren.add(child);
    }
  }

  function runFrame(): void {
    if (runningFrame || disposed) return;
    const el = container;
    if (!el || !el.isConnected) return;
    runningFrame = true;
    try {
      syncResizeTargets(el);

      const anchorEl = anchor.el;
      if (!anchorEl || !anchorEl.isConnected || isAnchorStale(el, anchorEl)) {
        // 锚点丢失或远离视口（快速滚动）：只重选，不补偿
        selectAnchorAndBaseline(el);
      } else {
        const containerRect = el.getBoundingClientRect();
        const anchorRect = anchorEl.getBoundingClientRect();
        const worldBottom = computeWorldBottom(
          containerRect.bottom,
          anchorRect.bottom,
          el.scrollTop,
        );
        const delta = worldBottom - anchor.worldBottom;
        const visualOffset = anchorRect.top - containerRect.top;
        // 视觉位置已复原 = 其他逻辑（如 LazyAccordion）已自行补偿，跳过以免叠加
        const alreadyRestored =
          Math.abs(visualOffset - anchor.visualOffset) <= RESTORED_TOLERANCE_PX;

        if (Math.abs(delta) >= MIN_DELTA_PX) {
          // 下方内容增长（流式输出 / 新消息）→ worldBottom 补偿
          if (!alreadyRestored && !isScrolledToBottom(el.scrollTop)) {
            const applied = applyAnchoredScroll(el, delta);
            if (applied !== 0 && onDebug) {
              onDebug({
                anchorId: describeElement(anchorEl),
                delta,
                applied,
                scrollTop: el.scrollTop,
                sources: pendingSources.slice(0, MAX_DEBUG_SOURCES),
              });
            }
          }
        } else {
          // 上方内容增长（锚点世界坐标不动）：cv 估算滚入 relevance 时从
          // 160px 膨胀为真实高度，顶边界随膨胀持续后退。真实高度均值 >
          // 320px 的会话里用户净进度为零或负——表现为「永远滚不到顶部」。
          // 正在上滚或钉在顶部时对小额增长做跟随（按真实节奏前进）；
          // 大额跳变（整页插入）不跟随，保持标准分页停留语义。
          const maxDistance = Math.max(el.scrollHeight - el.clientHeight, 0);
          const growthAbove = maxDistance - lastMaxDistance;
          const scrollDelta = el.scrollTop - lastSettledScrollTop;
          const shouldFollow =
            growthAbove > MIN_DELTA_PX &&
            growthAbove <= TOP_FOLLOW_MAX_STEP_PX &&
            (scrollDelta < 0 || (wasAtTop && scrollDelta === 0));
          if (shouldFollow) {
            const applied = applyAnchoredScroll(el, growthAbove);
            if (applied !== 0 && onDebug) {
              onDebug({
                anchorId: describeElement(anchorEl),
                delta: growthAbove,
                applied,
                scrollTop: el.scrollTop,
                sources: [
                  ...pendingSources.slice(0, MAX_DEBUG_SOURCES),
                  "top-follow",
                ],
              });
            }
          }
        }
        // 无论是否补偿都重置基线，避免误差跨帧累积
        resetBaseline(el);
      }

      if (scrollPending) {
        // 用户滚动后把锚点挪到新视口顶（浏览器锚定缺的就是这一步，滞留锚点即回弹）
        scrollPending = false;
        selectAnchorAndBaseline(el);
      }

      // 帧末快照：供下一帧判断用户滚动方向与上方增长量
      lastSettledScrollTop = el.scrollTop;
      lastMaxDistance = Math.max(el.scrollHeight - el.clientHeight, 0);
      wasAtTop = el.scrollTop <= -lastMaxDistance + AT_TOP_TOLERANCE_PX;
    } finally {
      pendingSources = [];
      runningFrame = false;
    }
  }

  function attachContainer(): void {
    const el = root.querySelector<HTMLElement>(selector);
    if (!el) return;
    container = el;
    // 关键：禁用浏览器锚定（该布局下其补偿即回弹根因，E2 实测）
    el.style.overflowAnchor = "none";
    mutationObserver.observe(el, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    el.addEventListener("scroll", handleScroll, { passive: true });
    selectAnchorAndBaseline(el);
    lastSettledScrollTop = el.scrollTop;
    lastMaxDistance = Math.max(el.scrollHeight - el.clientHeight, 0);
    wasAtTop = el.scrollTop <= -lastMaxDistance + AT_TOP_TOLERANCE_PX;
    runFrame();
  }

  function detachContainer(): void {
    const el = container;
    if (!el) return;
    mutationObserver.disconnect();
    el.removeEventListener("scroll", handleScroll);
    el.style.overflowAnchor = "";
    if (resizeObserver) {
      for (const child of observedChildren) {
        resizeObserver.unobserve(child);
      }
    }
    observedChildren.clear();
    container = null;
    anchor = { ...EMPTY_BASELINE };
  }

  rootObserver.observe(root, { childList: true, subtree: true });
  attachContainer();

  return () => {
    disposed = true;
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
    rootObserver.disconnect();
    detachContainer();
    releaseCVOverride();
  };
}
