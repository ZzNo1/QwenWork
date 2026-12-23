/**
 * 取色：画布用到的所有颜色都从 CSS 变量读，这里是唯一真源（design §6 R4）。
 *
 * 代码里没有色值：变量定义在 `AmbientSnow.module.less`，由 `--app-*` 派生。
 * 宿主在 `html.dark-mode` 变化时重新调用 `readSnowPalette`。
 */

export interface SnowPalette {
  flake: string;
  /** 浅色主题的冷色投影：白底上白雪花靠它才看得见（design R8） */
  flakeShadow: string;
  pileTop: string;
  pileBottom: string;
  pileEdge: string;
  pileShadow: string;
  /** 雪球本体：上亮下暗的三段径向渐变（参照 winter-agent-v3.html） */
  ballLight: string;
  ballMid: string;
  ballDark: string;
  ballStroke: string;
  /** 雪球表面的雪粒 */
  ballSpeck: string;
  /** 雪人的眼睛 / 嘴 / 纽扣：两套主题下都取深色 */
  coal: string;
  coalHi: string;
  /** 胡萝卜鼻子：两段渐变 + 一条轮廓线 */
  carrotA: string;
  carrotB: string;
  carrotLine: string;
  /** 围巾：主体 / 暗条纹 / 高光 */
  scarf: string;
  scarfDark: string;
  scarfLight: string;
  /** 树枝手臂：亮面 / 暗面 */
  twig: string;
  twigDark: string;
  /** 腮红 */
  blush: string;
  /**
   * P4b 节日元素：全部可选，缺省时渲染层回落到已有雪色。
   * 这样冬天（无挂件 / 爆发 / 金片）不需要为这些变量负责。
   */
  hangingWire?: string;
  bulb?: string;
  bulbGlow?: string;
  lantern?: string;
  lanternDark?: string;
  lanternGold?: string;
  /** 金色亮片（元旦偶发 / 春节金箔） */
  gold?: string;
  goldShadow?: string;
  /** 爆发粒子颜色（5 个槽位，burst.colorIndex 取模） */
  burst?: readonly string[];
}

/** 变量缺失时的回落：背景色（灰度下仍能与雪区分） */
const FALLBACK_VARIABLE = "--app-bg";

const VARIABLES: Record<Exclude<keyof SnowPalette, "burst">, string> = {
  flake: "--cpd-snow-flake",
  flakeShadow: "--cpd-snow-flake-shadow",
  pileTop: "--cpd-snow-pile-top",
  pileBottom: "--cpd-snow-pile-bottom",
  pileEdge: "--cpd-snow-pile-edge",
  pileShadow: "--cpd-snow-pile-shadow",
  ballLight: "--cpd-snow-ball-light",
  ballMid: "--cpd-snow-ball-mid",
  ballDark: "--cpd-snow-ball-dark",
  ballStroke: "--cpd-snow-ball-stroke",
  ballSpeck: "--cpd-snow-ball-speck",
  coal: "--cpd-snow-coal",
  coalHi: "--cpd-snow-coal-hi",
  carrotA: "--cpd-snow-carrot-a",
  carrotB: "--cpd-snow-carrot-b",
  carrotLine: "--cpd-snow-carrot-line",
  scarf: "--cpd-snow-scarf",
  scarfDark: "--cpd-snow-scarf-dark",
  scarfLight: "--cpd-snow-scarf-light",
  twig: "--cpd-snow-twig",
  twigDark: "--cpd-snow-twig-dark",
  blush: "--cpd-snow-blush",
  hangingWire: "--cpd-ambient-hanging-wire",
  bulb: "--cpd-ambient-bulb",
  bulbGlow: "--cpd-ambient-bulb-glow",
  lantern: "--cpd-ambient-lantern",
  lanternDark: "--cpd-ambient-lantern-dark",
  lanternGold: "--cpd-ambient-lantern-gold",
  gold: "--cpd-ambient-gold",
  goldShadow: "--cpd-ambient-gold-shadow",
};

/** P4b 可选颜色：缺省时不写进 palette，渲染层自己回落 */
const OPTIONAL_VARIABLES: ReadonlyArray<keyof SnowPalette> = [
  "hangingWire",
  "bulb",
  "bulbGlow",
  "lantern",
  "lanternDark",
  "lanternGold",
  "gold",
  "goldShadow",
];

/**
 * 从挂载元素读当前主题下的雪色。
 *
 * 逐个变量回落而不是整体失败：少定义一个变量只影响那一处观感，
 * 不该让整层雪消失（test B2）。
 */
export function readSnowPalette(element: HTMLElement): SnowPalette {
  const style = window.getComputedStyle(element);
  const read = (variable: string): string =>
    style.getPropertyValue(variable).trim() ||
    style.getPropertyValue(FALLBACK_VARIABLE).trim();
  const readOptional = (variable: string): string =>
    style.getPropertyValue(variable).trim();

  const palette: SnowPalette = {
    flake: read(VARIABLES.flake),
    flakeShadow: read(VARIABLES.flakeShadow),
    pileTop: read(VARIABLES.pileTop),
    pileBottom: read(VARIABLES.pileBottom),
    pileEdge: read(VARIABLES.pileEdge),
    pileShadow: read(VARIABLES.pileShadow),
    ballLight: read(VARIABLES.ballLight),
    ballMid: read(VARIABLES.ballMid),
    ballDark: read(VARIABLES.ballDark),
    ballStroke: read(VARIABLES.ballStroke),
    ballSpeck: read(VARIABLES.ballSpeck),
    coal: read(VARIABLES.coal),
    coalHi: read(VARIABLES.coalHi),
    carrotA: read(VARIABLES.carrotA),
    carrotB: read(VARIABLES.carrotB),
    carrotLine: read(VARIABLES.carrotLine),
    scarf: read(VARIABLES.scarf),
    scarfDark: read(VARIABLES.scarfDark),
    scarfLight: read(VARIABLES.scarfLight),
    twig: read(VARIABLES.twig),
    twigDark: read(VARIABLES.twigDark),
    blush: read(VARIABLES.blush),
  };

  // 可选色：变量缺失就不写键，渲染层按已有雪色回落
  const optional = palette as unknown as Record<string, unknown>;
  for (const key of OPTIONAL_VARIABLES) {
    const value = readOptional(VARIABLES[key as keyof typeof VARIABLES]);
    if (value !== "") optional[key] = value;
  }
  const burst = [1, 2, 3, 4, 5].map((index) =>
    readOptional(`--cpd-ambient-burst-${index}`),
  );
  if (burst.every((color) => color !== "")) palette.burst = burst;

  return palette;
}
