/**
 * Automated traffic-light clinical triage for B2B optical shop, clinic, school,
 * and community eye-camp kiosk screening queues.
 * Zero DOM dependencies.
 */

import type { RedFlagSymptoms } from "@/features/safety/RedFlagTriage";
import type { AmslerResult } from "@/features/amsler/amslerTypes";

export type TriageLevel = "GREEN" | "AMBER" | "RED";

export interface TriageEvaluationInput {
  leftLogMar: number;
  rightLogMar: number;
  asymmetryLogMar: number;
  hasAstigmatismFlag?: boolean;
  amslerResult?: AmslerResult | null;
  redFlags?: RedFlagSymptoms | null;
}

export interface TriageEvaluation {
  level: TriageLevel;
  headline: string;
  actionSummary: string;
  reasons: string[];
}

export function evaluateClinicalTriage(
  input: TriageEvaluationInput
): TriageEvaluation {
  const worseLogMar = Math.max(input.leftLogMar, input.rightLogMar);
  const redReasons: string[] = [];
  const amberReasons: string[] = [];

  if (
    input.redFlags &&
    (input.redFlags.suddenVisionLoss ||
      input.redFlags.flashesOrFloaters ||
      input.redFlags.severePainOrRedness ||
      input.redFlags.suddenDoubleVision)
  ) {
    redReasons.push("Urgent red-flag symptom(s) reported");
  }

  if (input.amslerResult && input.amslerResult.status === "distortion_flagged") {
    redReasons.push("Amsler grid macular distortion flagged");
  }

  if (worseLogMar > 0.5) {
    redReasons.push(`Worse eye acuity > 0.50 LogMAR (${worseLogMar.toFixed(2)})`);
  }

  if (input.asymmetryLogMar >= 0.3) {
    redReasons.push(
      `Significant L-R asymmetry (${input.asymmetryLogMar.toFixed(2)} LogMAR)`
    );
  }

  if (redReasons.length > 0) {
    return {
      level: "RED",
      headline: "Priority Ophthalmologist Referral",
      actionSummary: "Refer for urgent in-person comprehensive eye examination.",
      reasons: redReasons,
    };
  }

  if (worseLogMar > 0.1 && worseLogMar <= 0.5) {
    amberReasons.push(`Reduced acuity (${worseLogMar.toFixed(2)} LogMAR worse eye)`);
  }

  if (input.hasAstigmatismFlag) {
    amberReasons.push("Possible astigmatism flagged on dial");
  }

  if (input.asymmetryLogMar >= 0.18) {
    amberReasons.push(`Mild L-R asymmetry (${input.asymmetryLogMar.toFixed(2)} LogMAR)`);
  }

  if (amberReasons.length > 0) {
    return {
      level: "AMBER",
      headline: "Refractive / Optometrist Check Recommended",
      actionSummary: "Schedule a routine refraction & lens power check.",
      reasons: amberReasons,
    };
  }

  return {
    level: "GREEN",
    headline: "Normal Screening",
    actionSummary: "Routine follow-up in 12 months (or sooner if symptoms change).",
    reasons: ["Both eyes ≤ 0.10 LogMAR with no red flags or distortion"],
  };
}

export interface ClinicQueueEntry {
  id: string;
  tokenName: string;
  age: number;
  phoneOrNotes: string;
  screenedAt: string;
  triage: TriageEvaluation;
  odSph: string;
  osSph: string;
  odAcuity: string;
  osAcuity: string;
  pdMm: string;
  amsler: string;
  colorVision: string;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportClinicQueueCsv(
  entries: readonly ClinicQueueEntry[],
  clinicName?: string
): string {
  const header =
    "clinic,token_or_name,age,phone_notes,screened_at,triage_level,od_sph,os_sph,od_acuity,os_acuity,pd_mm,amsler,color_vision";
  const rows = entries.map((e) =>
    [
      clinicName?.trim() || "OptiAI Clinic Kiosk",
      e.tokenName,
      e.age,
      e.phoneOrNotes,
      e.screenedAt,
      e.triage.level,
      e.odSph,
      e.osSph,
      e.odAcuity,
      e.osAcuity,
      e.pdMm,
      e.amsler,
      e.colorVision,
    ]
      .map(escapeCsvCell)
      .join(",")
  );
  return [header, ...rows].join("\n");
}
