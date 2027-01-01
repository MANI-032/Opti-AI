import { describe, expect, it } from "vitest";
import {
  computeLensThickness,
  decodePrescriptionPlainLanguage,
  getLensIndexRecommendation,
} from "./lensThickness";

describe("Optical Sagitta Lens Thickness & Trilingual Rx Decoder", () => {
  it("computes accurate sagitta thicknesses for minus (-4.00 D) and plus (+3.00 D) lenses", () => {
    const minus150 = computeLensThickness({
      sphDiopter: -4.0,
      frameWidthMm: 52,
      refractiveIndex: 1.5,
    });
    const minus167 = computeLensThickness({
      sphDiopter: -4.0,
      frameWidthMm: 52,
      refractiveIndex: 1.67,
    });
    const minus174 = computeLensThickness({
      sphDiopter: -4.0,
      frameWidthMm: 52,
      refractiveIndex: 1.74,
    });

    expect(minus150.lensType).toBe("minus");
    expect(minus150.centerThicknessMm).toBe(1.8);
    expect(minus150.edgeThicknessMm).toBeGreaterThan(minus167.edgeThicknessMm);
    expect(minus167.edgeThicknessMm).toBeGreaterThan(minus174.edgeThicknessMm);
    expect(minus174.thicknessReductionPct).toBeGreaterThan(minus167.thicknessReductionPct);

    const plus150 = computeLensThickness({
      sphDiopter: 3.0,
      frameWidthMm: 52,
      refractiveIndex: 1.5,
    });
    const plus167 = computeLensThickness({
      sphDiopter: 3.0,
      frameWidthMm: 52,
      refractiveIndex: 1.67,
    });
    expect(plus150.lensType).toBe("plus");
    expect(plus150.edgeThicknessMm).toBe(1.2);
    expect(plus150.centerThicknessMm).toBeGreaterThan(plus167.centerThicknessMm);
  });

  it("provides honest anti-upsell lens index recommendations", () => {
    expect(getLensIndexRecommendation(-1.5).tier).toBe("standard");
    expect(getLensIndexRecommendation(-1.5).headline).toContain("skip expensive upgrades");
    expect(getLensIndexRecommendation(-3.5).tier).toBe("mid-high");
    expect(getLensIndexRecommendation(-6.0).tier).toBe("ultra");
  });

  it("decodes prescriptions cleanly in English, Telugu, and Hindi", () => {
    const en = decodePrescriptionPlainLanguage({
      sph: -2.25,
      cyl: -0.75,
      axis: 90,
      add: 1.25,
      lang: "en",
    });
    expect(en.bullets).toHaveLength(3);
    expect(en.bullets[0]).toContain("Myopia");

    const te = decodePrescriptionPlainLanguage({ sph: -2.25, lang: "te" });
    expect(te.bullets[0]).toContain("మయోపియా");

    const hi = decodePrescriptionPlainLanguage({ sph: 1.5, lang: "hi" });
    expect(hi.bullets[0]).toContain("हाइपरोपिया");
  });
});
