import { describe, expect, it } from "vitest";
import {
  HUMAN_IRIS_DIAMETER_MM,
  aggregatePdSamples,
  computeSingleFramePd,
  estimateHeadYawDeg,
} from "./pdMath";

describe("webcam pupillary distance (PD) math", () => {
  it("scales iris-to-iris pixel span accurately using 11.7 mm biological iris diameter", () => {
    // 11.7 mm = 20 px => 0.585 mm/px; 108 px IPD => ~63.18 mm
    const sample = computeSingleFramePd({
      interPupillaryPx: 108,
      irisDiameterPx: 20,
      leftToNosePx: 53,
      rightToNosePx: 55,
      headYawDeg: 1.5,
    });
    expect(sample).not.toBeNull();
    expect(sample?.binocularPdMm).toBeCloseTo((108 * HUMAN_IRIS_DIAMETER_MM) / 20, 3);
    expect((sample?.monocularOdMm ?? 0) + (sample?.monocularOsMm ?? 0)).toBeCloseTo(
      sample?.binocularPdMm ?? 0,
      3
    );
  });

  it("rejects frames with head yaw >= 6 deg to prevent perspective distortion", () => {
    expect(
      computeSingleFramePd({
        interPupillaryPx: 108,
        irisDiameterPx: 20,
        headYawDeg: 6.0,
      })
    ).toBeNull();
    expect(
      computeSingleFramePd({
        interPupillaryPx: 108,
        irisDiameterPx: 20,
        headYawDeg: -8.2,
      })
    ).toBeNull();
  });

  it("estimates near-zero head yaw when cheek widths are symmetric", () => {
    expect(estimateHeadYawDeg(120, 120)).toBeCloseTo(0, 3);
    expect(estimateHeadYawDeg(140, 100)).toBeGreaterThan(10);
  });

  it("aggregates samples into 0.5 mm rounded binocular and monocular PD with outlier trimming", () => {
    const samples = Array.from({ length: 20 }, (_, i) => ({
      binocularPdMm: i === 0 ? 78 : i === 19 ? 48 : 63.1, // 2 wild outliers trimmed
      monocularOdMm: 31.4,
      monocularOsMm: 31.7,
    }));
    const agg = aggregatePdSamples(samples);
    expect(agg).not.toBeNull();
    expect(agg?.binocularPdMm).toBe(63);
    expect(agg?.monocularOdMm).toBe(31.5);
    expect(agg?.monocularOsMm).toBe(31.5);
    expect(agg?.uncertaintyMm).toBeGreaterThanOrEqual(0.5);
  });
});
