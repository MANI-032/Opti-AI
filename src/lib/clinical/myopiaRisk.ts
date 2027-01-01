/**
 * Deterministic educational 5-year myopia progression risk model.
 * Incorporates published epidemiological risk trends (age-dependent elongation,
 * outdoor daylight protection, sustained near-work load, and parental myopia).
 * Strictly an educational model — NOT a medical prognosis.
 * Zero DOM dependencies.
 */

export type ParentalMyopia = "none" | "one" | "both";

export interface MyopiaRiskInput {
  ageYears: number; // 6..35
  currentSphD: number; // 0.00 to -8.00 D (positive clamped to 0)
  outdoorHoursPerDay: number; // 0..4
  nearWorkHoursPerDay: number; // 1..12
  parentalMyopia: ParentalMyopia;
}

export interface MyopiaYearPoint {
  year: number;
  label: string;
  currentHabitSphD: number;
  protectedHabitSphD: number;
}

export interface MyopiaRiskAssessment {
  riskScore: number; // 0..100
  band: "Low" | "Moderate" | "Elevated";
  annualCurrentDriftD: number;
  annualProtectedDriftD: number;
  fiveYearSavedD: number;
  projection: MyopiaYearPoint[];
  recommendations: string[];
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function computeAnnualProgressionD(params: {
  ageYears: number;
  outdoorHours: number;
  nearWorkHours: number;
  parentalMyopia: ParentalMyopia;
}): number {
  const age = clamp(params.ageYears, 6, 35);
  // Age stabilization factor: rapid <12, moderate 12-17, slow 18-22, minimal >22
  const ageFactor =
    age < 12 ? 1.0 : age <= 15 ? 0.78 : age <= 18 ? 0.52 : age <= 22 ? 0.25 : 0.06;

  const parentBoost =
    params.parentalMyopia === "both"
      ? 1.42
      : params.parentalMyopia === "one"
        ? 1.18
        : 0.9;

  // Outdoor daylight protective modifier (2+ hrs/day strongly flattens drift)
  const outdoor = clamp(params.outdoorHours, 0, 4);
  const outdoorMod = outdoor >= 2.5 ? 0.62 : outdoor >= 2.0 ? 0.72 : outdoor >= 1.0 ? 0.92 : 1.15;

  // Near-work / screen load modifier
  const near = clamp(params.nearWorkHours, 1, 12);
  const nearMod = near <= 2 ? 0.78 : near <= 4 ? 0.95 : near <= 6 ? 1.1 : 1.28;

  const baselinePerYearD = 0.52;
  const raw = baselinePerYearD * ageFactor * parentBoost * outdoorMod * nearMod;
  return Number(Math.max(0.02, Math.min(1.15, raw)).toFixed(3));
}

export function forecastMyopiaProgression(
  input: MyopiaRiskInput
): MyopiaRiskAssessment {
  const age = clamp(Math.round(input.ageYears), 6, 35);
  const startSph = Math.min(0, Math.max(-8, Number.isFinite(input.currentSphD) ? input.currentSphD : 0));
  const outdoor = clamp(input.outdoorHoursPerDay, 0, 4);
  const near = clamp(input.nearWorkHoursPerDay, 1, 12);

  const annualCurrentDriftD = computeAnnualProgressionD({
    ageYears: age,
    outdoorHours: outdoor,
    nearWorkHours: near,
    parentalMyopia: input.parentalMyopia,
  });

  // Protected habits: minimum 2.25 hrs daylight + 20-20-20 breaks (effective near load reduced)
  const protectedOutdoor = Math.max(2.25, outdoor);
  const protectedNear = Math.min(3.5, near * 0.72);
  const annualProtectedDriftD = Math.min(
    annualCurrentDriftD,
    computeAnnualProgressionD({
      ageYears: age,
      outdoorHours: protectedOutdoor,
      nearWorkHours: protectedNear,
      parentalMyopia: input.parentalMyopia,
    })
  );

  const projection: MyopiaYearPoint[] = [];
  let cur = startSph;
  let prot = startSph;
  for (let y = 0; y <= 5; y++) {
    projection.push({
      year: y,
      label: y === 0 ? "Now" : `Yr ${y} (${age + y})`,
      currentHabitSphD: Number(cur.toFixed(2)),
      protectedHabitSphD: Number(prot.toFixed(2)),
    });
    // Progressive natural deceleration with each advancing year of age
    const decel = Math.max(0.25, 1 - y * 0.11);
    const stepAgeFactor = age + y > 22 ? 0.25 : decel;
    cur = Math.max(-10, cur - annualCurrentDriftD * stepAgeFactor);
    prot = Math.max(-10, prot - annualProtectedDriftD * stepAgeFactor);
  }

  const endCur = projection[5]!.currentHabitSphD;
  const endProt = projection[5]!.protectedHabitSphD;
  const fiveYearSavedD = Number(Math.max(0, Math.abs(endCur - endProt)).toFixed(2));

  // Risk score 0..100
  const agePts = age <= 12 ? 32 : age <= 16 ? 24 : age <= 20 ? 14 : 6;
  const parentPts = input.parentalMyopia === "both" ? 26 : input.parentalMyopia === "one" ? 15 : 4;
  const outdoorPts = outdoor < 1 ? 22 : outdoor < 2 ? 12 : 3;
  const nearPts = near >= 7 ? 20 : near >= 4 ? 12 : 4;
  const riskScore = Math.max(5, Math.min(100, agePts + parentPts + outdoorPts + nearPts));
  const band: MyopiaRiskAssessment["band"] =
    riskScore >= 65 ? "Elevated" : riskScore >= 38 ? "Moderate" : "Low";

  const recommendations = [
    "Aim for 2+ hours of outdoor daylight daily (strongest modifiable protective factor).",
    "Follow the 20-20-20 rule via OptiAI Eye Coach during study & screen sessions.",
    "Hold books/phones at elbow distance (≥35–40 cm) under bright ambient lighting.",
    age <= 18
      ? "Schedule 6–12 month optometrist reviews to discuss evidence-based myopia control options."
      : "Maintain annual comprehensive eye exams and track changes in OptiAI History.",
  ];

  return {
    riskScore,
    band,
    annualCurrentDriftD,
    annualProtectedDriftD,
    fiveYearSavedD,
    projection,
    recommendations,
  };
}
