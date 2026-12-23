import { Component, type ReactNode } from "react";

import { markCrashed } from "./crashMarker";

interface AmbientErrorBoundaryProps {
  children: ReactNode;
}

interface AmbientErrorBoundaryState {
  failed: boolean;
}

/**
 * 氛围层的崩溃隔离（design §21 防线①）。
 *
 * 这里是 class 组件，是 `vibe-coding-guide` R-C3「禁止 class 组件」的必要例外：
 * React 的错误边界只能由 class 实现（函数组件拿不到 `componentDidCatch`），
 * 而 G 组把「渲染期抛错不得影响聊天」定为 P2 硬门禁。
 *
 * 捕获后：渲染 null + 写崩溃标记 + 只打一条带前缀的 warn（不打全栈到用户面）。
 * 错误不会冒泡到 Chat 页的 React 树。
 */
export class AmbientErrorBoundary extends Component<
  AmbientErrorBoundaryProps,
  AmbientErrorBoundaryState
> {
  state: AmbientErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): AmbientErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error): void {
    markCrashed();
    console.warn(
      "[AmbientSnow] 氛围层渲染失败，已静默关闭（聊天不受影响）",
      error.message,
    );
  }

  render(): ReactNode {
    if (this.state.failed) return null;
    return this.props.children;
  }
}
