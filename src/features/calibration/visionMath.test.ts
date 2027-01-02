import { describe, expect, it } from "vitest";
import {
  HUMAN_IRIS_DIAMETER_MM,
  LANDMARK_INDICES,
  MEAN_HUMAN_IPD_MM,
  computeHybridDistanceCm,
  isFaceWithinRelaxedBounds,
  isPointInRelaxedFaceZone,
  resolveFocalLengthPx,
  type Point2D,
} from "./visionMath";

function makeFaceLandmarks(centerX: number, centerY: number): Point2D[] {
  const pts: Point2D[] = Array.from({ length: 478 }, () => ({ x: centerX, y: centerY }));
  pts[LANDMARK_INDICES.leftIrisCenter] = { x: centerX - 0.02, y: centerY };
  pts[LANDMARK_INDICES.rightIrisCenter] = { x: centerX + 0.02, y: centerY };
  pts[LANDMARK_INDICES.leftEyeOuter] = { x: centerX - 0.035, y: centerY };
  pts[LANDMARK_INDICES.leftEyeInner] = { x: centerX - 0.008, y: centerY };
  pts[LANDMARK_INDICES.rightEyeInner] = { x: centerX + 0.008, y: centerY };
  pts[LANDMARK_INDICES.rightEyeOuter] = { x: centerX + 0.035, y: centerY };
  return pts;
}

describe("hybrid near/far distance tracking (visionMath)", () => {
  const hdFocalPx = resolveFocalLengthPx(1280, null, null); // ~1075.2 px

  it("uses pure iris diameter at close range (<= 110 cm, iris >= 10 px)", () => {
    const targetCm = 60;
    const irisPx = (hdFocalPx * HUMAN_IRIS_DIAMETER_MM) / (targetCm * 10);
    const ipdPx = (hdFocalPx * MEAN_HUMAN_IPD_MM) / (targetCm * 10);
    const res = computeHybridDistanceCm({ irisPx, ipdPx, focalLengthPx: hdFocalPx });
    expect(res.source).toBe("iris");
    expect(res.distanceCm).toBeCloseTo(targetCm, 1);
  });

  it("uses rock-solid 63 mm binocular IPD at 160-220 cm even when iris < 10 px or noisy", () => {
    for (const targetCm of [160, 190, 220]) {
      const trueIpdPx = (hdFocalPx * MEAN_HUMAN_IPD_MM) / (targetCm * 10);
      // Simulate severely noisy 5.1 px iris reading (quantization error at 160-220 cm)
      const res = computeHybridDistanceCm({
        irisPx: 5.1,
        ipdPx: trueIpdPx,
        focalLengthPx: hdFocalPx,
      });
      expect(res.source).toBe("ipd");
      expect(res.distanceCm).not.toBeNull();
      expect(Math.abs((res.distanceCm ?? 0) - targetCm)).toBeLessThan(1);
    }
  });

  it("blends smoothly in the 110-130 cm / 7-10 px iris transition zone", () => {
    const targetCm = 120;
    const irisPx = 8.5; // inside 7..10 px blend zone
    const ipdPx = (hdFocalPx * MEAN_HUMAN_IPD_MM) / (targetCm * 10);
    const res = computeHybridDistanceCm({ irisPx, ipdPx, focalLengthPx: hdFocalPx });
    expect(res.source).toBe("hybrid");
    expect(res.distanceCm).not.toBeNull();
    expect((res.distanceCm ?? 0)).toBeGreaterThan(110);
    expect((res.distanceCm ?? 0)).toBeLessThan(165);
  });

  it("falls back to single-eye iris cleanly when IPD is unavailable (monocular cover)", () => {
    const res = computeHybridDistanceCm({
      irisPx: 7.8,
      ipdPx: null,
      focalLengthPx: hdFocalPx,
    });
    expect(res.source).toBe("iris");
    expect(res.distanceCm).toBeCloseTo(
      (hdFocalPx * HUMAN_IRIS_DIAMETER_MM) / 7.8 / 10,
      1
    );
  });

  it("accepts relaxed upper-frame head positioning (x in [0.12, 0.88], y in [0.10, 0.90])", () => {
    // Typical standing user at 160 cm viewed by laptop webcam (upper half of frame)
    expect(isFaceWithinRelaxedBounds(makeFaceLandmarks(0.5, 0.14))).toBe(true);
    expect(isFaceWithinRelaxedBounds(makeFaceLandmarks(0.16, 0.22))).toBe(true);
    expect(isFaceWithinRelaxedBounds(makeFaceLandmarks(0.84, 0.82))).toBe(true);
    expect(isPointInRelaxedFaceZone({ x: 0.12, y: 0.1 })).toBe(true);
    expect(isPointInRelaxedFaceZone({ x: 0.88, y: 0.9 })).toBe(true);

    // Truly clipped / out-of-frame positions still flagged
    expect(isFaceWithinRelaxedBounds(makeFaceLandmarks(0.05, 0.5))).toBe(false);
    expect(isFaceWithinRelaxedBounds(makeFaceLandmarks(0.95, 0.5))).toBe(false);
    expect(isFaceWithinRelaxedBounds(makeFaceLandmarks(0.5, 0.05))).toBe(false);
    expect(isFaceWithinRelaxedBounds(makeFaceLandmarks(0.5, 0.95))).toBe(false);
  });
});
