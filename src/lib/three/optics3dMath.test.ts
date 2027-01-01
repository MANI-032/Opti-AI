import { describe, expect, it } from "vitest";
import {
  EYE_OPTICS_Z,
  computeFocalPoint,
  computeLensCurvature,
  computeRayPathPoints,
  diopterToAxialShiftMm,
} from "./optics3dMath";
import { shouldEnableSpatial3D } from "./webglSupport";

describe("3D Optical Physics & Spatial Mode Math", () => {
  it("places focal points accurately for emmetropia, myopia, and hyperopia", () => {
    const emmetropia = computeFocalPoint({ sphDiopter: 0 });
    expect(emmetropia.focalZ).toBeCloseTo(EYE_OPTICS_Z.retina, 4);
    expect(emmetropia.focalShiftMm).toBe(0);
    expect(emmetropia.focusStatus).toBe("emmetropia");

    const mildMyopia = computeFocalPoint({ sphDiopter: -2.5 });
    const highMyopia = computeFocalPoint({ sphDiopter: -5.0 });
    expect(mildMyopia.focalZ).toBeLessThan(EYE_OPTICS_Z.retina);
    expect(highMyopia.focalZ).toBeLessThan(mildMyopia.focalZ);
    expect(mildMyopia.focalShiftMm).toBeLessThan(0);
    expect(mildMyopia.focusStatus).toBe("myopia");

    const hyperopia = computeFocalPoint({ sphDiopter: 2.0 });
    expect(hyperopia.focalZ).toBeGreaterThan(EYE_OPTICS_Z.retina);
    expect(hyperopia.focalShiftMm).toBeGreaterThan(0);
    expect(hyperopia.focusStatus).toBe("hyperopia");
  });

  it("neutralizes refractive error back to 0.00 mm on the fovea with virtual corrective lens", () => {
    const myopeCorrected = computeFocalPoint({
      sphDiopter: -2.5,
      correctiveLensD: -2.5,
    });
    expect(myopeCorrected.residualSphD).toBe(0);
    expect(myopeCorrected.focalShiftMm).toBe(0);
    expect(myopeCorrected.focalZ).toBeCloseTo(EYE_OPTICS_Z.retina, 4);
    expect(myopeCorrected.focusStatus).toBe("emmetropia");

    const hyperopeCorrected = computeFocalPoint({
      sphDiopter: 2.25,
      correctiveLensD: 2.25,
    });
    expect(hyperopeCorrected.residualSphD).toBe(0);
    expect(hyperopeCorrected.focalShiftMm).toBe(0);
    expect(hyperopeCorrected.focalZ).toBeCloseTo(EYE_OPTICS_Z.retina, 4);
  });

  it("models astigmatic Sturm's conoid dual-focal split", () => {
    const astig = computeFocalPoint({
      sphDiopter: -0.25,
      cylDiopter: -1.75,
      axisDeg: 90,
    });
    expect(astig.focusStatus).toBe("astigmatism");
    expect(astig.tangentialZ).not.toBeCloseTo(astig.sagittalZ, 2);
    expect(astig.axisDeg).toBe(90);
    expect(astig.retinalBlurRadius).toBeGreaterThan(0);
  });

  it("computes biconcave vs biconvex lens geometry profiles", () => {
    const concave = computeLensCurvature(-3.0);
    expect(concave.type).toBe("biconcave");
    expect(concave.edgeThickness).toBeGreaterThan(concave.centerThickness);
    expect(concave.sagittalCurve).toBeLessThan(0);

    const convex = computeLensCurvature(2.5);
    expect(convex.type).toBe("biconvex");
    expect(convex.centerThickness).toBeGreaterThan(convex.edgeThickness);
    expect(convex.sagittalCurve).toBeGreaterThan(0);

    const plano = computeLensCurvature(0);
    expect(plano.type).toBe("plano");
    expect(plano.centerThickness).toBe(plano.edgeThickness);
  });

  it("builds valid ray polylines through optional external lens plane", () => {
    const withoutLens = computeRayPathPoints({
      radialOffset: 1.0,
      angleRad: 0,
      focalZ: EYE_OPTICS_Z.retina,
      withLens: false,
    });
    const withLens = computeRayPathPoints({
      radialOffset: 1.0,
      angleRad: 0,
      focalZ: EYE_OPTICS_Z.retina,
      withLens: true,
    });
    expect(withLens.length).toBe(withoutLens.length + 1);
    expect(diopterToAxialShiftMm(-1.0)).toBeCloseTo(-0.37, 2);
    expect(diopterToAxialShiftMm(1.0)).toBeCloseTo(0.37, 2);
  });

  it("gates WebGL 3D mode cleanly under Eco, reduced-motion, or unsupported WebGL", () => {
    expect(
      shouldEnableSpatial3D({
        webglSupported: true,
        ecoMode: false,
        prefersReducedMotion: false,
      })
    ).toBe(true);
    expect(
      shouldEnableSpatial3D({
        webglSupported: false,
        ecoMode: false,
        prefersReducedMotion: false,
      })
    ).toBe(false);
    expect(
      shouldEnableSpatial3D({
        webglSupported: true,
        ecoMode: true,
        prefersReducedMotion: false,
      })
    ).toBe(false);
    expect(
      shouldEnableSpatial3D({
        webglSupported: true,
        ecoMode: false,
        prefersReducedMotion: true,
      })
    ).toBe(false);
  });
});
