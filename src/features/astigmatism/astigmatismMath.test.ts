import { describe, expect, it } from "vitest";
import {
  ASTIGMATISM_MERIDIANS_DEG,
  computeAxialMeanDeg,
  evaluateAstigmatismResponse,
  meridianToClockLabel,
  normalizeMeridian,
  sharpLineToEstimatedAxis,
} from "./astigmatismMath";

describe("astigmatism meridian math", () => {
  it("defines 12 evenly spaced 15-degree meridians across 0°-180°", () => {
    expect(ASTIGMATISM_MERIDIANS_DEG).toHaveLength(12);
    expect(ASTIGMATISM_MERIDIANS_DEG[0]).toBe(0);
    expect(ASTIGMATISM_MERIDIANS_DEG[11]).toBe(165);
  });

  it("normalizes angles into [0, 180) and maps perpendicular blur axis", () => {
    expect(normalizeMeridian(180)).toBe(0);
    expect(normalizeMeridian(-15)).toBe(165);
    expect(sharpLineToEstimatedAxis(90)).toBe(0);
    expect(sharpLineToEstimatedAxis(0)).toBe(90);
    expect(sharpLineToEstimatedAxis(45)).toBe(135);
    expect(sharpLineToEstimatedAxis(165)).toBe(75);
  });

  it("computes wrap-around-safe axial circular mean modulo 180°", () => {
    expect(computeAxialMeanDeg([165, 0])).toBeCloseTo(173, 0);
    expect(computeAxialMeanDeg([75, 105])).toBe(90);
    expect(meridianToClockLabel(90)).toBe("12–6 o'clock");
    expect(meridianToClockLabel(0)).toBe("3–9 o'clock");
  });

  it("evaluates normal vs flagged dial responses accurately", () => {
    const clear = evaluateAstigmatismResponse(true, []);
    expect(clear.hasFlag).toBe(false);
    expect(clear.severity).toBe("none");
    expect(clear.estimatedAxisDeg).toBeNull();

    const flagged = evaluateAstigmatismResponse(false, [90]);
    expect(flagged.hasFlag).toBe(true);
    expect(flagged.sharpMeridianDeg).toBe(90);
    expect(flagged.estimatedAxisDeg).toBe(0);
    expect(flagged.severity).toBe("notable-possible");
  });
});
