/**
 * Research-backed refractive power (Diopter) estimation engine.
 *
 * Calibrated against published optometric uncorrected visual acuity vs.
 * spherical defocus relationships (Blendowske 2015, Ophthalmic Physiol Opt;
 * Smith 1991, Optom Vis Sci):
 *   LogMAR <= 0.05  ->  0.00 D  (Emmetropia)
 *   LogMAR  = 0.10  ->  0.25 D
 *   LogMAR  = 0.20  ->  0.50 D
 *   LogMAR  = 0.30  ->  0.75 D – 1.00 D
 *   LogMAR  = 0.50  ->  1.25 D – 1.50 D
 *   LogMAR  = 0.70  ->  1.75 D – 2.25 D
 *   LogMAR  = 1.00  ->  2.75 D – 3.50 D
 *   LogMAR >= 1.20  ->  3.75 D+
 *
 * Note: Distance acuity alone cannot reliably separate myopia (−) from
 * hyperopia (+). This estimator fuses Red-Green Duochrome preference,
 * Distance vs. Near (40 cm) acuity comparison, and age/symptom profile.
 * Strictly a screening estimate — never a medical prescription.
 */

import type { AstigmatismResult } from "@/features/astigmatism/astigmatismMath";

export type AgeBracket = "under-40" | "40-plus";
export type BlurSymptom = "clear" | "far" | "near" | "both";
export type DuochromeChoice = "red" | "green" | "equal" | "skipped";

export interface DuochromeResult {
  leftEye: DuochromeChoice;
  rightEye: DuochromeChoice;
  completedAt: string;
}

export interface NearVisionResult {
  nearLogMar: number;
  snellenMetric: string;
  snellenImperial: string;
  trialsCompleted: number;
  distanceCm: number;
  completedAt: string;
}

export type RefractiveConditionLabel =
  | "Normal / Emmetropia"
  | "Likely Mild Myopia"
  | "Likely Moderate Myopia"
  | "Likely High Myopia"
  | "Likely Mild Hyperopia"
  | "Likely Moderate Hyperopia"
  | "Likely Hyperopia / Presbyopia"
  | "Possible Presbyopia (Near)"
  | "Undetermined (Needs Exam)";

export interface EyeDiopterEstimate {
  /** Estimated spherical equivalent power in standard 0.25 D steps (negative = myopia, positive = hyperopia). */
  sphDiopter: number;
  /** True when power exceeds the top of the screening curve (e.g. -3.75 D+ / +3.75 D+). */
  isOpenEndedPlus: boolean;
  /** Formatted power string (e.g., "0.00 D", "−1.25 D", "+1.50 D", "−4.00 D+"). */
  formattedSph: string;
  /** Realistic quarter-diopter uncertainty bounds. */
  rangeLowD: number;
  rangeHighD: number;
  formattedRange: string;
  /** Optional near reading ADD estimate when distance is clear but near is blurry (e.g. +1.25 D). */
  nearAddDiopter: number | null;
  formattedAdd: string | null;
  /** Sign determination rationale. */
  sign: -1 | 0 | 1;
  signConfidence: "High" | "Moderate" | "Low";
  signBasis: string;
  conditionLabel: RefractiveConditionLabel;
  plainEnglishSummary: string;
  /** Astigmatism cylinder note integrated from radial clock dial. */
  cylinderNote: string;
  axisDeg: number | null;
}

export interface EstimateEyeDiopterInput {
  distanceLogMar: number;
  /** Actual mean or locked viewing distance in cm for finite-distance vergence (+1/d). */
  distanceCm?: number | null;
  posteriorSd?: number;
  duochrome?: DuochromeChoice | null;
  nearLogMar?: number | null;
  ageBracket?: AgeBracket | null;
  blurSymptom?: BlurSymptom | null;
  astigmatism?: AstigmatismResult | null;
  manualFallback?: boolean;
  hitResolutionCeiling?: boolean;
}

/** Piecewise anchor table matching published clinical optometry defocus curves. */
const DEFOCUS_ANCHORS: readonly [number, number][] = [
  [0.05, 0.0],
  [0.1, 0.25],
  [0.2, 0.5],
  [0.3, 0.875],
  [0.5, 1.375],
  [0.7, 2.0],
  [1.0, 3.0],
  [1.2, 4.0],
  [1.3, 4.5],
];

/** Rounds any diopter value to the standard clinical 0.25 D increment. */
export function roundToQuarterDiopter(diopter: number): number {
  const rounded = Math.round(diopter * 4) / 4;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Formats a spherical diopter value with clinical sign and 2 decimals
 * (e.g., "0.00 D", "−1.25 D", "+1.50 D", "−4.00 D+").
 */
export function formatDiopter(diopter: number, isOpenEndedPlus = false): string {
  const snapped = roundToQuarterDiopter(diopter);
  const absStr = Math.abs(snapped).toFixed(2);
  const suffix = isOpenEndedPlus && snapped !== 0 ? " D+" : " D";
  if (snapped === 0) return `0.00 D`;
  const sign = snapped > 0 ? "+" : "−";
  return `${sign}${absStr}${suffix}`;
}

/**
 * Converts uncorrected distance LogMAR to spherical defocus magnitude |D|
 * anchored to Blendowske (2015) / Smith (1991) clinical tables.
 */
export function logMarToDefocusMagnitudeD(logMar: number): number {
  if (!Number.isFinite(logMar) || logMar <= 0.05) {
    return 0;
  }

  // Smooth piecewise interpolation across published clinical anchor points
  for (let i = 1; i < DEFOCUS_ANCHORS.length; i++) {
    const prev = DEFOCUS_ANCHORS[i - 1];
    const curr = DEFOCUS_ANCHORS[i];
    if (!prev || !curr) continue;
    if (logMar <= curr[0]) {
      const t = (logMar - prev[0]) / (curr[0] - prev[0]);
      return prev[1] + t * (curr[1] - prev[1]);
    }
  }

  // Smooth extrapolation above 1.30 LogMAR scaled cleanly from 0.38 * (10^logMar - 1)
  const last = DEFOCUS_ANCHORS[DEFOCUS_ANCHORS.length - 1] ?? [1.3, 4.5];
  const formulaDelta = 0.38 * (Math.pow(10, logMar) - Math.pow(10, last[0]));
  return Math.min(8.0, last[1] + Math.max(0, formulaDelta * 0.45));
}

/**
 * Computes finite-distance optical vergence relief (+1 / dMeters) supplied by
 * a screen at viewing distance `distanceCm`, smoothly ramped between 0.06 and
 * 0.18 LogMAR so sharp 0.00–0.05 LogMAR eyes stay at 0.00 D.
 */
export function computeVergenceCorrectionD(
  distanceCm: number | null | undefined,
  distanceLogMar: number
): number {
  if (
    distanceCm === null ||
    distanceCm === undefined ||
    !Number.isFinite(distanceCm) ||
    distanceCm <= 0 ||
    !Number.isFinite(distanceLogMar) ||
    distanceLogMar <= 0.06
  ) {
    return 0;
  }
  const distanceMeters = distanceCm / 100;
  const rawVergenceD = Math.min(2.5, 1 / distanceMeters);
  const ramp = Math.max(0, Math.min(1, (distanceLogMar - 0.06) / (0.18 - 0.06)));
  return rawVergenceD * ramp;
}

function estimateNearAddDiopter(
  distanceLogMar: number,
  nearLogMar: number | null | undefined,
  ageBracket: AgeBracket | null | undefined
): number | null {
  if (nearLogMar === null || nearLogMar === undefined || !Number.isFinite(nearLogMar)) {
    return null;
  }
  const nearExcess = nearLogMar - Math.max(0, distanceLogMar);
  if (nearLogMar < 0.18 || nearExcess < 0.12) {
    return null;
  }
  const rawMag = logMarToDefocusMagnitudeD(nearLogMar - Math.max(0, distanceLogMar) * 0.35);
  const ageBoost = ageBracket === "40-plus" ? 0.25 : 0;
  const add = roundToQuarterDiopter(Math.max(0.75, Math.min(2.75, rawMag + ageBoost)));
  return add > 0 ? add : null;
}

/**
 * Resolves refractive sign (− myopia vs + hyperopia) by weighting Duochrome
 * preference, Distance vs. Near comparison, and quick symptom/age intake.
 */
function resolveRefractiveSign(params: {
  distanceLogMar: number;
  duochrome: DuochromeChoice | null;
  nearLogMar: number | null;
  ageBracket: AgeBracket | null;
  blurSymptom: BlurSymptom | null;
}): { sign: -1 | 1; confidence: "High" | "Moderate" | "Low"; basis: string } {
  const { distanceLogMar, duochrome, nearLogMar, ageBracket, blurSymptom } = params;
  let scoreMinus = 0;
  let scorePlus = 0;
  const reasons: string[] = [];

  // 1. Red-Green Duochrome test (ocular longitudinal chromatic aberration)
  if (duochrome === "red") {
    scoreMinus += 2.2;
    reasons.push("Red panel sharper (duochrome)");
  } else if (duochrome === "green") {
    scorePlus += 2.2;
    reasons.push("Green panel sharper (duochrome)");
  }

  // 2. Distance vs Near acuity comparison (40 cm) — ignore if near hit the 0.90 test cap
  if (nearLogMar !== null && Number.isFinite(nearLogMar)) {
    const nearHitFloor = nearLogMar >= 0.85;
    const diffDistMinusNear = distanceLogMar - nearLogMar;
    if (!nearHitFloor && diffDistMinusNear >= 0.15) {
      scoreMinus += 2.0;
      reasons.push("Near vision clearer than distance");
    } else if (diffDistMinusNear <= -0.1) {
      scorePlus += 2.0;
      reasons.push("Distance clearer than near");
    }
  }

  // 3. Age bracket & reported blur symptom
  if (blurSymptom === "far") {
    scoreMinus += 1.4;
    reasons.push("Far blur reported");
  } else if (blurSymptom === "near") {
    scorePlus += ageBracket === "40-plus" ? 2.1 : 1.5;
    reasons.push("Near reading blur reported");
  } else if (blurSymptom === "both" && ageBracket === "40-plus") {
    scorePlus += 0.9;
    reasons.push("Age 40+ with dual-distance blur");
  }

  if (ageBracket === "40-plus" && duochrome === "equal") {
    scorePlus += 0.6;
  }

  const net = scorePlus - scoreMinus;
  if (Math.abs(net) < 0.25) {
    // Population prior in young adults with uncorrected distance blur slightly favors myopia
    const defaultSign: -1 | 1 = ageBracket === "40-plus" ? 1 : -1;
    return {
      sign: defaultSign,
      confidence: "Low",
      basis:
        reasons.length > 0
          ? `${reasons.join(" · ")} (mixed cues — exam needed to confirm + vs −)`
          : "Based on distance blur alone — optometrist exam required to confirm + vs −",
    };
  }

  const absNet = Math.abs(net);
  const confidence: "High" | "Moderate" | "Low" =
    absNet >= 3.0 ? "High" : absNet >= 1.4 ? "Moderate" : "Low";

  return {
    sign: net > 0 ? 1 : -1,
    confidence,
    basis: reasons.join(" · "),
  };
}

export function estimateEyeDiopter(
  input: EstimateEyeDiopterInput
): EyeDiopterEstimate {
  const {
    distanceLogMar,
    distanceCm = null,
    posteriorSd = 0.04,
    duochrome = null,
    nearLogMar = null,
    ageBracket = null,
    blurSymptom = null,
    astigmatism = null,
    manualFallback = false,
    hitResolutionCeiling = false,
  } = input;

  const cylNote = astigmatism?.hasFlag
    ? astigmatism.estimatedAxisDeg !== null
      ? `Possible ${astigmatism.severity === "notable-possible" ? "Moderate" : "Mild"} · Axis ${astigmatism.estimatedAxisDeg}°`
      : "Possible uneven focus (verify CYL)"
    : astigmatism
      ? "None detected"
      : "Not screened";

  const axisDeg = astigmatism?.hasFlag ? astigmatism.estimatedAxisDeg : null;
  const nearAddDiopter = estimateNearAddDiopter(distanceLogMar, nearLogMar, ageBracket);
  const formattedAdd =
    nearAddDiopter !== null ? `+${nearAddDiopter.toFixed(2)} D ADD` : null;

  // Emmetropia / screen resolution ceiling
  if (hitResolutionCeiling || distanceLogMar <= 0.05) {
    if (nearAddDiopter !== null) {
      return {
        sphDiopter: 0,
        isOpenEndedPlus: false,
        formattedSph: "0.00 D",
        rangeLowD: -0.25,
        rangeHighD: 0.25,
        formattedRange: "Distance clear · Near reading help suggested",
        nearAddDiopter,
        formattedAdd,
        sign: 0,
        signConfidence: "Moderate",
        signBasis: "Distance sharp; near 40 cm check showed blur",
        conditionLabel: "Possible Presbyopia (Near)",
        plainEnglishSummary: `Your distance vision looks clear (0.00 D), while near reading at 40 cm showed blur — estimated reading boost around ${formattedAdd}.`,
        cylinderNote: cylNote,
        axisDeg,
      };
    }

    return {
      sphDiopter: 0,
      isOpenEndedPlus: false,
      formattedSph: "0.00 D",
      rangeLowD: 0,
      rangeHighD: 0.25,
      formattedRange: "Plano (±0.25 D)",
      nearAddDiopter: null,
      formattedAdd: null,
      sign: 0,
      signConfidence: hitResolutionCeiling ? "Moderate" : "High",
      signBasis: hitResolutionCeiling
        ? "Screen resolution limit reached at clear acuity"
        : "Uncorrected distance acuity within 6/6 reference",
      conditionLabel: "Normal / Emmetropia",
      plainEnglishSummary: hitResolutionCeiling
        ? "Clear vision down to your screen's smallest sharp letter (6/6 or better). Step back to 200 cm for even finer precision."
        : "Distance vision looks sharp with no significant lens power estimated.",
      cylinderNote: cylNote,
      axisDeg,
    };
  }

  const { sign, confidence, basis } = resolveRefractiveSign({
    distanceLogMar,
    duochrome,
    nearLogMar,
    ageBracket,
    blurSymptom,
  });

  // Finite-distance optical vergence (+1/d) cancels myopia during screen testing,
  // so add it back smoothly when resolving a myopic (−) estimate.
  const vergenceD =
    sign === -1 ? computeVergenceCorrectionD(distanceCm, distanceLogMar) : 0;
  const baseDefocusMag = logMarToDefocusMagnitudeD(distanceLogMar);
  const rawMag = Math.min(10.0, baseDefocusMag + vergenceD);
  const snappedMag = Math.max(0.25, roundToQuarterDiopter(rawMag));
  const isOpenEndedPlus = distanceLogMar >= 1.2 && rawMag >= 3.75;

  const sphDiopter = roundToQuarterDiopter(sign * snappedMag);

  // Realistic quarter-diopter uncertainty band widening slightly for higher powers / manual mode
  let spread = 0.25;
  if (snappedMag >= 2.0 || posteriorSd > 0.06 || manualFallback) {
    spread = 0.5;
  }
  const magLow = Math.max(0.0, roundToQuarterDiopter(snappedMag - spread));
  const magHigh = roundToQuarterDiopter(snappedMag + spread);

  const rangeLowD = roundToQuarterDiopter(sign === -1 ? -magHigh : magLow);
  const rangeHighD = roundToQuarterDiopter(sign === -1 ? -magLow : magHigh);
  const formattedRange = `${formatDiopter(rangeLowD)} to ${formatDiopter(rangeHighD)}${isOpenEndedPlus ? "+" : ""}`;

  let conditionLabel: RefractiveConditionLabel = "Undetermined (Needs Exam)";
  let plainEnglishSummary = "";

  if (sign === -1) {
    if (snappedMag <= 1.0) {
      conditionLabel = "Likely Mild Myopia";
      plainEnglishSummary =
        "Likely mild nearsightedness — road signs, subtitles, or distant board text may look slightly soft without glasses.";
    } else if (snappedMag <= 3.0) {
      conditionLabel = "Likely Moderate Myopia";
      plainEnglishSummary =
        "Likely moderate nearsightedness — distant objects likely appear noticeably blurry without corrective lenses.";
    } else {
      conditionLabel = "Likely High Myopia";
      plainEnglishSummary =
        "Likely stronger nearsightedness — an in-person refraction exam is strongly recommended to determine exact lens power.";
    }
  } else {
    if (ageBracket === "40-plus") {
      conditionLabel = "Likely Hyperopia / Presbyopia";
      plainEnglishSummary =
        "Signs suggest farsightedness or age-related focusing change — confirm both distance and reading power with an optometrist.";
    } else if (snappedMag <= 1.25) {
      conditionLabel = "Likely Mild Hyperopia";
      plainEnglishSummary =
        "Likely mild farsightedness — close-up reading or long screen sessions may cause mild eye strain.";
    } else {
      conditionLabel = "Likely Moderate Hyperopia";
      plainEnglishSummary =
        "Likely moderate farsightedness — an optometrist exam can confirm comfortable full-time or reading lenses.";
    }
  }

  return {
    sphDiopter,
    isOpenEndedPlus,
    formattedSph: formatDiopter(sphDiopter, isOpenEndedPlus),
    rangeLowD,
    rangeHighD,
    formattedRange,
    nearAddDiopter,
    formattedAdd,
    sign,
    signConfidence: confidence,
    signBasis: basis,
    conditionLabel,
    plainEnglishSummary,
    cylinderNote: cylNote,
    axisDeg,
  };
}
