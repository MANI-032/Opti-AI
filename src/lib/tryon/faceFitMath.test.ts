import { describe, expect, it } from "vitest";
import {
  classifyFaceShape,
  computeOpticalFrameSize,
  getLensThicknessAdvice,
} from "./faceFitMath";

describe("AI Face-Shape & PD Optical Frame-Fit Engine", () => {
  it("classifies Oval, Round, Square, and Heart faces cleanly", () => {
    expect(
      classifyFaceShape({
        foreheadWidth: 1.0,
        cheekboneWidth: 1.04,
        jawlineWidth: 0.84,
        faceHeight: 1.4,
      }).shape
    ).toBe("Oval");

    expect(
      classifyFaceShape({
        foreheadWidth: 1.0,
        cheekboneWidth: 1.15,
        jawlineWidth: 0.92,
        faceHeight: 1.32,
      }).shape
    ).toBe("Round");

    expect(
      classifyFaceShape({
        foreheadWidth: 1.0,
        cheekboneWidth: 1.05,
        jawlineWidth: 0.98,
        faceHeight: 1.35,
      }).shape
    ).toBe("Square");

    expect(
      classifyFaceShape({
        foreheadWidth: 1.18,
        cheekboneWidth: 1.08,
        jawlineWidth: 0.82,
        faceHeight: 1.42,
      }).shape
    ).toBe("Heart");
  });

  it("maps PD (mm) to Narrow / Medium / Wide standard frame sizing", () => {
    expect(computeOpticalFrameSize(57).notation).toBe("48-17-135");
    expect(computeOpticalFrameSize(63).notation).toBe("52-18-140");
    expect(computeOpticalFrameSize(68).notation).toBe("56-19-145");
  });

  it("recommends 1.67 High-Index lenses when |SPH| >= 3.00 D", () => {
    expect(getLensThicknessAdvice(-0.5, -0.75).indexLabel).toBe(
      "1.50 Standard CR-39"
    );
    expect(getLensThicknessAdvice(-2.0, -1.75).indexLabel).toBe(
      "1.60 Mid-Index Thin"
    );
    expect(getLensThicknessAdvice(-3.25, -2.5).indexLabel).toBe(
      "1.67 High-Index Ultra-Thin"
    );
    expect(getLensThicknessAdvice(3.5, 0).indexLabel).toBe(
      "1.67 High-Index Ultra-Thin"
    );
  });
});
