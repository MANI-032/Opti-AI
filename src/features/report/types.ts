import type { AstigmatismResult } from "@/features/astigmatism/astigmatismMath";
import type { TelemetryMode } from "@/features/calibration/types";
import type { ContrastResult } from "@/features/contrast/contrastEngine";
import type { EyeTestResult } from "@/features/test-session/types";
import type {
  AgeBracket,
  BlurSymptom,
  DuochromeResult,
  EyeDiopterEstimate,
  NearVisionResult,
} from "@/lib/clinical/diopterEstimator";

export type AcuityCategory =
  | "Normal"
  | "Mild Reduction"
  | "Moderate Reduction"
  | "Significant Reduction";

export interface ReliabilityBreakdown {
  overallScore: number; // 0-100
  label: "High" | "Moderate" | "Low";
  distanceScore: number; // /40
  antiSquintScore: number; // /25
  convergenceScore: number; // /25
  lightingScore: number; // /10
  notes: string[];
}

export interface ClinicalScreeningAssessment {
  leftCategory: AcuityCategory;
  rightCategory: AcuityCategory;
  betterEyeCategory: AcuityCategory;
  asymmetryLogMar: number;
  hasAnisometropiaFlag: boolean;
  refractiveBracketLeft: string;
  refractiveBracketRight: string;
  summaryHeadline: string;
  recommendation: string;
}

export interface StoredSession {
  id: string;
  createdAt: string;
  telemetryMode: TelemetryMode;
  targetDistanceCm: number;
  pixelsPerMm: number;
  calibratedDpr: number;
  calibrationMethod?: "card" | "screen-diagonal";
  diagonalInches?: number | null;
  referenceFocalLocked: boolean;
  leftEye: EyeTestResult;
  rightEye: EyeTestResult;
  contrastResult?: ContrastResult | null;
  astigmatismResult?: AstigmatismResult | null;
  duochromeResult?: DuochromeResult | null;
  nearVisionResult?: NearVisionResult | null;
  ageBracket?: AgeBracket | null;
  blurSymptom?: BlurSymptom | null;
  diopterLeft?: EyeDiopterEstimate | null;
  diopterRight?: EyeDiopterEstimate | null;
  reliability: ReliabilityBreakdown;
  assessment: ClinicalScreeningAssessment;
}
