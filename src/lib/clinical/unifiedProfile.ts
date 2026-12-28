/**
 * Unified Vision Profile scoring & plain-language interpretation layer.
 * Translates clinical LogMAR, contrast sensitivity, astigmatism, and session
 * reliability into calm, everyday guidance before the Clinical Deep Dive.
 */

import type { AstigmatismResult } from "@/features/astigmatism/astigmatismMath";
import type { ContrastResult } from "@/features/contrast/contrastEngine";
import type { ReliabilityBreakdown } from "@/features/report/types";
import type { EyeTestResult } from "@/features/test-session/types";

export interface EverydayImpact {
  label: string;
  rating: "Clear" | "Slightly Soft" | "Needs Check";
  detail: string;
}

export interface UnifiedVisionProfile {
  score: number; // 0-100
  headline: string;
  subline: string;
  tone: "emerald" | "amber" | "rose";
  claritySummaryLeft: string;
  claritySummaryRight: string;
  clarityPercentLeft: number; // 0-100 visual gauge
  clarityPercentRight: number; // 0-100 visual gauge
  everydayImpacts: EverydayImpact[];
  nextStepAction: string;
}

/** Maps LogMAR to an intuitive 0-100 visual clarity gauge (0.00 -> 100%, 1.00 -> 20%). */
export function logMarToClarityPercent(logMar: number): number {
  const clamped = Math.max(-0.2, Math.min(1.3, logMar));
  if (clamped <= 0) return 100;
  return Math.round(Math.max(12, Math.min(100, 100 - clamped * 68)));
}

export function describeEyeClarity(logMar: number): string {
  if (logMar <= 0.05) return "Sharp & clear";
  if (logMar <= 0.15) return "Mostly clear";
  if (logMar <= 0.35) return "Mild blur";
  if (logMar <= 0.65) return "Noticeable blur";
  return "Significant blur";
}

function acuityComponentScore(logMar: number): number {
  // 0.00 -> 100, 0.15 -> 88, 0.30 -> 74, 0.65 -> 45, 1.00 -> 20, 1.30 -> 8
  return Math.round(Math.max(8, Math.min(100, 100 - Math.max(0, logMar) * 76)));
}

function contrastComponentScore(contrast: ContrastResult): number {
  return Math.round(Math.max(15, Math.min(100, (contrast.logCs / 1.65) * 100)));
}

function astigmatismComponentScore(astig: AstigmatismResult): number {
  if (!astig.hasFlag) return 100;
  return astig.severity === "mild-possible" ? 72 : 55;
}

export function buildUnifiedVisionProfile(params: {
  leftEye: EyeTestResult;
  rightEye: EyeTestResult;
  reliability: ReliabilityBreakdown;
  contrast?: ContrastResult | null;
  astigmatism?: AstigmatismResult | null;
}): UnifiedVisionProfile {
  const { leftEye, rightEye, reliability, contrast, astigmatism } = params;
  const leftMean = leftEye.estimate.mean;
  const rightMean = rightEye.estimate.mean;
  const betterMean = Math.min(leftMean, rightMean);
  const worseMean = Math.max(leftMean, rightMean);
  const gap = Math.abs(Math.round(leftMean * 100) - Math.round(rightMean * 100)) / 100;

  const acuityScore =
    acuityComponentScore(betterMean) * 0.55 +
    acuityComponentScore(worseMean) * 0.45;

  // Dynamic weighting when optional Phase 2 modules are completed
  let weighted = acuityScore * 0.72 + reliability.overallScore * 0.28;
  if (contrast && astigmatism) {
    weighted =
      acuityScore * 0.54 +
      contrastComponentScore(contrast) * 0.16 +
      astigmatismComponentScore(astigmatism) * 0.12 +
      reliability.overallScore * 0.18;
  } else if (contrast) {
    weighted =
      acuityScore * 0.6 +
      contrastComponentScore(contrast) * 0.2 +
      reliability.overallScore * 0.2;
  } else if (astigmatism) {
    weighted =
      acuityScore * 0.62 +
      astigmatismComponentScore(astigmatism) * 0.16 +
      reliability.overallScore * 0.22;
  }

  const score = Math.round(Math.max(10, Math.min(100, weighted)));

  let headline = "Sharp Distance Vision";
  let subline = "Both eyes read fine details clearly at your calibrated screening distance.";
  let tone: UnifiedVisionProfile["tone"] = "emerald";
  let nextStepAction =
    "Keep up routine eye check-ups every 1–2 years to maintain healthy vision.";

  if (gap >= 0.2) {
    headline = "Noticeable Difference Between Eyes";
    subline =
      "One eye appeared sharper than the other during this check. An eye doctor can confirm whether you need balanced lenses.";
    tone = "rose";
    nextStepAction =
      "Schedule an in-person eye exam with a licensed optometrist to compare both eyes precisely.";
  } else if (worseMean > 0.65) {
    headline = "Significant Blur Detected";
    subline =
      "Medium and smaller shapes looked difficult to read. Checking with a licensed optometrist is recommended soon.";
    tone = "rose";
    nextStepAction =
      "Book a comprehensive eye exam — corrective lenses or updated prescriptions often make a dramatic difference.";
  } else if (worseMean > 0.3) {
    headline = "Moderate Blur Detected — Eye Check Suggested";
    subline =
      "Fine distance details may look soft without correction, especially in dim light or on road signs.";
    tone = "amber";
    nextStepAction =
      "Consider an eye exam with a licensed optometrist to check if glasses or a prescription update would help.";
  } else if (worseMean > 0.12) {
    headline = "Mild Blur Detected — Consider an Eye Check";
    subline =
      "Everyday vision looks functional, though fine details slightly soften compared to 20/20 reference.";
    tone = "amber";
    nextStepAction =
      "Repeat once in bright even lighting, or mention any eye strain at your next routine check-up.";
  } else if (contrast && (contrast.category === "Slightly Reduced" || contrast.category === "Reduced")) {
    headline = "Sharp Clarity, Softer Low-Light Contrast";
    subline =
      "Your detail sharpness looks great, while faint grey shapes were harder to spot — worth mentioning if night driving feels hazy.";
    tone = "amber";
    nextStepAction =
      "Mention glare or night-vision sensitivity during your next comprehensive eye exam.";
  } else if (astigmatism?.hasFlag) {
    headline = "Sharp Clarity, Possible Uneven Focus";
    subline =
      "Some clock-dial lines looked darker than others, which can hint at mild astigmatism.";
    tone = "amber";
    nextStepAction =
      "A quick in-person exam can confirm exact astigmatism axis and cylinder strength.";
  }

  const everydayImpacts: EverydayImpact[] = [
    {
      label: "Phones & Laptop Screens",
      rating:
        worseMean <= 0.25 ? "Clear" : worseMean <= 0.55 ? "Slightly Soft" : "Needs Check",
      detail:
        worseMean <= 0.25
          ? "Text should read effortlessly with normal brightness."
          : "You may notice squinting or leaning closer to small fonts.",
    },
    {
      label: "Distance & Road Signs",
      rating:
        worseMean <= 0.12 ? "Clear" : worseMean <= 0.35 ? "Slightly Soft" : "Needs Check",
      detail:
        worseMean <= 0.12
          ? "Strong distance detail estimated for everyday navigation."
          : "Distant signs or whiteboard text may soften noticeably.",
    },
    {
      label: "Low-Light & Night Comfort",
      rating: contrast
        ? contrast.logCs >= 1.2
          ? "Clear"
          : contrast.logCs >= 0.9
            ? "Slightly Soft"
            : "Needs Check"
        : worseMean <= 0.2
          ? "Clear"
          : "Slightly Soft",
      detail: contrast
        ? `Contrast sensitivity rated ${contrast.category.toLowerCase()} (threshold ${contrast.thresholdPercent}%).`
        : "Run the optional 45-second contrast check for night-vision screening.",
    },
  ];

  return {
    score,
    headline,
    subline,
    tone,
    claritySummaryLeft: describeEyeClarity(leftMean),
    claritySummaryRight: describeEyeClarity(rightMean),
    clarityPercentLeft: logMarToClarityPercent(leftMean),
    clarityPercentRight: logMarToClarityPercent(rightMean),
    everydayImpacts,
    nextStepAction,
  };
}
