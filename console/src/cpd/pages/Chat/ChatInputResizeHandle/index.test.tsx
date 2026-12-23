import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, act } from "@testing-library/react";
import { ChatInputResizeHandle } from "./index";

// Mock requestAnimationFrame：同步执行回调，便于测试
let rafCallbacks: FrameRequestCallback[] = [];
beforeEach(() => {
  rafCallbacks = [];
  vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation(
    (cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    },
  );
  vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {
    rafCallbacks.pop();
  });

  // 创建模拟的 sender DOM，让 findSenderRoot() 能找到目标
  document.body.innerHTML = "";
  const parent = document.createElement("div");
  parent.style.position = "static";
  const sender = document.createElement("div");
  sender.className = "qwenpaw-sender";
  const textarea = document.createElement("textarea");
  sender.appendChild(textarea);
  parent.appendChild(sender);
  document.body.appendChild(parent);
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

/** 刷新所有待执行的 rAF 回调 */
function flushRaf() {
  const cbs = [...rafCallbacks];
  rafCallbacks = [];
  for (const cb of cbs) cb(0);
}

/** 渲染并等待 portal 目标找到 */
async function renderHandle(
  props: Partial<Parameters<typeof ChatInputResizeHandle>[0]> = {},
) {
  // 用 vi.fn(impl) 而非 `props.x ?? vi.fn()`：传入实现可让 vi.fn 推导出与 prop
  // 一致的签名，返回值既是 Mock（可访问 .mock.calls）又能直接赋给 prop。
  const onHeightChange = vi.fn(props.onHeightChange);
  const onReachMaxChange = vi.fn(props.onReachMaxChange);
  const utils = render(
    <ChatInputResizeHandle
      height={props.height ?? 0}
      minHeight={props.minHeight ?? 56}
      maxHeight={props.maxHeight ?? 320}
      onHeightChange={onHeightChange}
      atMaxHeight={props.atMaxHeight ?? false}
      onReachMaxChange={onReachMaxChange}
    />,
  );
  // 第一次 rAF 是 findSenderRoot 查找 → 同步执行
  await act(async () => {
    flushRaf();
  });
  return { ...utils, onHeightChange, onReachMaxChange };
}

describe("ChatInputResizeHandle", () => {
  it("通过 portal 注入 sender DOM，渲染 separator", async () => {
    await renderHandle();
    const handle = screen.getByRole("separator");
    expect(handle).toBeInTheDocument();
    expect(handle).toHaveAttribute("aria-orientation", "horizontal");
    const sender = document.querySelector(".qwenpaw-sender");
    expect(sender?.contains(handle)).toBe(true);
  });

  it("拖拽向上增加高度，mouseup 时提交最终值", async () => {
    const { onHeightChange } = await renderHandle({ height: 100 });
    const handle = screen.getByRole("separator");

    fireEvent.mouseDown(handle, { clientY: 200, button: 0 });
    fireEvent.mouseMove(document, { clientY: 150 });
    await act(async () => {
      flushRaf();
    });
    fireEvent.mouseUp(document);
    expect(onHeightChange).toHaveBeenCalledWith(150);
  });

  it("拖拽超过上限时 clamp 到 maxHeight", async () => {
    const { onHeightChange } = await renderHandle({
      height: 200,
      maxHeight: 320,
    });
    const handle = screen.getByRole("separator");

    fireEvent.mouseDown(handle, { clientY: 200, button: 0 });
    fireEvent.mouseMove(document, { clientY: -300 });
    await act(async () => {
      flushRaf();
    });
    fireEvent.mouseUp(document);
    expect(onHeightChange).toHaveBeenCalledWith(320);
  });

  it("拖拽向下低于最小值时 clamp 到 minHeight", async () => {
    const { onHeightChange } = await renderHandle({
      height: 100,
      minHeight: 56,
    });
    const handle = screen.getByRole("separator");

    fireEvent.mouseDown(handle, { clientY: 200, button: 0 });
    fireEvent.mouseMove(document, { clientY: 400 });
    await act(async () => {
      flushRaf();
    });
    fireEvent.mouseUp(document);
    expect(onHeightChange).toHaveBeenCalledWith(56);
  });

  it("双击重置高度为 0", async () => {
    const { onHeightChange } = await renderHandle({ height: 200 });
    const handle = screen.getByRole("separator");
    fireEvent.doubleClick(handle);
    expect(onHeightChange).toHaveBeenCalledWith(0);
  });

  it("拖拽过程中实时通知到达/离开最大高度（去重）", async () => {
    const { onReachMaxChange } = await renderHandle({
      height: 100,
      minHeight: 56,
      maxHeight: 320,
    });
    const handle = screen.getByRole("separator");

    fireEvent.mouseDown(handle, { clientY: 200, button: 0 });

    // 超过上限 → 到达最大高度
    fireEvent.mouseMove(document, { clientY: -300 });
    await act(async () => {
      flushRaf();
    });
    expect(onReachMaxChange).toHaveBeenLastCalledWith(true);

    // 移回中间 → 离开最大高度
    fireEvent.mouseMove(document, { clientY: 150 });
    await act(async () => {
      flushRaf();
    });
    expect(onReachMaxChange).toHaveBeenLastCalledWith(false);

    // 中间值来回拖拽（均未到上限）不重复触发（去重）
    const callCount = onReachMaxChange.mock.calls.length;
    fireEvent.mouseMove(document, { clientY: 120 });
    await act(async () => {
      flushRaf();
    });
    fireEvent.mouseMove(document, { clientY: 130 });
    await act(async () => {
      flushRaf();
    });
    expect(onReachMaxChange.mock.calls.length).toBe(callCount);

    // 再次超过上限 → 边界再次变化，重新通知到达
    fireEvent.mouseMove(document, { clientY: -300 });
    await act(async () => {
      flushRaf();
    });
    expect(onReachMaxChange).toHaveBeenLastCalledWith(true);

    fireEvent.mouseUp(document);
  });

  it("双击重置时触发 onReachMaxChange(false)", async () => {
    const { onReachMaxChange } = await renderHandle({ height: 200 });
    const handle = screen.getByRole("separator");
    fireEvent.doubleClick(handle);
    expect(onReachMaxChange).toHaveBeenCalledWith(false);
  });

  it("拖拽时设置 body cursor，mouseup 后清理", async () => {
    await renderHandle({ height: 100 });
    const handle = screen.getByRole("separator");

    fireEvent.mouseDown(handle, { clientY: 200, button: 0 });
    expect(document.body.style.cursor).toBe("ns-resize");
    expect(document.body.style.userSelect).toBe("none");

    fireEvent.mouseUp(document);
    expect(document.body.style.cursor).toBe("");
    expect(document.body.style.userSelect).toBe("");
  });

  it("拖拽中 unmount 兜底清理 document 监听器与 body 样式（不提交高度）", async () => {
    // 拖拽进行中组件卸载（路由切换 / 父组件 unmount）时，document 上
    // 的 mousemove/mouseup 监听器不应残留，body 样式应恢复，dragging
    // class 应移除，且 unmount 路径不调用 onHeightChange（页面已卸载）。
    const { onHeightChange, unmount } = await renderHandle({ height: 100 });
    const handle = screen.getByRole("separator");
    const sender = document.querySelector(".qwenpaw-sender") as HTMLElement;

    fireEvent.mouseDown(handle, { clientY: 200, button: 0 });
    fireEvent.mouseMove(document, { clientY: 150 });
    await act(async () => {
      flushRaf();
    });
    // 拖拽进行中的副作用已挂上
    expect(sender.classList.contains("qwenpaw-dragging")).toBe(true);
    expect(document.body.style.cursor).toBe("ns-resize");
    expect(document.body.style.userSelect).toBe("none");

    unmount();

    // unmount 兜底清理
    expect(document.body.style.cursor).toBe("");
    expect(document.body.style.userSelect).toBe("");
    expect(sender.classList.contains("qwenpaw-dragging")).toBe(false);
    // unmount 不提交高度
    expect(onHeightChange).not.toHaveBeenCalled();

    // 残留监听器不应再触发任何行为：dispatch 事件后仍不应提交高度
    fireEvent.mouseMove(document, { clientY: 0 });
    fireEvent.mouseUp(document);
    expect(onHeightChange).not.toHaveBeenCalled();
  });

  it("忽略非左键 mousedown", async () => {
    const { onHeightChange } = await renderHandle({ height: 100 });
    const handle = screen.getByRole("separator");

    fireEvent.mouseDown(handle, { clientY: 200, button: 2 });
    fireEvent.mouseMove(document, { clientY: 100 });
    await act(async () => {
      flushRaf();
    });
    fireEvent.mouseUp(document);
    expect(onHeightChange).not.toHaveBeenCalled();
  });

  it("拖拽后通过 CSS 变量控制高度，不设 textarea inline style", async () => {
    await renderHandle({ height: 100, maxHeight: 320 });
    const handle = screen.getByRole("separator");
    const sender = document.querySelector(".qwenpaw-sender") as HTMLElement;
    const textarea = sender.querySelector("textarea") as HTMLTextAreaElement;

    fireEvent.mouseDown(handle, { clientY: 200, button: 0 });
    fireEvent.mouseMove(document, { clientY: 120 }); // +80 → 180
    await act(async () => {
      flushRaf();
    });

    // CSS 变量设在 sender 根元素上
    expect(sender.style.getPropertyValue("--qwenpaw-input-h")).toBe("180px");
    expect(sender.style.getPropertyValue("--qwenpaw-max-h")).toBe("320px");
    expect(sender.classList.contains("qwenpaw-manual-height")).toBe(true);

    // 不设 textarea inline style
    expect(textarea.style.height).toBe("");

    // 拖拽中：sender 有 qwenpaw-dragging class（禁用过渡）
    expect(sender.classList.contains("qwenpaw-dragging")).toBe(true);

    fireEvent.mouseUp(document);

    // mouseup 后：移除 qwenpaw-dragging
    expect(sender.classList.contains("qwenpaw-dragging")).toBe(false);
  });

  it("拖拽不改变 sender 父容器定位、不设 textarea border-radius（挤压模式）", async () => {
    await renderHandle({ height: 100 });
    const handle = screen.getByRole("separator");
    const sender = document.querySelector(".qwenpaw-sender") as HTMLElement;
    const parent = sender.parentElement as HTMLElement;
    const textarea = sender.querySelector("textarea") as HTMLTextAreaElement;

    expect(parent.style.position).toBe("static");

    fireEvent.mouseDown(handle, { clientY: 200, button: 0 });
    fireEvent.mouseMove(document, { clientY: 150 });
    await act(async () => {
      flushRaf();
    });

    // 挤压模式：不改父容器定位、不改 textarea 圆角（样式不变化）
    expect(parent.style.position).toBe("static");
    expect(textarea.style.borderRadius).toBe("");

    fireEvent.mouseUp(document);
  });

  it("sender 上 mouseenter 后手柄显示（data-hovering=true）", async () => {
    await renderHandle();
    const sender = document.querySelector(".qwenpaw-sender")!;
    act(() => {
      sender.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    });
    const handle = screen.getByRole("separator");
    expect(handle).toHaveAttribute("data-hovering", "true");
  });

  it("sender 上 mouseleave 后手柄隐藏（data-hovering=false）", async () => {
    await renderHandle();
    const sender = document.querySelector(".qwenpaw-sender")!;
    act(() => {
      sender.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    });
    act(() => {
      sender.dispatchEvent(new MouseEvent("mouseleave", { bubbles: true }));
    });
    const handle = screen.getByRole("separator");
    expect(handle).toHaveAttribute("data-hovering", "false");
  });
});
