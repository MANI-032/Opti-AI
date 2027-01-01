import { describe, expect, it } from "vitest";
import { ATLAS_LAYERS, ATLAS_PATHOLOGIES } from "./atlasData";

describe("atlasData", () => {
  it("defines all 7 anatomical eye layers with trilingual labels and roles", () => {
    expect(ATLAS_LAYERS.map((l) => l.id)).toEqual([
      "cornea",
      "iris",
      "lens",
      "vitreous",
      "retina",
      "macula",
      "optic-nerve",
    ]);

    for (const layer of ATLAS_LAYERS) {
      expect(layer.colorHex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(layer.label.en.length).toBeGreaterThan(2);
      expect(layer.label.te.length).toBeGreaterThan(2);
      expect(layer.label.hi.length).toBeGreaterThan(2);
      expect(layer.role.en.length).toBeGreaterThan(10);
      expect(layer.role.te.length).toBeGreaterThan(10);
      expect(layer.role.hi.length).toBeGreaterThan(10);
    }
  });

  it("defines all 7 pathology modes with distinct physical morph parameters", () => {
    expect(ATLAS_PATHOLOGIES.map((p) => p.id)).toEqual([
      "healthy",
      "myopia",
      "hyperopia",
      "astigmatism",
      "cataract",
      "glaucoma",
      "macular",
    ]);

    const healthy = ATLAS_PATHOLOGIES.find((p) => p.id === "healthy")!;
    const myopia = ATLAS_PATHOLOGIES.find((p) => p.id === "myopia")!;
    const hyperopia = ATLAS_PATHOLOGIES.find((p) => p.id === "hyperopia")!;
    const cataract = ATLAS_PATHOLOGIES.find((p) => p.id === "cataract")!;
    const glaucoma = ATLAS_PATHOLOGIES.find((p) => p.id === "glaucoma")!;
    const macular = ATLAS_PATHOLOGIES.find((p) => p.id === "macular")!;

    expect(myopia.axialScaleZ).toBeGreaterThan(healthy.axialScaleZ);
    expect(hyperopia.axialScaleZ).toBeLessThan(healthy.axialScaleZ);
    expect(cataract.lensOpacity).toBeGreaterThan(healthy.lensOpacity);
    expect(glaucoma.glaucomaTunnel).toBeGreaterThan(0);
    expect(macular.maculaPulseError).toBeGreaterThan(0);

    for (const mode of ATLAS_PATHOLOGIES) {
      expect(mode.summary.en.length).toBeGreaterThan(10);
      expect(mode.summary.te.length).toBeGreaterThan(10);
      expect(mode.summary.hi.length).toBeGreaterThan(10);
    }
  });
});
