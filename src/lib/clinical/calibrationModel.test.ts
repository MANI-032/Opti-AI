import { describe, expect, it } from "vitest";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { loadSessionsMerged, saveSessionSynced } from "@/lib/storage/sessionRepository";
import { estimateEyeDiopter } from "./diopterEstimator";
import {
  DEFAULT_CALIBRATION_WEIGHTS,
  MAX_PERSONAL_OFFSET_D,
  applyCalibration,
  computePersonalOffset,
  predictSphFromWeights,
  refitDefocusModel,
  type TrainingPair,
} from "./calibrationModel";

describe("AI prescription calibration flywheel model", () => {
  it("computes exponentially weighted personal offsets and clamps strictly to ±0.50 D", () => {
    expect(computePersonalOffset([])).toBe(0);

    // Extreme residual must never breach ±0.50 D clinical safety clamp
    const extremePlus = computePersonalOffset([
      { estimatedSph: -1.0, actualSph: 1.5 },
      { estimatedSph: -1.0, actualSph: 2.0 },
    ]);
    expect(extremePlus).toBe(MAX_PERSONAL_OFFSET_D);

    const extremeMinus = computePersonalOffset([
      { estimatedSph: -1.0, actualSph: -3.5 },
      { estimatedSph: -1.0, actualSph: -4.0 },
    ]);
    expect(extremeMinus).toBe(-MAX_PERSONAL_OFFSET_D);

    // Newer pairs dominate exponential weighting
    const shifted = computePersonalOffset([
      { estimatedSph: -1.0, actualSph: -1.5, createdAt: "2026-01-01T00:00:00Z" },
      { estimatedSph: -1.0, actualSph: -1.0, createdAt: "2026-06-01T00:00:00Z" },
      { estimatedSph: -1.0, actualSph: -1.0, createdAt: "2026-12-01T00:00:00Z" },
    ]);
    expect(Math.abs(shifted)).toBeLessThan(0.2);
  });

  it("applies population weights and personal offset with 0.25 D rounding", () => {
    const raw = estimateEyeDiopter({
      distanceLogMar: 0.5,
      duochrome: "red",
      blurSymptom: "far",
    });

    const adjusted = applyCalibration(
      raw,
      0.5,
      DEFAULT_CALIBRATION_WEIGHTS,
      -0.25
    );
    expect(adjusted.calibratedSphDiopter).toBe(raw.sphDiopter - 0.25);
    expect(adjusted.wasAdjusted).toBe(true);
    expect(adjusted.personalOffsetAppliedD).toBe(-0.25);
  });

  it("recovers systematic bias and reduces MAE significantly in refitDefocusModel", () => {
    const trueK = 0.46;
    const trueBias = -0.35;
    const samples: Array<{ logMar: number; sign: -1 | 1 }> = [
      { logMar: 0.15, sign: -1 },
      { logMar: 0.25, sign: -1 },
      { logMar: 0.35, sign: -1 },
      { logMar: 0.5, sign: -1 },
      { logMar: 0.65, sign: -1 },
      { logMar: 0.8, sign: -1 },
      { logMar: 0.95, sign: -1 },
      { logMar: 0.2, sign: 1 },
      { logMar: 0.4, sign: 1 },
      { logMar: 0.6, sign: 1 },
    ];

    const trainingPairs: TrainingPair[] = samples.map((s) => ({
      distanceLogMar: s.logMar,
      sign: s.sign,
      actualSph: predictSphFromWeights(s.logMar, s.sign, {
        blendowskeK: trueK,
        biasOffsetD: trueBias,
      }),
    }));

    const result = refitDefocusModel(trainingPairs, { ridgeLambda: 0.01 });
    expect(result.weights.blendowskeK).toBeCloseTo(trueK, 1);
    expect(result.weights.biasOffsetD).toBeCloseTo(trueBias, 1);
    expect(result.weights.maeDiopters ?? 99).toBeLessThan(result.baselineMaeDiopters * 0.2);
    expect(result.maeReductionD).toBeGreaterThan(0.5);
    expect(result.weights.within050dPct).toBe(100);
  });

  it("detects unconfigured Supabase gracefully without throwing", () => {
    const origUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const origPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const origAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    expect(() => isSupabaseConfigured()).not.toThrow();
    expect(isSupabaseConfigured()).toBe(false);

    if (origUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = origUrl;
    if (origPub !== undefined) process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = origPub;
    if (origAnon !== undefined) process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = origAnon;
  });

  it("falls back cleanly in sessionRepository when Supabase env vars are absent", async () => {
    const origUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const origPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const origAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    const merged = await loadSessionsMerged(null);
    expect(Array.isArray(merged)).toBe(true);

    const mockSave = await saveSessionSynced(
      {
        id: "test-fallback",
        createdAt: new Date().toISOString(),
        telemetryMode: "manual-fallback",
        targetDistanceCm: 100,
        pixelsPerMm: 3.78,
        calibratedDpr: 1,
        referenceFocalLocked: false,
        leftEye: {
          eye: "left",
          label: "Left Eye (OS)",
          estimate: {
            mean: 0,
            mode: 0,
            sd: 0.04,
            ciLow: -0.06,
            ciHigh: 0.06,
            ciHalfWidth: 0.06,
            entropyBits: 1,
            trialsCompleted: 12,
            converged: true,
            shouldStop: true,
            stopReason: "converged",
            medianReactionTimeMs: 900,
            hesitationCount: 0,
          },
          trials: [],
          compliance: {
            totalSamples: 0,
            inRangeSamples: 0,
            inRangeRatio: 1,
            meanDistanceCm: null,
            distanceSdCm: null,
            distancePauseCount: 0,
            squintPauseCount: 0,
            averageLightScore: null,
            wrongEyeCoverSamples: 0,
          },
          completedAt: new Date().toISOString(),
        },
        rightEye: {
          eye: "right",
          label: "Right Eye (OD)",
          estimate: {
            mean: 0,
            mode: 0,
            sd: 0.04,
            ciLow: -0.06,
            ciHigh: 0.06,
            ciHalfWidth: 0.06,
            entropyBits: 1,
            trialsCompleted: 12,
            converged: true,
            shouldStop: true,
            stopReason: "converged",
            medianReactionTimeMs: 900,
            hesitationCount: 0,
          },
          trials: [],
          compliance: {
            totalSamples: 0,
            inRangeSamples: 0,
            inRangeRatio: 1,
            meanDistanceCm: null,
            distanceSdCm: null,
            distancePauseCount: 0,
            squintPauseCount: 0,
            averageLightScore: null,
            wrongEyeCoverSamples: 0,
          },
          completedAt: new Date().toISOString(),
        },
        reliability: {
          overallScore: 60,
          label: "Moderate",
          distanceScore: 18,
          antiSquintScore: 12,
          convergenceScore: 24,
          lightingScore: 6,
          notes: [],
        },
        assessment: {
          leftCategory: "Normal",
          rightCategory: "Normal",
          betterEyeCategory: "Normal",
          asymmetryLogMar: 0,
          hasAnisometropiaFlag: false,
          refractiveBracketLeft: "Plano",
          refractiveBracketRight: "Plano",
          summaryHeadline: "Normal",
          recommendation: "Routine exam",
        },
      },
      null
    );
    expect(mockSave.syncedToCloud).toBe(false);

    if (origUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = origUrl;
    if (origPub !== undefined) process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = origPub;
    if (origAnon !== undefined) process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = origAnon;
  });
});
