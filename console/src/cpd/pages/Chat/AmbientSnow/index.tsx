import { useEffect, useRef, useState, type RefObject } from "react";

import styles from "./AmbientSnow.module.less";
import { AmbientErrorBoundary } from "./AmbientErrorBoundary";
import AmbientToggle from "./components/AmbientToggle";
import { clearCrashed, isCrashed, markCrashed } from "./crashMarker";
import {
  disableAmbientPreference,
  hydrateAmbientPreference,
  useAmbientPreference,
} from "./hooks/useAmbientPreference";
import { useSurfaceSampler } from "./hooks/useSurfaceSampler";
import { resolveActivePack } from "./packs";
import { readSnowPalette } from "./render/palette";
import type { AmbientRuntime } from "./runtime";
import { useAmbientStore } from "./stores/ambientStore";

export interface AmbientSnowLayerProps {
  /** 宿主容器（`.chatMainArea`）。走 ref，不 querySelector 哈希类名。 */
  containerRef: RefObject<HTMLElement>;
  /** 主题变化时重读调色板（深色是 html.dark-mode） */
  isDark: boolean;
}

/** 开关吸进输入框顶边的深度：负间距会割裂，直接压住 8px 才像「骑在角上」 */
const TOGGLE_OVERLAP = 8;

/**
 * 减动效偏好（design §8：照抄既有 matchMedia 约定，不另造开关）。
 */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () =>
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event: MediaQueryListEvent): void =>
      setReduced(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function AmbientSnowCanvas({ containerRef, isDark }: AmbientSnowLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runtimeRef = useRef<AmbientRuntime | null>(null);
  const { preference, setEnabled, setIntensity } = useAmbientPreference();
  const reducedMotion = usePrefersReducedMotion();
  // 有崩溃标记时本次会话不自动启动；手动打开开关会清标记重试（design §21.2）
  const [crashed, setCrashed] = useState(() => isCrashed());
  // 关闭态必须「无画布」（design §16.4：不 import 引擎、无 rAF、无监听、无画布）。
  // 采样器本身与开关无关：关闭态也要靠它把开关贴在发送框右上角。
  const showCanvas = preference.enabled && !reducedMotion && !crashed;
  // 当前只注册 winter：元旦 / 春节包保留代码但暂不生效（特效优化后再注册）
  const activePack = resolveActivePack(new Date(), preference.packOverride);
  const sampler = useSurfaceSampler(containerRef, activePack.pile.maxHeight);

  useEffect(() => {
    // 首次默认关闭：不自动下雪，由用户手动开启后写入偏好
    hydrateAmbientPreference(false);
  }, []);

  // 开关吸在发送框右上角：底边压进顶边 8px、右边缘与发送框右边缘对齐。
  // 采样几何在 ref 里、不触发重渲染，所以直接写 CSS 变量；关闭态没有 runtime，
  // 开关也得在位，因此挂在采样器上。
  useEffect(() => {
    const layer = layerRef.current;
    if (layer === null) return;
    return sampler.onSample(() => {
      const sample = sampler.read();
      // 分享模式（sender 在但不可见）：整层隐藏，否则画布会保留最后一帧，
      // 冻结的雪盖在分享列表上（design §10 要求「用户可见：无雪」）
      const sharing = sample.senderFound && !sample.senderVisible;
      layer.style.visibility = sharing ? "hidden" : "";
      // 分享模式停帧（design §10「无雪」）；恢复时由这里把 rAF 续上
      if (sharing) runtimeRef.current?.suspend();
      else runtimeRef.current?.resume();
      const surface = sample.surfaces[0];
      if (!sample.senderFound || surface === undefined) return;
      // 两个变量都表示「边线」（开关底边 / 右边缘），不依赖开关自身尺寸
      layer.style.setProperty(
        "--cpd-ambient-toggle-top",
        `${surface.top + TOGGLE_OVERLAP}px`,
      );
      layer.style.setProperty(
        "--cpd-ambient-toggle-right",
        `${sample.width - surface.left - surface.width}px`,
      );
    });
  }, [sampler]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const layer = layerRef.current;
    if (canvas === null || layer === null) return;
    let cancelled = false;
    // runtime 及其依赖（canvasRenderer + core/quality/pile/config/math）走懒加载 chunk：
    // 静态引入时关闭态仍会请求 4/10 个 core 模块（实测），与 §16.4「关闭态精确为 0」不符
    void import("./runtime")
      .then(({ createAmbientRuntime }) => {
        if (cancelled) return;
        const runtime = createAmbientRuntime({
          canvas,
          sampler,
          palette: readSnowPalette(layer),
          // 强度以 store 为真源：异步 import 期间可能刚被菜单改过
          quality: useAmbientStore.getState().intensity,
          pack: activePack,
          onAutoOff: disableAmbientPreference,
          onCrash: () => setCrashed(true),
        });
        runtimeRef.current = runtime;
        runtime.start();
      })
      .catch(() => {
        if (cancelled) return;
        // runtime chunk 加载失败（发版后旧 chunk 404 等）：开关不能继续显示「开」，
        // 标记崩溃让用户手动重试（与引擎 chunk 的静默放弃区分）
        markCrashed();
        setCrashed(true);
      });
    return () => {
      cancelled = true;
      const runtime = runtimeRef.current;
      runtimeRef.current = null;
      runtime?.destroy();
    };
    // sampler 是稳定引用（useState 懒初始化）；强度走 setQuality live 生效，不重建
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preference.enabled, reducedMotion, crashed, activePack]);

  // 菜单调强度：live 生效，不重置雪堆与雪人
  useEffect(() => {
    runtimeRef.current?.setQuality(preference.intensity);
  }, [preference.intensity]);

  useEffect(() => {
    if (!showCanvas) return;
    const layer = layerRef.current;
    if (layer === null) return;
    // 主题切换只重建贴图与积雪缓存，world 不动。
    // 必须推迟到下一帧：html.dark-mode 由 ThemeContext 在祖先的 effect 里增删，
    // 而 React 的 effect 子先于父执行，此刻读到的还是上一个主题的色值 —— 深色切浅色后
    // 接触阴影仍取深色的 --app-surface-sunken，浅色底上就是聊天框顶边那根黑线。
    const frame = window.requestAnimationFrame(() => {
      runtimeRef.current?.setPalette(readSnowPalette(layer));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isDark, showCanvas]);

  return (
    <div ref={layerRef} className={styles.layer} data-pack={activePack.id}>
      {showCanvas ? (
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          aria-hidden="true"
          data-testid="ambient-snow-canvas"
        />
      ) : null}
      <AmbientToggle
        isOn={preference.enabled && !crashed}
        intensity={preference.intensity}
        onToggle={(next) => {
          setEnabled(next);
          // 崩溃后手动打开 = 用户显式意图：清标记并重试一次（design §21.2）
          if (next && crashed) {
            clearCrashed();
            setCrashed(false);
          }
        }}
        onIntensity={setIntensity}
      />
    </div>
  );
}

/**
 * 氛围层宿主（design §7.1）。
 *
 * 外面包 ErrorBoundary：渲染期异常只会让雪层消失，不会冒泡到聊天页。
 * 稳态零 React 重渲染（唯一例外是开关切换），运行状态都在 ref 里。
 */
export default function AmbientSnowLayer(props: AmbientSnowLayerProps) {
  return (
    <AmbientErrorBoundary>
      <AmbientSnowCanvas {...props} />
    </AmbientErrorBoundary>
  );
}
