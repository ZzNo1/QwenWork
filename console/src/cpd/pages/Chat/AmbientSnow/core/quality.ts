/**
 * 帧耗时降档判定（design §12 / §16.3，§0.13 Electron 优化修订）。
 *
 * 刻意不塞进 world：帧耗时是宿主在 rAF 里量出来的，core 只负责「看到这些耗时
 * 该不该降档」。这样 A20 可以在 jsdom 里直接单测，也不会让降档逻辑碰到粒子池
 * 重建（那会破坏 INV3 的零分配与 A17 的确定性）。
 *
 * 宿主用法：每帧 reportFrameCost(governor, 本帧耗时)；level 变了就
 * setQuality(world, governor.level)；overloaded 置位则走关闭路径。
 *
 * 四条独立的连续计数（互不挡路）：
 * - 降档：>8ms 连 30 帧 → 标准降轻档（先减粒子数，不跳帧）；
 * - 限帧：>12ms 连 30 帧 → 30fps（只在逼近 16.7ms 帧预算时才跳帧）；
 * - 过载：轻档下 >18ms 连 30 帧 → 建议宿主关闭；
 * - 恢复：<9ms 连 60 帧恢复 60fps；<3ms 连 120 帧恢复原档位。
 */
import {
  DOWNGRADE_STREAK_FRAMES,
  FRAME_COST_DOWNGRADE_MS,
  FRAME_COST_FPS_CAP_MS,
  FRAME_COST_OVERLOAD_MS,
  FRAME_COST_PACING_RECOVER_MS,
  FRAME_COST_RECOVER_MS,
  PACING_RECOVER_STREAK_FRAMES,
  RECOVER_STREAK_FRAMES,
} from "./config";
import type { QualityLevel } from "./types";

export interface FrameGovernor {
  level: QualityLevel;
  /** 降档前的档位，恢复时回到它 */
  baselineLevel: QualityLevel;
  fpsCap: 60 | 30;
  /** 连续 > 8ms 的帧数 */
  overStreak: number;
  /** 连续 > 12ms 的帧数 */
  capStreak: number;
  /** 连续 > 18ms 的帧数 */
  overloadStreak: number;
  /** 连续 < 3ms 的帧数 */
  underStreak: number;
  /** 连续 < 9ms 的帧数（帧率恢复用） */
  pacingStreak: number;
  /** 已降到底仍然超预算：建议宿主关闭（design §12） */
  overloaded: boolean;
}

export function createGovernor(level: QualityLevel): FrameGovernor {
  return {
    level,
    baselineLevel: level,
    fpsCap: 60,
    overStreak: 0,
    capStreak: 0,
    overloadStreak: 0,
    underStreak: 0,
    pacingStreak: 0,
    overloaded: false,
  };
}

export function reportFrameCost(governor: FrameGovernor, costMs: number): void {
  const wasLight = governor.level === "light";
  let downgraded = false;
  if (costMs > FRAME_COST_DOWNGRADE_MS) {
    governor.overStreak++;
    if (governor.overStreak >= DOWNGRADE_STREAK_FRAMES) {
      governor.overStreak = 0;
      if (governor.level === "standard") {
        governor.level = "light";
        downgraded = true;
      }
    }
  } else {
    governor.overStreak = 0;
  }

  if (costMs > FRAME_COST_FPS_CAP_MS) {
    governor.capStreak++;
    if (governor.capStreak >= DOWNGRADE_STREAK_FRAMES) governor.fpsCap = 30;
  } else {
    governor.capStreak = 0;
  }

  if (costMs > FRAME_COST_OVERLOAD_MS) {
    governor.overloadStreak++;
    if (
      governor.overloadStreak >= DOWNGRADE_STREAK_FRAMES &&
      wasLight &&
      governor.level === "light"
    ) {
      governor.overloaded = true;
    }
  } else {
    governor.overloadStreak = 0;
  }
  // 刚降到轻档时重新计过载帧数：要「轻档下仍连续 30 帧 >18ms」才关闭
  if (downgraded) governor.overloadStreak = 0;

  if (costMs < FRAME_COST_PACING_RECOVER_MS) {
    governor.pacingStreak++;
    if (governor.pacingStreak >= PACING_RECOVER_STREAK_FRAMES) {
      governor.fpsCap = 60;
    }
  } else {
    governor.pacingStreak = 0;
  }

  if (costMs < FRAME_COST_RECOVER_MS) {
    governor.underStreak++;
    if (governor.underStreak >= RECOVER_STREAK_FRAMES) {
      governor.underStreak = 0;
      governor.fpsCap = 60;
      if (!governor.overloaded) governor.level = governor.baselineLevel;
    }
  } else {
    governor.underStreak = 0;
  }
}
