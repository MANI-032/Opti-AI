/**
 * Pure AI Face-Shape & PD Optical Frame-Fit math.
 * Computes facial proportions from MediaPipe FaceLandmarker ratios,
 * recommends matching silhouettes, maps PD (mm) to frame size notation,
 * and suggests high-index lens thinning based on estimated SPH diopters.
 * Zero DOM, React, or Three.js dependencies.
 */

export type FaceShape = "Oval" | "Round" | "Square" | "Heart";

export type FrameStyleId =
  | "wayfarer"
  | "rimless"
  | "round"
  | "aviator"
  | "cat-eye"
  | "cosmic-shield";

export interface FaceProportionsInput {
  /** Forehead width (arbitrary units, e.g. px or normalized). */
  foreheadWidth: number;
  /** Cheekbone (bizygomatic) width. */
  cheekboneWidth: number;
  /** Jawline width. */
  jawlineWidth: number;
  /** Vertical face height (hairline/brow to chin). */
  faceHeight: number;
}

export interface FaceShapeAnalysis {
  shape: FaceShape;
  ratioHeightToWidth: number;
  jawToCheekRatio: number;
  foreheadToJawRatio: number;
  recommendedFrames: readonly FrameStyleId[];
  summary: string;
}

export interface OpticalFrameSize {
  category: "Narrow" | "Medium" | "Wide";
  /** Standard ophthalmic notation: lensWidth-bridge-temple (mm). */
  notation: string;
  lensWidthMm: number;
  bridgeWidthMm: number;
  templeLengthMm: number;
  pdMm: number;
}

export interface LensThicknessAdvice {
  indexLabel: "1.50 Standard CR-39" | "1.60 Mid-Index Thin" | "1.67 High-Index Ultra-Thin";
  reason: string;
  maxAbsSph: number;
}

export const FRAME_STYLE_LABELS: Record<FrameStyleId, string> = {
  wayfarer: "Classic Wayfarer",
  rimless: "Rimless Titanium",
  round: "Round Scholar",
  aviator: "Aviator Gold",
  "cat-eye": "Cat-Eye Noir",
  "cosmic-shield": "Cosmic Shield",
};

/**
 * Classifies face shape cleanly into Oval, Round, Square, or Heart
 * using normalized anthropometric proportions.
 */
export function classifyFaceShape(input: FaceProportionsInput): FaceShapeAnalysis {
  const cheek = Math.max(1e-3, input.cheekboneWidth);
  const forehead = Math.max(1e-3, input.foreheadWidth);
  const jaw = Math.max(1e-3, input.jawlineWidth);
  const height = Math.max(1e-3, input.faceHeight);

  const ratioHeightToWidth = Number((height / cheek).toFixed(3));
  const jawToCheekRatio = Number((jaw / cheek).toFixed(3));
  const foreheadToJawRatio = Number((forehead / jaw).toFixed(3));

  // Heart: distinctly wider forehead/temples tapering down to a narrower chin/jaw
  if (foreheadToJawRatio >= 1.24) {
    return {
      shape: "Heart",
      ratioHeightToWidth,
      jawToCheekRatio,
      foreheadToJawRatio,
      recommendedFrames: ["rimless", "aviator", "round"],
      summary: "Wider forehead tapering toward chin — light rims and round bottoms balance nicely.",
    };
  }

  // Square: broad strong jawline nearly equal to cheekbones with shorter/medium height ratio
  if (jawToCheekRatio >= 0.87 && ratioHeightToWidth <= 1.38) {
    return {
      shape: "Square",
      ratioHeightToWidth,
      jawToCheekRatio,
      foreheadToJawRatio,
      recommendedFrames: ["round", "aviator", "cat-eye"],
      summary: "Defined jawline — soft curved round, aviator, or cat-eye rims soften crisp angles.",
    };
  }

  // Round: height close to cheekbone width with softer narrower jaw
  if (ratioHeightToWidth <= 1.22) {
    return {
      shape: "Round",
      ratioHeightToWidth,
      jawToCheekRatio,
      foreheadToJawRatio,
      recommendedFrames: ["wayfarer", "cat-eye", "cosmic-shield"],
      summary: "Soft balanced curves — structured angular frames add definition and crisp lines.",
    };
  }

  // Oval: versatile balanced proportion
  return {
    shape: "Oval",
    ratioHeightToWidth,
    jawToCheekRatio,
    foreheadToJawRatio,
    recommendedFrames: ["wayfarer", "aviator", "cosmic-shield"],
    summary: "Balanced proportions — almost every frame silhouette fits harmoniously.",
  };
}

/**
 * Maps measured or manual Pupillary Distance (mm) to standard optical frame sizing.
 */
export function computeOpticalFrameSize(pdMm: number): OpticalFrameSize {
  const clampedPd = Number.isFinite(pdMm)
    ? Math.max(50, Math.min(76, Math.round(pdMm * 2) / 2))
    : 63;

  if (clampedPd <= 59.5) {
    return {
      category: "Narrow",
      notation: "48-17-135",
      lensWidthMm: 48,
      bridgeWidthMm: 17,
      templeLengthMm: 135,
      pdMm: clampedPd,
    };
  }
  if (clampedPd <= 65.5) {
    return {
      category: "Medium",
      notation: "52-18-140",
      lensWidthMm: 52,
      bridgeWidthMm: 18,
      templeLengthMm: 140,
      pdMm: clampedPd,
    };
  }
  return {
    category: "Wide",
    notation: "56-19-145",
    lensWidthMm: 56,
    bridgeWidthMm: 19,
    templeLengthMm: 145,
    pdMm: clampedPd,
  };
}

/**
 * Recommends optical lens index thinning based on estimated spherical power (|SPH|).
 */
export function getLensThicknessAdvice(
  leftSphD: number,
  rightSphD: number
): LensThicknessAdvice {
  const maxAbsSph = Number(
    Math.max(
      Number.isFinite(leftSphD) ? Math.abs(leftSphD) : 0,
      Number.isFinite(rightSphD) ? Math.abs(rightSphD) : 0
    ).toFixed(2)
  );

  if (maxAbsSph >= 3.0) {
    return {
      indexLabel: "1.67 High-Index Ultra-Thin",
      reason: `Estimated power reaches ${maxAbsSph.toFixed(2)} D — 1.67 high-index reduces edge/center thickness by ~35%.`,
      maxAbsSph,
    };
  }
  if (maxAbsSph >= 1.5) {
    return {
      indexLabel: "1.60 Mid-Index Thin",
      reason: `Moderate power (${maxAbsSph.toFixed(2)} D) benefits from lighter 1.60 thin anti-reflective lenses.`,
      maxAbsSph,
    };
  }
  return {
    indexLabel: "1.50 Standard CR-39",
    reason: `Light power (${maxAbsSph.toFixed(2)} D) looks sleek and optically crisp in standard 1.50 lenses.`,
    maxAbsSph,
  };
}
