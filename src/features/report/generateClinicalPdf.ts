/**
 * Pure client-side 1-page A4 vector Clinical PDF generator using jsPDF.
 * Designed to hand directly to an optometrist or eye clinic (separate from the
 * collectible Cosmic Social Card).
 */

import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import {
  estimateEyeDiopter,
  type EyeDiopterEstimate,
} from "@/lib/clinical/diopterEstimator";
import { formatLogMar, logMarToSnellen } from "@/lib/optics";
import {
  buildSummaryPayloadFromSession,
  buildSummaryShareUrl,
} from "@/lib/report/shareCodec";
import type { StoredSession } from "./types";

export interface ClinicalPdfOptions {
  patientName?: string;
  clinicName?: string;
  modelVersion?: string;
  estLeft?: EyeDiopterEstimate;
  estRight?: EyeDiopterEstimate;
  /** Optional pre-rendered PNG data URL for the bottom-right QR code. */
  qrDataUrl?: string;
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

function drawQuestMiniChart(
  doc: jsPDF,
  session: StoredSession,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const padL = 12;
  const padR = 6;
  const padT = 8;
  const padB = 9;
  const px = x + padL;
  const py = y + padT;
  const pw = w - padL - padR;
  const ph = h - padT - padB;

  const minY = -0.2;
  const maxY = 1.3;
  const maxTrials = Math.max(
    12,
    session.leftEye.trials.length,
    session.rightEye.trials.length
  );

  const mapX = (trialIdx: number) =>
    px + ((trialIdx - 1) / Math.max(1, maxTrials - 1)) * pw;
  const mapY = (logMar: number) => {
    const clamped = Math.max(minY, Math.min(maxY, logMar));
    return py + ((maxY - clamped) / (maxY - minY)) * ph;
  };

  // Frame
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(x, y, w, h, 2, 2, "FD");

  // Horizontal grid lines
  const ticks = [-0.2, 0.0, 0.3, 0.6, 0.9, 1.2];
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  for (const tick of ticks) {
    const ty = mapY(tick);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(px, ty, px + pw, ty);
    doc.text(tick.toFixed(1), px - 2, ty + 1, { align: "right" });
  }

  // Axes
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(px, py, px, py + ph);
  doc.line(px, py + ph, px + pw, py + ph);

  doc.setFontSize(6.5);
  doc.text("Trial 1", px, py + ph + 4.2);
  doc.text(`Trial ${maxTrials}`, px + pw, py + ph + 4.2, { align: "right" });

  // Plot helper for one eye's trial sequence
  const plotEye = (
    trials: StoredSession["leftEye"]["trials"],
    finalEst: number,
    color: [number, number, number]
  ) => {
    if (trials.length === 0) return;
    doc.setDrawColor(color[0], color[1], color[2]);
    doc.setLineWidth(0.55);
    for (let i = 1; i < trials.length; i++) {
      const prev = trials[i - 1];
      const curr = trials[i];
      if (!prev || !curr) continue;
      doc.line(
        mapX(i),
        mapY(prev.posteriorMean),
        mapX(i + 1),
        mapY(curr.posteriorMean)
      );
    }

    doc.setFillColor(color[0], color[1], color[2]);
    for (let i = 0; i < trials.length; i++) {
      const tr = trials[i];
      if (!tr) continue;
      doc.circle(mapX(i + 1), mapY(tr.stimulusLogMar), 0.75, "F");
    }

    // Final dashed estimate line
    const estY = mapY(finalEst);
    doc.setLineWidth(0.3);
    doc.setLineDashPattern([1.2, 1.2], 0);
    doc.line(px, estY, px + pw, estY);
    doc.setLineDashPattern([], 0);
  };

  plotEye(session.leftEye.trials, session.leftEye.estimate.mean, [15, 118, 110]); // teal OS
  plotEye(session.rightEye.trials, session.rightEye.estimate.mean, [67, 56, 202]); // indigo OD

  // Legend
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(15, 23, 42);
  doc.text("BAYESIAN QUEST CONVERGENCE (LogMAR by Trial)", x + 4, y + 4.8);

  doc.setFillColor(67, 56, 202);
  doc.circle(x + w - 46, y + 4, 1.1, "F");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(67, 56, 202);
  doc.text("OD (Right)", x + w - 43.5, y + 4.9);

  doc.setFillColor(15, 118, 110);
  doc.circle(x + w - 24, y + 4, 1.1, "F");
  doc.setTextColor(15, 118, 110);
  doc.text("OS (Left)", x + w - 21.5, y + 4.9);
}

export function buildClinicalPdfDocument(
  session: StoredSession,
  options: ClinicalPdfOptions = {}
): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = 210;
  const margin = 15;
  const contentW = pageW - margin * 2;

  const estLeft =
    options.estLeft ??
    session.diopterLeft ??
    estimateEyeDiopter({
      distanceLogMar: session.leftEye.estimate.mean,
      distanceCm: session.actualMeanDistanceCm ?? session.targetDistanceCm,
      posteriorSd: session.leftEye.estimate.sd,
      duochrome: session.duochromeResult?.leftEye,
      nearLogMar: session.nearVisionResult?.nearLogMar,
      ageBracket: session.ageBracket,
      blurSymptom: session.blurSymptom,
      astigmatism: session.astigmatismResult,
      manualFallback: session.telemetryMode === "manual-fallback",
      hitResolutionCeiling: session.leftEye.hitResolutionCeiling,
    });

  const estRight =
    options.estRight ??
    session.diopterRight ??
    estimateEyeDiopter({
      distanceLogMar: session.rightEye.estimate.mean,
      distanceCm: session.actualMeanDistanceCm ?? session.targetDistanceCm,
      posteriorSd: session.rightEye.estimate.sd,
      duochrome: session.duochromeResult?.rightEye,
      nearLogMar: session.nearVisionResult?.nearLogMar,
      ageBracket: session.ageBracket,
      blurSymptom: session.blurSymptom,
      astigmatism: session.astigmatismResult,
      manualFallback: session.telemetryMode === "manual-fallback",
      hitResolutionCeiling: session.rightEye.hitResolutionCeiling,
    });

  const odSnellen = logMarToSnellen(session.rightEye.estimate.mean);
  const osSnellen = logMarToSnellen(session.leftEye.estimate.mean);

  const calMethod =
    session.calibrationMethod === "screen-diagonal" && session.diagonalInches
      ? `Screen Diagonal (${session.diagonalInches}" display)`
      : "ISO ID-1 Card Calibration";
  const modelVersion = options.modelVersion ?? "v1.0-baseline";
  const clinicTitle = options.clinicName?.trim() || session.clinicName?.trim() || null;
  const patientName =
    options.patientName?.trim() ||
    session.patientName?.trim() ||
    "____________________________";
  const testDateStr = new Date(session.createdAt).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  // 1. Header Band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 28, "F");
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 28, pageW, 2, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(clinicTitle ? 14 : 16);
  doc.text(
    asciiSafe(
      clinicTitle
        ? `${clinicTitle} - Clinical Vision Summary`
        : "OptiAI - Clinical Vision Screening Summary"
    ),
    margin,
    13
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    asciiSafe(
      clinicTitle
        ? "Powered by OptiAI  |  Non-Diagnostic Screening Report  |  opti-ai-vision.netlify.app"
        : "Doctor-Ready AI Screening Report (Non-Diagnostic)  |  opti-ai-vision.netlify.app"
    ),
    margin,
    20.5
  );

  doc.setFont("courier", "bold");
  doc.setFontSize(8);
  doc.setTextColor(94, 234, 212);
  doc.text(asciiSafe(`MODEL: ${modelVersion}`), pageW - margin, 13, { align: "right" });
  doc.setFont("courier", "normal");
  doc.setTextColor(203, 213, 225);
  doc.text(asciiSafe(`ID: ${session.id.slice(0, 20)}`), pageW - margin, 20.5, {
    align: "right",
  });

  // 2. Patient & Session Metadata Strip
  let y = 37;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentW, 24, 2, 2, "FD");

  const metaLeftX = margin + 4;
  const metaMidX = margin + contentW * 0.52;
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(100, 116, 139);
  doc.text("PATIENT NAME", metaLeftX, y + 6);
  doc.text("CALIBRATION METHOD", metaLeftX, y + 15);
  doc.text("DATE / TIME", metaMidX, y + 6);
  doc.text("VIEWING DISTANCE & MODE", metaMidX, y + 15);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(asciiSafe(patientName), metaLeftX, y + 10.5);
  doc.text(asciiSafe(calMethod), metaLeftX, y + 19.5);
  doc.text(asciiSafe(testDateStr), metaMidX, y + 10.5);
  doc.text(
    asciiSafe(
      `${session.targetDistanceCm} cm (${
        session.telemetryMode === "webcam" ? "Camera-Verified" : "Manual Fallback"
      })`
    ),
    metaMidX,
    y + 19.5
  );

  // 3. Refractive Screening Table
  y += 32;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("1. Estimated Refractive & Acuity Screening", margin, y);

  y += 4;
  const colX = {
    eye: margin + 2,
    sph: margin + 26,
    range: margin + 54,
    add: margin + 84,
    astig: margin + 102,
    acuity: margin + 128,
    ci: margin + 156,
  };
  const cols: Array<[string, number]> = [
    ["EYE", colX.eye],
    ["EST. SPH (D)", colX.sph],
    ["CONF. RANGE", colX.range],
    ["EST. ADD", colX.add],
    ["ASTIG. / AXIS", colX.astig],
    ["VISUAL ACUITY", colX.acuity],
    ["95% CI (LogMAR)", colX.ci],
  ];

  doc.setFillColor(15, 118, 110);
  doc.rect(margin, y, contentW, 8.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.8);
  doc.setTextColor(255, 255, 255);
  for (const [label, cx] of cols) {
    doc.text(label, cx, y + 5.6);
  }

  const astigLabel = session.astigmatismResult
    ? session.astigmatismResult.hasFlag
      ? session.astigmatismResult.estimatedAxisDeg !== null
        ? `Flag / ${session.astigmatismResult.estimatedAxisDeg} deg`
        : "Flagged"
      : "None"
    : "Not tested";

  const drawRow = (
    rowY: number,
    eyeLabel: string,
    est: EyeDiopterEstimate,
    snellen: { metric: string; imperial: string },
    eyeRes: StoredSession["leftEye"],
    altBg: boolean
  ) => {
    if (altBg) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, rowY, contentW, 13, "F");
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, rowY + 13, margin + contentW, rowY + 13);

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text(eyeLabel, colX.eye, rowY + 6.5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(asciiSafe(est.conditionLabel.slice(0, 18)), colX.eye, rowY + 10.5);

    doc.setFont("courier", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(asciiSafe(est.formattedSph), colX.sph, rowY + 7.8);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text(asciiSafe(est.formattedRange), colX.range, rowY + 7.8);
    doc.text(
      asciiSafe(est.formattedAdd ? est.formattedAdd : "N/A"),
      colX.add,
      rowY + 7.8
    );
    doc.text(asciiSafe(astigLabel), colX.astig, rowY + 7.8);

    const acuityText = eyeRes.hitResolutionCeiling
      ? "6/6+ | 20/20+"
      : `${snellen.metric} | ${snellen.imperial}`;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.text(asciiSafe(acuityText), colX.acuity, rowY + 5.8);
    doc.setFont("courier", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      asciiSafe(`${formatLogMar(eyeRes.estimate.mean)} LogMAR`),
      colX.acuity,
      rowY + 10.2
    );

    doc.text(
      asciiSafe(
        `[${formatLogMar(eyeRes.estimate.ciLow)}, ${formatLogMar(
          eyeRes.estimate.ciHigh
        )}]`
      ),
      colX.ci,
      rowY + 7.8
    );
  };

  y += 8.5;
  drawRow(y, "OD (Right)", estRight, odSnellen, session.rightEye, false);
  y += 13;
  drawRow(y, "OS (Left)", estLeft, osSnellen, session.leftEye, true);
  y += 13;

  // 4. Secondary Checks & Session Reliability
  y += 9;
  const halfW = (contentW - 6) / 2;

  // Left card: Secondary Checks
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("2. Secondary Screening Checks", margin, y);
  doc.text("3. Session Reliability Score", margin + halfW + 6, y);

  y += 3.5;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, halfW, 44, 2, 2, "FD");
  doc.roundedRect(margin + halfW + 6, y, halfW, 44, 2, 2, "FD");

  const contrastText = session.contrastResult
    ? `${session.contrastResult.thresholdPercent.toFixed(1)}% Weber (${session.contrastResult.category})`
    : "Not completed";
  const duoText = session.duochromeResult
    ? `OD: ${session.duochromeResult.rightEye} | OS: ${session.duochromeResult.leftEye}`
    : "Not completed";
  const nearText = session.nearVisionResult
    ? `${session.nearVisionResult.snellenMetric} | ${session.nearVisionResult.snellenImperial} (${session.nearVisionResult.distanceCm} cm)`
    : "Not completed";
  const asymText = session.assessment.hasAnisometropiaFlag
    ? `FLAGGED (${session.assessment.asymmetryLogMar.toFixed(2)} LogMAR diff)`
    : `Normal (${session.assessment.asymmetryLogMar.toFixed(2)} LogMAR diff)`;

  const pdText = session.pdResult
    ? `${session.pdResult.binocularPdMm.toFixed(1)} mm (OD ${session.pdResult.monocularOdMm.toFixed(1)} | OS ${session.pdResult.monocularOsMm.toFixed(1)})`
    : "Not measured";
  const amslerText = session.amslerResult
    ? session.amslerResult.status === "distortion_flagged"
      ? "DISTORTION FLAGGED"
      : "Normal (straight)"
    : "Not tested";
  const colorText = session.colorVisionResult
    ? `${session.colorVisionResult.score}/${session.colorVisionResult.totalPlates} (${session.colorVisionResult.category.replace("Possible ", "")})`
    : "Not tested";

  const secRows: Array<[string, string]> = [
    ["Contrast Sensitivity", contrastText],
    ["Red-Green Duochrome", duoText],
    ["Near Vision (40 cm)", nearText],
    ["L-R Asymmetry", asymText],
    ["PD / Amsler / Color", `${session.pdResult ? `${session.pdResult.binocularPdMm.toFixed(1)}mm` : "-"} | ${session.amslerResult ? (session.amslerResult.status === "normal" ? "Clear" : "FLAG") : "-"} | ${session.colorVisionResult ? `${session.colorVisionResult.score}/6` : "-"}`],
  ];
  void pdText;
  void amslerText;
  void colorText;

  secRows.forEach(([k, v], i) => {
    const ry = y + 7 + i * 7.8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(k, margin + 4, ry);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(asciiSafe(v), margin + halfW - 4, ry, { align: "right" });
  });

  // Right card: Reliability Breakdown
  const rel = session.reliability;
  const rx = margin + halfW + 10;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(15, 118, 110);
  doc.text(`${rel.overallScore}%`, rx, y + 11);
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`${rel.label} Reliability`, rx + 20, y + 9.5);

  const relRows: Array<[string, string]> = [
    ["Distance Stability", `${rel.distanceScore} / 40`],
    ["Anti-Squint Compliance", `${rel.antiSquintScore} / 25`],
    ["QUEST Convergence", `${rel.convergenceScore} / 25`],
    ["Ambient Lighting", `${rel.lightingScore} / 10`],
  ];
  relRows.forEach(([k, v], i) => {
    const ry = y + 18.5 + i * 6.2;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(k, rx, ry);
    doc.setFont("courier", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(v, margin + contentW - 4, ry, { align: "right" });
  });

  // 5. Clinical Summary Box
  y += 51;
  doc.setFillColor(240, 253, 250);
  doc.setDrawColor(153, 246, 228);
  doc.roundedRect(margin, y, contentW, 20, 2, 2, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(17, 94, 89);
  doc.text(asciiSafe(session.assessment.summaryHeadline), margin + 4, y + 6.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  const recLines = doc.splitTextToSize(
    asciiSafe(session.assessment.recommendation),
    contentW - 8
  ) as string[];
  doc.text(recLines.slice(0, 2), margin + 4, y + 12.2);

  // 6. Vector QUEST Convergence Mini-Chart
  y += 27;
  drawQuestMiniChart(doc, session, margin, y, contentW, 56);

  // 7. Calibration & Trial Metadata Note + Optional Scannable QR Code
  y += 63;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    asciiSafe(
      `Calibration: ${session.pixelsPerMm.toFixed(2)} CSS px/mm (DPR ${session.calibratedDpr.toFixed(
        2
      )})  |  OD trials: ${session.rightEye.trials.length}  |  OS trials: ${
        session.leftEye.trials.length
      }  |  Focal ref locked: ${session.referenceFocalLocked ? "Yes" : "No"}`
    ),
    margin,
    y
  );

  if (options.qrDataUrl) {
    const qrSize = 24;
    const qrX = pageW - margin - qrSize;
    const qrY = 242;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(qrX - 1.5, qrY - 1.5, qrSize + 3, qrSize + 3, 1.5, 1.5, "FD");
    doc.addImage(options.qrDataUrl, "PNG", qrX, qrY, qrSize, qrSize);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.8);
    doc.setTextColor(15, 118, 110);
    doc.text("Scan for Interactive", qrX - 3, qrY + 10, { align: "right" });
    doc.text("3D Clinical View", qrX - 3, qrY + 13.5, { align: "right" });
  }

  // 8. Disclaimer Footer
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, 272, pageW - margin, 272);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(146, 64, 14);
  doc.text(
    "CLINICAL DISCLAIMER: AI-Estimated Vision Screening Summary — Not a Medical Prescription.",
    pageW / 2,
    277.5,
    { align: "center" }
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(
    "Confirm final lens power via in-person retinoscopy/subjective refraction by a licensed optometrist.",
    pageW / 2,
    282.5,
    { align: "center" }
  );

  return doc;
}

export async function downloadClinicalPdf(
  session: StoredSession,
  options: ClinicalPdfOptions = {}
): Promise<void> {
  let qrDataUrl = options.qrDataUrl;
  if (!qrDataUrl) {
    try {
      const estLeft =
        options.estLeft ??
        session.diopterLeft ??
        estimateEyeDiopter({
          distanceLogMar: session.leftEye.estimate.mean,
          distanceCm: session.actualMeanDistanceCm ?? session.targetDistanceCm,
          posteriorSd: session.leftEye.estimate.sd,
          duochrome: session.duochromeResult?.leftEye,
          nearLogMar: session.nearVisionResult?.nearLogMar,
          ageBracket: session.ageBracket,
          blurSymptom: session.blurSymptom,
          astigmatism: session.astigmatismResult,
          manualFallback: session.telemetryMode === "manual-fallback",
          hitResolutionCeiling: session.leftEye.hitResolutionCeiling,
        });
      const estRight =
        options.estRight ??
        session.diopterRight ??
        estimateEyeDiopter({
          distanceLogMar: session.rightEye.estimate.mean,
          distanceCm: session.actualMeanDistanceCm ?? session.targetDistanceCm,
          posteriorSd: session.rightEye.estimate.sd,
          duochrome: session.duochromeResult?.rightEye,
          nearLogMar: session.nearVisionResult?.nearLogMar,
          ageBracket: session.ageBracket,
          blurSymptom: session.blurSymptom,
          astigmatism: session.astigmatismResult,
          manualFallback: session.telemetryMode === "manual-fallback",
          hitResolutionCeiling: session.rightEye.hitResolutionCeiling,
        });
      const payload = buildSummaryPayloadFromSession(session, estLeft, estRight, {
        modelVersion: options.modelVersion,
        clinicName: options.clinicName,
      });
      const origin =
        typeof window !== "undefined" && !window.location.hostname.includes("localhost")
          ? window.location.origin
          : "https://opti-ai-vision.netlify.app";
      const shareUrl = buildSummaryShareUrl(payload, origin);
      qrDataUrl = await QRCode.toDataURL(shareUrl, {
        width: 180,
        margin: 1,
        errorCorrectionLevel: "M",
        color: { dark: "#0f172a", light: "#ffffff" },
      });
    } catch {
      qrDataUrl = undefined;
    }
  }

  const doc = buildClinicalPdfDocument(session, { ...options, qrDataUrl });
  const datePart = session.createdAt.slice(0, 10);
  doc.save(`OptiAI-Clinical-Report-${datePart}.pdf`);
}
