/**
 * Co-Signed Clinician Review A4 PDF generator using jsPDF.
 * Clearly separates Section 1 (OptiAI Automated Screening Telemetry) from
 * Section 2 (Licensed Clinician Verification, Manifest Refraction & Sign-Off).
 */

import { jsPDF } from "jspdf";
import { formatDiopter } from "@/lib/clinical/diopterEstimator";
import type { ShareableSummaryPayload } from "@/lib/report/shareCodec";

export type ClinicianFollowUpPlan =
  | "Routine 12-Month Review"
  | "Prescription Glasses Recommended"
  | "Dilated Fundus / Slit-Lamp Exam Required"
  | "Urgent Ophthalmologist Referral";

export interface ClinicianReviewInput {
  clinicianName: string;
  licenseId: string;
  clinicName: string;
  verifiedOdSph: string;
  verifiedOdCyl: string;
  verifiedOdAxis: string;
  verifiedOsSph: string;
  verifiedOsCyl: string;
  verifiedOsAxis: string;
  followUpPlan: ClinicianFollowUpPlan;
  notes: string;
  reviewedDate: string;
}

function asciiSafe(text: string): string {
  return text
    .replace(/−/g, "-")
    .replace(/–|—/g, "-")
    .replace(/·/g, "|")
    .replace(/°/g, " deg")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/±/g, "+/-");
}

function formatDelta(aiSph: number, verifiedRaw: string): string {
  const num = Number(verifiedRaw);
  if (!verifiedRaw.trim() || !Number.isFinite(num)) return "-";
  const d = num - aiSph;
  return `${d >= 0 ? "+" : ""}${d.toFixed(2)} D`;
}

export function buildClinicianReviewPdfDocument(
  payload: ShareableSummaryPayload,
  review: ClinicianReviewInput
): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageW = 210;
  const margin = 14;
  const contentW = pageW - margin * 2;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 28, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("OptiAI — Tele-Optometry Clinician Review & Co-Sign", margin, 12.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    asciiSafe(
      `Clinic: ${review.clinicName.trim() || payload.cn || "Licensed Eye Clinic"}  |  Screening Date: ${payload.d}  |  Review Date: ${review.reviewedDate}`
    ),
    margin,
    20
  );

  // SECTION 1: Automated AI Screening Telemetry
  let y = 38;
  doc.setFillColor(240, 253, 250);
  doc.setDrawColor(153, 246, 228);
  doc.roundedRect(margin, y, contentW, 56, 2, 2, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(17, 94, 89);
  doc.text("SECTION 1: OptiAI Automated Screening Telemetry (Pre-Exam Estimate)", margin + 4, y + 7.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(
    asciiSafe(`Model: ${payload.mv}  |  Reliability: ${payload.rel}%  |  Distance: ${payload.dist ?? 100} cm`),
    margin + 4,
    y + 14.5
  );

  // OD / OS table inside Section 1
  const colX = [margin + 4, margin + 32, margin + 62, margin + 96, margin + 128];
  doc.setFillColor(226, 232, 240);
  doc.rect(margin + 3, y + 18, contentW - 6, 7, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.6);
  doc.text("Eye", colX[0]!, y + 22.8);
  doc.text("AI Est. SPH", colX[1]!, y + 22.8);
  doc.text("Acuity", colX[2]!, y + 22.8);
  doc.text("LogMAR", colX[3]!, y + 22.8);
  doc.text("Est. ADD", colX[4]!, y + 22.8);

  doc.setFont("courier", "bold");
  doc.setFontSize(8);
  doc.text("OD (Right)", colX[0]!, y + 31);
  doc.text(asciiSafe(formatDiopter(payload.od.sph)), colX[1]!, y + 31);
  doc.text(asciiSafe(payload.od.ac), colX[2]!, y + 31);
  doc.text(payload.od.lm.toFixed(2), colX[3]!, y + 31);
  doc.text(payload.od.add ? `+${payload.od.add.toFixed(2)} D` : "-", colX[4]!, y + 31);

  doc.text("OS (Left)", colX[0]!, y + 39);
  doc.text(asciiSafe(formatDiopter(payload.os.sph)), colX[1]!, y + 39);
  doc.text(asciiSafe(payload.os.ac), colX[2]!, y + 39);
  doc.text(payload.os.lm.toFixed(2), colX[3]!, y + 39);
  doc.text(payload.os.add ? `+${payload.os.add.toFixed(2)} D` : "-", colX[4]!, y + 39);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const supp = [
    `PD: ${payload.pd !== null && payload.pd !== undefined ? `${payload.pd.toFixed(1)} mm` : "N/A"}`,
    `Astigmatism: ${payload.ast ? (payload.ast.flag ? `Flagged (${payload.ast.axis ?? "-"} deg)` : "None") : "N/A"}`,
    `Amsler: ${payload.ams ? (payload.ams === "flag" ? "Distortion Flagged" : "Clear") : "N/A"}`,
    `Color: ${payload.col ?? "N/A"}`,
  ].join("  |  ");
  doc.text(asciiSafe(supp), margin + 4, y + 49.5);

  // SECTION 2: Licensed Clinician Verification & Sign-Off
  y += 66;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(margin, y, contentW, 128, 2, 2, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("SECTION 2: Licensed Clinician Review & Co-Sign", margin + 4, y + 7.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.text(
    asciiSafe(`Clinician: ${review.clinicianName.trim() || "____________________________"}`),
    margin + 4,
    y + 16
  );
  doc.text(
    asciiSafe(`License / Reg. ID: ${review.licenseId.trim() || "______________________"}`),
    margin + 96,
    y + 16
  );

  // Verified Manifest Refraction Table
  doc.setFillColor(241, 245, 249);
  doc.rect(margin + 3, y + 22, contentW - 6, 7, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.6);
  doc.text("Eye", colX[0]!, y + 26.8);
  doc.text("Verified SPH", colX[1]!, y + 26.8);
  doc.text("CYL / AXIS", colX[2]!, y + 26.8);
  doc.text("AI vs Rx Delta", colX[3]!, y + 26.8);

  doc.setFont("courier", "normal");
  doc.setFontSize(8);
  doc.text("OD (Right)", colX[0]!, y + 35);
  doc.text(asciiSafe(review.verifiedOdSph ? `${review.verifiedOdSph} D` : "________"), colX[1]!, y + 35);
  doc.text(
    asciiSafe(
      review.verifiedOdCyl || review.verifiedOdAxis
        ? `${review.verifiedOdCyl || "0.00"} / ${review.verifiedOdAxis || "-"} deg`
        : "________"
    ),
    colX[2]!,
    y + 35
  );
  doc.text(asciiSafe(formatDelta(payload.od.sph, review.verifiedOdSph)), colX[3]!, y + 35);

  doc.text("OS (Left)", colX[0]!, y + 43);
  doc.text(asciiSafe(review.verifiedOsSph ? `${review.verifiedOsSph} D` : "________"), colX[1]!, y + 43);
  doc.text(
    asciiSafe(
      review.verifiedOsCyl || review.verifiedOsAxis
        ? `${review.verifiedOsCyl || "0.00"} / ${review.verifiedOsAxis || "-"} deg`
        : "________"
    ),
    colX[2]!,
    y + 43
  );
  doc.text(asciiSafe(formatDelta(payload.os.sph, review.verifiedOsSph)), colX[3]!, y + 43);

  // Follow-up plan
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(15, 118, 110);
  doc.text(asciiSafe(`Clinical Impression & Follow-Up: ${review.followUpPlan}`), margin + 4, y + 56);

  // Notes
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text("Clinician Notes:", margin + 4, y + 66);
  doc.setFont("helvetica", "normal");
  const noteText =
    review.notes.trim() || "Verified in-person subjective refraction / clinical impression recorded above.";
  const noteLines = doc.splitTextToSize(asciiSafe(noteText), contentW - 8) as string[];
  doc.text(noteLines.slice(0, 6), margin + 4, y + 72);

  // Signature block
  doc.setDrawColor(100, 116, 139);
  doc.line(margin + 4, y + 112, margin + 84, y + 112);
  doc.line(margin + 106, y + 112, margin + contentW - 6, y + 112);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text("Clinician Signature & Stamp", margin + 4, y + 117);
  doc.text("Date Signed", margin + 106, y + 117);

  // Disclaimer footer
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, 272, pageW - margin, 272);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(
    "Final prescription authority rests solely with the licensed optometrist / ophthalmologist signing Section 2.",
    pageW / 2,
    279,
    { align: "center" }
  );

  return doc;
}

export function downloadClinicianReviewPdf(
  payload: ShareableSummaryPayload,
  review: ClinicianReviewInput
): void {
  const doc = buildClinicianReviewPdfDocument(payload, review);
  const datePart = review.reviewedDate || new Date().toISOString().slice(0, 10);
  doc.save(`OptiAI-Clinician-Review-${datePart}.pdf`);
}
