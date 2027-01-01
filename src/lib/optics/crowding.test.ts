import { describe, expect, it } from "vitest";
import { computeCrowdingBarGeometry, computeLandoltCGeometry } from "./crowding";

describe("ISO 8596 crowding bar & Landolt C optical geometry", () => {
  it("computes exact ISO 8596 flanking crowding bar ratios", () => {
    const g = computeCrowdingBarGeometry(50);
    expect(g.optotypeSizePx).toBe(50);
    expect(g.barThicknessPx).toBe(10); // 1/5 × height
    expect(g.barLengthPx).toBe(50); // 1.0 × height
    expect(g.separationPx).toBe(25); // 0.5 × height
    expect(g.totalBoxPx).toBe(120); // 50 + 2 * (25 + 10)
  });

  it("clamps invalid or sub-floor optotype sizes safely to >= 6 CSS px", () => {
    const gZero = computeCrowdingBarGeometry(0);
    expect(gZero.optotypeSizePx).toBe(6);
    expect(gZero.barThicknessPx).toBeCloseTo(1.2, 5);
    const gNaN = computeCrowdingBarGeometry(Number.NaN);
    expect(gNaN.optotypeSizePx).toBe(6);
  });

  it("preserves exact 5:3:1 Landolt C ring proportions", () => {
    const c = computeLandoltCGeometry(100);
    expect(c.outerRadius).toBe(50);
    expect(c.strokeWidth).toBe(20);
    expect(c.innerRadius).toBe(30);
    expect(c.midRadius).toBe(40);
    expect(c.gapWidth).toBe(20);
  });
});
