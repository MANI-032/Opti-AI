/**
 * Pure TypeScript Gaze Calibration & Smooth-Pursuit Ocular Motor Analytics Engine.
 * Zero DOM, React, or external dependencies.
 */

export interface GazeCalibrationSample {
  /** Normalized iris horizontal position inside eye box (typically 0..1). */
  irisX: number;
  /** Normalized iris vertical position inside eye box (typically 0..1). */
  irisY: number;
  /** Known screen target horizontal coordinate (0..1). */
  targetX: number;
  /** Known screen target vertical coordinate (0..1). */
  targetY: number;
}

export interface AffineGazeModel {
  /** Predicted screenX = ax*irisX + bx*irisY + cx */
  ax: number;
  bx: number;
  cx: number;
  /** Predicted screenY = ay*irisX + by*irisY + cy */
  ay: number;
  by: number;
  cy: number;
  /** Training RMSE in normalized screen fraction (0..1). */
  rmse: number;
  sampleCount: number;
}

export interface PursuitSample {
  timestampMs: number;
  targetX: number;
  targetY: number;
  gazeX: number;
  gazeY: number;
}

export interface PursuitMetrics {
  sampleCount: number;
  /** Smooth Pursuit Accuracy score (0–100%). */
  accuracyPct: number;
  /** Mean Euclidean tracking error in normalized screen fraction (0..1). */
  meanErrorNorm: number;
  /** Mean tracking error approximated in visual degrees (~40° horizontal FOV). */
  meanErrorDeg: number;
  /** Fixation stability score (0–100) derived from radial dispersion (BCEA proxy). */
  fixationStabilityScore: number;
  /** Count of sudden saccadic velocity spikes exceeding threshold. */
  saccadicIntrusionCount: number;
  /** Smoothness rating band. */
  band: "Optimal" | "Steady" | "Developing";
}

export const CALIBRATION_TARGETS_5PT: ReadonlyArray<{
  id: string;
  label: string;
  x: number;
  y: number;
}> = [
  { id: "center", label: "Center Star", x: 0.5, y: 0.5 },
  { id: "tl", label: "Top Left", x: 0.16, y: 0.2 },
  { id: "tr", label: "Top Right", x: 0.84, y: 0.2 },
  { id: "bl", label: "Bottom Left", x: 0.16, y: 0.8 },
  { id: "br", label: "Bottom Right", x: 0.84, y: 0.8 },
];

/** Solves a 3×3 linear system using Gaussian elimination with partial pivoting. */
function solve3x3(
  A: [[number, number, number], [number, number, number], [number, number, number]],
  b: [number, number, number]
): [number, number, number] | null {
  const M = [
    [A[0][0], A[0][1], A[0][2], b[0]],
    [A[1][0], A[1][1], A[1][2], b[1]],
    [A[2][0], A[2][1], A[2][2], b[2]],
  ];

  for (let col = 0; col < 3; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col]![col]!);
    for (let r = col + 1; r < 3; r++) {
      const candidate = Math.abs(M[r]![col]!);
      if (candidate > maxVal) {
        maxVal = candidate;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-10) return null;
    if (pivotRow !== col) {
      const tmp = M[col]!;
      M[col] = M[pivotRow]!;
      M[pivotRow] = tmp;
    }

    const pivot = M[col]![col]!;
    for (let r = col + 1; r < 3; r++) {
      const factor = M[r]![col]! / pivot;
      for (let c = col; c < 4; c++) {
        M[r]![c] = M[r]![c]! - factor * M[col]![c]!;
      }
    }
  }

  const x: [number, number, number] = [0, 0, 0];
  for (let r = 2; r >= 0; r--) {
    let sum = M[r]![3]!;
    for (let c = r + 1; c < 3; c++) {
      sum -= M[r]![c]! * x[c]!;
    }
    x[r] = sum / M[r]![r]!;
  }
  return x;
}

/**
 * Fits a regularized (ridge) 2D affine mapping from iris ratios (irisX, irisY)
 * to normalized screen coordinates (targetX, targetY).
 */
export function fitAffineGazeModel(
  samples: readonly GazeCalibrationSample[],
  lambda = 0.0008
): AffineGazeModel {
  if (samples.length < 3) {
    // Identity fallback mapping when insufficient samples exist
    return {
      ax: 1,
      bx: 0,
      cx: 0,
      ay: 0,
      by: 1,
      cy: 0,
      rmse: 0,
      sampleCount: samples.length,
    };
  }

  let sXX = 0,
    sXY = 0,
    sX = 0,
    sYY = 0,
    sY = 0;
  const n = samples.length;
  let rXx = 0,
    rYx = 0,
    rTx = 0;
  let rXy = 0,
    rYy = 0,
    rTy = 0;

  for (const s of samples) {
    sXX += s.irisX * s.irisX;
    sXY += s.irisX * s.irisY;
    sX += s.irisX;
    sYY += s.irisY * s.irisY;
    sY += s.irisY;

    rXx += s.irisX * s.targetX;
    rYx += s.irisY * s.targetX;
    rTx += s.targetX;

    rXy += s.irisX * s.targetY;
    rYy += s.irisY * s.targetY;
    rTy += s.targetY;
  }

  const ATA: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ] = [
    [sXX + lambda, sXY, sX],
    [sXY, sYY + lambda, sY],
    [sX, sY, n + 1e-6],
  ];

  const wx = solve3x3(ATA, [rXx, rYx, rTx]);
  const wy = solve3x3(ATA, [rXy, rYy, rTy]);

  if (!wx || !wy) {
    return {
      ax: 1,
      bx: 0,
      cx: 0,
      ay: 0,
      by: 1,
      cy: 0,
      rmse: 0.25,
      sampleCount: n,
    };
  }

  let sqErrSum = 0;
  for (const s of samples) {
    const px = wx[0] * s.irisX + wx[1] * s.irisY + wx[2];
    const py = wy[0] * s.irisX + wy[1] * s.irisY + wy[2];
    sqErrSum += (px - s.targetX) ** 2 + (py - s.targetY) ** 2;
  }

  return {
    ax: wx[0],
    bx: wx[1],
    cx: wx[2],
    ay: wy[0],
    by: wy[1],
    cy: wy[2],
    rmse: Math.sqrt(sqErrSum / n),
    sampleCount: n,
  };
}

/** Projects live iris ratios onto clamped normalized screen coordinates (0..1). */
export function predictGazePoint(
  model: AffineGazeModel,
  irisX: number,
  irisY: number
): { x: number; y: number } {
  const x = model.ax * irisX + model.bx * irisY + model.cx;
  const y = model.ay * irisX + model.by * irisY + model.cy;
  return {
    x: Math.max(0.02, Math.min(0.98, x)),
    y: Math.max(0.02, Math.min(0.98, y)),
  };
}

/**
 * Generates target coordinates along a smooth horizontal sweep (0..0.38)
 * followed by a gentle Lissajous figure-8 orbital pursuit curve (0.38..1.0).
 */
export function computePursuitTarget(progress01: number): {
  x: number;
  y: number;
  phase: "horizontal" | "lissajous";
} {
  const t = Math.max(0, Math.min(1, progress01));
  if (t < 0.35) {
    const local = t / 0.35;
    return {
      x: 0.5 + 0.34 * Math.sin(local * Math.PI * 2),
      y: 0.5,
      phase: "horizontal",
    };
  }
  const local = (t - 0.35) / 0.65;
  return {
    x: 0.5 + 0.33 * Math.sin(local * Math.PI * 2),
    y: 0.5 + 0.25 * Math.sin(local * Math.PI * 4),
    phase: "lissajous",
  };
}

/**
 * Evaluates smooth pursuit tracking accuracy, fixation dispersion stability,
 * and sudden saccadic intrusion velocity spikes.
 */
export function analyzePursuitTrajectory(
  samples: readonly PursuitSample[],
  saccadeVelocityThreshold = 2.1 // normalized screen units / second
): PursuitMetrics {
  if (samples.length < 2) {
    return {
      sampleCount: samples.length,
      accuracyPct: 0,
      meanErrorNorm: 0,
      meanErrorDeg: 0,
      fixationStabilityScore: 0,
      saccadicIntrusionCount: 0,
      band: "Developing",
    };
  }

  let errorSum = 0;
  const errors: number[] = [];
  let saccadicIntrusionCount = 0;
  let lastIntrusionMs = -1000;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    const err = Math.hypot(s.gazeX - s.targetX, s.gazeY - s.targetY);
    errorSum += err;
    errors.push(err);

    if (i > 0) {
      const prev = samples[i - 1]!;
      const dtSec = (s.timestampMs - prev.timestampMs) / 1000;
      if (dtSec > 0.008 && dtSec < 0.5) {
        const gazeSpeed =
          Math.hypot(s.gazeX - prev.gazeX, s.gazeY - prev.gazeY) / dtSec;
        const targetSpeed =
          Math.hypot(s.targetX - prev.targetX, s.targetY - prev.targetY) / dtSec;
        const excessSpeed = gazeSpeed - targetSpeed;
        if (
          excessSpeed > saccadeVelocityThreshold &&
          s.timestampMs - lastIntrusionMs > 240
        ) {
          saccadicIntrusionCount++;
          lastIntrusionMs = s.timestampMs;
        }
      }
    }
  }

  const meanErrorNorm = errorSum / samples.length;
  // ~40 deg horizontal FOV across typical laptop viewport width
  const meanErrorDeg = meanErrorNorm * 40;
  const accuracyPct = Math.round(
    Math.max(0, Math.min(100, (1 - meanErrorNorm / 0.24) * 100))
  );

  // Fixation stability from standard deviation of tracking residuals
  const variance =
    errors.reduce((acc, e) => acc + (e - meanErrorNorm) ** 2, 0) / errors.length;
  const errSd = Math.sqrt(variance);
  const rawStability = (1 - errSd / 0.16) * 100 - saccadicIntrusionCount * 3.5;
  const fixationStabilityScore = Math.round(
    Math.max(0, Math.min(100, rawStability))
  );

  const band: PursuitMetrics["band"] =
    accuracyPct >= 78 && fixationStabilityScore >= 72
      ? "Optimal"
      : accuracyPct >= 55
        ? "Steady"
        : "Developing";

  return {
    sampleCount: samples.length,
    accuracyPct,
    meanErrorNorm: Number(meanErrorNorm.toFixed(4)),
    meanErrorDeg: Number(meanErrorDeg.toFixed(2)),
    fixationStabilityScore,
    saccadicIntrusionCount,
    band,
  };
}
