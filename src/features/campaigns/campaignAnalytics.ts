/**
 * Pure cohort analytics engine & storage helpers for School / Corporate
 * Vision Camp Campaigns (`/campaigns`).
 * Zero DOM or React dependencies inside analytics math.
 */

import type { TriageLevel } from "@/lib/clinical/triage";

export interface CampaignRecord {
  id: string;
  campaignId: string;
  tokenName: string;
  age: number;
  screenedAt: string;
  triageLevel: TriageLevel;
  odSph: number;
  osSph: number;
  hasAstigmatism: boolean;
  hasColorFlag: boolean;
}

export interface VisionCampaign {
  id: string;
  name: string;
  organization: string;
  createdAt: string;
}

export interface AgeBucketStat {
  bucket: "Under 12" | "12–18" | "19–39" | "40+";
  total: number;
  flagged: number; // AMBER + RED
  myopiaCount: number;
}

export interface CohortAnalyticsSummary {
  total: number;
  greenCount: number;
  amberCount: number;
  redCount: number;
  greenPct: number;
  amberPct: number;
  redPct: number;
  myopiaCount: number;
  myopiaPct: number;
  hyperopiaCount: number;
  hyperopiaPct: number;
  astigmatismCount: number;
  astigmatismPct: number;
  colorFlagCount: number;
  colorFlagPct: number;
  ageBuckets: AgeBucketStat[];
}

export const CAMPAIGNS_STORAGE_KEY = "optiai_campaigns_v1";
export const CAMPAIGN_RECORDS_KEY = "optiai_campaign_records_v1";

function pct(count: number, total: number): number {
  if (total <= 0) return 0;
  return Number(((count / total) * 100).toFixed(1));
}

export function getAgeBucket(age: number): AgeBucketStat["bucket"] {
  if (age < 12) return "Under 12";
  if (age <= 18) return "12–18";
  if (age <= 39) return "19–39";
  return "40+";
}

/**
 * Computes institutional vision camp prevalence and age-group statistics.
 */
export function computeCohortAnalytics(
  records: readonly CampaignRecord[]
): CohortAnalyticsSummary {
  const total = records.length;
  let greenCount = 0;
  let amberCount = 0;
  let redCount = 0;
  let myopiaCount = 0;
  let hyperopiaCount = 0;
  let astigmatismCount = 0;
  let colorFlagCount = 0;

  const bucketMap: Record<AgeBucketStat["bucket"], AgeBucketStat> = {
    "Under 12": { bucket: "Under 12", total: 0, flagged: 0, myopiaCount: 0 },
    "12–18": { bucket: "12–18", total: 0, flagged: 0, myopiaCount: 0 },
    "19–39": { bucket: "19–39", total: 0, flagged: 0, myopiaCount: 0 },
    "40+": { bucket: "40+", total: 0, flagged: 0, myopiaCount: 0 },
  };

  for (const r of records) {
    if (r.triageLevel === "GREEN") greenCount += 1;
    else if (r.triageLevel === "AMBER") amberCount += 1;
    else redCount += 1;

    const isMyopic = r.odSph <= -0.5 || r.osSph <= -0.5;
    const isHyperopic = r.odSph >= 0.75 || r.osSph >= 0.75;
    if (isMyopic) myopiaCount += 1;
    if (isHyperopic) hyperopiaCount += 1;
    if (r.hasAstigmatism) astigmatismCount += 1;
    if (r.hasColorFlag) colorFlagCount += 1;

    const b = bucketMap[getAgeBucket(r.age)];
    b.total += 1;
    if (r.triageLevel !== "GREEN") b.flagged += 1;
    if (isMyopic) b.myopiaCount += 1;
  }

  return {
    total,
    greenCount,
    amberCount,
    redCount,
    greenPct: pct(greenCount, total),
    amberPct: pct(amberCount, total),
    redPct: pct(redCount, total),
    myopiaCount,
    myopiaPct: pct(myopiaCount, total),
    hyperopiaCount,
    hyperopiaPct: pct(hyperopiaCount, total),
    astigmatismCount,
    astigmatismPct: pct(astigmatismCount, total),
    colorFlagCount,
    colorFlagPct: pct(colorFlagCount, total),
    ageBuckets: [
      bucketMap["Under 12"],
      bucketMap["12–18"],
      bucketMap["19–39"],
      bucketMap["40+"],
    ],
  };
}

export function buildSampleStudentCamp(campaignId: string): CampaignRecord[] {
  const sample: Array<{
    age: number;
    triage: TriageLevel;
    od: number;
    os: number;
    ast: boolean;
    col: boolean;
  }> = [
    { age: 10, triage: "GREEN", od: 0, os: 0, ast: false, col: false },
    { age: 11, triage: "AMBER", od: -0.75, os: -0.5, ast: false, col: false },
    { age: 11, triage: "GREEN", od: 0, os: -0.25, ast: false, col: false },
    { age: 10, triage: "RED", od: -2.25, os: -2.0, ast: true, col: false },
    { age: 11, triage: "GREEN", od: 0, os: 0, ast: false, col: false },
    { age: 13, triage: "AMBER", od: -1.25, os: -1.0, ast: false, col: false },
    { age: 14, triage: "GREEN", od: 0, os: 0, ast: false, col: false },
    { age: 15, triage: "AMBER", od: -1.5, os: -1.5, ast: true, col: false },
    { age: 14, triage: "GREEN", od: 0, os: 0, ast: false, col: true },
    { age: 16, triage: "RED", od: -3.25, os: -2.75, ast: true, col: false },
    { age: 15, triage: "GREEN", od: 0, os: 0, ast: false, col: false },
    { age: 17, triage: "AMBER", od: -0.75, os: -1.0, ast: false, col: false },
    { age: 13, triage: "GREEN", od: 0, os: 0, ast: false, col: false },
    { age: 16, triage: "GREEN", od: 0, os: 0, ast: false, col: false },
    { age: 14, triage: "AMBER", od: 1.0, os: 0.75, ast: false, col: false },
    { age: 17, triage: "RED", od: -2.5, os: -2.75, ast: false, col: false },
    { age: 12, triage: "GREEN", od: 0, os: 0, ast: false, col: false },
    { age: 15, triage: "AMBER", od: -0.5, os: -0.75, ast: true, col: false },
    { age: 28, triage: "GREEN", od: 0, os: 0, ast: false, col: false },
    { age: 34, triage: "AMBER", od: -1.25, os: -1.25, ast: false, col: false },
    { age: 31, triage: "GREEN", od: 0, os: 0, ast: false, col: false },
    { age: 44, triage: "AMBER", od: 1.25, os: 1.5, ast: false, col: false },
    { age: 47, triage: "RED", od: 2.25, os: 2.0, ast: true, col: false },
    { age: 42, triage: "GREEN", od: 0, os: 0, ast: false, col: false },
  ];

  const now = new Date().toISOString();
  return sample.map((s, idx) => ({
    id: `camp-demo-${idx + 1}`,
    campaignId,
    tokenName: `STD-${String(idx + 1).padStart(3, "0")}`,
    age: s.age,
    screenedAt: now,
    triageLevel: s.triage,
    odSph: s.od,
    osSph: s.os,
    hasAstigmatism: s.ast,
    hasColorFlag: s.col,
  }));
}

export function exportCohortCsv(
  campaign: VisionCampaign,
  records: readonly CampaignRecord[]
): string {
  const header =
    "campaign,token_id,age_group,triage_level,od_sph,os_sph,astigmatism_flag,color_flag,screened_at";
  const rows = records.map((r) =>
    [
      `"${campaign.name.replace(/"/g, '""')}"`,
      r.tokenName,
      getAgeBucket(r.age),
      r.triageLevel,
      r.odSph.toFixed(2),
      r.osSph.toFixed(2),
      r.hasAstigmatism ? "yes" : "no",
      r.hasColorFlag ? "yes" : "no",
      r.screenedAt,
    ].join(",")
  );
  return [header, ...rows].join("\n");
}

export function loadCampaigns(): VisionCampaign[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CAMPAIGNS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCampaigns(campaigns: VisionCampaign[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CAMPAIGNS_STORAGE_KEY, JSON.stringify(campaigns));
  } catch {
    // Ignore storage error
  }
}

export function loadCampaignRecords(): CampaignRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCampaignRecords(records: CampaignRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CAMPAIGN_RECORDS_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage error
  }
}
