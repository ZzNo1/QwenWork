/**
 * resolveStickyHeader 单测（R46 分区标题吸顶）：
 * - 未滚动 / 真实标题恰在顶部 → 不叠浮层（避免同屏双份）
 * - 标题滚出顶部 → 接管吸附（translateY 0）
 * - 下一个标题进入顶部窗口 → 浮层按进入深度向上位移（压顶）
 * - 跨过切换点 → 吸顶索引切到下一个标题
 */
import { describe, expect, it } from "vitest";
import type { HeaderAnchor } from "./sidebarStickyHeader";
import { resolveStickyHeader } from "./sidebarStickyHeader";

const HEADER_H = 32;
/** 模拟：[0]置顶标题(0-32) 数据 [1]视图标题(66-98) —— 与组件行高口径一致 */
const headers: HeaderAnchor[] = [
  { index: 0, top: 0 },
  { index: 2, top: 66 },
];

describe("resolveStickyHeader", () => {
  it("无标题或无滚动 → null", () => {
    expect(resolveStickyHeader([], 100, HEADER_H)).toBeNull();
    expect(resolveStickyHeader(headers, 0, HEADER_H)).toBeNull();
  });

  it("真实标题恰好停在顶部 → null（由流内标题承担展示）", () => {
    expect(resolveStickyHeader(headers, 66, HEADER_H)).toBeNull();
  });

  it("滚过首个标题 → 首个标题吸顶且无位移", () => {
    // 20px：距下一个标题（66）尚余 46px，未进入 32px 压顶窗口
    expect(resolveStickyHeader(headers, 20, HEADER_H)).toEqual({
      index: 0,
      translateY: 0,
    });
  });

  it("下一个标题进入顶部窗口 → 当前浮层向上压顶", () => {
    // 视图标题距顶部 10px，比 32px 窗口浅 22px → 浮层上移 -22
    expect(resolveStickyHeader(headers, 66 - 10, HEADER_H)).toEqual({
      index: 0,
      translateY: -22,
    });
  });

  it("跨过切换点 → 吸顶索引切到下一个标题、位移归零", () => {
    expect(resolveStickyHeader(headers, 76, HEADER_H)).toEqual({
      index: 2,
      translateY: 0,
    });
  });

  it("二分定位：多分区时取视口顶部所在分区", () => {
    const three: HeaderAnchor[] = [
      { index: 0, top: 0 },
      { index: 2, top: 66 },
      { index: 5, top: 200 },
    ];
    expect(resolveStickyHeader(three, 150, HEADER_H)?.index).toBe(2);
    expect(resolveStickyHeader(three, 520, HEADER_H)?.index).toBe(5);
  });
});
