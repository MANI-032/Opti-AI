/**
 * Pure ISO 8596 / ETDRS crowding bar & Landolt C geometric math.
 * Zero DOM dependencies so optical ratios are strictly unit-tested.
 */

export type OptotypeKind = "tumbling-e" | "landolt-c";

export interface CrowdingGeometry {
  optotypeSizePx: number;
  /** Stroke width of each crowding bar = 1/5 × optotype height. */
  barThicknessPx: number;
  /** Length of each crowding bar = 1.0 × optotype height. */
  barLengthPx: number;
  /** Separation gap between optotype edge and inner bar edge = 0.5 × optotype height. */
  separationPx: number;
  /** Total bounding box width/height including outer bars. */
  totalBoxPx: number;
}

/**
 * Computes exact ISO 8596 flanking crowding bar geometry around a 5-arcminute optotype:
 * - Bar thickness = height / 5 (1 arcmin equivalent)
 * - Bar length = height (5 arcmin)
 * - Edge-to-edge separation = 0.5 × height (2.5 arcmin)
 */
export function computeCrowdingBarGeometry(
  optotypeSizePx: number
): CrowdingGeometry {
  const safe =
    Number.isFinite(optotypeSizePx) && optotypeSizePx >= 6 ? optotypeSizePx : 6;
  const barThicknessPx = safe / 5;
  const barLengthPx = safe;
  const separationPx = safe * 0.5;
  const totalBoxPx = safe + 2 * (separationPx + barThicknessPx);

  return {
    optotypeSizePx: safe,
    barThicknessPx,
    barLengthPx,
    separationPx,
    totalBoxPx,
  };
}

/**
 * Computes ISO 8596 Landolt C ring dimensions inside a square box of side `sizePx`:
 * - Outer diameter = sizePx (5 units)
 * - Stroke width = sizePx / 5 (1 unit)
 * - Inner diameter = 3/5 × sizePx (3 units)
 * - Gap width = sizePx / 5 (1 unit)
 */
export function computeLandoltCGeometry(sizePx: number): {
  outerRadius: number;
  innerRadius: number;
  strokeWidth: number;
  midRadius: number;
  gapWidth: number;
} {
  const safe = Number.isFinite(sizePx) && sizePx >= 6 ? sizePx : 6;
  const strokeWidth = safe / 5;
  const outerRadius = safe / 2;
  const innerRadius = outerRadius - strokeWidth;
  const midRadius = outerRadius - strokeWidth / 2;
  return {
    outerRadius,
    innerRadius,
    strokeWidth,
    midRadius,
    gapWidth: strokeWidth,
  };
}
