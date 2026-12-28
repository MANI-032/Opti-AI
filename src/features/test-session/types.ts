import type { QuestEstimate, QuestTrialRecord } from "@/lib/psychophysics/quest";

export type TestedEye = "left" | "right";

export type PauseReason =
  | null
  | "too-close"
  | "too-far"
  | "squinting"
  | "no-face";

export interface TelemetryComplianceStats {
  totalSamples: number;
  inRangeSamples: number;
  inRangeRatio: number;
  meanDistanceCm: number | null;
  distanceSdCm: number | null;
  distancePauseCount: number;
  squintPauseCount: number;
  averageLightScore: number | null;
  wrongEyeCoverSamples: number;
}

export interface EyeTestResult {
  eye: TestedEye;
  label: string; // "Left Eye (OS)" | "Right Eye (OD)"
  estimate: QuestEstimate;
  trials: QuestTrialRecord[];
  compliance: TelemetryComplianceStats;
  /** Minimum LogMAR physically renderable on this display at the test distance. */
  minRenderableLogMar?: number;
  /** True if the user passed >= 80% of trials at the screen's smallest renderable size. */
  hitResolutionCeiling?: boolean;
  completedAt: string;
}

export interface CompletedSessionData {
  leftEye: EyeTestResult;
  rightEye: EyeTestResult;
  startedAt: string;
  completedAt: string;
}
