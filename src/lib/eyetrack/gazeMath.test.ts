import { describe, expect, it } from "vitest";
import {
  CALIBRATION_TARGETS_5PT,
  analyzePursuitTrajectory,
  computePursuitTarget,
  fitAffineGazeModel,
  predictGazePoint,
  type GazeCalibrationSample,
  type PursuitSample,
} from "./gazeMath";

describe("gazeMath", () => {
  it("fits a 2D affine calibration mapping accurately across 5 starlight points", () => {
    // True linear relationship with offset & scale + slight cross-term
    const samples: GazeCalibrationSample[] = CALIBRATION_TARGETS_5PT.map((pt) => ({
      irisX: 0.3 + pt.x * 0.4,
      irisY: 0.35 + pt.y * 0.3,
      targetX: pt.x,
      targetY: pt.y,
    }));

    const model = fitAffineGazeModel(samples);
    expect(model.sampleCount).toBe(5);
    expect(model.rmse).toBeLessThan(0.02);

    const predicted = predictGazePoint(model, 0.3 + 0.5 * 0.4, 0.35 + 0.5 * 0.3);
    expect(predicted.x).toBeCloseTo(0.5, 1);
    expect(predicted.y).toBeCloseTo(0.5, 1);
  });

  it("scores accurate smooth pursuit as Optimal with zero intrusions", () => {
    const samples: PursuitSample[] = [];
    for (let i = 0; i < 60; i++) {
      const t = i / 59;
      const target = computePursuitTarget(t);
      samples.push({
        timestampMs: i * 50,
        targetX: target.x,
        targetY: target.y,
        gazeX: target.x + 0.008 * Math.sin(i),
        gazeY: target.y + 0.008 * Math.cos(i),
      });
    }

    const res = analyzePursuitTrajectory(samples);
    expect(res.accuracyPct).toBeGreaterThanOrEqual(85);
    expect(res.fixationStabilityScore).toBeGreaterThanOrEqual(80);
    expect(res.saccadicIntrusionCount).toBe(0);
    expect(res.band).toBe("Optimal");
  });

  it("detects sudden saccadic intrusion velocity spikes", () => {
    const samples: PursuitSample[] = [];
    for (let i = 0; i < 30; i++) {
      const target = computePursuitTarget(i / 29);
      const jump = i === 10 || i === 22 ? 0.25 : 0;
      samples.push({
        timestampMs: i * 50,
        targetX: target.x,
        targetY: target.y,
        gazeX: target.x + jump,
        gazeY: target.y,
      });
    }

    const res = analyzePursuitTrajectory(samples);
    expect(res.saccadicIntrusionCount).toBeGreaterThanOrEqual(2);
    expect(res.meanErrorDeg).toBeGreaterThan(0);
  });
});
