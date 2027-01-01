import { describe, expect, it } from "vitest";
import {
  ID1_CARD_HEIGHT_MM,
  ID1_CARD_WIDTH_MM,
  assessOptotypeResolution,
  computeCalibrationFromScreenDiagonal,
  computeCalibrationMetrics,
  computeLockedTestDistanceCm,
  effectiveCssPixelsPerMm,
  formatLogMar,
  getMinRenderableLogMar,
  getRecommendedDistanceCm,
  heightMmToCssPx,
  heightMmToLogMar,
  logMarToCssPx,
  logMarToHeightMm,
  logMarToSnellen,
  minResolvableLogMar,
} from "./index";

describe("optical math", () => {
  it("computes clinical 5-arcminute optotype height accurately at 6 m", () => {
    const heightAt6m = logMarToHeightMm(0, 6000);
    // Standard 6/6 (20/20) letter height at 6 meters is ~8.7266 mm
    expect(heightAt6m).toBeCloseTo(8.726646, 5);
  });

  it("scales optotype height strictly by 10^logMar", () => {
    const d = 1000;
    const h0 = logMarToHeightMm(0, d);
    const h1 = logMarToHeightMm(1.0, d);
    const hMinus = logMarToHeightMm(-0.3, d);
    const hPlus = logMarToHeightMm(0.3, d);

    expect(h1 / h0).toBeCloseTo(10, 6);
    expect(hPlus / h0).toBeCloseTo(Math.pow(10, 0.3), 6);
    expect(hMinus / h0).toBeCloseTo(Math.pow(10, -0.3), 6);
  });

  it("scales optotype height linearly with viewing distance", () => {
    expect(logMarToHeightMm(0.2, 2000)).toBeCloseTo(
      2 * logMarToHeightMm(0.2, 1000),
      6
    );
    expect(logMarToHeightMm(0.2, 800)).toBeCloseTo(
      0.8 * logMarToHeightMm(0.2, 1000),
      6
    );
  });

  it("round-trips between heightMm and LogMAR", () => {
    for (const logMar of [-0.3, -0.1, 0, 0.24, 0.7, 1.3]) {
      const heightMm = logMarToHeightMm(logMar, 950);
      expect(heightMmToLogMar(heightMm, 950)).toBeCloseTo(logMar, 9);
    }
  });

  it("converts physical mm to CSS pixels using calibrated PPM", () => {
    expect(heightMmToCssPx(10, 4.2)).toBeCloseTo(42, 6);
    const cssPx = logMarToCssPx(0, 1000, 3.779527559);
    expect(cssPx).toBeCloseTo(logMarToHeightMm(0, 1000) * 3.779527559, 6);
  });

  it("handles ID-1 card calibration and devicePixelRatio zoom invariance", () => {
    const metrics = computeCalibrationMetrics(323.527559, 2);
    expect(metrics.pixelsPerMm).toBeCloseTo(323.527559 / ID1_CARD_WIDTH_MM, 6);
    expect(metrics.physicalPixelsPerMm).toBeCloseTo(metrics.pixelsPerMm * 2, 6);
    expect(metrics.ppi).toBeCloseTo(192, 0);

    // Same DPR yields identical CSS PPM
    expect(effectiveCssPixelsPerMm(metrics.physicalPixelsPerMm, 2)).toBeCloseTo(
      metrics.pixelsPerMm,
      6
    );
    // Zooming to DPR 2.5 halves CSS PPM proportionally so physical size stays constant
    const zoomedCssPpm = effectiveCssPixelsPerMm(metrics.physicalPixelsPerMm, 2.5);
    expect(zoomedCssPpm * 2.5).toBeCloseTo(metrics.physicalPixelsPerMm, 6);
  });

  it("converts LogMAR to metric and imperial Snellen notation", () => {
    expect(logMarToSnellen(0.0)).toMatchObject({ metric: "6/6", imperial: "20/20" });
    expect(logMarToSnellen(0.3)).toMatchObject({ metric: "6/12", imperial: "20/40" });
    expect(logMarToSnellen(0.7)).toMatchObject({ metric: "6/30", imperial: "20/100" });
    expect(logMarToSnellen(1.0)).toMatchObject({ metric: "6/60", imperial: "20/200" });
    expect(logMarToSnellen(-0.1)).toMatchObject({ metric: "6/4.8", imperial: "20/16" });
    expect(logMarToSnellen(-0.3)).toMatchObject({ metric: "6/3", imperial: "20/10" });
  });

  it("formats LogMAR with explicit sign and avoids -0.00", () => {
    expect(formatLogMar(0)).toBe("+0.00");
    expect(formatLogMar(-0.001)).toBe("+0.00");
    expect(formatLogMar(-0.12)).toBe("-0.12");
    expect(formatLogMar(0.345)).toBe("+0.35");
  });

  it("assesses stroke pixel aliasing and minimum resolvable LogMAR", () => {
    expect(assessOptotypeResolution(4.0, 1).quality).toBe("aliasing-risk");
    expect(assessOptotypeResolution(7.5, 1).quality).toBe("adequate");
    expect(assessOptotypeResolution(6.0, 2).quality).toBe("optimal");

    const minLogMar = minResolvableLogMar(1000, 7.56, 1.5);
    const heightAtMin = logMarToHeightMm(minLogMar, 1000);
    expect((heightAtMin * 7.56) / 5).toBeCloseTo(1.5, 6);
  });

  it("enforces >= 1.5 physical px stroke and >= 6 CSS px floor via getMinRenderableLogMar", () => {
    // Standard 96 DPI laptop (3.78 phys px/mm, DPR 1) at 100 cm
    const min100 = getMinRenderableLogMar(1000, 3.78, 1.5, 1);
    const heightAtMin100 = logMarToHeightMm(min100, 1000);
    const cssPx100 = heightAtMin100 * 3.78;
    expect(cssPx100).toBeGreaterThanOrEqual(6);
    expect(cssPx100 / 5).toBeGreaterThanOrEqual(1.5 - 1e-6);

    // At 100 cm on 96 DPI, 0.00 LogMAR is NOT renderable without aliasing -> min100 > 0
    expect(min100).toBeGreaterThan(0.05);

    // Recommended distance brings 0.00 LogMAR cleanly within the 1.5 phys px Nyquist limit
    const recCm = getRecommendedDistanceCm(3.78, 0, 1.5);
    expect(recCm).toBeGreaterThanOrEqual(130);
    expect(recCm).toBeLessThanOrEqual(220);
    expect(getMinRenderableLogMar(recCm * 10, 3.78, 1.5, 1)).toBeLessThanOrEqual(0.0);

    // High-DPI (2x Retina, ~8.66 phys px/mm) at 100 cm can render below 0.00 LogMAR cleanly
    expect(getMinRenderableLogMar(1000, 8.66, 1.5, 2)).toBeLessThan(0.0);
  });

  it("rejects invalid non-positive or non-finite inputs", () => {
    expect(() => logMarToHeightMm(0, 0)).toThrow(RangeError);
    expect(() => logMarToHeightMm(NaN, 1000)).toThrow(RangeError);
    expect(() => heightMmToCssPx(-1, 4)).toThrow(RangeError);
    expect(() => heightMmToCssPx(5, 0)).toThrow(RangeError);
    expect(() => computeCalibrationMetrics(0, 1)).toThrow(RangeError);
    expect(() => computeCalibrationMetrics(300, -1)).toThrow(RangeError);
  });

  it("computes accurate screen-diagonal calibration across 6.1, 15.6, and 27 inch displays", () => {
    // 15.6" FHD laptop (1920x1080 CSS px @ DPR 1)
    const laptop = computeCalibrationFromScreenDiagonal(15.6, 1920, 1080, 1);
    expect(laptop.method).toBe("screen-diagonal");
    expect(laptop.ppi).toBeCloseTo(141.21, 1);
    expect(laptop.pixelsPerMm).toBeCloseTo(141.21 / 25.4, 2);
    expect(laptop.equivalentCardWidthPx).toBeCloseTo(
      ID1_CARD_WIDTH_MM * laptop.pixelsPerMm,
      6
    );
    expect(laptop.equivalentCardHeightPx).toBeCloseTo(
      ID1_CARD_HEIGHT_MM * laptop.pixelsPerMm,
      6
    );

    // 27" 2K/QHD monitor (2560x1440 CSS px @ DPR 1)
    const monitor = computeCalibrationFromScreenDiagonal(27, 2560, 1440, 1);
    expect(monitor.ppi).toBeCloseTo(108.79, 1);
    expect(monitor.equivalentCardWidthPx).toBeLessThan(laptop.equivalentCardWidthPx);

    // 6.1" smartphone (390x844 CSS px @ DPR 3)
    const phone = computeCalibrationFromScreenDiagonal(6.1, 390, 844, 3);
    expect(phone.calibratedDpr).toBe(3);
    expect(phone.physicalPixelsPerMm).toBeCloseTo(phone.pixelsPerMm * 3, 6);
    expect(phone.ppi).toBeGreaterThan(400);

    // Bounds validation (4.0" to 85.0")
    expect(() => computeCalibrationFromScreenDiagonal(3.5, 1920, 1080, 1)).toThrow(RangeError);
    expect(() => computeCalibrationFromScreenDiagonal(90, 1920, 1080, 1)).toThrow(RangeError);
    expect(() => computeCalibrationFromScreenDiagonal(15.6, 0, 1080, 1)).toThrow(RangeError);
  });

  it("auto-locks optimal clinical test distances across 15.6, 13.3, 27, and 6.1 inch screens", () => {
    // 15.6" FHD laptop (1920x1080 @ DPR 1 -> ~5.56 phys px/mm) -> locks >= 160 cm
    const laptop156 = computeCalibrationFromScreenDiagonal(15.6, 1920, 1080, 1);
    const d156 = computeLockedTestDistanceCm(laptop156.physicalPixelsPerMm, 15.6);
    expect(d156).toBeGreaterThanOrEqual(150);
    expect(d156).toBeLessThanOrEqual(200);
    expect(d156 % 10).toBe(0);

    // 13.3" Retina laptop (1440x900 @ DPR 2 -> ~10.0 phys px/mm) -> locks to 160 cm myopia floor
    const laptop133 = computeCalibrationFromScreenDiagonal(13.3, 1440, 900, 2);
    const d133 = computeLockedTestDistanceCm(laptop133.physicalPixelsPerMm, 13.3);
    expect(d133).toBe(160);

    // 27" monitor low PPI (1920x1080 @ DPR 1 -> ~3.21 phys px/mm) -> clamped <= 250 cm
    const monitor27 = computeCalibrationFromScreenDiagonal(27, 1920, 1080, 1);
    const d27 = computeLockedTestDistanceCm(monitor27.physicalPixelsPerMm, 27);
    expect(d27).toBeGreaterThanOrEqual(160);
    expect(d27).toBeLessThanOrEqual(250);

    // 6.1" smartphone (390x844 @ DPR 3 -> ~18 phys px/mm) -> clamped <= 100 cm
    const phone61 = computeCalibrationFromScreenDiagonal(6.1, 390, 844, 3);
    const d61 = computeLockedTestDistanceCm(phone61.physicalPixelsPerMm, 6.1);
    expect(d61).toBeGreaterThanOrEqual(60);
    expect(d61).toBeLessThanOrEqual(100);
  });
});
