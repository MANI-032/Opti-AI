/**
 * Executive Vision Camp Cohort Summary A4 PDF generator using jsPDF.
 * Designed for school principals, corporate HR leaders, and eye-camp organizers.
 */

import { jsPDF } from "jspdf";
import type { CohortAnalyticsSummary, VisionCampaign } from "./campaignAnalytics";

function asciiSafe(text: string): string {
  return text.replace(/–|—/g, "-").replace(/·/g, "|");
}

export function buildCampaignPdfDocument(
  campaign: VisionCampaign,
  stats: CohortAnalyticsSummary
): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageW = 210;
  const margin = 14;
  const contentW = pageW - margin * 2;

  // Dark executive header
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageW, 28, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("OptiAI — Executive Vision Camp Summary Report", margin, 12.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(
    asciiSafe(`${campaign.name}  |  Org: ${campaign.organization || "Partner Institution"}`),
    margin,
    20
  );

  // KPI cards
  let y = 38;
  const boxW = (contentW - 9) / 4;
  const kpis: Array<[string, string, [number, number, number]]> = [
    ["Total Screened", String(stats.total), [15, 23, 42]],
    ["GREEN (Normal)", `${stats.greenCount} (${stats.greenPct}%)`, [5, 150, 105]],
    ["AMBER (Check)", `${stats.amberCount} (${stats.amberPct}%)`, [217, 119, 6]],
    ["RED (Referral)", `${stats.redCount} (${stats.redPct}%)`, [225, 29, 72]],
  ];

  kpis.forEach(([label, val, col], idx) => {
    const bx = margin + idx * (boxW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(bx, y, boxW, 22, 2, 2, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(label, bx + 4, y + 7.5);
    doc.setFont("courier", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(col[0], col[1], col[2]);
    doc.text(val, bx + 4, y + 16);
  });

  // Prevalence Breakdown
  y += 32;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("Condition Prevalence Summary (Anonymized Cohort)", margin, y);

  y += 6;
  const prevRows: Array<[string, string]> = [
    ["Myopia (SPH <= -0.50 D)", `${stats.myopiaCount} participants (${stats.myopiaPct}%)`],
    ["Hyperopia / Presbyopia (SPH >= +0.75 D)", `${stats.hyperopiaCount} participants (${stats.hyperopiaPct}%)`],
    ["Astigmatism Flagged", `${stats.astigmatismCount} participants (${stats.astigmatismPct}%)`],
    ["Color Vision Deficiency Flagged", `${stats.colorFlagCount} participants (${stats.colorFlagPct}%)`],
  ];
  prevRows.forEach(([k, v], i) => {
    const ry = y + i * 9;
    doc.setFillColor(i % 2 === 0 ? 248 : 255, i % 2 === 0 ? 250 : 255, i % 2 === 0 ? 252 : 255);
    doc.rect(margin, ry, contentW, 8.5, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(k, margin + 4, ry + 5.7);
    doc.setFont("courier", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(v, margin + contentW - 4, ry + 5.7, { align: "right" });
  });

  // Age-group breakdown
  y += 46;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("Age-Group Screening Breakdown", margin, y);

  y += 6;
  stats.ageBuckets.forEach((b, i) => {
    const ry = y + i * 9;
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, ry, contentW, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(asciiSafe(b.bucket), margin + 4, ry + 5.4);
    doc.setFont("courier", "normal");
    doc.text(
      `Total: ${b.total}  |  Flagged (AMBER+RED): ${b.flagged}  |  Myopia: ${b.myopiaCount}`,
      margin + contentW - 4,
      ry + 5.4,
      { align: "right" }
    );
  });

  // Footer
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, 272, pageW - margin, 272);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    "Anonymized institutional cohort summary. All flagged individuals are advised to confirm with a licensed optometrist.",
    pageW / 2,
    279,
    { align: "center" }
  );

  return doc;
}

export function downloadCampaignPdf(
  campaign: VisionCampaign,
  stats: CohortAnalyticsSummary
): void {
  const doc = buildCampaignPdfDocument(campaign, stats);
  const slug = campaign.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 28) || "camp";
  doc.save(`OptiAI-Campaign-${slug}.pdf`);
}
