/**
 * Pure BT.709 Ambient Workspace Glare & Circadian Blue-Light Eye-Safety Engine.
 * Zero DOM, React, or external dependencies.
 */

export interface EnvironmentInput {
  /** BT.709 mean luminance (0..255). */
  meanLuma: number;
  /** Fraction of pixels clipped above highlight threshold (0..1, e.g. >= 242). */
  glareClippedRatio: number;
  /** Local hour of day (0..23) for circadian blue-light sensitivity. */
  hourOfDay: number;
  /** Optional surround variance / dark-room factor (0..1, higher = stark contrast). */
  darkSurroundRatio?: number;
}

export interface EnvironmentSafetyResult {
  score: number;
  band: "Optimal" | "Caution" | "Strain Risk";
  circadianRisk: "Low" | "Moderate" | "High Nighttime Blue-Light Risk";
  glarePercent: number;
  tips: string[];
}

/**
 * Computes workspace eye-safety score (0–100) from frame luminance, highlight glare,
 * dark-surround contrast, and circadian night-time blue-light sensitivity.
 */
export function evaluateWorkspaceEnvironment(
  input: EnvironmentInput
): EnvironmentSafetyResult {
  const meanLuma = Math.max(0, Math.min(255, input.meanLuma));
  const glareRatio = Math.max(0, Math.min(1, input.glareClippedRatio));
  const hour = ((Math.floor(input.hourOfDay) % 24) + 24) % 24;
  const darkSurround =
    input.darkSurroundRatio !== undefined
      ? Math.max(0, Math.min(1, input.darkSurroundRatio))
      : meanLuma < 55
        ? 0.75
        : meanLuma < 85
          ? 0.35
          : 0.08;

  let score = 100;
  const tips: string[] = [];

  // Optimal ambient room luminance sits roughly 95..185 (BT.709 0..255)
  if (meanLuma < 65) {
    const penalty = Math.min(36, Math.round((65 - meanLuma) * 0.65));
    score -= penalty;
    tips.push("Add warm bias lighting behind your screen to reduce dark-room pupil strain.");
  } else if (meanLuma > 205) {
    const penalty = Math.min(22, Math.round((meanLuma - 205) * 0.45));
    score -= penalty;
    tips.push("Soften harsh ambient brightness or draw blinds slightly to balance contrast.");
  }

  // Highlight clipping glare penalty
  const glarePercent = Math.round(glareRatio * 1000) / 10;
  if (glareRatio > 0.04) {
    const glarePenalty = Math.min(35, Math.round((glareRatio - 0.04) * 140));
    score -= glarePenalty;
    tips.push("Reduce overhead glare or angle your monitor perpendicular to windows.");
  }

  // Dark surround stark monitor contrast penalty
  if (darkSurround > 0.55) {
    score -= 10;
  }

  // Circadian blue-light risk window: 21:00–05:00
  let circadianRisk: EnvironmentSafetyResult["circadianRisk"] = "Low";
  if (hour >= 21 || hour < 5) {
    circadianRisk = "High Nighttime Blue-Light Risk";
    score -= 16;
    tips.push("Enable Night Shift / Warm Display (≤ 3400 K) to protect melatonin & sleep.");
  } else if (hour >= 19 || hour < 7) {
    circadianRisk = "Moderate";
    score -= 6;
    tips.push("Consider warmer screen tone this evening for gentler visual comfort.");
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const band: EnvironmentSafetyResult["band"] =
    finalScore >= 78 ? "Optimal" : finalScore >= 52 ? "Caution" : "Strain Risk";

  if (tips.length === 0) {
    tips.push("Balanced lighting & low glare — keep the 20-20-20 break cadence going!");
  }

  return {
    score: finalScore,
    band,
    circadianRisk,
    glarePercent,
    tips,
  };
}

/**
 * Samples an ImageData buffer with BT.709 coefficients to measure mean luminance
 * and clipped specular highlight fraction (glare).
 */
export function sampleFrameLighting(
  data: Uint8ClampedArray,
  stride = 16
): { meanLuma: number; glareClippedRatio: number } {
  const step = Math.max(4, stride);
  let sum = 0;
  let clipped = 0;
  let count = 0;

  for (let i = 0; i + 2 < data.length; i += step) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sum += luma;
    if (luma >= 242) clipped++;
    count++;
  }

  if (count === 0) {
    return { meanLuma: 0, glareClippedRatio: 0 };
  }
  return {
    meanLuma: sum / count,
    glareClippedRatio: clipped / count,
  };
}
