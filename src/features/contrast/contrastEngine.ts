/**
 * Pure adaptive Weber contrast sensitivity screening staircase (rapid qCSF-style).
 * Uses a fixed suprathreshold Tumbling E so mild acuity blur does not confound
 * low-contrast sensitivity screening.
 * Zero DOM or React dependencies.
 */

import type { Orientation } from "@/lib/psychophysics/quest";

/** Weber contrast percentage levels spaced logarithmically (approx 0.2 logCS steps). */
export const CONTRAST_LEVELS_PERCENT = [
  100, 63, 40, 25, 16, 10, 6.3, 4, 2.5, 1.5,
] as const;

export interface ContrastTrial {
  trialNumber: number;
  levelIndex: number;
  contrastPercent: number;
  logCs: number;
  orientation: Orientation;
  responseOrientation: Orientation | null;
  correct: boolean;
  skipped: boolean;
  reactionTimeMs: number;
}

export type ContrastCategory =
  | "Excellent"
  | "Good"
  | "Slightly Reduced"
  | "Reduced";

export interface ContrastResult {
  thresholdPercent: number;
  logCs: number;
  category: ContrastCategory;
  trialsCompleted: number;
  reversals: number;
  stimulusLogMar: number;
  trials: ContrastTrial[];
  completedAt: string;
}

export interface ContrastConfig {
  minTrials: number;
  maxTrials: number;
  targetReversals: number;
}

export const DEFAULT_CONTRAST_CONFIG: ContrastConfig = {
  minTrials: 6,
  maxTrials: 12,
  targetReversals: 4,
};

/** Converts Weber contrast percentage (1.5..100) to Pelli-Robson logCS units. */
export function contrastPercentToLogCs(percent: number): number {
  const ratio = Math.max(0.005, Math.min(1, percent / 100));
  return Number((-Math.log10(ratio)).toFixed(2));
}

/**
 * Converts Weber contrast percentage on a pure white (#FFFFFF) background to
 * a CSS grayscale rgb() color string.
 */
export function weberContrastToCssColor(contrastPercent: number): string {
  const ratio = Math.max(0, Math.min(1, contrastPercent / 100));
  const channel = Math.round(255 * (1 - ratio));
  return `rgb(${channel}, ${channel}, ${channel})`;
}

/**
 * Picks a comfortable suprathreshold optotype LogMAR size so contrast errors
 * reflect contrast sensitivity rather than acuity blur.
 */
export function computeSuprathresholdLogMar(worseEyeLogMar: number | null): number {
  if (worseEyeLogMar === null || !Number.isFinite(worseEyeLogMar)) {
    return 0.7; // ~6/30 (20/100)
  }
  return Math.max(0.6, Math.min(1.1, Math.round((worseEyeLogMar + 0.35) * 100) / 100));
}

export function categorizeContrast(logCs: number): ContrastCategory {
  if (logCs >= 1.5) return "Excellent";
  if (logCs >= 1.2) return "Good";
  if (logCs >= 0.9) return "Slightly Reduced";
  return "Reduced";
}

/**
 * Transformed staircase for rapid 45-second screening:
 * - Drops 2 steps early after a correct answer while descending rapidly
 * - Switches to 1-step precision after the first reversal
 * - Steps 1 level easier on incorrect/skip (with a second-miss confirmation)
 */
export class ContrastStaircaseEngine {
  public readonly config: ContrastConfig;
  private readonly trials: ContrastTrial[] = [];
  private levelIndex = 2; // Start comfortable at 40% contrast
  private lastDirection: "down" | "up" | null = null;
  private readonly reversalIndices: number[] = [];
  private hasSeenFirstMiss = false;

  constructor(partialConfig: Partial<ContrastConfig> = {}) {
    this.config = { ...DEFAULT_CONTRAST_CONFIG, ...partialConfig };
  }

  public getCurrentLevel(): { levelIndex: number; contrastPercent: number; logCs: number } {
    const clampedIdx = Math.max(
      0,
      Math.min(CONTRAST_LEVELS_PERCENT.length - 1, this.levelIndex)
    );
    const pct = CONTRAST_LEVELS_PERCENT[clampedIdx] ?? 100;
    return {
      levelIndex: clampedIdx,
      contrastPercent: pct,
      logCs: contrastPercentToLogCs(pct),
    };
  }

  public recordTrial(
    correct: boolean,
    reactionTimeMs: number,
    orientation: Orientation,
    responseOrientation: Orientation | null,
    skipped = false
  ): ContrastTrial {
    const { levelIndex, contrastPercent, logCs } = this.getCurrentLevel();

    const trial: ContrastTrial = {
      trialNumber: this.trials.length + 1,
      levelIndex,
      contrastPercent,
      logCs,
      orientation,
      responseOrientation,
      correct,
      skipped,
      reactionTimeMs: Math.max(0, Math.round(reactionTimeMs)),
    };
    this.trials.push(trial);

    const maxIdx = CONTRAST_LEVELS_PERCENT.length - 1;
    let nextDirection: "down" | "up";

    if (correct) {
      // Harder (lower contrast = higher index)
      const step = !this.hasSeenFirstMiss && levelIndex < maxIdx - 1 ? 2 : 1;
      this.levelIndex = Math.min(maxIdx, levelIndex + step);
      nextDirection = "down";
    } else {
      // Easier (higher contrast = lower index)
      this.hasSeenFirstMiss = true;
      this.levelIndex = Math.max(0, levelIndex - 1);
      nextDirection = "up";
    }

    if (this.lastDirection !== null && this.lastDirection !== nextDirection) {
      this.reversalIndices.push(levelIndex);
    }
    this.lastDirection = nextDirection;

    return { ...trial };
  }

  public shouldStop(): boolean {
    const count = this.trials.length;
    if (count >= this.config.maxTrials) return true;
    if (count < this.config.minTrials) return false;
    if (this.reversalIndices.length >= this.config.targetReversals) return true;

    // Early ceiling exit if user cleanly passes lowest contrast (1.5%) twice
    const maxIdx = CONTRAST_LEVELS_PERCENT.length - 1;
    const recent = this.trials.slice(-2);
    if (
      recent.length === 2 &&
      recent.every((t) => t.levelIndex === maxIdx && t.correct)
    ) {
      return true;
    }

    // Early floor exit if user misses 100% contrast twice
    if (
      recent.length === 2 &&
      recent.every((t) => t.levelIndex === 0 && !t.correct)
    ) {
      return true;
    }

    return false;
  }

  public getTrials(): ContrastTrial[] {
    return this.trials.map((t) => ({ ...t }));
  }

  public getResult(stimulusLogMar: number): ContrastResult {
    let thresholdPct: number;

    if (this.reversalIndices.length >= 2) {
      // Geometric mean of last up to 4 reversal contrast percentages
      const sample = this.reversalIndices.slice(-4);
      const avgLog =
        sample.reduce((sum, idx) => {
          const pct = CONTRAST_LEVELS_PERCENT[idx] ?? 100;
          return sum + Math.log10(pct);
        }, 0) / sample.length;
      thresholdPct = Number(Math.pow(10, avgLog).toFixed(1));
    } else {
      // Fall back to hardest correctly answered level (or 100% if none)
      const correctTrials = this.trials.filter((t) => t.correct);
      if (correctTrials.length > 0) {
        thresholdPct = Math.min(...correctTrials.map((t) => t.contrastPercent));
      } else {
        thresholdPct = 100;
      }
    }

    const logCs = contrastPercentToLogCs(thresholdPct);
    return {
      thresholdPercent: thresholdPct,
      logCs,
      category: categorizeContrast(logCs),
      trialsCompleted: this.trials.length,
      reversals: this.reversalIndices.length,
      stimulusLogMar,
      trials: this.getTrials(),
      completedAt: new Date().toISOString(),
    };
  }
}
