import { describe, expect, it } from "vitest";
import {
  EMPTY_GYM_SCORES,
  computeReactionAvgMs,
  evaluateGaborSample,
  nextGaborContrast,
  updateDailyStreak,
} from "./gamesMath";

describe("Vision Focus Gym Math & Streak Tracker", () => {
  it("evaluates bounded sinusoidal Gabor patches decaying toward edges", () => {
    const center = evaluateGaborSample(0, 0, {
      contrast: 0.8,
      cycles: 4,
      angleRad: 0,
      sigma: 0.4,
    });
    const corner = evaluateGaborSample(1, 1, {
      contrast: 0.8,
      cycles: 4,
      angleRad: 0,
      sigma: 0.4,
    });
    expect(Math.abs(center)).toBeGreaterThan(0.7);
    expect(Math.abs(corner)).toBeLessThan(0.05);
  });

  it("decreases Gabor contrast smoothly with hits and clamps floor at 0.06", () => {
    expect(nextGaborContrast(0)).toBeCloseTo(0.88, 2);
    expect(nextGaborContrast(5)).toBeLessThan(nextGaborContrast(0));
    expect(nextGaborContrast(50)).toBe(0.06);
  });

  it("tracks consecutive daily focus streaks and reaction averages cleanly", () => {
    const day1 = updateDailyStreak(EMPTY_GYM_SCORES, "2027-01-01");
    expect(day1.streakDays).toBe(1);

    const sameDay = updateDailyStreak({ ...EMPTY_GYM_SCORES, ...day1 }, "2027-01-01");
    expect(sameDay.streakDays).toBe(1);

    const nextDay = updateDailyStreak({ ...EMPTY_GYM_SCORES, ...day1 }, "2027-01-02");
    expect(nextDay.streakDays).toBe(2);

    const skippedDay = updateDailyStreak({ ...EMPTY_GYM_SCORES, ...nextDay }, "2027-01-05");
    expect(skippedDay.streakDays).toBe(1);

    expect(computeReactionAvgMs([300, 500, 400])).toBe(400);
    expect(computeReactionAvgMs([])).toBeNull();
  });
});
