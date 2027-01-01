import { describe, expect, it } from "vitest";
import { forecastMyopiaProgression } from "./myopiaRisk";

describe("Myopia Progression & Student Risk Forecaster", () => {
  it("flags higher risk for low daylight, high screen load, and both parents myopic", () => {
    const lowRisk = forecastMyopiaProgression({
      ageYears: 14,
      currentSphD: -0.5,
      outdoorHoursPerDay: 3.0,
      nearWorkHoursPerDay: 2.0,
      parentalMyopia: "none",
    });

    const highRisk = forecastMyopiaProgression({
      ageYears: 10,
      currentSphD: -1.5,
      outdoorHoursPerDay: 0.5,
      nearWorkHoursPerDay: 8.0,
      parentalMyopia: "both",
    });

    expect(highRisk.riskScore).toBeGreaterThan(lowRisk.riskScore);
    expect(highRisk.band).toBe("Elevated");
    expect(lowRisk.band).toBe("Low");
  });

  it("produces a protected trajectory strictly better than current high-strain habits", () => {
    const res = forecastMyopiaProgression({
      ageYears: 11,
      currentSphD: -1.25,
      outdoorHoursPerDay: 0.5,
      nearWorkHoursPerDay: 7.5,
      parentalMyopia: "one",
    });
    expect(res.projection).toHaveLength(6);
    expect(res.fiveYearSavedD).toBeGreaterThan(0);
    expect(res.projection[5]!.protectedHabitSphD).toBeGreaterThan(
      res.projection[5]!.currentHabitSphD
    );
  });

  it("stabilizes progression dramatically after age 22", () => {
    const child = forecastMyopiaProgression({
      ageYears: 9,
      currentSphD: -1.0,
      outdoorHoursPerDay: 1,
      nearWorkHoursPerDay: 6,
      parentalMyopia: "one",
    });
    const adult = forecastMyopiaProgression({
      ageYears: 26,
      currentSphD: -1.0,
      outdoorHoursPerDay: 1,
      nearWorkHoursPerDay: 6,
      parentalMyopia: "one",
    });
    expect(adult.annualCurrentDriftD).toBeLessThan(child.annualCurrentDriftD * 0.25);
  });
});
