/**
 * Pure optical math for webcam Pupillary Distance (PD) measurement scaled
 * against the biological mean human horizontal iris diameter (11.7 mm).
 * Enforces strict head-yaw gating (< 6 deg) to minimize perspective error.
 * Zero DOM or MediaPipe dependencies.
 */

export const HUMAN_IRIS_DIAMETER_MM = 11.7;
export const MAX_PD_HEAD_YAW_DEG = 6.0;
export const MIN_BINOCULAR_PD_MM = 45;
export const MAX_BINOCULAR_PD_MM = 80;

export interface PdSampleInput {
  /** Normalized/pixel distance between left and right iris centers. */
  interPupillaryPx: number;
  /** Horizontal iris diameter in video pixels (mean of visible left/right irises). */
  irisDiameterPx: number;
  /** Distance from left iris center to nose bridge midline in video pixels. */
  leftToNosePx?: number;
  /** Distance from right iris center to nose bridge midline in video pixels. */
  rightToNosePx?: number;
  /** Estimated absolute head yaw angle in degrees (reject >= 6 deg). */
  headYawDeg: number;
}

export interface PdMeasurementResult {
  binocularPdMm: number;
  monocularOdMm: number;
  monocularOsMm: number;
  uncertaintyMm: number;
  sampleCount: number;
  measuredAt: string;
}

/**
 * Estimates head yaw angle (degrees) symmetrically from left/right outer face
 * width asymmetry relative to the nose tip landmark.
 */
export function estimateHeadYawDeg(
  leftCheekToNosePx: number,
  rightCheekToNosePx: number
): number {
  const denom = Math.max(1e-3, leftCheekToNosePx + rightCheekToNosePx);
  const ratio = Math.abs(leftCheekToNosePx - rightCheekToNosePx) / denom;
  // Empirically maps normalized cheek asymmetry ratio onto approximate yaw degrees
  return Math.min(45, ratio * 95);
}

/**
 * Computes a single-frame binocular & monocular PD measurement in millimeters.
 * Returns null if head yaw >= 6 deg or pixel inputs are non-finite / out of range.
 */
export function computeSingleFramePd(sample: PdSampleInput): {
  binocularPdMm: number;
  monocularOdMm: number;
  monocularOsMm: number;
} | null {
  if (
    !Number.isFinite(sample.interPupillaryPx) ||
    !Number.isFinite(sample.irisDiameterPx) ||
    sample.irisDiameterPx < 4 ||
    sample.interPupillaryPx < 20 ||
    Math.abs(sample.headYawDeg) >= MAX_PD_HEAD_YAW_DEG
  ) {
    return null;
  }

  const mmPerPx = HUMAN_IRIS_DIAMETER_MM / sample.irisDiameterPx;
  const binocularPdMm = sample.interPupillaryPx * mmPerPx;
  if (
    binocularPdMm < MIN_BINOCULAR_PD_MM ||
    binocularPdMm > MAX_BINOCULAR_PD_MM
  ) {
    return null;
  }

  let monocularOdMm = binocularPdMm / 2;
  let monocularOsMm = binocularPdMm / 2;

  if (
    sample.leftToNosePx &&
    sample.rightToNosePx &&
    sample.leftToNosePx > 0 &&
    sample.rightToNosePx > 0
  ) {
    const sum = sample.leftToNosePx + sample.rightToNosePx;
    monocularOdMm = binocularPdMm * (sample.rightToNosePx / sum);
    monocularOsMm = binocularPdMm * (sample.leftToNosePx / sum);
  }

  return { binocularPdMm, monocularOdMm, monocularOsMm };
}

function roundHalfMm(value: number): number {
  return Math.round(value * 2) / 2;
}

/**
 * Aggregates a collection of yaw-gated PD samples into stable 0.5 mm rounded
 * Binocular & Monocular PD values with an uncertainty estimate (±SD, min ±0.5 mm).
 */
export function aggregatePdSamples(
  samples: ReadonlyArray<{
    binocularPdMm: number;
    monocularOdMm: number;
    monocularOsMm: number;
  }>
): PdMeasurementResult | null {
  if (samples.length < 5) return null;

  const sortedBin = samples
    .map((s) => s.binocularPdMm)
    .sort((a, b) => a - b);
  const sortedOd = samples
    .map((s) => s.monocularOdMm)
    .sort((a, b) => a - b);
  const sortedOs = samples
    .map((s) => s.monocularOsMm)
    .sort((a, b) => a - b);

  // Trim outer 10% for outlier rejection (blinks / micro-saccades)
  const trim = Math.floor(samples.length * 0.1);
  const sliceBin = sortedBin.slice(trim, sortedBin.length - trim || undefined);
  const sliceOd = sortedOd.slice(trim, sortedOd.length - trim || undefined);
  const sliceOs = sortedOs.slice(trim, sortedOs.length - trim || undefined);

  const mean = (arr: number[]) =>
    arr.reduce((sum, v) => sum + v, 0) / Math.max(1, arr.length);

  const binMean = mean(sliceBin);
  const odRaw = mean(sliceOd);
  const osRaw = mean(sliceOs);
  const variance =
    sliceBin.reduce((s, v) => s + (v - binMean) ** 2, 0) /
    Math.max(1, sliceBin.length);
  const sd = Math.sqrt(variance);

  const binocularPdMm = roundHalfMm(binMean);
  const monocularOdMm = roundHalfMm(odRaw);
  const monocularOsMm = roundHalfMm(binocularPdMm - monocularOdMm);
  const uncertaintyMm = Math.max(0.5, Math.min(2.5, Math.round(sd * 2) / 2 || 0.5));

  // Keep OS reasonable in case of extreme edge rounding
  void osRaw;

  return {
    binocularPdMm,
    monocularOdMm,
    monocularOsMm,
    uncertaintyMm,
    sampleCount: samples.length,
    measuredAt: new Date().toISOString(),
  };
}
