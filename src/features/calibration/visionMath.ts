/**
 * Pure computer-vision telemetry geometry & image heuristics for MediaPipe
 * FaceLandmarker iris landmarks and BT.709 ambient luminance scoring.
 */

import type { CoveredEye, LightStatus } from "./types";

/** Biological mean adult horizontal human iris (limbus) diameter in mm. */
export const HUMAN_IRIS_DIAMETER_MM = 11.7;

/** Biological mean adult binocular inter-pupillary distance (IPD) in mm. */
export const MEAN_HUMAN_IPD_MM = 63.0;

/**
 * Relaxed normalized webcam face-center acceptance zone so standing back at
 * 160 cm+ (where laptop webcams frame heads near the upper half) never nags.
 */
export const FACE_CENTER_BOUNDS = {
  minX: 0.12,
  maxX: 0.88,
  minY: 0.1,
  maxY: 0.9,
} as const;

export type DistanceMeasurementSource = "iris" | "ipd" | "hybrid" | "none";

/** Default webcam horizontal focal-length factor (~62° horizontal FOV). */
export const DEFAULT_FOCAL_FACTOR_OF_WIDTH = 0.84;

export interface Point2D {
  x: number;
  y: number;
}

export interface BlendshapeEntry {
  categoryName: string;
  score: number;
}

export interface AmbientLightMetrics {
  score: number;
  status: LightStatus;
  meanLuma: number;
  darkFraction: number;
  glareFraction: number;
}

/**
 * MediaPipe FaceLandmarker 478-landmark indices (subject's anatomical coordinates
 * in the unmirrored camera frame).
 */
export const LANDMARK_INDICES = {
  // Anatomical Left Eye
  leftIrisCenter: 468,
  leftIrisRightEdge: 469,
  leftIrisLeftEdge: 471,
  leftEyeOuter: 33,
  leftEyeInner: 133,
  leftEyeUpper1: 160,
  leftEyeUpper2: 158,
  leftEyeLower1: 144,
  leftEyeLower2: 153,
  // Anatomical Right Eye
  rightIrisCenter: 473,
  rightIrisRightEdge: 474,
  rightIrisLeftEdge: 476,
  rightEyeInner: 362,
  rightEyeOuter: 263,
  rightEyeUpper1: 385,
  rightEyeUpper2: 387,
  rightEyeLower1: 380,
  rightEyeLower2: 373,
} as const;

export function distPx(a: Point2D, b: Point2D, width: number, height: number): number {
  const dx = (a.x - b.x) * width;
  const dy = (a.y - b.y) * height;
  return Math.hypot(dx, dy);
}

/**
 * Computes horizontal iris diameters (in video pixels) for left and right eyes.
 * Uses Euclidean distance across opposing horizontal iris-ring landmarks so minor
 * head roll does not foreshorten the measurement.
 */
export function measureIrisDiametersPx(
  landmarks: readonly Point2D[],
  videoWidth: number,
  videoHeight: number
): { leftPx: number | null; rightPx: number | null } {
  const lA = landmarks[LANDMARK_INDICES.leftIrisRightEdge];
  const lB = landmarks[LANDMARK_INDICES.leftIrisLeftEdge];
  const rA = landmarks[LANDMARK_INDICES.rightIrisRightEdge];
  const rB = landmarks[LANDMARK_INDICES.rightIrisLeftEdge];

  const leftPx = lA && lB ? distPx(lA, lB, videoWidth, videoHeight) : null;
  const rightPx = rA && rB ? distPx(rA, rB, videoWidth, videoHeight) : null;

  return {
    leftPx: leftPx !== null && leftPx > 3 ? leftPx : null,
    rightPx: rightPx !== null && rightPx > 3 ? rightPx : null,
  };
}

/**
 * Estimates camera horizontal focal length in pixels for a given stream width.
 * Scales proportionally when reference calibration occurred at a different width.
 */
export function resolveFocalLengthPx(
  videoWidth: number,
  calibratedFocalPx: number | null,
  referenceVideoWidth: number | null
): number {
  if (
    calibratedFocalPx &&
    calibratedFocalPx > 50 &&
    referenceVideoWidth &&
    referenceVideoWidth > 0
  ) {
    return calibratedFocalPx * (videoWidth / referenceVideoWidth);
  }
  return videoWidth * DEFAULT_FOCAL_FACTOR_OF_WIDTH;
}

/**
 * Computes camera focal length (in pixels) when user holds a reference position
 * (e.g., 50 cm / 500 mm) in front of the webcam.
 */
export function calibrateFocalLengthPx(
  irisDiameterPx: number,
  knownDistanceCm: number
): number {
  const knownDistanceMm = knownDistanceCm * 10;
  return (knownDistanceMm * irisDiameterPx) / HUMAN_IRIS_DIAMETER_MM;
}

/**
 * Computes viewing distance in centimeters using pinhole optics and the 11.7 mm
 * mean adult human iris diameter.
 */
export function irisPxToDistanceCm(
  irisDiameterPx: number,
  focalLengthPx: number
): number {
  if (irisDiameterPx <= 1 || focalLengthPx <= 1) {
    return 0;
  }
  const distanceMm = (focalLengthPx * HUMAN_IRIS_DIAMETER_MM) / irisDiameterPx;
  return distanceMm / 10;
}

/**
 * Measures horizontal inter-ocular / eye-center span in video pixels (~63 mm adult IPD).
 * Prefers iris center landmarks (468 / 473) and falls back to eye-corner midpoints.
 */
export function measureInterEyeSpanPx(
  landmarks: readonly Point2D[],
  videoWidth: number,
  videoHeight: number
): number | null {
  const lIris = landmarks[LANDMARK_INDICES.leftIrisCenter];
  const rIris = landmarks[LANDMARK_INDICES.rightIrisCenter];
  if (lIris && rIris) {
    const span = distPx(lIris, rIris, videoWidth, videoHeight);
    if (span > 8) return span;
  }

  const lOut = landmarks[LANDMARK_INDICES.leftEyeOuter];
  const lIn = landmarks[LANDMARK_INDICES.leftEyeInner];
  const rIn = landmarks[LANDMARK_INDICES.rightEyeInner];
  const rOut = landmarks[LANDMARK_INDICES.rightEyeOuter];
  if (!lOut || !lIn || !rIn || !rOut) return null;

  const leftCenter: Point2D = {
    x: (lOut.x + lIn.x) / 2,
    y: (lOut.y + lIn.y) / 2,
  };
  const rightCenter: Point2D = {
    x: (rIn.x + rOut.x) / 2,
    y: (rIn.y + rOut.y) / 2,
  };
  const span = distPx(leftCenter, rightCenter, videoWidth, videoHeight);
  return span > 8 ? span : null;
}

/**
 * Computes viewing distance in centimeters from binocular inter-eye span (~63 mm mean IPD).
 * Far more stable than 4-6 px iris diameter at 150-250 cm.
 */
export function ipdPxToDistanceCm(
  ipdPx: number,
  focalLengthPx: number
): number {
  if (ipdPx <= 2 || focalLengthPx <= 1) {
    return 0;
  }
  const distanceMm = (focalLengthPx * MEAN_HUMAN_IPD_MM) / ipdPx;
  return distanceMm / 10;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Hybrid near/far viewing-distance estimator (35 cm - 250 cm+):
 * - Close range (iris >= 10 px and <= 110 cm): uses high-precision iris diameter (11.7 mm).
 * - Far range (iris < 7 px or IPD distance >= 130 cm): uses rock-solid binocular IPD (63 mm).
 * - Transition band (7-10 px iris or 110-130 cm): blends smoothly with zero step jump.
 */
export function computeHybridDistanceCm(params: {
  irisPx: number | null;
  ipdPx: number | null;
  focalLengthPx: number;
}): { distanceCm: number | null; source: DistanceMeasurementSource } {
  const { irisPx, ipdPx, focalLengthPx } = params;
  const irisDistCm =
    irisPx !== null && irisPx > 3
      ? irisPxToDistanceCm(irisPx, focalLengthPx)
      : null;
  const ipdDistCm =
    ipdPx !== null && ipdPx > 8
      ? ipdPxToDistanceCm(ipdPx, focalLengthPx)
      : null;

  if (irisDistCm === null && ipdDistCm === null) {
    return { distanceCm: null, source: "none" };
  }
  if (ipdDistCm === null) {
    return { distanceCm: irisDistCm, source: "iris" };
  }
  if (irisDistCm === null) {
    return { distanceCm: ipdDistCm, source: "ipd" };
  }

  // Far-range lock: noisy small iris (< 7 px) or far distance (>= 130 cm) -> pure IPD
  if ((irisPx ?? 0) < 7 || ipdDistCm >= 130) {
    return { distanceCm: ipdDistCm, source: "ipd" };
  }
  // Close-range lock: crisp iris (>= 10 px) and within 110 cm -> pure iris
  if ((irisPx ?? 0) >= 10 && irisDistCm <= 110 && ipdDistCm <= 110) {
    return { distanceCm: irisDistCm, source: "iris" };
  }

  // Smooth linear blend across 7..10 px iris / 110..130 cm distance
  const wIrisPx = clamp01(((irisPx ?? 0) - 7) / 3);
  const wDist = clamp01((130 - ipdDistCm) / 20);
  const irisWeight = Math.min(wIrisPx, wDist);
  const blended = irisWeight * irisDistCm + (1 - irisWeight) * ipdDistCm;

  if (irisWeight <= 0) return { distanceCm: ipdDistCm, source: "ipd" };
  if (irisWeight >= 1) return { distanceCm: irisDistCm, source: "iris" };
  return { distanceCm: blended, source: "hybrid" };
}

/**
 * Returns true if a normalized landmark coordinate sits inside the relaxed
 * far-range framing box (x in [0.12, 0.88], y in [0.10, 0.90]).
 */
export function isPointInRelaxedFaceZone(pt: Point2D): boolean {
  return (
    Number.isFinite(pt.x) &&
    Number.isFinite(pt.y) &&
    pt.x >= FACE_CENTER_BOUNDS.minX &&
    pt.x <= FACE_CENTER_BOUNDS.maxX &&
    pt.y >= FACE_CENTER_BOUNDS.minY &&
    pt.y <= FACE_CENTER_BOUNDS.maxY
  );
}

/**
 * Checks whether the subject's eyes/face midpoint sits within the relaxed
 * framing box so laptop webcams viewing a standing user at 160 cm+ accept
 * upper-half placement immediately without nagging "Center your face".
 */
export function isFaceWithinRelaxedBounds(
  landmarks: readonly Point2D[]
): boolean {
  const lIris = landmarks[LANDMARK_INDICES.leftIrisCenter];
  const rIris = landmarks[LANDMARK_INDICES.rightIrisCenter];
  if (lIris && rIris) {
    return isPointInRelaxedFaceZone({
      x: (lIris.x + rIris.x) / 2,
      y: (lIris.y + rIris.y) / 2,
    });
  }

  const lOut = landmarks[LANDMARK_INDICES.leftEyeOuter];
  const lIn = landmarks[LANDMARK_INDICES.leftEyeInner];
  const rIn = landmarks[LANDMARK_INDICES.rightEyeInner];
  const rOut = landmarks[LANDMARK_INDICES.rightEyeOuter];
  if (lOut && lIn && rIn && rOut) {
    return isPointInRelaxedFaceZone({
      x: (lOut.x + lIn.x + rIn.x + rOut.x) / 4,
      y: (lOut.y + lIn.y + rIn.y + rOut.y) / 4,
    });
  }

  const noseTip = landmarks[1];
  if (noseTip) {
    return isPointInRelaxedFaceZone(noseTip);
  }
  return true;
}

/**
 * Exponential Moving Average (EMA) filter with spike clamp to smooth webcam
 * distance telemetry without introducing sluggish lag.
 */
export function smoothDistanceEma(
  prevCm: number | null,
  nextCm: number,
  alpha = 0.22
): number {
  const clampedNext = Math.max(20, Math.min(350, nextCm));
  if (prevCm === null || !Number.isFinite(prevCm)) {
    return clampedNext;
  }
  // Dampen improbable single-frame jumps > 40%
  const ratio = clampedNext / prevCm;
  const boundedNext =
    ratio > 1.4 ? prevCm * 1.15 : ratio < 0.6 ? prevCm * 0.85 : clampedNext;
  return prevCm + alpha * (boundedNext - prevCm);
}

/**
 * Computes Eye Aspect Ratio (EAR) from 6 eyelid landmarks to detect squinting
 * independently of (and complementing) MediaPipe blendshapes.
 */
export function computeEyeAspectRatio(
  landmarks: readonly Point2D[],
  side: "left" | "right",
  videoWidth: number,
  videoHeight: number
): number | null {
  const idx =
    side === "left"
      ? {
          outer: LANDMARK_INDICES.leftEyeOuter,
          inner: LANDMARK_INDICES.leftEyeInner,
          u1: LANDMARK_INDICES.leftEyeUpper1,
          u2: LANDMARK_INDICES.leftEyeUpper2,
          l1: LANDMARK_INDICES.leftEyeLower1,
          l2: LANDMARK_INDICES.leftEyeLower2,
        }
      : {
          outer: LANDMARK_INDICES.rightEyeOuter,
          inner: LANDMARK_INDICES.rightEyeInner,
          u1: LANDMARK_INDICES.rightEyeUpper1,
          u2: LANDMARK_INDICES.rightEyeUpper2,
          l1: LANDMARK_INDICES.rightEyeLower1,
          l2: LANDMARK_INDICES.rightEyeLower2,
        };

  const outer = landmarks[idx.outer];
  const inner = landmarks[idx.inner];
  const u1 = landmarks[idx.u1];
  const u2 = landmarks[idx.u2];
  const l1 = landmarks[idx.l1];
  const l2 = landmarks[idx.l2];

  if (!outer || !inner || !u1 || !u2 || !l1 || !l2) {
    return null;
  }

  const horizontal = distPx(outer, inner, videoWidth, videoHeight);
  if (horizontal < 2) return null;

  const vertical1 = distPx(u1, l1, videoWidth, videoHeight);
  const vertical2 = distPx(u2, l2, videoWidth, videoHeight);
  return (vertical1 + vertical2) / (2 * horizontal);
}

export function getBlendshapeScore(
  categories: readonly BlendshapeEntry[] | undefined,
  name: string
): number {
  if (!categories) return 0;
  for (const item of categories) {
    if (item.categoryName === name) {
      return item.score;
    }
  }
  return 0;
}

/**
 * Analyzes an RGBA downsampled video frame buffer using BT.709 relative luma
 * to produce a 0-100 ambient lighting score and qualitative warning status.
 */
export function analyzeAmbientLight(rgba: Uint8ClampedArray): AmbientLightMetrics {
  const pixelCount = Math.floor(rgba.length / 4);
  if (pixelCount === 0) {
    return {
      score: 50,
      status: "dim",
      meanLuma: 120,
      darkFraction: 0,
      glareFraction: 0,
    };
  }

  let sumLuma = 0;
  let darkCount = 0;
  let glareCount = 0;

  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i] ?? 0;
    const g = rgba[i + 1] ?? 0;
    const b = rgba[i + 2] ?? 0;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sumLuma += y;
    if (y < 40) darkCount++;
    if (y > 240) glareCount++;
  }

  const meanLuma = sumLuma / pixelCount;
  const darkFraction = darkCount / pixelCount;
  const glareFraction = glareCount / pixelCount;

  // Ideal clinical ambient exposure roughly 105-185 luma with minimal clipped pixels
  let score = 100;
  if (meanLuma < 105) {
    score -= ((105 - meanLuma) / 105) * 78;
  } else if (meanLuma > 185) {
    score -= ((meanLuma - 185) / 70) * 65;
  }

  score -= darkFraction * 20;
  score -= glareFraction * 38;
  score = Math.round(Math.max(0, Math.min(100, score)));

  let status: LightStatus = "optimal";
  if (meanLuma < 52 || darkFraction > 0.65) {
    status = "dark";
  } else if (meanLuma > 218 || glareFraction > 0.28) {
    status = "glare";
  } else if (meanLuma < 85 || score < 60) {
    status = "dim";
  }

  return { score, status, meanLuma, darkFraction, glareFraction };
}

/**
 * Computes mean luma and contrast (standard deviation) inside a normalized
 * bounding box around an eye landmark region to detect palm/card occlusion.
 */
function sampleEyeRegionStats(
  rgba: Uint8ClampedArray,
  frameWidth: number,
  frameHeight: number,
  center: Point2D,
  boxRadiusNorm: number
): { mean: number; std: number } | null {
  const cx = center.x * frameWidth;
  const cy = center.y * frameHeight;
  const rx = Math.max(2, Math.round(boxRadiusNorm * frameWidth));
  const ry = Math.max(2, Math.round(boxRadiusNorm * frameHeight * (frameWidth / frameHeight) * 0.75));

  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(frameWidth - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(frameHeight - 1, Math.ceil(cy + ry));

  let n = 0;
  let sum = 0;
  let sumSq = 0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = (y * frameWidth + x) * 4;
      const luma =
        0.2126 * (rgba[idx] ?? 0) +
        0.7152 * (rgba[idx + 1] ?? 0) +
        0.0722 * (rgba[idx + 2] ?? 0);
      sum += luma;
      sumSq += luma * luma;
      n++;
    }
  }

  if (n < 4) return null;
  const mean = sum / n;
  const variance = Math.max(0, sumSq / n - mean * mean);
  return { mean, std: Math.sqrt(variance) };
}

/**
 * Heuristic detector for monocular eye covering (palm, card, patch, or firmly closed eye).
 * Combines blendshape blink asymmetry with local eye-ROI contrast & brightness drop.
 */
export function detectCoveredEye(
  landmarks: readonly Point2D[],
  blinkLeft: number,
  blinkRight: number,
  frameRgba: Uint8ClampedArray | null,
  frameWidth: number,
  frameHeight: number
): CoveredEye {
  // Primary: strong asymmetric blink / eyelid closure
  if (blinkLeft > 0.68 && blinkRight < 0.35) {
    return "left";
  }
  if (blinkRight > 0.68 && blinkLeft < 0.35) {
    return "right";
  }

  // Secondary: ROI texture contrast & luminance asymmetry (hand or white card occluder)
  if (frameRgba && frameWidth > 0 && frameHeight > 0) {
    const leftCenter = landmarks[LANDMARK_INDICES.leftIrisCenter];
    const rightCenter = landmarks[LANDMARK_INDICES.rightIrisCenter];
    const lOuter = landmarks[LANDMARK_INDICES.leftEyeOuter];
    const lInner = landmarks[LANDMARK_INDICES.leftEyeInner];

    if (leftCenter && rightCenter && lOuter && lInner) {
      const eyeSpan = Math.hypot(lOuter.x - lInner.x, lOuter.y - lInner.y);
      const radius = Math.max(0.025, Math.min(0.09, eyeSpan * 0.75));
      const leftStats = sampleEyeRegionStats(
        frameRgba,
        frameWidth,
        frameHeight,
        leftCenter,
        radius
      );
      const rightStats = sampleEyeRegionStats(
        frameRgba,
        frameWidth,
        frameHeight,
        rightCenter,
        radius
      );

      if (leftStats && rightStats) {
        const lumaDiff = Math.abs(leftStats.mean - rightStats.mean);
        const stdRatioLeftLow = rightStats.std > 10 && leftStats.std < rightStats.std * 0.48;
        const stdRatioRightLow = leftStats.std > 10 && rightStats.std < leftStats.std * 0.48;

        if (stdRatioLeftLow || (lumaDiff > 34 && leftStats.std < rightStats.std * 0.75)) {
          return "left";
        }
        if (stdRatioRightLow || (lumaDiff > 34 && rightStats.std < leftStats.std * 0.75)) {
          return "right";
        }
      }
    }
  }

  return "none";
}
