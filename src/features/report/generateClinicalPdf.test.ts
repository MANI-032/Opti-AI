import { describe, expect, it } from "vitest";
import { buildClinicalPdfDocument } from "./generateClinicalPdf";
import type { StoredSession } from "./types";

function makeSession(full: boolean): StoredSession {
  const createdAt = "2027-01-01T06:00:00.000Z";
  const trials = [
    {
      trialNumber: 1,
      stimulusLogMar: 0.3,
      correct: true,
      reactionTimeMs: 850,
      orientation: "right" as const,
      responseOrientation: "right" as const,
      skipped: false,
      posteriorMean: 0.18,
      posteriorSd: 0.32,
      posteriorMode: 0.18,
      ciLow: -0.44,
      ciHigh: 0.8,
      entropyBits: 3.1,
      distanceCm: 100,
      isHesitation: false,
    },
    {
      trialNumber: 2,
      stimulusLogMar: 0.16,
      correct: false,
      reactionTimeMs: 1120,
      orientation: "up" as const,
      responseOrientation: "left" as const,
      skipped: false,
      posteriorMean: 0.24,
      posteriorSd: 0.24,
      posteriorMode: 0.24,
      ciLow: -0.22,
      ciHigh: 0.7,
      entropyBits: 2.7,
      distanceCm: 100,
      isHesitation: false,
    },
  ];

  return {
    id: full ? "optiai-full-pdf-1" : "optiai-partial-pdf-1",
    createdAt,
    telemetryMode: full ? "webcam" : "manual-fallback",
    targetDistanceCm: full ? 150 : 100,
    pixelsPerMm: 3.78,
    calibratedDpr: 1.5,
    calibrationMethod: full ? "screen-diagonal" : "card",
    diagonalInches: full ? 15.6 : null,
    referenceFocalLocked: full,
    leftEye: {
      eye: "left",
      label: "Left Eye (OS)",
      estimate: {
        mean: 0.32,
        mode: 0.32,
        sd: 0.04,
        ciLow: 0.24,
        ciHigh: 0.4,
        ciHalfWidth: 0.08,
        entropyBits: 1.2,
        trialsCompleted: 14,
        converged: true,
        shouldStop: true,
        stopReason: "converged",
        medianReactionTimeMs: 920,
        hesitationCount: 1,
      },
      trials,
      compliance: {
        totalSamples: 20,
        inRangeSamples: 19,
        inRangeRatio: 0.95,
        meanDistanceCm: 150,
        distanceSdCm: 2,
        distancePauseCount: 0,
        squintPauseCount: 0,
        averageLightScore: 70,
        wrongEyeCoverSamples: 0,
      },
      completedAt: createdAt,
    },
    rightEye: {
      eye: "right",
      label: "Right Eye (OD)",
      estimate: {
        mean: 0.08,
        mode: 0.08,
        sd: 0.04,
        ciLow: 0.0,
        ciHigh: 0.16,
        ciHalfWidth: 0.08,
        entropyBits: 1.2,
        trialsCompleted: 12,
        converged: true,
        shouldStop: true,
        stopReason: "converged",
        medianReactionTimeMs: 920,
        hesitationCount: 1,
      },
      trials,
      compliance: {
        totalSamples: 20,
        inRangeSamples: 20,
        inRangeRatio: 1,
        meanDistanceCm: 150,
        distanceSdCm: 1.5,
        distancePauseCount: 0,
        squintPauseCount: 0,
        averageLightScore: 70,
        wrongEyeCoverSamples: 0,
      },
      completedAt: createdAt,
    },
    contrastResult: full
      ? {
          thresholdPercent: 2.5,
          logCs: 1.6,
          category: "Excellent",
          trialsCompleted: 10,
          reversals: 4,
          stimulusLogMar: 0.6,
          trials: [],
          completedAt: createdAt,
        }
      : null,
    duochromeResult: full
      ? { leftEye: "red", rightEye: "equal", completedAt: createdAt }
      : null,
    nearVisionResult: full
      ? {
          nearLogMar: 0.1,
          snellenMetric: "6/7.5",
          snellenImperial: "20/25",
          trialsCompleted: 6,
          distanceCm: 40,
          completedAt: createdAt,
        }
      : null,
    astigmatismResult: full
      ? {
          allEqual: false,
          selectedMeridiansDeg: [90],
          sharpMeridianDeg: 90,
          estimatedAxisDeg: 0,
          severity: "notable-possible",
          hasFlag: true,
          summary: "Possible astigmatism near axis 0 deg.",
          completedAt: createdAt,
        }
      : null,
    reliability: {
      overallScore: full ? 91 : 64,
      label: full ? "High" : "Moderate",
      distanceScore: full ? 38 : 20,
      antiSquintScore: full ? 25 : 18,
      convergenceScore: full ? 21 : 20,
      lightingScore: full ? 7 : 6,
      notes: [],
    },
    assessment: {
      leftCategory: "Mild Reduction",
      rightCategory: "Normal",
      betterEyeCategory: "Normal",
      asymmetryLogMar: 0.24,
      hasAnisometropiaFlag: true,
      refractiveBracketLeft: "-0.75 D to -1.00 D",
      refractiveBracketRight: "0.00 D to -0.25 D",
      summaryHeadline: "Mild Left-Eye Blur Detected",
      recommendation: "Consider an in-person comprehensive eye examination.",
    },
  };
}

describe("doctor-ready clinical vector PDF generator", () => {
  it("generates a valid 1-page A4 %PDF- document for a full screening session", () => {
    const doc = buildClinicalPdfDocument(makeSession(true), {
      patientName: "Mani",
      modelVersion: "v1.0-baseline",
    });
    const raw = doc.output("arraybuffer");
    const header = new TextDecoder().decode(raw.slice(0, 5));

    expect(header).toBe("%PDF-");
    expect(doc.getNumberOfPages()).toBe(1);
    expect(raw.byteLength).toBeGreaterThan(2000);
  });

  it("generates a valid 1-page A4 %PDF- document for a partial screening session", () => {
    const doc = buildClinicalPdfDocument(makeSession(false));
    const raw = doc.output("arraybuffer");
    const header = new TextDecoder().decode(raw.slice(0, 5));

    expect(header).toBe("%PDF-");
    expect(doc.getNumberOfPages()).toBe(1);
    expect(raw.byteLength).toBeGreaterThan(1500);
  });
});
