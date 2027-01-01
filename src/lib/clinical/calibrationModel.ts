/**
 * Pure TypeScript AI Prescription Calibration Flywheel Engine.
 *
 * Refines population Blendowske/Smith defocus curve parameters and computes
 * bounded personal diopter offsets from opt-in (estimated, actual Rx) pairs.
 * Zero DOM, React, or Supabase dependencies.
 */

import {
  computeVergenceCorrectionD,
  formatDiopter,
  logMarToDefocusMagnitudeD,
  roundToQuarterDiopter,
  type EyeDiopterEstimate,
} from "./diopterEstimator";

export const BASELINE_MODEL_VERSION = "v1.0-baseline";
export const BASELINE_BLENDOWSKE_K = 0.38;
export const MAX_PERSONAL_OFFSET_D = 0.5;

export interface CalibrationWeights {
  version: string;
  isActive: boolean;
  blendowskeK: number;
  biasOffsetD: number;
  sampleCount: number;
  maeDiopters: number | null;
  within050dPct: number | null;
  createdAt: string;
}

export const DEFAULT_CALIBRATION_WEIGHTS: CalibrationWeights = {
  version: BASELINE_MODEL_VERSION,
  isActive: true,
  blendowskeK: BASELINE_BLENDOWSKE_K,
  biasOffsetD: 0.0,
  sampleCount: 0,
  maeDiopters: null,
  within050dPct: null,
  createdAt: "2026-12-30T00:00:00.000Z",
};

export interface PersonalOffsetPair {
  estimatedSph: number;
  actualSph: number;
  createdAt?: string;
}

export interface TrainingPair {
  distanceLogMar: number;
  /** Optional actual/locked viewing distance in cm for vergence-corrected refitting. */
  distanceCm?: number | null;
  sign: -1 | 0 | 1;
  actualSph: number;
}

export interface CalibratedEstimateResult {
  rawSphDiopter: number;
  calibratedSphDiopter: number;
  formattedRawSph: string;
  formattedCalibratedSph: string;
  personalOffsetAppliedD: number;
  modelVersion: string;
  wasAdjusted: boolean;
}

export interface RefitModelResult {
  weights: CalibrationWeights;
  baselineMaeDiopters: number;
  baselineWithin050dPct: number;
  maeReductionD: number;
  predictions: Array<{
    actualSph: number;
    baselinePredSph: number;
    refitPredSph: number;
    distanceLogMar: number;
    sign: -1 | 0 | 1;
  }>;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Predicts raw signed spherical power from uncorrected distance LogMAR, resolved
 * sign, and active calibration weights.
 */
export function predictSphFromWeights(
  distanceLogMar: number,
  sign: -1 | 0 | 1,
  weights: Pick<CalibrationWeights, "blendowskeK" | "biasOffsetD">,
  distanceCm?: number | null
): number {
  const baseMag = logMarToDefocusMagnitudeD(distanceLogMar);
  const vergenceD =
    sign === -1 ? computeVergenceCorrectionD(distanceCm, distanceLogMar) : 0;
  const feature = sign === 0 ? 0 : sign * (baseMag / BASELINE_BLENDOWSKE_K);
  const raw =
    weights.blendowskeK * feature +
    (sign === -1 ? -vergenceD : 0) +
    weights.biasOffsetD;
  return clamp(raw, -12, 8);
}

/**
 * Computes a bounded, exponentially weighted personal diopter offset
 * (actualSph - estimatedSph), strictly clamped to [-0.50, +0.50] D for safety.
 * Pairs are sorted newest-first when `createdAt` is supplied; otherwise later
 * array items are treated as newer.
 */
export function computePersonalOffset(
  pairs: readonly PersonalOffsetPair[],
  decay = 0.72
): number {
  if (pairs.length === 0) return 0;

  const valid = pairs.filter(
    (p) => Number.isFinite(p.estimatedSph) && Number.isFinite(p.actualSph)
  );
  if (valid.length === 0) return 0;

  const ordered = valid.every((p) => Boolean(p.createdAt))
    ? [...valid].sort(
        (a, b) =>
          new Date(b.createdAt ?? 0).getTime() -
          new Date(a.createdAt ?? 0).getTime()
      )
    : [...valid].reverse(); // newest first

  let weightedSum = 0;
  let totalWeight = 0;

  for (let i = 0; i < ordered.length; i++) {
    const p = ordered[i];
    if (!p) continue;
    const residual = clamp(p.actualSph - p.estimatedSph, -2.5, 2.5);
    const w = Math.pow(clamp(decay, 0.2, 1), i);
    weightedSum += residual * w;
    totalWeight += w;
  }

  if (totalWeight <= 0) return 0;
  const rawMean = weightedSum / totalWeight;

  // Mild shrinkage when sample count is small (prevents overfitting a single noisy check)
  const shrinkage = ordered.length / (ordered.length + 1);
  const clamped = clamp(
    rawMean * shrinkage,
    -MAX_PERSONAL_OFFSET_D,
    MAX_PERSONAL_OFFSET_D
  );

  const rounded = Math.round(clamped * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Applies population curve calibration weights + bounded personal offset to an
 * EyeDiopterEstimate, preserving both raw and calibrated 0.25 D-rounded figures.
 */
export function applyCalibration(
  rawEstimate: EyeDiopterEstimate,
  distanceLogMar: number,
  weights: CalibrationWeights = DEFAULT_CALIBRATION_WEIGHTS,
  personalOffsetD = 0,
  distanceCm?: number | null
): CalibratedEstimateResult {
  const safeOffset = clamp(
    Number.isFinite(personalOffsetD) ? personalOffsetD : 0,
    -MAX_PERSONAL_OFFSET_D,
    MAX_PERSONAL_OFFSET_D
  );

  const isDefaultModel =
    Math.abs(weights.blendowskeK - BASELINE_BLENDOWSKE_K) < 1e-4 &&
    Math.abs(weights.biasOffsetD) < 1e-4;

  const modelPredicted = isDefaultModel
    ? rawEstimate.sphDiopter
    : predictSphFromWeights(distanceLogMar, rawEstimate.sign, weights, distanceCm);

  const calibratedSphDiopter = roundToQuarterDiopter(modelPredicted + safeOffset);
  const rawSphDiopter = roundToQuarterDiopter(rawEstimate.sphDiopter);

  return {
    rawSphDiopter,
    calibratedSphDiopter,
    formattedRawSph: formatDiopter(rawSphDiopter, rawEstimate.isOpenEndedPlus),
    formattedCalibratedSph: formatDiopter(
      calibratedSphDiopter,
      rawEstimate.isOpenEndedPlus && Math.abs(calibratedSphDiopter) >= 3.75
    ),
    personalOffsetAppliedD: safeOffset,
    modelVersion: weights.version,
    wasAdjusted: Math.abs(calibratedSphDiopter - rawSphDiopter) >= 0.25,
  };
}

function computeAccuracyMetrics(
  pairs: readonly TrainingPair[],
  weights: Pick<CalibrationWeights, "blendowskeK" | "biasOffsetD">
): { mae: number; within050Pct: number } {
  if (pairs.length === 0) return { mae: 0, within050Pct: 0 };

  let absSum = 0;
  let withinCount = 0;
  for (const p of pairs) {
    const pred = predictSphFromWeights(p.distanceLogMar, p.sign, weights, p.distanceCm);
    const err = Math.abs(pred - p.actualSph);
    absSum += err;
    if (err <= 0.5 + 1e-6) withinCount++;
  }

  return {
    mae: Number((absSum / pairs.length).toFixed(3)),
    within050Pct: Number(((withinCount / pairs.length) * 100).toFixed(1)),
  };
}

/**
 * Deterministic regularized least-squares fit of (blendowske_k, bias_offset_d)
 * minimizing MSE + ridge penalty toward the Blendowske baseline (0.38, 0.00).
 */
export function refitDefocusModel(
  trainingPairs: readonly TrainingPair[],
  options: { ridgeLambda?: number; nextVersion?: string } = {}
): RefitModelResult {
  const valid = trainingPairs.filter(
    (p) => Number.isFinite(p.distanceLogMar) && Number.isFinite(p.actualSph)
  );
  const lambda = options.ridgeLambda ?? 0.05;
  const baseline = {
    blendowskeK: BASELINE_BLENDOWSKE_K,
    biasOffsetD: 0.0,
  };

  if (valid.length < 2) {
    const baseMetrics = computeAccuracyMetrics(valid, baseline);
    return {
      weights: {
        ...DEFAULT_CALIBRATION_WEIGHTS,
        version: options.nextVersion ?? DEFAULT_CALIBRATION_WEIGHTS.version,
        sampleCount: valid.length,
        maeDiopters: valid.length > 0 ? baseMetrics.mae : null,
        within050dPct: valid.length > 0 ? baseMetrics.within050Pct : null,
        createdAt: new Date().toISOString(),
      },
      baselineMaeDiopters: baseMetrics.mae,
      baselineWithin050dPct: baseMetrics.within050Pct,
      maeReductionD: 0,
      predictions: valid.map((p) => {
        const pred = roundToQuarterDiopter(
          predictSphFromWeights(p.distanceLogMar, p.sign, baseline, p.distanceCm)
        );
        return {
          actualSph: p.actualSph,
          baselinePredSph: pred,
          refitPredSph: pred,
          distanceLogMar: p.distanceLogMar,
          sign: p.sign,
        };
      }),
    };
  }

  // Solve 2x2 ridge normal equations around prior (k0 = 0.38, b0 = 0.00)
  // Let deltaK = k - k0, deltaB = b - 0, residual r = y - k0 * x
  let sumX2 = 0;
  let sumX = 0;
  let sumXR = 0;
  let sumR = 0;
  const n = valid.length;

  for (const p of valid) {
    const baseMag = logMarToDefocusMagnitudeD(p.distanceLogMar);
    const vergenceD =
      p.sign === -1 ? computeVergenceCorrectionD(p.distanceCm, p.distanceLogMar) : 0;
    const x = p.sign === 0 ? 0 : p.sign * (baseMag / BASELINE_BLENDOWSKE_K);
    const r = p.actualSph - (BASELINE_BLENDOWSKE_K * x - vergenceD);
    sumX2 += x * x;
    sumX += x;
    sumXR += x * r;
    sumR += r;
  }

  const a11 = sumX2 + lambda;
  const a12 = sumX;
  const a22 = n + lambda;
  const det = a11 * a22 - a12 * a12;

  let blendowskeK = BASELINE_BLENDOWSKE_K;
  let biasOffsetD = 0;

  if (Math.abs(det) > 1e-9) {
    const deltaK = (a22 * sumXR - a12 * sumR) / det;
    const deltaB = (-a12 * sumXR + a11 * sumR) / det;
    blendowskeK = clamp(BASELINE_BLENDOWSKE_K + deltaK, 0.15, 0.85);
    biasOffsetD = clamp(deltaB, -1.5, 1.5);
  }

  const roundedK = Number(blendowskeK.toFixed(4));
  const roundedB = Number(biasOffsetD.toFixed(3));
  const fitParams = { blendowskeK: roundedK, biasOffsetD: roundedB };

  const baseMetrics = computeAccuracyMetrics(valid, baseline);
  const fitMetrics = computeAccuracyMetrics(valid, fitParams);

  const weights: CalibrationWeights = {
    version: options.nextVersion ?? `v1.${valid.length}-preview`,
    isActive: false,
    blendowskeK: roundedK,
    biasOffsetD: roundedB,
    sampleCount: valid.length,
    maeDiopters: fitMetrics.mae,
    within050dPct: fitMetrics.within050Pct,
    createdAt: new Date().toISOString(),
  };

  return {
    weights,
    baselineMaeDiopters: baseMetrics.mae,
    baselineWithin050dPct: baseMetrics.within050Pct,
    maeReductionD: Number((baseMetrics.mae - fitMetrics.mae).toFixed(3)),
    predictions: valid.map((p) => ({
      actualSph: p.actualSph,
      baselinePredSph: roundToQuarterDiopter(
        predictSphFromWeights(p.distanceLogMar, p.sign, baseline, p.distanceCm)
      ),
      refitPredSph: roundToQuarterDiopter(
        predictSphFromWeights(p.distanceLogMar, p.sign, fitParams, p.distanceCm)
      ),
      distanceLogMar: p.distanceLogMar,
      sign: p.sign,
    })),
  };
}
