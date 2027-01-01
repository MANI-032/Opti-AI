import { describe, expect, it } from "vitest";
import { ASTRA_OPTICAL_MODES } from "./AstraOpticalSculpture3D";
import { computeFocalPoint } from "@/lib/three/optics3dMath";

describe("AstraOpticalSculpture3D modes", () => {
  it("exposes all four refractive optical states with valid hex colors", () => {
    expect(ASTRA_OPTICAL_MODES.map((m) => m.id)).toEqual([
      "emmetropia",
      "myopia",
      "hyperopia",
      "astigmatism",
    ]);
    for (const mode of ASTRA_OPTICAL_MODES) {
      expect(mode.colorHex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(mode.caption.length).toBeGreaterThan(10);
    }
  });

  it("maps myopia in front of retina and hyperopia behind retina", () => {
    const emm = computeFocalPoint({ sphDiopter: 0, cylDiopter: 0, axisDeg: 90 });
    const myo = computeFocalPoint({ sphDiopter: -2.5, cylDiopter: 0, axisDeg: 90 });
    const hyp = computeFocalPoint({ sphDiopter: 2.0, cylDiopter: 0, axisDeg: 90 });
    expect(myo.tangentialZ).toBeLessThan(emm.tangentialZ);
    expect(hyp.tangentialZ).toBeGreaterThan(emm.tangentialZ);
  });
});
