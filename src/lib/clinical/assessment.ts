/**
 * Pure clinical screening interpretation helpers.
 * Converts completed QUEST psychophysical estimates and telemetry compliance
 * into reliability scores, acuity categories, anisometropia alerts, and
 * non-diagnostic refractive-error screening brackets.
 */

import type { TelemetryMode } from "@/features/calibration/types";
import type { EyeTestResult } from "@/features/test-session/types";
import type {
  AcuityCategory,
  ClinicalScreeningAssessment,
  ReliabilityBreakdown,
} from "@/features/report/types";

export const ANISOMETROPIA_THRESHOLD_LOGMAR = 0.2;

export function categorizeAcuity(logMar: number): AcuityCategory {
  if (logMar <= 0.1) return "Normal";
  if (logMar <= 0.3) return "Mild Reduction";
  if (logMar <= 0.65) return "Moderate Reduction";
  return "Significant Reduction";
}

/**
 * Provides an approximate uncorrected refractive-error equivalence bracket
 * strictly as a screening estimate (cannot distinguish myopia, hyperopia,
 * or astigmatism without clinical refraction).
 */
export function estimateRefractiveBracket(logMar: number): string {
  if (logMar <= 0.04) return "Est. ~ Plano to −0.50 D";
  if (logMar <= 0.18) return "Est. ~ −0.25 to −0.75 D";
  if (logMar <= 0.34) return "Est. ~ −0.50 to −1.25 D";
  if (logMar <= 0.54) return "Est. ~ −1.00 to −2.00 D";
  if (logMar <= 0.78) return "Est. ~ −1.50 to −3.00 D";
  if (logMar <= 1.05) return "Est. ~ −2.50 to −4.50 D";
  return "Est. > −4.00 D equiv.";
}

export function computeReliabilityBreakdown(
  leftEye: EyeTestResult,
  rightEye: EyeTestResult,
  telemetryMode: TelemetryMode,
  referenceFocalLocked: boolean
): ReliabilityBreakdown {
  const notes: string[] = [];

  // 1. Distance Stability (40 pts)
  let distanceScore = 40;
  if (telemetryMode === "manual-fallback") {
    distanceScore = 18;
    notes.push(
      "Manual tape-measure fallback used: live distance drift could not be verified (−22 pts)."
    );
  } else {
    const avgInRange =
      (leftEye.compliance.inRangeRatio + rightEye.compliance.inRangeRatio) / 2;
    const totalDistPauses =
      leftEye.compliance.distancePauseCount +
      rightEye.compliance.distancePauseCount;
    distanceScore = Math.round(avgInRange * 34);
    distanceScore += referenceFocalLocked ? 6 : 2;
    distanceScore -= Math.min(10, totalDistPauses * 2);
    distanceScore = Math.max(0, Math.min(40, distanceScore));

    if (!referenceFocalLocked) {
      notes.push(
        "Webcam focal length used default FOV estimate; locking at 50 cm improves absolute accuracy."
      );
    }
    if (totalDistPauses > 0) {
      notes.push(
        `Distance drift triggered ${totalDistPauses} automatic pause${totalDistPauses === 1 ? "" : "s"}.`
      );
    }
  }

  // 2. Anti-Squint Compliance (25 pts)
  let antiSquintScore = 25;
  if (telemetryMode === "manual-fallback") {
    antiSquintScore = 12;
    notes.push("Anti-squint pinhole guardrails were inactive without webcam tracking.");
  } else {
    const squintPauses =
      leftEye.compliance.squintPauseCount + rightEye.compliance.squintPauseCount;
    antiSquintScore = Math.max(5, 25 - squintPauses * 5);
    if (squintPauses > 0) {
      notes.push(
        `Detected ${squintPauses} squinting event${squintPauses === 1 ? "" : "s"} during active trials.`
      );
    }
  }

  // 3. Psychometric Convergence & Response Consistency (25 pts)
  const avgSd = (leftEye.estimate.sd + rightEye.estimate.sd) / 2;
  const totalTrials =
    leftEye.estimate.trialsCompleted + rightEye.estimate.trialsCompleted;
  const totalHesitations =
    leftEye.estimate.hesitationCount + rightEye.estimate.hesitationCount;
  const hesitationRatio = totalTrials > 0 ? totalHesitations / totalTrials : 0;

  let convergenceScore = 25;
  if (avgSd > 0.04) {
    convergenceScore -= Math.round(Math.min(12, ((avgSd - 0.04) / 0.06) * 12));
  }
  convergenceScore -= Math.round(Math.min(8, hesitationRatio * 20));
  convergenceScore = Math.max(4, Math.min(25, convergenceScore));

  if (totalHesitations >= 3) {
    notes.push(
      `${totalHesitations} high-hesitation responses flagged — fatigue or borderline blur may have widened the CI.`
    );
  }

  // 4. Lighting Quality (10 pts)
  let lightingScore = 10;
  if (telemetryMode === "manual-fallback") {
    lightingScore = 6;
  } else {
    const leftLight = leftEye.compliance.averageLightScore ?? 75;
    const rightLight = rightEye.compliance.averageLightScore ?? 75;
    const avgLight = (leftLight + rightLight) / 2;
    lightingScore = Math.round(Math.max(2, Math.min(10, (avgLight / 85) * 10)));
    if (avgLight < 55) {
      notes.push("Low ambient lighting detected during screening; brighter diffuse lighting is advised.");
    }
  }

  const overallScore = Math.max(
    0,
    Math.min(100, distanceScore + antiSquintScore + convergenceScore + lightingScore)
  );
  const label: ReliabilityBreakdown["label"] =
    overallScore >= 82 ? "High" : overallScore >= 60 ? "Moderate" : "Low";

  if (notes.length === 0) {
    notes.push(
      "Strong distance stability, clean anti-squint compliance, and tight Bayesian convergence."
    );
  }

  return {
    overallScore,
    label,
    distanceScore,
    antiSquintScore,
    convergenceScore,
    lightingScore,
    notes,
  };
}

export function buildClinicalAssessment(
  leftEye: EyeTestResult,
  rightEye: EyeTestResult
): ClinicalScreeningAssessment {
  const leftMean = leftEye.estimate.mean;
  const rightMean = rightEye.estimate.mean;
  const leftCategory = categorizeAcuity(leftMean);
  const rightCategory = categorizeAcuity(rightMean);
  const betterEyeCategory = categorizeAcuity(Math.min(leftMean, rightMean));
  const roundedLeft = Math.round(leftMean * 100) / 100;
  const roundedRight = Math.round(rightMean * 100) / 100;
  const asymmetryLogMar = Math.abs(
    Math.round((roundedLeft - roundedRight) * 100) / 100
  );
  const hasAnisometropiaFlag = asymmetryLogMar >= ANISOMETROPIA_THRESHOLD_LOGMAR;

  const worstMean = Math.max(leftMean, rightMean);
  let summaryHeadline = "Screening indicates clear functional visual acuity in both eyes.";
  let recommendation =
    "Continue routine comprehensive eye exams every 1–2 years, or sooner if you notice strain, headaches, or blur.";

  if (hasAnisometropiaFlag) {
    summaryHeadline = `Notable inter-ocular acuity difference (${asymmetryLogMar.toFixed(2)} LogMAR) detected between eyes.`;
    recommendation =
      "A ≥0.20 LogMAR difference between left and right eyes can signal unequal refractive power (possible anisometropia) or another unilateral factor. Schedule a licensed optometrist evaluation for an exact prescription.";
  } else if (worstMean > 0.65) {
    summaryHeadline = "Screening indicates significantly reduced visual acuity.";
    recommendation =
      "Book a comprehensive examination with a licensed optometrist or ophthalmologist soon for clinical refraction and ocular health assessment.";
  } else if (worstMean > 0.3) {
    summaryHeadline = "Screening indicates moderate visual acuity reduction.";
    recommendation =
      "An in-person eye exam with a licensed optometrist is recommended to confirm whether corrective lenses are needed.";
  } else if (worstMean > 0.1) {
    summaryHeadline = "Screening indicates mild acuity reduction relative to 6/6 (20/20).";
    recommendation =
      "Consider repeating the screening in well-lit conditions or consulting a licensed optometrist if distance vision feels soft.";
  }

  return {
    leftCategory,
    rightCategory,
    betterEyeCategory,
    asymmetryLogMar,
    hasAnisometropiaFlag,
    refractiveBracketLeft: estimateRefractiveBracket(leftMean),
    refractiveBracketRight: estimateRefractiveBracket(rightMean),
    summaryHeadline,
    recommendation,
  };
}
