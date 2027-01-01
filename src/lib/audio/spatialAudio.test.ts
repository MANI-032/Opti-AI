import { describe, expect, it } from "vitest";
import {
  loadSpatialSfxEnabled,
  playCalibrationLock,
  playCertificateReveal,
  playFoveaLock,
  playUiTick,
} from "./spatialAudio";

describe("spatialAudio", () => {
  it("gracefully no-ops in Node/SSR environment with zero errors", () => {
    expect(loadSpatialSfxEnabled()).toBe(false);
    expect(playCalibrationLock()).toBe(false);
    expect(playFoveaLock()).toBe(false);
    expect(playCertificateReveal()).toBe(false);
    expect(playUiTick()).toBe(false);
  });

  it("remains safe even when forced without Web Audio AudioContext", () => {
    expect(() => playCalibrationLock(true)).not.toThrow();
    expect(() => playFoveaLock(true)).not.toThrow();
    expect(() => playCertificateReveal(true)).not.toThrow();
    expect(() => playUiTick(true)).not.toThrow();
  });
});
