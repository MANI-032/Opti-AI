/**
 * Pure cosmic vision rank & share-copy engine for the collectible
 * Space-Styled Vision Certificate.
 * Zero DOM or Canvas dependencies.
 */

export type CertificateFormat = "square" | "story";

export interface CosmicTier {
  id: "eagle-nebula" | "orbital-clarity" | "starlight-voyager" | "deep-space-explorer";
  title: string;
  badgeText: string;
  tagline: string;
  accentHex: string;
  secondaryHex: string;
  glowRgba: string;
}

export function getCosmicTier(bestEyeLogMar: number): CosmicTier {
  if (!Number.isFinite(bestEyeLogMar) || bestEyeLogMar <= 0.05) {
    return {
      id: "eagle-nebula",
      title: "EAGLE NEBULA · LASER FOCUS",
      badgeText: "EAGLE NEBULA",
      tagline: "Razor-sharp distance clarity across the cosmos.",
      accentHex: "#22D3EE",
      secondaryHex: "#34D399",
      glowRgba: "rgba(34, 211, 238, 0.42)",
    };
  }
  if (bestEyeLogMar <= 0.25) {
    return {
      id: "orbital-clarity",
      title: "ORBITAL CLARITY · SHARP VIEW",
      badgeText: "ORBITAL CLARITY",
      tagline: "Crisp everyday sight locked cleanly in orbit.",
      accentHex: "#38BDF8",
      secondaryHex: "#818CF8",
      glowRgba: "rgba(56, 189, 248, 0.4)",
    };
  }
  if (bestEyeLogMar <= 0.55) {
    return {
      id: "starlight-voyager",
      title: "STARLIGHT VOYAGER · CLEAR HORIZON",
      badgeText: "STARLIGHT VOYAGER",
      tagline: "Tracking steady — a routine eye check can sharpen the stars.",
      accentHex: "#A78BFA",
      secondaryHex: "#22D3EE",
      glowRgba: "rgba(167, 139, 250, 0.4)",
    };
  }
  return {
    id: "deep-space-explorer",
    title: "DEEP SPACE EXPLORER · CHECK-UP READY",
    badgeText: "DEEP SPACE EXPLORER",
    tagline: "Charting the next mission — book an optometrist visit to bring stars into focus.",
    accentHex: "#FBBF24",
    secondaryHex: "#A78BFA",
    glowRgba: "rgba(251, 191, 36, 0.36)",
  };
}

export function getCertificateFilename(isoDate: string): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}/.test(isoDate)
    ? isoDate.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  return `OptiAI-Vision-Card-${safeDate}.png`;
}

import { buildChallengeUrl } from "./challengeLink";

export function buildCertificateShareText(params: {
  userName?: string;
  tier: CosmicTier;
  odSph: string;
  osSph: string;
  odAcuity: string;
  osAcuity: string;
  origin?: string;
}): string {
  const prefix = params.userName?.trim()
    ? `${params.userName.trim()}'s OptiAI Cosmic Vision Card`
    : "My OptiAI Cosmic Vision Card";
  const challengeUrl = buildChallengeUrl({
    origin: params.origin,
    rankBadgeText: params.tier.badgeText,
    by: params.userName?.trim(),
    acuity: params.odAcuity,
  });
  return `${prefix} ✨\nRank: ${params.tier.title}\nOD: ${params.odSph} (${params.odAcuity}) | OS: ${params.osSph} (${params.osAcuity})\nCan you beat my rank? ${challengeUrl}`;
}
