import { describe, expect, it } from "vitest";
import {
  evaluateWorkspaceEnvironment,
  sampleFrameLighting,
} from "./environmentScore";

describe("environmentScore", () => {
  it("rewards balanced daytime lighting with low glare as Optimal", () => {
    const res = evaluateWorkspaceEnvironment({
      meanLuma: 135,
      glareClippedRatio: 0.01,
      hourOfDay: 14,
    });
    expect(res.score).toBeGreaterThanOrEqual(90);
    expect(res.band).toBe("Optimal");
    expect(res.circadianRisk).toBe("Low");
  });

  it("penalizes dark rooms and nighttime blue-light exposure", () => {
    const res = evaluateWorkspaceEnvironment({
      meanLuma: 28,
      glareClippedRatio: 0.02,
      hourOfDay: 23,
    });
    expect(res.score).toBeLessThan(60);
    expect(res.circadianRisk).toBe("High Nighttime Blue-Light Risk");
    expect(res.tips.some((t) => t.toLowerCase().includes("bias lighting"))).toBe(true);
    expect(res.tips.some((t) => t.toLowerCase().includes("night shift"))).toBe(true);
  });

  it("penalizes heavy highlight glare clipping and computes BT.709 pixel stats", () => {
    const glareRes = evaluateWorkspaceEnvironment({
      meanLuma: 165,
      glareClippedRatio: 0.25,
      hourOfDay: 11,
    });
    expect(glareRes.glarePercent).toBeCloseTo(25, 1);
    expect(glareRes.score).toBeLessThan(80);
    expect(glareRes.tips.some((t) => t.toLowerCase().includes("glare"))).toBe(true);

    const buf = new Uint8ClampedArray([
      255, 255, 255, 255, // glare pixel
      0, 0, 0, 255, // dark pixel
    ]);
    const stats = sampleFrameLighting(buf, 4);
    expect(stats.glareClippedRatio).toBeCloseTo(0.5, 2);
    expect(stats.meanLuma).toBeCloseTo(127.5, 1);
  });
});
