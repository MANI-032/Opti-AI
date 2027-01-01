/**
 * Pure 3D optical physics math driving OptiAI's Interactive 3D Eye Hero
 * and Personalized 3D Refraction Lab.
 *
 * Sign convention (standard clinical optometry):
 * - sphDiopter < 0 (Myopia): uncorrected rays converge IN FRONT of the retina (focalZ < RETINA_Z).
 * - sphDiopter = 0 (Emmetropia): rays converge ON the retina (focalZ = RETINA_Z).
 * - sphDiopter > 0 (Hyperopia): uncorrected rays converge BEHIND the retina (focalZ > RETINA_Z).
 * - Applying a corrective lens with power correctiveLensD == sphDiopter neutralizes
 *   residual refractive error (residualD = sphDiopter - correctiveLensD = 0),
 *   snapping the focal point onto the fovea (focalZ = RETINA_Z).
 *
 * Zero DOM, React, or Three.js dependencies.
 */

export const AXIAL_LENGTH_MM = 24.0;
export const MIN_OPTICS_DIOPTER = -8.0;
export const MAX_OPTICS_DIOPTER = 6.0;

/** Canonical optical axis coordinates in 3D scene units (eye looking toward -Z). */
export const EYE_OPTICS_Z = {
  /** External virtual corrective glasses lens plane. */
  glassesLens: -5.45,
  /** Anterior cornea apex. */
  corneaApex: -3.45,
  /** Pupil / iris plane. */
  iris: -2.65,
  /** Crystalline lens center. */
  crystallineLens: -1.85,
  /** Fovea / posterior retinal pole. */
  retina: 3.35,
  /** Scene units representing 1 mm along the axial optical chamber. */
  unitsPerMm: (3.35 - -1.85) / 18.0,
} as const;

export interface FocalPointInput {
  sphDiopter: number;
  cylDiopter?: number;
  axisDeg?: number;
  /** Corrective lens power in diopters (e.g. -2.50 D lens to neutralize -2.50 D myopia). */
  correctiveLensD?: number;
}

export interface FocalPoint3D {
  /** Uncorrected or residual spherical equivalent power in D. */
  residualSphD: number;
  /** Active cylinder power in D (residual after optional toric correction). */
  residualCylD: number;
  /** Axial shift from retina in real millimeters (< 0 pre-retinal, > 0 post-retinal). */
  focalShiftMm: number;
  /** Main focal Z coordinate in 3D scene space. */
  focalZ: number;
  /** Tangential meridian focal Z for Sturm's conoid astigmatism visualization. */
  tangentialZ: number;
  /** Sagittal meridian focal Z for Sturm's conoid astigmatism visualization. */
  sagittalZ: number;
  /** Astigmatism cylinder axis in degrees (0–180). */
  axisDeg: number;
  /** Normalized blur disc radius at the retina plane (scene units). */
  retinalBlurRadius: number;
  /** Human-readable focus state relative to retina. */
  focusStatus: "myopia" | "emmetropia" | "hyperopia" | "astigmatism";
}

export interface LensProfile3D {
  type: "biconcave" | "biconvex" | "plano";
  diopter: number;
  /** Thickness at optical center (scene units). */
  centerThickness: number;
  /** Thickness at outer rim edge (scene units). */
  edgeThickness: number;
  /** Positive = bulging outward (convex), negative = curving inward (concave). */
  sagittalCurve: number;
}

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes physical axial focal shift in millimeters relative to the fovea.
 * Uses Gullstrand-inspired paraxial approximation (~0.37 mm axial shift per 1.00 D).
 * - Negative residual D (myopia) -> negative mm shift (in front of retina).
 * - Positive residual D (hyperopia) -> positive mm shift (behind retina).
 */
export function diopterToAxialShiftMm(residualDiopter: number): number {
  const clamped = clamp(residualDiopter, MIN_OPTICS_DIOPTER, MAX_OPTICS_DIOPTER);
  return Number((clamped * 0.37).toFixed(4));
}

/**
 * Computes the 3D focal point, astigmatic Sturm's conoid dual-focal split,
 * and retinal blur disc radius for a given refraction and optional corrective lens.
 */
export function computeFocalPoint(input: FocalPointInput): FocalPoint3D {
  const sph = clamp(input.sphDiopter, MIN_OPTICS_DIOPTER, MAX_OPTICS_DIOPTER);
  const lensD = clamp(
    input.correctiveLensD ?? 0,
    MIN_OPTICS_DIOPTER,
    MAX_OPTICS_DIOPTER
  );
  const rawCyl = clamp(input.cylDiopter ?? 0, -6.0, 6.0);
  const axisDeg = (((input.axisDeg ?? 90) % 180) + 180) % 180;

  const residualSphD = Number((sph - lensD).toFixed(4));
  // Partial/full visual neutralization when lens correction matches SPH magnitude
  const lensNeutralizes =
    Math.abs(lensD) >= 0.25 && Math.abs(residualSphD) <= 0.15;
  const residualCylD = lensNeutralizes ? 0 : rawCyl;

  const focalShiftMm = diopterToAxialShiftMm(residualSphD);
  // Amplify visual scale subtly (1.35x) inside the cross-section while preserving exact sign & monotonicity
  const visualUnitsPerD = 0.56;
  const focalZ = clamp(
    EYE_OPTICS_Z.retina + residualSphD * visualUnitsPerD,
    EYE_OPTICS_Z.crystallineLens + 0.75,
    EYE_OPTICS_Z.retina + 3.4
  );

  // Sturm's conoid split: tangential vs sagittal planes offset symmetrically around spherical equivalent
  const halfCylShift = (residualCylD * visualUnitsPerD) * 0.55;
  const tangentialZ = clamp(
    focalZ + halfCylShift,
    EYE_OPTICS_Z.crystallineLens + 0.65,
    EYE_OPTICS_Z.retina + 3.8
  );
  const sagittalZ = clamp(
    focalZ - halfCylShift,
    EYE_OPTICS_Z.crystallineLens + 0.65,
    EYE_OPTICS_Z.retina + 3.8
  );

  const absRes = Math.abs(residualSphD);
  const absCyl = Math.abs(residualCylD);
  const retinalBlurRadius = Number(
    Math.min(1.45, absRes * 0.17 + absCyl * 0.11).toFixed(4)
  );

  let focusStatus: FocalPoint3D["focusStatus"] = "emmetropia";
  if (absCyl >= 0.5 && absRes < 0.75) {
    focusStatus = "astigmatism";
  } else if (residualSphD <= -0.25) {
    focusStatus = "myopia";
  } else if (residualSphD >= 0.25) {
    focusStatus = "hyperopia";
  }

  return {
    residualSphD,
    residualCylD,
    focalShiftMm,
    focalZ: Number(focalZ.toFixed(4)),
    tangentialZ: Number(tangentialZ.toFixed(4)),
    sagittalZ: Number(sagittalZ.toFixed(4)),
    axisDeg,
    retinalBlurRadius,
    focusStatus,
  };
}

/**
 * Computes physical 3D glass lens profile geometry parameters:
 * - Negative power (Myopia): biconcave (thin center, thicker outer edges).
 * - Positive power (Hyperopia): biconvex (thick center, thin outer edges).
 */
export function computeLensCurvature(diopter: number): LensProfile3D {
  const d = clamp(diopter, MIN_OPTICS_DIOPTER, MAX_OPTICS_DIOPTER);
  const absD = Math.abs(d);
  const normalized = Math.min(1, absD / 6.0);

  if (absD < 0.125) {
    return {
      type: "plano",
      diopter: 0,
      centerThickness: 0.14,
      edgeThickness: 0.14,
      sagittalCurve: 0,
    };
  }

  if (d < 0) {
    // Biconcave diverging lens for myopia
    return {
      type: "biconcave",
      diopter: d,
      centerThickness: Number((0.12 - normalized * 0.04).toFixed(4)),
      edgeThickness: Number((0.2 + normalized * 0.28).toFixed(4)),
      sagittalCurve: Number((-0.08 - normalized * 0.26).toFixed(4)),
    };
  }

  // Biconvex converging lens for hyperopia / presbyopia
  return {
    type: "biconvex",
    diopter: d,
    centerThickness: Number((0.22 + normalized * 0.3).toFixed(4)),
    edgeThickness: Number((0.08 - normalized * 0.02).toFixed(4)),
    sagittalCurve: Number((0.1 + normalized * 0.28).toFixed(4)),
  };
}

/**
 * Generates polyline points for an incoming collimated ray passing through:
 * origin -> (optional virtual lens) -> cornea -> crystalline lens -> focal point -> retina plane.
 */
export function computeRayPathPoints(params: {
  radialOffset: number;
  angleRad: number;
  focalZ: number;
  withLens: boolean;
  startZ?: number;
  /** Whether to extend the ray past focalZ onto the retina (if pre-retinal) or stop at retina. */
  clampAtRetina?: boolean;
}): Vec3Tuple[] {
  const {
    radialOffset,
    angleRad,
    focalZ,
    withLens,
    startZ = -8.4,
    clampAtRetina = true,
  } = params;

  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);

  const p0: Vec3Tuple = {
    x: cosA * radialOffset,
    y: sinA * radialOffset,
    z: startZ,
  };

  // Optional external glasses lens subtly diverges/converges before the cornea
  const lensRatio = withLens
    ? clamp(
        1 + (EYE_OPTICS_Z.retina - focalZ) * 0.08,
        0.78,
        1.22
      )
    : 1.0;

  const pLens: Vec3Tuple = {
    x: cosA * radialOffset,
    y: sinA * radialOffset,
    z: EYE_OPTICS_Z.glassesLens,
  };

  const rCornea = radialOffset * (withLens ? 0.96 : 1.0);
  const pCornea: Vec3Tuple = {
    x: cosA * rCornea,
    y: sinA * rCornea,
    z: EYE_OPTICS_Z.corneaApex,
  };

  const rCrys = radialOffset * (withLens ? Math.min(1.18, Math.max(0.76, lensRatio * 0.92)) : 0.92);
  const pCrys: Vec3Tuple = {
    x: cosA * rCrys,
    y: sinA * rCrys,
    z: EYE_OPTICS_Z.crystallineLens,
  };

  const dzFocus = focalZ - EYE_OPTICS_Z.crystallineLens;
  const dzRetina = EYE_OPTICS_Z.retina - EYE_OPTICS_Z.crystallineLens;

  if (clampAtRetina && focalZ > EYE_OPTICS_Z.retina + 0.01) {
    // Post-retinal (hyperopia): intersects retina BEFORE reaching virtual focal point
    const tRet = dzRetina / Math.max(0.01, dzFocus);
    const rRet = rCrys * (1 - tRet);
    const pRetina: Vec3Tuple = {
      x: cosA * rRet,
      y: sinA * rRet,
      z: EYE_OPTICS_Z.retina,
    };
    const pFocusVirtual: Vec3Tuple = { x: 0, y: 0, z: focalZ };
    return withLens
      ? [p0, pLens, pCornea, pCrys, pRetina, pFocusVirtual]
      : [p0, pCornea, pCrys, pRetina, pFocusVirtual];
  }

  const pFocus: Vec3Tuple = { x: 0, y: 0, z: focalZ };

  if (focalZ < EYE_OPTICS_Z.retina - 0.01) {
    // Pre-retinal (myopia): rays cross at focalZ and diverge back to retina blur circle
    const overT = (EYE_OPTICS_Z.retina - focalZ) / Math.max(0.01, dzFocus);
    const rRetDiverged = -rCrys * overT;
    const pRetina: Vec3Tuple = {
      x: cosA * rRetDiverged,
      y: sinA * rRetDiverged,
      z: EYE_OPTICS_Z.retina,
    };
    return withLens
      ? [p0, pLens, pCornea, pCrys, pFocus, pRetina]
      : [p0, pCornea, pCrys, pFocus, pRetina];
  }

  return withLens
    ? [p0, pLens, pCornea, pCrys, pFocus]
    : [p0, pCornea, pCrys, pFocus];
}
