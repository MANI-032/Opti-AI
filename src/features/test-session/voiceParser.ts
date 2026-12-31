/**
 * Pure deterministic parser translating Web Speech API transcripts into
 * vision-test commands (directional orientation or skip).
 * Zero browser dependencies so it is fully unit-testable in Node.
 */

import type { Orientation } from "@/lib/psychophysics/quest";

export type VoiceCommand =
  | { kind: "orientation"; orientation: Orientation; matchedToken: string }
  | { kind: "skip"; matchedToken: string }
  | null;

export interface OrientationMeta {
  shape: "W" | "M" | "3" | "E";
  arrow: "↑" | "↓" | "←" | "→";
  label: string;
  spokenName: string;
}

export const ORIENTATION_META: Record<Orientation, OrientationMeta> = {
  up: { shape: "W", arrow: "↑", label: "W ↑", spokenName: "Up / W" },
  down: { shape: "M", arrow: "↓", label: "M ↓", spokenName: "Down / M" },
  left: { shape: "3", arrow: "←", label: "3 ←", spokenName: "Left / 3" },
  right: { shape: "E", arrow: "→", label: "E →", spokenName: "Right / E" },
};

/**
 * Checked BEFORE any single-letter or homophone matches so phrases like
 * "can't see" or "cannot see" never trigger "E" ("see").
 */
const SKIP_PHRASES = [
  "can't see",
  "cannot see",
  "cant see",
  "can not see",
  "don't know",
  "dont know",
  "too blurry",
  "no idea",
  "not sure",
  "skip",
  "blurry",
  "next",
  "pass",
];

const MULTI_WORD_MAP: Record<string, Exclude<VoiceCommand, null>> = {
  // W -> up (270 deg)
  "double u": { kind: "orientation", orientation: "up", matchedToken: "double u→W ↑" },
  "double you": { kind: "orientation", orientation: "up", matchedToken: "double you→W ↑" },
  "letter w": { kind: "orientation", orientation: "up", matchedToken: "letter w→W ↑" },
  // M -> down (90 deg)
  "letter m": { kind: "orientation", orientation: "down", matchedToken: "letter m→M ↓" },
  // 3 -> left (180 deg)
  "number 3": { kind: "orientation", orientation: "left", matchedToken: "number 3→3 ←" },
  "number three": { kind: "orientation", orientation: "left", matchedToken: "number three→3 ←" },
  // E -> right (0 deg)
  "letter e": { kind: "orientation", orientation: "right", matchedToken: "letter e→E →" },
};

const SINGLE_TOKEN_MAP: Record<string, Exclude<VoiceCommand, null>> = {
  // W / Up (270 deg)
  w: { kind: "orientation", orientation: "up", matchedToken: "W" },
  dub: { kind: "orientation", orientation: "up", matchedToken: "dub→W ↑" },
  up: { kind: "orientation", orientation: "up", matchedToken: "up" },
  top: { kind: "orientation", orientation: "up", matchedToken: "top" },
  north: { kind: "orientation", orientation: "up", matchedToken: "north" },
  // M / Down (90 deg)
  m: { kind: "orientation", orientation: "down", matchedToken: "M" },
  em: { kind: "orientation", orientation: "down", matchedToken: "em→M ↓" },
  am: { kind: "orientation", orientation: "down", matchedToken: "am→M ↓" },
  down: { kind: "orientation", orientation: "down", matchedToken: "down" },
  bottom: { kind: "orientation", orientation: "down", matchedToken: "bottom" },
  south: { kind: "orientation", orientation: "down", matchedToken: "south" },
  // 3 / Left (180 deg)
  "3": { kind: "orientation", orientation: "left", matchedToken: "3" },
  three: { kind: "orientation", orientation: "left", matchedToken: "three→3 ←" },
  tree: { kind: "orientation", orientation: "left", matchedToken: "tree→3 ←" },
  free: { kind: "orientation", orientation: "left", matchedToken: "free→3 ←" },
  left: { kind: "orientation", orientation: "left", matchedToken: "left" },
  west: { kind: "orientation", orientation: "left", matchedToken: "west" },
  lift: { kind: "orientation", orientation: "left", matchedToken: "lift→left" },
  // E / Right (0 deg)
  e: { kind: "orientation", orientation: "right", matchedToken: "E" },
  ee: { kind: "orientation", orientation: "right", matchedToken: "ee→E →" },
  he: { kind: "orientation", orientation: "right", matchedToken: "he→E →" },
  key: { kind: "orientation", orientation: "right", matchedToken: "key→E →" },
  sea: { kind: "orientation", orientation: "right", matchedToken: "sea→E →" },
  see: { kind: "orientation", orientation: "right", matchedToken: "see→E →" },
  right: { kind: "orientation", orientation: "right", matchedToken: "right" },
  rite: { kind: "orientation", orientation: "right", matchedToken: "rite→right" },
  write: { kind: "orientation", orientation: "right", matchedToken: "write→right" },
  east: { kind: "orientation", orientation: "right", matchedToken: "east→right" },
  // Skip single-token fallback (also checked in priority pass)
  blur: { kind: "skip", matchedToken: "blur" },
};

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsWholePhrase(cleaned: string, phrase: string): boolean {
  const pattern = new RegExp(`(?:^|\\s)${escapeRegExp(phrase)}(?:\\s|$)`);
  return pattern.test(cleaned);
}

/**
 * Formats the display target label for a parsed voice command (e.g., "3 ←" or "Skip").
 */
export function getVoiceCommandTargetLabel(cmd: Exclude<VoiceCommand, null>): string {
  if (cmd.kind === "skip") return "Skip";
  return ORIENTATION_META[cmd.orientation].label;
}

/**
 * Extracts a concise raw heard word/phrase label for UI badges.
 */
export function getVoiceCommandHeardLabel(cmd: Exclude<VoiceCommand, null>): string {
  const arrowIdx = cmd.matchedToken.indexOf("→");
  return arrowIdx >= 0 ? cmd.matchedToken.slice(0, arrowIdx) : cmd.matchedToken;
}

/**
 * Parses a speech recognition transcript into the most recent actionable command.
 * Priority rule: checks skip phrases first so "can't see" never matches "see" -> E.
 * Scans multi-word shape phrases and single tokens right-to-left so mid-phrase
 * self-corrections ("E no wait 3") always pick the final intended answer.
 */
export function parseVoiceCommand(rawTranscript: string): VoiceCommand {
  const cleaned = rawTranscript
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return null;

  for (const phrase of SKIP_PHRASES) {
    if (containsWholePhrase(cleaned, phrase)) {
      return { kind: "skip", matchedToken: phrase };
    }
  }

  const tokens = cleaned.split(" ");
  for (let i = tokens.length - 1; i >= 0; i--) {
    if (i > 0) {
      const pair = `${tokens[i - 1]} ${tokens[i]}`;
      const pairMatch = MULTI_WORD_MAP[pair];
      if (pairMatch) {
        return pairMatch;
      }
    }

    const token = tokens[i];
    if (!token) continue;
    const match = SINGLE_TOKEN_MAP[token];
    if (match) {
      return match;
    }
  }

  return null;
}
