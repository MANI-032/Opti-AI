import { describe, expect, it } from "vitest";
import {
  computeVergenceCorrectionD,
  estimateEyeDiopter,
  formatDiopter,
  logMarToDefocusMagnitudeD,
  roundToQuarterDiopter,
} from "./diopterEstimator";

describe("research-backed diopter estimator", () => {
  it("rounds and formats powers cleanly in 0.25 D clinical increments", () => {
    expect(roundToQuarterDiopter(1.12)).toBe(1.0);
    expect(roundToQuarterDiopter(-1.14)).toBe(-1.25);
    expect(roundToQuarterDiopter(-0.02)).toBe(0);
    expect(formatDiopter(0)).toBe("0.00 D");
    expect(formatDiopter(-1.25)).toBe("−1.25 D");
    expect(formatDiopter(1.5)).toBe("+1.50 D");
    expect(formatDiopter(-4.0, true)).toBe("−4.00 D+");
  });

  it("maps uncorrected distance LogMAR monotonically against published defocus tables", () => {
    expect(logMarToDefocusMagnitudeD(-0.1)).toBe(0);
    expect(logMarToDefocusMagnitudeD(0.05)).toBe(0);
    expect(logMarToDefocusMagnitudeD(0.1)).toBeCloseTo(0.25, 2);
    expect(logMarToDefocusMagnitudeD(0.2)).toBeCloseTo(0.5, 2);
    expect(logMarToDefocusMagnitudeD(0.3)).toBeGreaterThanOrEqual(0.75);
    expect(logMarToDefocusMagnitudeD(0.3)).toBeLessThanOrEqual(1.0);
    expect(logMarToDefocusMagnitudeD(0.5)).toBeGreaterThanOrEqual(1.25);
    expect(logMarToDefocusMagnitudeD(0.5)).toBeLessThanOrEqual(1.5);
    expect(logMarToDefocusMagnitudeD(0.7)).toBeGreaterThanOrEqual(1.75);
    expect(logMarToDefocusMagnitudeD(0.7)).toBeLessThanOrEqual(2.25);
    expect(logMarToDefocusMagnitudeD(1.0)).toBeGreaterThanOrEqual(2.75);
    expect(logMarToDefocusMagnitudeD(1.0)).toBeLessThanOrEqual(3.5);
    expect(logMarToDefocusMagnitudeD(1.2)).toBeGreaterThanOrEqual(3.75);
  });

  it("returns 0.00 D Emmetropia for sharp distance acuity or resolution ceiling", () => {
    const clear = estimateEyeDiopter({ distanceLogMar: 0.0 });
    expect(clear.sphDiopter).toBe(0);
    expect(clear.formattedSph).toBe("0.00 D");
    expect(clear.conditionLabel).toBe("Normal / Emmetropia");

    const ceiling = estimateEyeDiopter({
      distanceLogMar: 0.12,
      hitResolutionCeiling: true,
    });
    expect(ceiling.sphDiopter).toBe(0);
    expect(ceiling.plainEnglishSummary).toContain("screen's smallest sharp letter");
  });

  it("estimates negative Myopia power when Red duochrome and far blur align", () => {
    const mild = estimateEyeDiopter({
      distanceLogMar: 0.3,
      duochrome: "red",
      nearLogMar: 0.0,
      ageBracket: "under-40",
      blurSymptom: "far",
    });
    expect(mild.sign).toBe(-1);
    expect(mild.sphDiopter).toBeLessThanOrEqual(-0.75);
    expect(mild.sphDiopter).toBeGreaterThanOrEqual(-1.0);
    expect(mild.signConfidence).toBe("High");

    const mod = estimateEyeDiopter({
      distanceLogMar: 0.7,
      duochrome: "red",
      blurSymptom: "far",
    });
    expect(mod.sphDiopter).toBeLessThanOrEqual(-1.75);
    expect(mod.sphDiopter).toBeGreaterThanOrEqual(-2.25);
    expect(mod.conditionLabel).toBe("Likely Moderate Myopia");
  });

  it("estimates positive Hyperopia and Presbyopia reading ADD accurately", () => {
    const hyperopia = estimateEyeDiopter({
      distanceLogMar: 0.5,
      duochrome: "green",
      nearLogMar: 0.7,
      ageBracket: "40-plus",
      blurSymptom: "near",
    });
    expect(hyperopia.sign).toBe(1);
    expect(hyperopia.sphDiopter).toBeGreaterThanOrEqual(1.25);
    expect(hyperopia.sphDiopter).toBeLessThanOrEqual(1.5);
    expect(hyperopia.conditionLabel).toBe("Likely Hyperopia / Presbyopia");

    const presbyopia = estimateEyeDiopter({
      distanceLogMar: 0.0,
      nearLogMar: 0.45,
      ageBracket: "40-plus",
      blurSymptom: "near",
    });
    expect(presbyopia.sphDiopter).toBe(0);
    expect(presbyopia.nearAddDiopter).toBeGreaterThanOrEqual(1.0);
    expect(presbyopia.conditionLabel).toBe("Possible Presbyopia (Near)");
  });

  it("flags open-ended high power at >= 1.20 LogMAR and integrates astigmatism axis", () => {
    const high = estimateEyeDiopter({
      distanceLogMar: 1.26,
      duochrome: "red",
      blurSymptom: "far",
      astigmatism: {
        allEqual: false,
        selectedMeridiansDeg: [90],
        sharpMeridianDeg: 90,
        estimatedAxisDeg: 0,
        severity: "notable-possible",
        hasFlag: true,
        summary: "Lines near 90° stood out",
        completedAt: new Date().toISOString(),
      },
    });
    expect(high.isOpenEndedPlus).toBe(true);
    expect(high.formattedSph).toContain("D+");
    expect(high.cylinderNote).toContain("Axis 0°");
    expect(high.axisDeg).toBe(0);
  });

  it("does not mislabel capped near blur (0.90 LogMAR) as 'near clearer than distance'", () => {
    const highHyperopia = estimateEyeDiopter({
      distanceLogMar: 1.28,
      duochrome: "green",
      nearLogMar: 0.9,
      ageBracket: "under-40",
      blurSymptom: "both",
    });
    expect(highHyperopia.sign).toBe(1);
    expect(highHyperopia.sphDiopter).toBeGreaterThan(3.5);
    expect(highHyperopia.formattedSph).toContain("+");
  });

  it("applies finite-distance optical vergence (+1/d) accurately for myopia without affecting sharp eyes", () => {
    // Sharp eyes never receive false minus power from vergence relief
    expect(computeVergenceCorrectionD(80, 0.0)).toBe(0);
    expect(computeVergenceCorrectionD(160, 0.05)).toBe(0);
    expect(computeVergenceCorrectionD(80, 0.25)).toBeCloseTo(1.25, 4);
    expect(computeVergenceCorrectionD(160, 0.25)).toBeCloseTo(0.625, 4);

    // -4.00 D myopic eye tested at 80 cm (~0.85–1.00 LogMAR residual blur) -> -3.50 to -4.25 D
    const realMinus4At80 = estimateEyeDiopter({
      distanceLogMar: 0.92,
      distanceCm: 80,
      duochrome: "red",
      blurSymptom: "far",
    });
    expect(realMinus4At80.sphDiopter).toBeLessThanOrEqual(-3.5);
    expect(realMinus4At80.sphDiopter).toBeGreaterThanOrEqual(-4.25);

    // -4.00 D myopic eye tested at 160 cm (~1.05–1.12 LogMAR residual blur) -> -3.75 to -4.25 D
    const realMinus4At160 = estimateEyeDiopter({
      distanceLogMar: 1.08,
      distanceCm: 160,
      duochrome: "red",
      blurSymptom: "far",
    });
    expect(realMinus4At160.sphDiopter).toBeLessThanOrEqual(-3.75);
    expect(realMinus4At160.sphDiopter).toBeGreaterThanOrEqual(-4.25);

    // -1.50 D mild myopic eye at 160 cm (~0.30 LogMAR) -> -1.25 to -1.75 D
    const mildMinusAt160 = estimateEyeDiopter({
      distanceLogMar: 0.3,
      distanceCm: 160,
      duochrome: "red",
      blurSymptom: "far",
    });
    expect(mildMinusAt160.sphDiopter).toBeLessThanOrEqual(-1.25);
    expect(mildMinusAt160.sphDiopter).toBeGreaterThanOrEqual(-1.75);

    // +2.00 D hyperopic eye at 160 cm -> NOT shifted by minus vergence
    const hyperAt160 = estimateEyeDiopter({
      distanceLogMar: 0.7,
      distanceCm: 160,
      duochrome: "green",
      blurSymptom: "near",
    });
    expect(hyperAt160.sphDiopter).toBe(2.0);

    // 0.00 D normal eye at 160 cm -> stays 0.00 D
    const clearAt160 = estimateEyeDiopter({
      distanceLogMar: 0.0,
      distanceCm: 160,
    });
    expect(clearAt160.sphDiopter).toBe(0);
  });
});
