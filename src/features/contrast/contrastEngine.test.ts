import { describe, expect, it } from "vitest";
import {
  CONTRAST_LEVELS_PERCENT,
  ContrastStaircaseEngine,
  categorizeContrast,
  computeSuprathresholdLogMar,
  contrastPercentToLogCs,
  weberContrastToCssColor,
} from "./contrastEngine";

describe("contrast sensitivity engine", () => {
  it("converts Weber contrast percentages to CSS colors and logCS units", () => {
    expect(weberContrastToCssColor(100)).toBe("rgb(0, 0, 0)");
    expect(weberContrastToCssColor(0)).toBe("rgb(255, 255, 255)");
    expect(weberContrastToCssColor(10)).toBe("rgb(230, 230, 230)");

    expect(contrastPercentToLogCs(100)).toBeCloseTo(0, 2);
    expect(contrastPercentToLogCs(10)).toBeCloseTo(1, 2);
    expect(contrastPercentToLogCs(1.5)).toBeCloseTo(1.82, 2);
    expect(categorizeContrast(1.6)).toBe("Excellent");
    expect(categorizeContrast(1.25)).toBe("Good");
    expect(categorizeContrast(1.0)).toBe("Slightly Reduced");
    expect(categorizeContrast(0.7)).toBe("Reduced");
  });

  it("picks comfortable suprathreshold optotype sizes", () => {
    expect(computeSuprathresholdLogMar(null)).toBe(0.7);
    expect(computeSuprathresholdLogMar(0.0)).toBe(0.6);
    expect(computeSuprathresholdLogMar(0.5)).toBe(0.85);
    expect(computeSuprathresholdLogMar(1.2)).toBe(1.1);
  });

  it("converges near a virtual observer's contrast threshold", () => {
    const engine = new ContrastStaircaseEngine();
    const trueThresholdPct = 4.0; // ~1.40 logCS

    while (!engine.shouldStop()) {
      const level = engine.getCurrentLevel();
      const correct = level.contrastPercent >= trueThresholdPct;
      engine.recordTrial(correct, 900, "right", correct ? "right" : "left");
    }

    const result = engine.getResult(0.7);
    expect(result.trialsCompleted).toBeGreaterThanOrEqual(6);
    expect(result.trialsCompleted).toBeLessThanOrEqual(12);
    expect(result.thresholdPercent).toBeGreaterThanOrEqual(2.0);
    expect(result.thresholdPercent).toBeLessThanOrEqual(10.0);
    expect(result.logCs).toBeGreaterThanOrEqual(1.0);
  });

  it("exits cleanly on perfect 1.5% contrast observer", () => {
    const engine = new ContrastStaircaseEngine();
    while (!engine.shouldStop()) {
      engine.recordTrial(true, 700, "up", "up");
    }

    const result = engine.getResult(0.7);
    const minLevel = CONTRAST_LEVELS_PERCENT[CONTRAST_LEVELS_PERCENT.length - 1];
    expect(result.thresholdPercent).toBe(minLevel);
    expect(result.category).toBe("Excellent");
  });
});
