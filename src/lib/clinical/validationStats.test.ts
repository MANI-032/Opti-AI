import { describe, expect, it } from "vitest";
import { computeValidationStats, exportValidationCsv } from "./validationStats";

describe("clinical validation biostatistics (Bland-Altman & ICC)", () => {
  it("computes exact mean bias, 95% LoA, MAE, and perfect ICC on shifted pairs", () => {
    // Systematic +0.50 D bias across 4 eyes
    const pairs = [
      { actual: -3.0, predicted: -2.5 },
      { actual: -2.0, predicted: -1.5 },
      { actual: -1.0, predicted: -0.5 },
      { actual: 0.0, predicted: 0.5 },
    ];
    const stats = computeValidationStats(pairs);
    expect(stats.n).toBe(4);
    expect(stats.meanBias).toBeCloseTo(0.5, 4);
    expect(stats.sdDiff).toBeCloseTo(0, 4);
    expect(stats.loaUpper).toBeCloseTo(0.5, 4);
    expect(stats.loaLower).toBeCloseTo(0.5, 4);
    expect(stats.mae).toBeCloseTo(0.5, 4);
    expect(stats.within025Pct).toBe(0);
    expect(stats.within050Pct).toBe(100);
    expect(stats.pearsonR).toBeCloseTo(1, 4);
    expect(stats.icc).not.toBeNull();
    expect(stats.icc!).toBeGreaterThan(0.85);
  });

  it("handles noisy agreement and produces valid research CSV output", () => {
    const pairs = [
      { actual: -2.0, predicted: -2.25 },
      { actual: -1.0, predicted: -0.75 },
      { actual: -1.5, predicted: -1.5 },
      { actual: 0.5, predicted: 1.0 },
    ];
    const stats = computeValidationStats(pairs);
    expect(stats.within025Pct).toBe(75);
    expect(stats.within050Pct).toBe(100);
    expect(stats.loaUpper).toBeGreaterThan(stats.meanBias);
    expect(stats.loaLower).toBeLessThan(stats.meanBias);

    const csv = exportValidationCsv(pairs);
    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "pair_index,actual_sph_d,predicted_sph_d,mean_d,diff_pred_minus_actual_d,abs_error_d"
    );
    expect(lines).toHaveLength(5);
  });
});
