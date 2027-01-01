/**
 * Pure URL-safe viral "Beat My Cosmic Rank" challenge link generator & parser.
 * Sanitizes all untrusted query params strictly to prevent XSS or oversized banners.
 */

export interface ChallengeInfo {
  rankSlug: string;
  rankLabel: string;
  by: string;
  acuity: string;
}

const VALID_RANK_SLUGS = new Map<string, string>([
  ["EAGLE-NEBULA", "EAGLE NEBULA"],
  ["ORBITAL-CLARITY", "ORBITAL CLARITY"],
  ["STARLIGHT-VOYAGER", "STARLIGHT VOYAGER"],
  ["DEEP-SPACE-EXPLORER", "DEEP SPACE EXPLORER"],
]);

/**
 * Strips HTML-significant characters, control chars, and collapses whitespace.
 */
export function sanitizeChallengeText(raw: string | null | undefined, maxLen = 28): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .replace(/[<>"'`\\]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function buildChallengeUrl(params: {
  origin?: string;
  rankBadgeText: string;
  by?: string;
  acuity?: string;
}): string {
  const base = (params.origin || "https://opti-ai-vision.netlify.app").replace(/\/+$/, "");
  const slug = sanitizeChallengeText(params.rankBadgeText, 30)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const safeSlug = VALID_RANK_SLUGS.has(slug) ? slug : "EAGLE-NEBULA";
  const url = new URL(`${base}/`);
  url.searchParams.set("challenge", safeSlug);

  const safeBy = sanitizeChallengeText(params.by, 24);
  if (safeBy) url.searchParams.set("by", safeBy);

  const safeAcuity = sanitizeChallengeText(params.acuity?.replace(/·.*/, "").trim(), 14);
  if (safeAcuity) url.searchParams.set("acuity", safeAcuity);

  return url.toString();
}

export function parseChallengeParams(search: string | URLSearchParams): ChallengeInfo | null {
  const params =
    typeof search === "string" ? new URLSearchParams(search) : search;
  const rawSlug = params.get("challenge");
  if (!rawSlug) return null;

  const normalizedSlug = sanitizeChallengeText(rawSlug, 32)
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, "");
  const mappedLabel = VALID_RANK_SLUGS.get(normalizedSlug);
  if (!mappedLabel) return null;

  const by = sanitizeChallengeText(params.get("by"), 24) || "A friend";
  const rawAcuity = sanitizeChallengeText(params.get("acuity"), 14);
  const acuity = /^[0-9/.\-+ ]{2,14}$/.test(rawAcuity) ? rawAcuity : "";

  return {
    rankSlug: normalizedSlug,
    rankLabel: mappedLabel,
    by,
    acuity,
  };
}
