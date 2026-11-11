// @vitest-environment jsdom
/**
 * 会话视图偏好（2026-11-11 用户裁决）：未配置 / 无存储时默认目录视图。
 */
import { afterEach, describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { useSidebarViewPreference } from "./useSidebarViewPreference";

describe("useSidebarViewPreference", () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it("无任何存储 → 默认目录视图", () => {
    const { result } = renderHook(() => useSidebarViewPreference());
    expect(result.current.viewMode).toBe("dir");
  });

  it("已存储 list / dir → 以存储值为准", () => {
    window.localStorage.setItem("cpd.sidebar.view", "list");
    expect(
      renderHook(() => useSidebarViewPreference()).result.current.viewMode,
    ).toBe("list");

    window.localStorage.setItem("cpd.sidebar.view", "dir");
    expect(
      renderHook(() => useSidebarViewPreference()).result.current.viewMode,
    ).toBe("dir");
  });

  it("旧键显式 date / none → 尊重历史选择为列表视图", () => {
    window.localStorage.setItem("qwenpaw_session_group_mode", "date");
    expect(
      renderHook(() => useSidebarViewPreference()).result.current.viewMode,
    ).toBe("list");

    window.localStorage.setItem("qwenpaw_session_group_mode", "none");
    expect(
      renderHook(() => useSidebarViewPreference()).result.current.viewMode,
    ).toBe("list");
  });

  it("旧键 source → 目录视图（D7 映射保持不变）", () => {
    window.localStorage.setItem("qwenpaw_session_group_mode", "source");
    expect(
      renderHook(() => useSidebarViewPreference()).result.current.viewMode,
    ).toBe("dir");
  });
});
