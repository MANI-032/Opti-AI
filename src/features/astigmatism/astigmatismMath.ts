/**
 * Pure optical math for radial astigmatism clock-dial screening (0°-180° in 15° steps).
 * Uses ophthalmic TABO axis notation (0°/180° horizontal, 90° vertical).
 * Zero DOM or React dependencies.
 */

export const ASTIGMATISM_MERIDIANS_DEG = [
  0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165,
] as const;

export type AstigmatismSeverity = "none" | "mild-possible" | "notable-possible";

export interface AstigmatismResult {
  allEqual: boolean;
  selectedMeridiansDeg: number[];
  /** Circular mean meridian that appeared darkest/sharpest (null if all equal). */
  sharpMeridianDeg: number | null;
  /** Estimated minus-cylinder blur axis perpendicular to the sharpest spoke. */
  estimatedAxisDeg: number | null;
  severity: AstigmatismSeverity;
  hasFlag: boolean;
  summary: string;
  completedAt: string;
}

/** Normalizes any angle in degrees into [0, 180). */
export function normalizeMeridian(deg: number): number {
  const mod = ((deg % 180) + 180) % 180;
  return mod === 180 ? 0 : mod;
}

/**
 * Computes the circular axial mean modulo 180° using doubled-angle trigonometry
 * so selecting 165° and 0° averages cleanly near 172° instead of 82.5°.
 */
export function computeAxialMeanDeg(anglesDeg: readonly number[]): number | null {
  if (anglesDeg.length === 0) return null;
  let sumSin = 0;
  let sumCos = 0;

  for (const angle of anglesDeg) {
    const rad2 = (normalizeMeridian(angle) * 2 * Math.PI) / 180;
    sumSin += Math.sin(rad2);
    sumCos += Math.cos(rad2);
  }

  if (Math.hypot(sumSin, sumCos) < 1e-6) {
    return normalizeMeridian(anglesDeg[0] ?? 0);
  }

  const meanRad2 = Math.atan2(sumSin, sumCos);
  const meanDeg = (meanRad2 * 180) / Math.PI / 2;
  return Math.round(normalizeMeridian(meanDeg));
}

/**
 * Given the sharpest/darkest meridian on a clock dial, computes the estimated
 * minus-cylinder axis perpendicular to that line.
 */
export function sharpLineToEstimatedAxis(sharpMeridianDeg: number): number {
  return normalizeMeridian(Math.round(sharpMeridianDeg) + 90);
}

/** Returns clock-face labels for a given TABO meridian angle. */
export function meridianToClockLabel(deg: number): string {
  const norm = normalizeMeridian(Math.round(deg / 15) * 15);
  const map: Record<number, string> = {
    0: "3–9 o'clock",
    15: "2:30–8:30",
    30: "2–8 o'clock",
    45: "1:30–7:30",
    60: "1–7 o'clock",
    75: "12:30–6:30",
    90: "12–6 o'clock",
    105: "11:30–5:30",
    120: "11–5 o'clock",
    135: "10:30–4:30",
    150: "10–4 o'clock",
    165: "9:30–3:30",
  };
  return map[norm] ?? `${norm}°`;
}

/**
 * Builds an SVG line segment endpoint pair on a circle of radius `r` around `(cx, cy)`
 * using ophthalmic TABO angle convention (0° horizontal, 90° vertical).
 */
export function meridianLineEndpoints(
  deg: number,
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number
): { x1: number; y1: number; x2: number; y2: number; x1b: number; y1b: number; x2b: number; y2b: number } {
  const rad = (deg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = -Math.sin(rad); // SVG Y points down
  return {
    x1: cx + dx * innerRadius,
    y1: cy + dy * innerRadius,
    x2: cx + dx * outerRadius,
    y2: cy + dy * outerRadius,
    x1b: cx - dx * innerRadius,
    y1b: cy - dy * innerRadius,
    x2b: cx - dx * outerRadius,
    y2b: cy - dy * outerRadius,
  };
}

export function evaluateAstigmatismResponse(
  allEqual: boolean,
  selectedMeridiansDeg: readonly number[]
): AstigmatismResult {
  const unique = Array.from(
    new Set(selectedMeridiansDeg.map((m) => normalizeMeridian(m)))
  ).sort((a, b) => a - b);

  if (allEqual || unique.length === 0) {
    return {
      allEqual: true,
      selectedMeridiansDeg: [],
      sharpMeridianDeg: null,
      estimatedAxisDeg: null,
      severity: "none",
      hasFlag: false,
      summary: "All dial lines appeared equally sharp — no astigmatism signal flagged.",
      completedAt: new Date().toISOString(),
    };
  }

  // If user selected nearly every spoke (>= 6), treat as diffuse/no clear single meridian
  if (unique.length >= 6) {
    return {
      allEqual: false,
      selectedMeridiansDeg: unique,
      sharpMeridianDeg: null,
      estimatedAxisDeg: null,
      severity: "mild-possible",
      hasFlag: true,
      summary:
        "Multiple spokes looked uneven. Consider an optometrist check to verify cylindrical focus.",
      completedAt: new Date().toISOString(),
    };
  }

  const sharpMeridianDeg = computeAxialMeanDeg(unique);
  const estimatedAxisDeg =
    sharpMeridianDeg !== null ? sharpLineToEstimatedAxis(sharpMeridianDeg) : null;
  const severity: AstigmatismSeverity =
    unique.length <= 2 ? "notable-possible" : "mild-possible";

  return {
    allEqual: false,
    selectedMeridiansDeg: unique,
    sharpMeridianDeg,
    estimatedAxisDeg,
    severity,
    hasFlag: true,
    summary:
      estimatedAxisDeg !== null
        ? `Lines near ${sharpMeridianDeg}° (${meridianToClockLabel(sharpMeridianDeg ?? 0)}) stood out — possible astigmatism near axis ${estimatedAxisDeg}°. Confirm with a licensed eye exam.`
        : "Uneven line sharpness noted — recommend a clinical astigmatism check.",
    completedAt: new Date().toISOString(),
  };
}
