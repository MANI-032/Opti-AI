import { describe, expect, it } from "vitest";
import {
  buildSampleStudentCamp,
  computeCohortAnalytics,
  getAgeBucket,
} from "./campaignAnalytics";

describe("Vision Camp Cohort Analytics", () => {
  it("buckets ages accurately into institutional groups", () => {
    expect(getAgeBucket(9)).toBe("Under 12");
    expect(getAgeBucket(15)).toBe("12–18");
    expect(getAgeBucket(28)).toBe("19–39");
    expect(getAgeBucket(45)).toBe("40+");
  });

  it("computes triage percentages and myopia/astigmatism prevalence on 24-student camp", () => {
    const sample = buildSampleStudentCamp("camp-1");
    expect(sample).toHaveLength(24);

    const stats = computeCohortAnalytics(sample);
    expect(stats.total).toBe(24);
    expect(stats.greenCount + stats.amberCount + stats.redCount).toBe(24);
    expect(
      Math.round(stats.greenPct + stats.amberPct + stats.redPct)
    ).toBe(100);
    expect(stats.myopiaCount).toBeGreaterThan(0);
    expect(stats.hyperopiaCount).toBeGreaterThan(0);
    expect(stats.astigmatismCount).toBeGreaterThan(0);
    expect(stats.colorFlagCount).toBe(1);
    const bucketTotal = stats.ageBuckets.reduce((acc, b) => acc + b.total, 0);
    expect(bucketTotal).toBe(24);
  });

  it("handles empty cohorts safely with zero NaN", () => {
    const empty = computeCohortAnalytics([]);
    expect(empty.total).toBe(0);
    expect(empty.greenPct).toBe(0);
    expect(empty.myopiaPct).toBe(0);
  });
});
