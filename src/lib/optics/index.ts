/**
 * Pure deterministic optical math for clinical visual acuity rendering.
 * Zero DOM, React, or external library dependencies.
 */

export const ID1_CARD_WIDTH_MM = 85.6;
export const ID1_CARD_HEIGHT_MM = 53.98;
export const ID1_CARD_CORNER_RADIUS_MM = 3.18;

/** Standard Snellen/ETDRS optotype total height subtends 5 arcminutes at 0.00 LogMAR. */
export const OPTOTYPE_ARC_MINUTES = 5;
export const TUMBLING_E_GRID_UNITS = 5;
export const MM_PER_INCH = 25.4;

export const DEFAULT_MIN_LOGMAR = -0.3;
export const DEFAULT_MAX_LOGMAR = 1.3;

export interface SnellenEquivalent {
  metric: string;
  imperial: string;
  metricDenominator: number;
  imperialDenominator: number;
}

export interface ScreenCalibrationMetrics {
  /** CSS pixels per physical millimeter (boxWidthCssPx / 85.60). */
  pixelsPerMm: number;
  /** Physical device pixels per millimeter accounting for window.devicePixelRatio. */
  physicalPixelsPerMm: number;
  /** Equivalent physical display density in pixels per inch. */
  ppi: number;
  /** The devicePixelRatio observed at calibration time. */
  calibratedDpr: number;
}

export interface DiagonalCalibrationMetrics extends ScreenCalibrationMetrics {
  diagonalInches: number;
  equivalentCardWidthPx: number;
  equivalentCardHeightPx: number;
  method: "screen-diagonal";
}

export const MIN_SCREEN_DIAGONAL_INCHES = 4.0;
export const MAX_SCREEN_DIAGONAL_INCHES = 85.0;

/**
 * Computes calibrated screen density and equivalent ISO/IEC 7810 ID-1 card
 * pixel dimensions directly from a screen's physical diagonal size in inches.
 */
export function computeCalibrationFromScreenDiagonal(
  diagonalInches: number,
  screenWidthCss: number,
  screenHeightCss: number,
  dpr = 1
): DiagonalCalibrationMetrics {
  assertFinite(diagonalInches, "diagonalInches");
  assertFinite(screenWidthCss, "screenWidthCss");
  assertFinite(screenHeightCss, "screenHeightCss");
  assertFinite(dpr, "dpr");

  if (
    diagonalInches < MIN_SCREEN_DIAGONAL_INCHES ||
    diagonalInches > MAX_SCREEN_DIAGONAL_INCHES
  ) {
    throw new RangeError(
      `diagonalInches must be between ${MIN_SCREEN_DIAGONAL_INCHES} and ${MAX_SCREEN_DIAGONAL_INCHES}, received ${diagonalInches}`
    );
  }
  if (screenWidthCss <= 0 || screenHeightCss <= 0) {
    throw new RangeError("screenWidthCss and screenHeightCss must be > 0");
  }
  if (dpr <= 0) {
    throw new RangeError(`dpr must be > 0, received ${dpr}`);
  }

  const screenDiagonalCssPx = Math.hypot(screenWidthCss, screenHeightCss);
  const diagonalMm = diagonalInches * MM_PER_INCH;
  const pixelsPerMm = screenDiagonalCssPx / diagonalMm;
  const physicalPixelsPerMm = pixelsPerMm * dpr;
  const ppi = physicalPixelsPerMm * MM_PER_INCH;

  return {
    diagonalInches,
    pixelsPerMm,
    physicalPixelsPerMm,
    ppi,
    calibratedDpr: dpr,
    equivalentCardWidthPx: ID1_CARD_WIDTH_MM * pixelsPerMm,
    equivalentCardHeightPx: ID1_CARD_HEIGHT_MM * pixelsPerMm,
    method: "screen-diagonal",
  };
}

export type ResolutionQuality = "optimal" | "adequate" | "aliasing-risk";

export interface OptotypeResolutionAssessment {
  heightCssPx: number;
  strokeCssPx: number;
  strokePhysicalPx: number;
  quality: ResolutionQuality;
}

function assertFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number, received ${value}`);
  }
}

/**
 * Computes the physical optotype height in millimeters for a given LogMAR acuity
 * and viewing distance in millimeters.
 *
 * heightMm = 2 * distanceMm * tan((5 / 60) * (pi / 180) / 2) * 10^logMar
 */
export function logMarToHeightMm(logMar: number, distanceMm: number): number {
  assertFinite(logMar, "logMar");
  assertFinite(distanceMm, "distanceMm");
  if (distanceMm <= 0) {
    throw new RangeError(`distanceMm must be > 0, received ${distanceMm}`);
  }

  const totalAngleRad = (OPTOTYPE_ARC_MINUTES / 60) * (Math.PI / 180);
  const baseHeightMm = 2 * distanceMm * Math.tan(totalAngleRad / 2);
  return baseHeightMm * Math.pow(10, logMar);
}

/**
 * Inverse optical conversion: given a physical optotype height and viewing distance
 * (both in mm), returns the corresponding LogMAR value.
 */
export function heightMmToLogMar(heightMm: number, distanceMm: number): number {
  assertFinite(heightMm, "heightMm");
  assertFinite(distanceMm, "distanceMm");
  if (heightMm <= 0) {
    throw new RangeError(`heightMm must be > 0, received ${heightMm}`);
  }
  if (distanceMm <= 0) {
    throw new RangeError(`distanceMm must be > 0, received ${distanceMm}`);
  }

  const totalAngleRad = (OPTOTYPE_ARC_MINUTES / 60) * (Math.PI / 180);
  const baseHeightMm = 2 * distanceMm * Math.tan(totalAngleRad / 2);
  return Math.log10(heightMm / baseHeightMm);
}

/**
 * Converts physical optotype height in millimeters to CSS pixels using the
 * calibrated CSS pixels-per-mm factor.
 */
export function heightMmToCssPx(heightMm: number, pixelsPerMm: number): number {
  assertFinite(heightMm, "heightMm");
  assertFinite(pixelsPerMm, "pixelsPerMm");
  if (heightMm < 0) {
    throw new RangeError(`heightMm must be >= 0, received ${heightMm}`);
  }
  if (pixelsPerMm <= 0) {
    throw new RangeError(`pixelsPerMm must be > 0, received ${pixelsPerMm}`);
  }

  return heightMm * pixelsPerMm;
}

/**
 * Convenience composition converting LogMAR directly to rendered CSS pixels.
 */
export function logMarToCssPx(
  logMar: number,
  distanceMm: number,
  pixelsPerMm: number
): number {
  return heightMmToCssPx(logMarToHeightMm(logMar, distanceMm), pixelsPerMm);
}

/**
 * Computes screen pixel density metrics from an ISO/IEC 7810 ID-1 card width
 * (85.60 mm) measured in CSS pixels plus the current window.devicePixelRatio.
 */
export function computeCalibrationMetrics(
  boxWidthCssPx: number,
  devicePixelRatio = 1
): ScreenCalibrationMetrics {
  assertFinite(boxWidthCssPx, "boxWidthCssPx");
  assertFinite(devicePixelRatio, "devicePixelRatio");
  if (boxWidthCssPx <= 0) {
    throw new RangeError(`boxWidthCssPx must be > 0, received ${boxWidthCssPx}`);
  }
  if (devicePixelRatio <= 0) {
    throw new RangeError(
      `devicePixelRatio must be > 0, received ${devicePixelRatio}`
    );
  }

  const pixelsPerMm = boxWidthCssPx / ID1_CARD_WIDTH_MM;
  const physicalPixelsPerMm = pixelsPerMm * devicePixelRatio;
  const ppi = physicalPixelsPerMm * MM_PER_INCH;

  return {
    pixelsPerMm,
    physicalPixelsPerMm,
    ppi,
    calibratedDpr: devicePixelRatio,
  };
}

/**
 * Returns the effective CSS pixels-per-mm at the current window.devicePixelRatio,
 * preserving physical millimeter accuracy even if browser zoom changes.
 */
export function effectiveCssPixelsPerMm(
  physicalPixelsPerMm: number,
  currentDevicePixelRatio = 1
): number {
  assertFinite(physicalPixelsPerMm, "physicalPixelsPerMm");
  assertFinite(currentDevicePixelRatio, "currentDevicePixelRatio");
  if (physicalPixelsPerMm <= 0) {
    throw new RangeError(
      `physicalPixelsPerMm must be > 0, received ${physicalPixelsPerMm}`
    );
  }
  if (currentDevicePixelRatio <= 0) {
    throw new RangeError(
      `currentDevicePixelRatio must be > 0, received ${currentDevicePixelRatio}`
    );
  }

  return physicalPixelsPerMm / currentDevicePixelRatio;
}

function formatMetricDenominator(raw: number): string {
  if (raw < 5.95) {
    const roundedOneDecimal = Math.round(raw * 10) / 10;
    return Number.isInteger(roundedOneDecimal)
      ? String(roundedOneDecimal)
      : roundedOneDecimal.toFixed(1);
  }
  return String(Math.round(raw));
}

/**
 * Converts a LogMAR value to standard metric (6/x) and imperial (20/x) Snellen notation.
 */
export function logMarToSnellen(logMar: number): SnellenEquivalent {
  assertFinite(logMar, "logMar");
  const scale = Math.pow(10, logMar);
  const metricDenominator = 6 * scale;
  const imperialDenominator = 20 * scale;

  return {
    metric: `6/${formatMetricDenominator(metricDenominator)}`,
    imperial: `20/${Math.round(imperialDenominator)}`,
    metricDenominator,
    imperialDenominator,
  };
}

/**
 * Formats a LogMAR score with explicit sign (e.g., "+0.00", "-0.12", "+0.34").
 */
export function formatLogMar(logMar: number, decimals = 2): string {
  assertFinite(logMar, "logMar");
  const factor = Math.pow(10, decimals);
  const roundedAbs = Math.round((Math.abs(logMar) + Number.EPSILON) * factor) / factor;
  const normalized = roundedAbs === 0 ? 0 : Math.sign(logMar) * roundedAbs;
  const sign = normalized >= 0 ? "+" : "";
  return `${sign}${normalized.toFixed(decimals)}`;
}

/**
 * Evaluates whether the rendered Tumbling E has enough physical pixels per stroke
 * (height / 5) to avoid sub-pixel aliasing blur at the current viewing distance.
 */
export function assessOptotypeResolution(
  heightCssPx: number,
  devicePixelRatio = 1
): OptotypeResolutionAssessment {
  assertFinite(heightCssPx, "heightCssPx");
  assertFinite(devicePixelRatio, "devicePixelRatio");
  const strokeCssPx = heightCssPx / TUMBLING_E_GRID_UNITS;
  const strokePhysicalPx = strokeCssPx * devicePixelRatio;

  let quality: ResolutionQuality = "optimal";
  if (strokePhysicalPx < 1.2) {
    quality = "aliasing-risk";
  } else if (strokePhysicalPx < 2.0) {
    quality = "adequate";
  }

  return {
    heightCssPx,
    strokeCssPx,
    strokePhysicalPx,
    quality,
  };
}

export const MIN_STROKE_PHYSICAL_PX = 1.5;
export const MIN_OPTOTYPE_CSS_PX = 6;

/**
 * Computes the finest (lowest) LogMAR acuity a display can physically resolve at
 * a given viewing distance while keeping stroke width >= minStrokePhysicalPx
 * (default 1.5 physical device px) AND total optotype height >= 6 CSS px.
 */
export function getMinRenderableLogMar(
  distanceMm: number,
  physicalPixelsPerMm: number,
  minStrokePhysicalPx = MIN_STROKE_PHYSICAL_PX,
  currentDevicePixelRatio = 1
): number {
  assertFinite(distanceMm, "distanceMm");
  assertFinite(physicalPixelsPerMm, "physicalPixelsPerMm");
  assertFinite(minStrokePhysicalPx, "minStrokePhysicalPx");
  assertFinite(currentDevicePixelRatio, "currentDevicePixelRatio");
  if (
    distanceMm <= 0 ||
    physicalPixelsPerMm <= 0 ||
    minStrokePhysicalPx <= 0 ||
    currentDevicePixelRatio <= 0
  ) {
    throw new RangeError("All inputs must be > 0");
  }

  const minHeightByStrokePhysPx = minStrokePhysicalPx * TUMBLING_E_GRID_UNITS;
  const minHeightByCssFloorPhysPx = MIN_OPTOTYPE_CSS_PX * currentDevicePixelRatio;
  const minHeightPhysicalPx = Math.max(
    minHeightByStrokePhysPx,
    minHeightByCssFloorPhysPx
  );
  const minHeightMm = minHeightPhysicalPx / physicalPixelsPerMm;
  return heightMmToLogMar(minHeightMm, distanceMm);
}

/**
 * Backwards-compatible alias for getMinRenderableLogMar.
 */
export function minResolvableLogMar(
  distanceMm: number,
  physicalPixelsPerMm: number,
  minStrokePhysicalPx = MIN_STROKE_PHYSICAL_PX
): number {
  return getMinRenderableLogMar(
    distanceMm,
    physicalPixelsPerMm,
    minStrokePhysicalPx,
    1
  );
}

/**
 * Calculates the minimum recommended viewing distance (in cm, rounded up to
 * the nearest 10 cm) needed to cleanly render targetLogMar (default 0.00 / 6/6)
 * with at least minStrokePhysicalPx physical device pixels per stroke.
 */
export function getRecommendedDistanceCm(
  physicalPixelsPerMm: number,
  targetLogMar = 0,
  minStrokePhysicalPx = MIN_STROKE_PHYSICAL_PX
): number {
  assertFinite(physicalPixelsPerMm, "physicalPixelsPerMm");
  assertFinite(targetLogMar, "targetLogMar");
  assertFinite(minStrokePhysicalPx, "minStrokePhysicalPx");
  if (physicalPixelsPerMm <= 0 || minStrokePhysicalPx <= 0) {
    throw new RangeError("physicalPixelsPerMm and minStrokePhysicalPx must be > 0");
  }

  const requiredHeightMm =
    (minStrokePhysicalPx * TUMBLING_E_GRID_UNITS) / physicalPixelsPerMm;
  const totalAngleRad = (OPTOTYPE_ARC_MINUTES / 60) * (Math.PI / 180);
  const angularFactor = 2 * Math.tan(totalAngleRad / 2) * Math.pow(10, targetLogMar);
  const distanceMm = requiredHeightMm / angularFactor;
  const distanceCm = distanceMm / 10;
  return Math.max(60, Math.ceil(distanceCm / 10) * 10);
}

/**
 * Automatically computes and locks the optimal clinical viewing distance (in cm,
 * rounded to clean 10 cm increments) from calibrated screen pixel density and
 * optional physical diagonal size:
 * - Phones (<= 8.5"): clamped to [60, 100] cm.
 * - Laptops / Desktops: enforces at least 160 cm (clinical myopia-accuracy floor)
 *   or Nyquist pixel floor (whichever is greater), capped at 250 cm.
 */
export function computeLockedTestDistanceCm(
  physicalPixelsPerMm: number,
  diagonalInches?: number | null
): number {
  assertFinite(physicalPixelsPerMm, "physicalPixelsPerMm");
  if (physicalPixelsPerMm <= 0) {
    throw new RangeError(`physicalPixelsPerMm must be > 0, received ${physicalPixelsPerMm}`);
  }

  const nyquistCm = getRecommendedDistanceCm(
    physicalPixelsPerMm,
    0,
    MIN_STROKE_PHYSICAL_PX
  );

  const isPhone =
    typeof diagonalInches === "number" &&
    Number.isFinite(diagonalInches) &&
    diagonalInches > 0 &&
    diagonalInches <= 8.5;

  if (isPhone) {
    return Math.max(60, Math.min(100, Math.ceil(nyquistCm / 10) * 10));
  }

  const clinicalFloorCm = 160;
  const locked = Math.max(clinicalFloorCm, nyquistCm);
  return Math.min(250, Math.ceil(locked / 10) * 10);
}
