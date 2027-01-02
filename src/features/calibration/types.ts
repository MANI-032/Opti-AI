import type { AgeBracket, BlurSymptom } from "@/lib/clinical/diopterEstimator";
import type { OptotypeKind } from "@/lib/optics/crowding";
import type { RedFlagSymptoms } from "@/features/safety/RedFlagTriage";

export type TelemetryMode = "webcam" | "manual-fallback";

export type CoveredEye = "none" | "left" | "right";

export type LightStatus = "optimal" | "dim" | "dark" | "glare";

export type WebcamStatus =
  | "idle"
  | "loading-model"
  | "requesting-camera"
  | "ready"
  | "permission-denied"
  | "error";

export type CalibrationMethod = "card" | "screen-diagonal";

export interface ScreenCalibration {
  /** Card box width in CSS pixels matched to an ISO/IEC 7810 ID-1 card (85.60 mm). */
  boxWidthCssPx: number;
  /** CSS pixels per mm (boxWidthCssPx / 85.60). */
  pixelsPerMm: number;
  /** Physical device pixels per mm ((boxWidthCssPx * dpr) / 85.60). */
  physicalPixelsPerMm: number;
  /** Approximate physical display PPI. */
  ppi: number;
  /** window.devicePixelRatio recorded when calibrated. */
  calibratedDpr: number;
  /** How the user calibrated screen density. */
  calibrationMethod?: CalibrationMethod;
  /** Physical screen diagonal in inches when calibrated via screen-diagonal mode. */
  diagonalInches?: number | null;
  calibratedAt: string;
}

export interface FocalCalibration {
  /** Estimated or reference-locked focal length in video pixels. */
  focalLengthPx: number;
  /** Video stream width at the time focal length was locked. */
  referenceVideoWidth: number;
  /** Whether the user locked focal length against a 50 cm reference distance. */
  referenceLocked: boolean;
  lockedAt: string | null;
}

export interface CalibrationData {
  screen: ScreenCalibration;
  telemetryMode: TelemetryMode;
  targetDistanceCm: number;
  /** Auto-locked clinical test distance computed strictly from calibrated screen density. */
  lockedTestDistanceCm?: number;
  /** True only if user opened "Advanced: Small Room Override" and lowered the locked distance. */
  distanceOverrideActive?: boolean;
  /** Manual tape-measured viewing distance used only in manual-fallback mode. */
  manualDistanceCm: number;
  focal: FocalCalibration;
  ambientLightSnapshot: number | null;
  includeContrastTest: boolean;
  includeAstigmatismTest: boolean;
  includeRefractionChecks: boolean;
  includePdMeasurement?: boolean;
  includeAmslerTest?: boolean;
  includeColorVisionTest?: boolean;
  optotypeKind?: OptotypeKind;
  crowdedMode?: boolean;
  redFlags?: RedFlagSymptoms;
  ageBracket: AgeBracket;
  blurSymptom: BlurSymptom;
  remoteSessionId: string | null;
  completedAt: string;
}

export interface VisionTelemetryState {
  status: WebcamStatus;
  errorMessage: string | null;
  faceDetected: boolean;
  /** Smoothed viewing distance in centimeters (EMA filtered). */
  distanceCm: number | null;
  /** Raw unsmoothed viewing distance in centimeters for diagnostic display. */
  rawDistanceCm: number | null;
  /** Measured horizontal iris diameter in video pixels (left/right averaged when visible). */
  irisDiameterPx: number | null;
  /** Measured binocular inter-eye span in video pixels (~63 mm mean IPD). */
  ipdSpanPx?: number | null;
  /** Active distance estimator source ('iris' | 'ipd' | 'hybrid' | 'none'). */
  distanceSource?: "iris" | "ipd" | "hybrid" | "none";
  /** True when face center lies inside the relaxed framing zone (x: 0.12-0.88, y: 0.10-0.90). */
  faceCentered?: boolean;
  /** Estimated focal length currently applied (in video pixels). */
  focalLengthPx: number | null;
  /** 0-100 ambient lighting score from BT.709 video luma histogram. */
  ambientLightScore: number;
  ambientLightStatus: LightStatus;
  meanLuma: number;
  /** Active anti-squint warning after debounce (prevents pinhole-effect cheating). */
  isSquinting: boolean;
  squintScoreLeft: number;
  squintScoreRight: number;
  earLeft: number | null;
  earRight: number | null;
  /** Monocular eye coverage heuristic ('none' | 'left' | 'right' in anatomical subject frame). */
  coveredEye: CoveredEye;
  fps: number;
  videoWidth: number;
  videoHeight: number;
}

export const DEFAULT_TARGET_DISTANCE_CM = 160;
export const DISTANCE_TOLERANCE_RATIO = 0.12;
export const REFERENCE_LOCK_DISTANCE_CM = 50;
