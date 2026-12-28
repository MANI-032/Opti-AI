/**
 * Pure TypeScript Bayesian QUEST Adaptive Psychophysics Engine (4-AFC).
 *
 * Uses an exact discrete posterior over LogMAR thresholds and selects each
 * next stimulus by minimizing expected posterior Shannon entropy.
 * Zero DOM, React, or external ML dependencies.
 */

export type Orientation = "right" | "down" | "left" | "up";

export const ORIENTATIONS: readonly Orientation[] = [
  "right",
  "down",
  "left",
  "up",
] as const;

export const ORIENTATION_DEGREES: Record<Orientation, number> = {
  right: 0,
  down: 90,
  left: 180,
  up: 270,
};

export const KEY_TO_ORIENTATION: Record<string, Orientation> = {
  ArrowRight: "right",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowUp: "up",
};

export interface QuestConfig {
  minLogMar: number;
  maxLogMar: number;
  stepLogMar: number;
  priorMean: number;
  priorSd: number;
  /** 4-AFC chance guess rate (default 0.25). */
  gamma: number;
  /** Lapse / finger-slip rate (default 0.02). */
  delta: number;
  /** Weibull slope in log10 (LogMAR) units (default 3.5). */
  beta: number;
  /** Horizontal threshold offset in LogMAR (default 0). */
  epsilon: number;
  /** Posterior SD convergence target (default 0.04 LogMAR). */
  targetSd: number;
  /** Minimum trials before stopping is permitted (default 12). */
  minTrials: number;
  /** Maximum trials per eye (default 22). */
  maxTrials: number;
  /** Adds slight near-optimal tie-breaking jitter to prevent predictability. */
  enableJitter: boolean;
  /** Entropy margin (bits) within which tie-breaking jitter is allowed. */
  jitterEntropyMarginBits: number;
  /** Optional physical-screen lower bound clamping presented stimuli to >= minStimulusLogMar. */
  minStimulusLogMar?: number;
}

export const DEFAULT_QUEST_CONFIG: QuestConfig = {
  minLogMar: -0.3,
  maxLogMar: 1.3,
  stepLogMar: 0.02,
  priorMean: 0.2,
  priorSd: 0.5,
  gamma: 0.25,
  delta: 0.02,
  beta: 3.5,
  epsilon: 0,
  targetSd: 0.04,
  minTrials: 12,
  maxTrials: 22,
  enableJitter: false,
  jitterEntropyMarginBits: 0.004,
};

export interface QuestTrialOptions {
  orientation?: Orientation;
  responseOrientation?: Orientation | null;
  skipped?: boolean;
  distanceCm?: number | null;
}

export interface QuestTrialRecord {
  trialNumber: number;
  stimulusLogMar: number;
  orientation: Orientation;
  responseOrientation: Orientation | null;
  correct: boolean;
  skipped: boolean;
  reactionTimeMs: number;
  posteriorMean: number;
  posteriorSd: number;
  posteriorMode: number;
  ciLow: number;
  ciHigh: number;
  entropyBits: number;
  distanceCm: number | null;
  isHesitation: boolean;
}

export type QuestStopReason = "running" | "converged" | "max_trials";

export interface QuestEstimate {
  mean: number;
  mode: number;
  sd: number;
  ciLow: number;
  ciHigh: number;
  ciHalfWidth: number;
  entropyBits: number;
  trialsCompleted: number;
  converged: boolean;
  shouldStop: boolean;
  stopReason: QuestStopReason;
  medianReactionTimeMs: number | null;
  hesitationCount: number;
}

export interface PosteriorPoint {
  logMar: number;
  probability: number;
}

/**
 * Weibull psychometric function parameterized in LogMAR (log10 visual angle).
 * Larger stimulusLogMar (bigger optotype) yields higher probability of correct response.
 */
export function psychometricWeibull(
  stimulusLogMar: number,
  thresholdLogMar: number,
  gamma = 0.25,
  delta = 0.02,
  beta = 3.5,
  epsilon = 0
): number {
  const power = beta * (stimulusLogMar - thresholdLogMar + epsilon);
  const exponent = Math.pow(10, Math.min(power, 12));
  const clamped = Math.min(exponent, 700);
  return 1 - delta - (1 - gamma - delta) * Math.exp(-clamped);
}

/** Uniformly samples a Tumbling E orientation for unbiased 4-AFC chance rate. */
export function randomOrientation(rng: () => number = Math.random): Orientation {
  const idx = Math.floor(rng() * ORIENTATIONS.length);
  return ORIENTATIONS[Math.max(0, Math.min(ORIENTATIONS.length - 1, idx))] ?? "right";
}

function roundGrid(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function buildGrid(min: number, max: number, step: number): number[] {
  const grid: number[] = [];
  const count = Math.round((max - min) / step);
  for (let i = 0; i <= count; i++) {
    grid.push(roundGrid(min + i * step));
  }
  return grid;
}

function normalize(weights: number[]): number[] {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) {
    sum += weights[i] ?? 0;
  }
  if (sum <= 0 || !Number.isFinite(sum)) {
    const uniform = 1 / weights.length;
    return weights.map(() => uniform);
  }
  return weights.map((w) => w / sum);
}

function shannonEntropyBits(probs: number[]): number {
  let h = 0;
  for (let i = 0; i < probs.length; i++) {
    const p = probs[i] ?? 0;
    if (p > 1e-15) {
      h -= p * Math.log2(p);
    }
  }
  return h;
}

function computeQuantile(
  grid: number[],
  probs: number[],
  targetCdf: number
): number {
  let cdf = 0;
  for (let i = 0; i < probs.length; i++) {
    const prevCdf = cdf;
    const p = probs[i] ?? 0;
    cdf += p;
    if (cdf >= targetCdf) {
      const currentX = grid[i] ?? 0;
      if (i === 0 || p <= 1e-12) {
        return currentX;
      }
      const prevX = grid[i - 1] ?? currentX;
      const frac = (targetCdf - prevCdf) / p;
      return prevX + Math.max(0, Math.min(1, frac)) * (currentX - prevX);
    }
  }
  return grid[grid.length - 1] ?? 0;
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? null;
  }
  const low = sorted[mid - 1] ?? 0;
  const high = sorted[mid] ?? 0;
  return (low + high) / 2;
}

function recomputeHesitationFlags(trials: QuestTrialRecord[]): number | null {
  const validRts = trials
    .filter((t) => !t.skipped && Number.isFinite(t.reactionTimeMs) && t.reactionTimeMs > 0)
    .map((t) => t.reactionTimeMs);

  const medianRt = computeMedian(validRts);
  if (medianRt === null || validRts.length < 3) {
    for (const trial of trials) {
      trial.isHesitation = trial.reactionTimeMs > 8000;
    }
    return medianRt;
  }

  const deviations = validRts.map((rt) => Math.abs(rt - medianRt));
  const mad = computeMedian(deviations) ?? 0;
  const robustScale = Math.max(400, 1.4826 * mad);
  const thresholdMs = Math.max(4500, medianRt + 3 * robustScale);

  for (const trial of trials) {
    trial.isHesitation = trial.reactionTimeMs > thresholdMs;
  }

  return medianRt;
}

/**
 * Exact discrete Bayesian QUEST adaptive estimator for visual acuity (LogMAR).
 */
export class QuestEngine {
  public readonly config: QuestConfig;
  public readonly grid: readonly number[];
  private readonly likelihood: number[][];
  private readonly prior: number[];
  private posterior: number[];
  private readonly trials: QuestTrialRecord[] = [];
  private readonly scratchCorrect: number[];
  private readonly scratchIncorrect: number[];

  constructor(partialConfig: Partial<QuestConfig> = {}) {
    this.config = { ...DEFAULT_QUEST_CONFIG, ...partialConfig };

    if (this.config.maxLogMar <= this.config.minLogMar) {
      throw new RangeError("maxLogMar must be greater than minLogMar");
    }
    if (this.config.stepLogMar <= 0) {
      throw new RangeError("stepLogMar must be > 0");
    }
    if (this.config.priorSd <= 0) {
      throw new RangeError("priorSd must be > 0");
    }

    const grid = buildGrid(
      this.config.minLogMar,
      this.config.maxLogMar,
      this.config.stepLogMar
    );
    this.grid = grid;

    const unnormPrior = grid.map((x) => {
      const z = (x - this.config.priorMean) / this.config.priorSd;
      return Math.exp(-0.5 * z * z);
    });
    this.prior = normalize(unnormPrior);
    this.posterior = [...this.prior];

    // Precompute Psi(stimulus, threshold) lookup matrix across the discrete grid
    this.likelihood = grid.map((stimulus) =>
      grid.map((threshold) =>
        psychometricWeibull(
          stimulus,
          threshold,
          this.config.gamma,
          this.config.delta,
          this.config.beta,
          this.config.epsilon
        )
      )
    );

    this.scratchCorrect = new Array<number>(grid.length).fill(0);
    this.scratchIncorrect = new Array<number>(grid.length).fill(0);
  }

  /** Returns the current nearest grid index for a stimulus LogMAR value. */
  private nearestIndex(logMar: number): number {
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < this.grid.length; i++) {
      const diff = Math.abs((this.grid[i] ?? 0) - logMar);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  /**
   * Computes expected posterior Shannon entropy (bits) if presenting stimulus at index `sIdx`.
   */
  private expectedPosteriorEntropy(sIdx: number): number {
    const row = this.likelihood[sIdx];
    if (!row) return Infinity;

    const n = this.grid.length;
    let pCorrect = 0;
    for (let t = 0; t < n; t++) {
      const pT = this.posterior[t] ?? 0;
      const l = row[t] ?? 0;
      const cVal = pT * l;
      this.scratchCorrect[t] = cVal;
      this.scratchIncorrect[t] = pT - cVal;
      pCorrect += cVal;
    }

    const pIncorrect = 1 - pCorrect;
    let entropy = 0;

    if (pCorrect > 1e-12) {
      let hC = 0;
      for (let t = 0; t < n; t++) {
        const p = (this.scratchCorrect[t] ?? 0) / pCorrect;
        if (p > 1e-15) {
          hC -= p * Math.log2(p);
        }
      }
      entropy += pCorrect * hC;
    }

    if (pIncorrect > 1e-12) {
      let hI = 0;
      for (let t = 0; t < n; t++) {
        const p = (this.scratchIncorrect[t] ?? 0) / pIncorrect;
        if (p > 1e-15) {
          hI -= p * Math.log2(p);
        }
      }
      entropy += pIncorrect * hI;
    }

    return entropy;
  }

  /**
   * Selects the next optimal stimulus LogMAR minimizing expected posterior entropy,
   * clamped above `config.minStimulusLogMar` so the optotype never collapses below
   * the display's physical Nyquist pixel limit.
   */
  public nextStimulus(rng: () => number = Math.random): number {
    const n = this.grid.length;
    const minStim = this.config.minStimulusLogMar ?? this.config.minLogMar;
    const minSIdx = this.grid.findIndex((g) => g >= minStim - 1e-6);
    const startIdx = minSIdx >= 0 ? minSIdx : n - 1;

    const entropies = new Array<number>(n).fill(Infinity);
    let bestEntropy = Infinity;
    let bestIdx = startIdx;

    for (let s = startIdx; s < n; s++) {
      const h = this.expectedPosteriorEntropy(s);
      entropies[s] = h;
      if (h < bestEntropy) {
        bestEntropy = h;
        bestIdx = s;
      }
    }

    if (this.config.enableJitter && this.trials.length > 0) {
      const margin = this.config.jitterEntropyMarginBits;
      const candidates: number[] = [];
      for (let s = startIdx; s < n; s++) {
        if ((entropies[s] ?? Infinity) <= bestEntropy + margin && Math.abs(s - bestIdx) <= 2) {
          candidates.push(s);
        }
      }
      if (candidates.length > 1) {
        const pick = Math.floor(rng() * candidates.length);
        bestIdx = candidates[Math.max(0, Math.min(candidates.length - 1, pick))] ?? bestIdx;
      }
    }

    return this.grid[bestIdx] ?? Math.max(this.config.priorMean, minStim);
  }

  /**
   * Detects when the user passed almost every trial at the display's smallest
   * renderable optotype floor (resolution ceiling hit).
   */
  public isAtResolutionCeiling(): boolean {
    const minStim = this.config.minStimulusLogMar;
    if (minStim === undefined || this.trials.length < 6) return false;
    const atFloor = this.trials.filter(
      (t) => t.stimulusLogMar <= minStim + 0.041
    );
    if (atFloor.length < 4) return false;
    const recentFloor = atFloor.slice(-5);
    const correctCount = recentFloor.filter((t) => t.correct).length;
    return correctCount / recentFloor.length >= 0.8;
  }

  /**
   * Performs an exact Bayesian posterior update for a completed trial response.
   */
  public update(
    stimulusLogMar: number,
    correct: boolean,
    reactionTimeMs: number,
    options: QuestTrialOptions = {}
  ): QuestTrialRecord {
    const sIdx = this.nearestIndex(stimulusLogMar);
    const snappedStimulus = this.grid[sIdx] ?? stimulusLogMar;
    const row = this.likelihood[sIdx] ?? [];

    const unnorm = this.posterior.map((pT, tIdx) => {
      const pCorr = row[tIdx] ?? this.config.gamma;
      const likelihood = correct ? pCorr : 1 - pCorr;
      return pT * likelihood;
    });

    this.posterior = normalize(unnorm);

    const summary = this.computePosteriorSummary();
    const record: QuestTrialRecord = {
      trialNumber: this.trials.length + 1,
      stimulusLogMar: snappedStimulus,
      orientation: options.orientation ?? "right",
      responseOrientation: options.responseOrientation ?? null,
      correct,
      skipped: options.skipped ?? false,
      reactionTimeMs: Math.max(0, Math.round(reactionTimeMs)),
      posteriorMean: summary.mean,
      posteriorSd: summary.sd,
      posteriorMode: summary.mode,
      ciLow: summary.ciLow,
      ciHigh: summary.ciHigh,
      entropyBits: summary.entropyBits,
      distanceCm: options.distanceCm ?? null,
      isHesitation: false,
    };

    this.trials.push(record);
    recomputeHesitationFlags(this.trials);
    return { ...record };
  }

  private computePosteriorSummary(): {
    mean: number;
    mode: number;
    sd: number;
    ciLow: number;
    ciHigh: number;
    entropyBits: number;
  } {
    let mean = 0;
    let modeIdx = 0;
    let maxP = -1;

    for (let i = 0; i < this.grid.length; i++) {
      const x = this.grid[i] ?? 0;
      const p = this.posterior[i] ?? 0;
      mean += x * p;
      if (p > maxP) {
        maxP = p;
        modeIdx = i;
      }
    }

    let variance = 0;
    for (let i = 0; i < this.grid.length; i++) {
      const diff = (this.grid[i] ?? 0) - mean;
      variance += (this.posterior[i] ?? 0) * diff * diff;
    }

    const sd = Math.sqrt(Math.max(0, variance));
    const gridArr = [...this.grid];
    const ciLow = computeQuantile(gridArr, this.posterior, 0.025);
    const ciHigh = computeQuantile(gridArr, this.posterior, 0.975);
    const entropyBits = shannonEntropyBits(this.posterior);

    return {
      mean,
      mode: this.grid[modeIdx] ?? mean,
      sd,
      ciLow,
      ciHigh,
      entropyBits,
    };
  }

  public getEstimate(): QuestEstimate {
    const summary = this.computePosteriorSummary();
    const trialsCompleted = this.trials.length;
    const converged =
      trialsCompleted >= this.config.minTrials &&
      summary.sd <= this.config.targetSd;
    const hitMax = trialsCompleted >= this.config.maxTrials;

    let stopReason: QuestStopReason = "running";
    if (converged) {
      stopReason = "converged";
    } else if (hitMax) {
      stopReason = "max_trials";
    }

    const validRts = this.trials
      .filter((t) => !t.skipped && Number.isFinite(t.reactionTimeMs) && t.reactionTimeMs > 0)
      .map((t) => t.reactionTimeMs);

    return {
      mean: summary.mean,
      mode: summary.mode,
      sd: summary.sd,
      ciLow: summary.ciLow,
      ciHigh: summary.ciHigh,
      ciHalfWidth: (summary.ciHigh - summary.ciLow) / 2,
      entropyBits: summary.entropyBits,
      trialsCompleted,
      converged,
      shouldStop: converged || hitMax,
      stopReason,
      medianReactionTimeMs: computeMedian(validRts),
      hesitationCount: this.trials.filter((t) => t.isHesitation).length,
    };
  }

  public getTrials(): QuestTrialRecord[] {
    return this.trials.map((t) => ({ ...t }));
  }

  public getPosterior(): PosteriorPoint[] {
    return this.grid.map((logMar, idx) => ({
      logMar,
      probability: this.posterior[idx] ?? 0,
    }));
  }

  public reset(): void {
    this.posterior = [...this.prior];
    this.trials.length = 0;
  }
}
