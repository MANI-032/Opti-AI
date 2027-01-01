/**
 * Multi-member family vision profiles stored locally on-device.
 * Allows households to track everyone's eyesight separately on one screen.
 */

import type { StoredSession } from "@/features/report/types";
import type { AgeBracket } from "@/lib/clinical/diopterEstimator";

export type FamilyRelation = "self" | "mom" | "dad" | "spouse" | "child" | "sibling" | "other";

export interface FamilyProfile {
  id: string;
  name: string;
  relation: FamilyRelation;
  ageBracket: AgeBracket;
  createdAt: string;
}

export const FAMILY_PROFILES_KEY = "optiai_family_profiles_v1";
export const ACTIVE_PROFILE_KEY = "optiai_active_profile_v1";

export const DEFAULT_SELF_PROFILE: FamilyProfile = {
  id: "self",
  name: "Self",
  relation: "self",
  ageBracket: "under-40",
  createdAt: "2026-01-01T00:00:00.000Z",
};

export function createFamilyProfile(input: {
  name: string;
  relation: FamilyRelation;
  ageBracket: AgeBracket;
}): FamilyProfile {
  const cleanName = input.name.trim().slice(0, 28) || "Member";
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 14);
  return {
    id: `${slug || "member"}-${Date.now().toString(36)}`,
    name: cleanName,
    relation: input.relation,
    ageBracket: input.ageBracket,
    createdAt: new Date().toISOString(),
  };
}

export function loadFamilyProfiles(): FamilyProfile[] {
  if (typeof window === "undefined") return [DEFAULT_SELF_PROFILE];
  try {
    const raw = window.localStorage.getItem(FAMILY_PROFILES_KEY);
    if (!raw) return [DEFAULT_SELF_PROFILE];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [DEFAULT_SELF_PROFILE];
    }
    const valid = parsed.filter(
      (p): p is FamilyProfile =>
        Boolean(p) &&
        typeof p.id === "string" &&
        typeof p.name === "string" &&
        typeof p.relation === "string"
    );
    return valid.length > 0 ? valid : [DEFAULT_SELF_PROFILE];
  } catch {
    return [DEFAULT_SELF_PROFILE];
  }
}

export function saveFamilyProfiles(profiles: FamilyProfile[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FAMILY_PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage error
  }
}

export function loadActiveProfileId(): string {
  if (typeof window === "undefined") return DEFAULT_SELF_PROFILE.id;
  try {
    return window.localStorage.getItem(ACTIVE_PROFILE_KEY) || DEFAULT_SELF_PROFILE.id;
  } catch {
    return DEFAULT_SELF_PROFILE.id;
  }
}

export function saveActiveProfileId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVE_PROFILE_KEY, id);
  } catch {
    // Ignore storage error
  }
}

/**
 * Filters screening sessions by selected family profile label/id.
 * Legacy sessions without `profileLabel` belong to `"self"` / `"Self"`.
 */
export function filterSessionsByProfile(
  sessions: readonly StoredSession[],
  profile: FamilyProfile
): StoredSession[] {
  const target = profile.name.trim().toLowerCase();
  const isSelf = profile.id === DEFAULT_SELF_PROFILE.id;
  return sessions.filter((s) => {
    const label = s.profileLabel?.trim().toLowerCase();
    if (!label) return isSelf;
    return label === target || label === profile.id.toLowerCase();
  });
}
