/**
 * Pure types and quadrant analyzer for monocular 20x20 Amsler Grid macular screening.
 * Zero DOM dependencies.
 */

export type AmslerStatus = "normal" | "distortion_flagged";

export interface AmslerCell {
  row: number;
  col: number;
}

export interface AmslerEyeResult {
  allStraight: boolean;
  distortedCells: AmslerCell[];
  affectedQuadrants: string[];
}

export interface AmslerResult {
  status: AmslerStatus;
  leftEye: AmslerEyeResult;
  rightEye: AmslerEyeResult;
  summary: string;
  completedAt: string;
}

export const AMSLER_GRID_SIZE = 20;

export function analyzeAmslerEye(
  allStraight: boolean,
  distortedCells: readonly AmslerCell[]
): AmslerEyeResult {
  if (allStraight || distortedCells.length === 0) {
    return {
      allStraight: true,
      distortedCells: [],
      affectedQuadrants: [],
    };
  }

  const quads = new Set<string>();
  const half = AMSLER_GRID_SIZE / 2;
  for (const c of distortedCells) {
    const v = c.row < half ? "Superior" : "Inferior";
    const h = c.col < half ? "Left" : "Right";
    quads.add(`${v}-${h}`);
  }

  return {
    allStraight: false,
    distortedCells: [...distortedCells],
    affectedQuadrants: Array.from(quads),
  };
}

export function buildAmslerResult(
  leftEye: AmslerEyeResult,
  rightEye: AmslerEyeResult
): AmslerResult {
  const flagged = !leftEye.allStraight || !rightEye.allStraight;
  const affected: string[] = [];
  if (!leftEye.allStraight) {
    affected.push(`OS (${leftEye.distortedCells.length} cells)`);
  }
  if (!rightEye.allStraight) {
    affected.push(`OD (${rightEye.distortedCells.length} cells)`);
  }

  return {
    status: flagged ? "distortion_flagged" : "normal",
    leftEye,
    rightEye,
    summary: flagged
      ? `Possible visual distortion reported in ${affected.join(" & ")} — recommend prompt macular evaluation by an ophthalmologist.`
      : "Both eyes reported straight, unbroken Amsler grid lines — no macular distortion flagged.",
    completedAt: new Date().toISOString(),
  };
}
