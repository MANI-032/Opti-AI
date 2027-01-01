/**
 * Pure deterministic parser translating Web Speech API transcripts (and multi-alternative
 * mobile ASR arrays) into vision-test & stage-aware commands.
 * Zero browser dependencies so it is fully unit-testable in Node.
 */

import type { Orientation } from "@/lib/psychophysics/quest";
import type { RemoteStage } from "@/features/remote/types";

export type VoiceStage = RemoteStage;

export type VoiceCommand =
  | { kind: "orientation"; orientation: Orientation; matchedToken: string }
  | { kind: "skip"; matchedToken: string }
  | null;

export type StageVoiceCommand =
  | { kind: "orientation"; orientation: Orientation; matchedToken: string }
  | { kind: "skip"; matchedToken: string }
  | { kind: "action"; value: "continue"; matchedToken: string }
  | { kind: "duochrome"; value: "red" | "green" | "equal"; matchedToken: string }
  | { kind: "astigmatism_equal"; matchedToken: string }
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
  "दिखाई नहीं दे रहा",
  "नहीं दिख रहा",
  "पता नहीं",
  "स्किप",
  "nahi dikh raha",
  "కనిపించడం లేదు",
  "కనబడటం లేదు",
  "తెలియదు",
  "స్కిప్",
  "kanipinchatledu",
  "teliyadu",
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

const INTERMISSION_START_PHRASES = [
  "शुरू",
  "स्टार्ट",
  "आगे",
  "shuru",
  "ప్రారంభించు",
  "మొదలుపెట్టు",
  "స్టార్ట్",
  "తర్వాత",
  "prarambhinchu",
  "start",
  "ready",
  "continue",
  "next",
  "go",
];

const ASTIGMATISM_EQUAL_PHRASES = [
  "सभी बराबर",
  "बराबर",
  "समान",
  "అన్నీ సమానం",
  "అన్ని సమానం",
  "సమానంగా ఉన్నాయి",
  "సమానం",
  "equally sharp",
  "all equal",
  "all sharp",
  "equal",
  "same",
];

const DUOCHROME_MULTI_MAP: Record<
  string,
  Exclude<StageVoiceCommand, null>
> = {
  "both equal": { kind: "duochrome", value: "equal", matchedToken: "both equal→Equal" },
  "look equal": { kind: "duochrome", value: "equal", matchedToken: "equal→Equal" },
  "all equal": { kind: "duochrome", value: "equal", matchedToken: "all equal→Equal" },
};

const DUOCHROME_SINGLE_MAP: Record<
  string,
  Exclude<StageVoiceCommand, null>
> = {
  red: { kind: "duochrome", value: "red", matchedToken: "red" },
  read: { kind: "duochrome", value: "red", matchedToken: "read→Red" },
  "लाल": { kind: "duochrome", value: "red", matchedToken: "लाल→Red" },
  "ఎరుపు": { kind: "duochrome", value: "red", matchedToken: "ఎరుపు→Red" },
  green: { kind: "duochrome", value: "green", matchedToken: "green" },
  "हरा": { kind: "duochrome", value: "green", matchedToken: "हरा→Green" },
  "ఆకుపచ్చ": { kind: "duochrome", value: "green", matchedToken: "ఆకుపచ్చ→Green" },
  "పచ్చ": { kind: "duochrome", value: "green", matchedToken: "పచ్చ→Green" },
  equal: { kind: "duochrome", value: "equal", matchedToken: "equal" },
  same: { kind: "duochrome", value: "equal", matchedToken: "same→Equal" },
  both: { kind: "duochrome", value: "equal", matchedToken: "both→Equal" },
  "बराबर": { kind: "duochrome", value: "equal", matchedToken: "बराबर→Equal" },
  "समान": { kind: "duochrome", value: "equal", matchedToken: "समान→Equal" },
  "సమానం": { kind: "duochrome", value: "equal", matchedToken: "సమానం→Equal" },
  "రెండూ": { kind: "duochrome", value: "equal", matchedToken: "రెండూ→Equal" },
};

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
  // W / Up (270 deg) — includes English, Telugu script, & transliteration
  w: { kind: "orientation", orientation: "up", matchedToken: "W" },
  double: { kind: "orientation", orientation: "up", matchedToken: "double→W ↑" },
  dub: { kind: "orientation", orientation: "up", matchedToken: "dub→W ↑" },
  dablu: { kind: "orientation", orientation: "up", matchedToken: "dablu→W ↑" },
  up: { kind: "orientation", orientation: "up", matchedToken: "up" },
  top: { kind: "orientation", orientation: "up", matchedToken: "top" },
  north: { kind: "orientation", orientation: "up", matchedToken: "north" },
  "పైకి": { kind: "orientation", orientation: "up", matchedToken: "పైకి→W ↑" },
  "పై": { kind: "orientation", orientation: "up", matchedToken: "పై→W ↑" },
  "పైన": { kind: "orientation", orientation: "up", matchedToken: "పైన→W ↑" },
  paiki: { kind: "orientation", orientation: "up", matchedToken: "paiki→W ↑" },
  paina: { kind: "orientation", orientation: "up", matchedToken: "paina→W ↑" },
  "ऊपर": { kind: "orientation", orientation: "up", matchedToken: "ऊपर→W ↑" },
  upar: { kind: "orientation", orientation: "up", matchedToken: "upar→W ↑" },
  oopar: { kind: "orientation", orientation: "up", matchedToken: "oopar→W ↑" },
  // M / Down (90 deg)
  m: { kind: "orientation", orientation: "down", matchedToken: "M" },
  em: { kind: "orientation", orientation: "down", matchedToken: "em→M ↓" },
  am: { kind: "orientation", orientation: "down", matchedToken: "am→M ↓" },
  yam: { kind: "orientation", orientation: "down", matchedToken: "yam→M ↓" },
  down: { kind: "orientation", orientation: "down", matchedToken: "down" },
  bottom: { kind: "orientation", orientation: "down", matchedToken: "bottom" },
  south: { kind: "orientation", orientation: "down", matchedToken: "south" },
  "కిందికి": { kind: "orientation", orientation: "down", matchedToken: "కిందికి→M ↓" },
  "కింద": { kind: "orientation", orientation: "down", matchedToken: "కింద→M ↓" },
  "క్రిందికి": { kind: "orientation", orientation: "down", matchedToken: "క్రిందికి→M ↓" },
  kindiki: { kind: "orientation", orientation: "down", matchedToken: "kindiki→M ↓" },
  kinda: { kind: "orientation", orientation: "down", matchedToken: "kinda→M ↓" },
  "नीचे": { kind: "orientation", orientation: "down", matchedToken: "नीचे→M ↓" },
  niche: { kind: "orientation", orientation: "down", matchedToken: "niche→M ↓" },
  neeche: { kind: "orientation", orientation: "down", matchedToken: "neeche→M ↓" },
  // 3 / Left (180 deg)
  "3": { kind: "orientation", orientation: "left", matchedToken: "3" },
  three: { kind: "orientation", orientation: "left", matchedToken: "three→3 ←" },
  tree: { kind: "orientation", orientation: "left", matchedToken: "tree→3 ←" },
  free: { kind: "orientation", orientation: "left", matchedToken: "free→3 ←" },
  tri: { kind: "orientation", orientation: "left", matchedToken: "tri→3 ←" },
  left: { kind: "orientation", orientation: "left", matchedToken: "left" },
  west: { kind: "orientation", orientation: "left", matchedToken: "west" },
  lift: { kind: "orientation", orientation: "left", matchedToken: "lift→left" },
  "ఎడమ": { kind: "orientation", orientation: "left", matchedToken: "ఎడమ→3 ←" },
  "ఎడమవైపు": { kind: "orientation", orientation: "left", matchedToken: "ఎడమవైపు→3 ←" },
  edama: { kind: "orientation", orientation: "left", matchedToken: "edama→3 ←" },
  yedama: { kind: "orientation", orientation: "left", matchedToken: "yedama→3 ←" },
  "बाएँ": { kind: "orientation", orientation: "left", matchedToken: "बाएँ→3 ←" },
  "बाएं": { kind: "orientation", orientation: "left", matchedToken: "बाएं→3 ←" },
  "बाया": { kind: "orientation", orientation: "left", matchedToken: "बाया→3 ←" },
  baye: { kind: "orientation", orientation: "left", matchedToken: "baye→3 ←" },
  baayen: { kind: "orientation", orientation: "left", matchedToken: "baayen→3 ←" },
  // E / Right (0 deg)
  e: { kind: "orientation", orientation: "right", matchedToken: "E" },
  ee: { kind: "orientation", orientation: "right", matchedToken: "ee→E →" },
  ea: { kind: "orientation", orientation: "right", matchedToken: "ea→E →" },
  ye: { kind: "orientation", orientation: "right", matchedToken: "ye→E →" },
  he: { kind: "orientation", orientation: "right", matchedToken: "he→E →" },
  key: { kind: "orientation", orientation: "right", matchedToken: "key→E →" },
  sea: { kind: "orientation", orientation: "right", matchedToken: "sea→E →" },
  see: { kind: "orientation", orientation: "right", matchedToken: "see→E →" },
  right: { kind: "orientation", orientation: "right", matchedToken: "right" },
  rite: { kind: "orientation", orientation: "right", matchedToken: "rite→right" },
  write: { kind: "orientation", orientation: "right", matchedToken: "write→right" },
  east: { kind: "orientation", orientation: "right", matchedToken: "east→right" },
  "కుడి": { kind: "orientation", orientation: "right", matchedToken: "కుడి→E →" },
  "కుడివైపు": { kind: "orientation", orientation: "right", matchedToken: "కుడివైపు→E →" },
  kudi: { kind: "orientation", orientation: "right", matchedToken: "kudi→E →" },
  "दाएँ": { kind: "orientation", orientation: "right", matchedToken: "दाएँ→E →" },
  "दाएं": { kind: "orientation", orientation: "right", matchedToken: "दाएं→E →" },
  "दाया": { kind: "orientation", orientation: "right", matchedToken: "दाया→E →" },
  daye: { kind: "orientation", orientation: "right", matchedToken: "daye→E →" },
  daayen: { kind: "orientation", orientation: "right", matchedToken: "daayen→E →" },
  // Skip single-token fallback
  blur: { kind: "skip", matchedToken: "blur" },
};

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsWholePhrase(cleaned: string, phrase: string): boolean {
  const pattern = new RegExp(`(?:^|\\s)${escapeRegExp(phrase)}(?:\\s|$)`);
  return pattern.test(cleaned);
}

function normalizeTranscript(rawTranscript: string): string {
  return rawTranscript
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097F\u0C00-\u0C7F'\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Formats the display target label for a parsed voice command (e.g., "3 ←" or "Red Sharper").
 */
export function getVoiceCommandTargetLabel(
  cmd: Exclude<StageVoiceCommand, null>
): string {
  switch (cmd.kind) {
    case "skip":
      return "Skip";
    case "action":
      return "Continue";
    case "duochrome":
      if (cmd.value === "red") return "Red Sharper";
      if (cmd.value === "green") return "Green Sharper";
      return "Both Equal";
    case "astigmatism_equal":
      return "All Equally Sharp";
    case "orientation":
      return ORIENTATION_META[cmd.orientation].label;
  }
}

/**
 * Extracts a concise raw heard word/phrase label for UI badges.
 */
export function getVoiceCommandHeardLabel(
  cmd: Exclude<StageVoiceCommand, null>
): string {
  const arrowIdx = cmd.matchedToken.indexOf("→");
  return arrowIdx >= 0 ? cmd.matchedToken.slice(0, arrowIdx) : cmd.matchedToken;
}

/**
 * Parses a single speech recognition transcript for the directional acuity stages
 * (`W / M / E / 3`, Up/Down/Left/Right, and Skip).
 * Checks skip phrases FIRST so "can't see" never matches "see" -> E.
 */
export function parseVoiceCommand(rawTranscript: string): VoiceCommand {
  const cleaned = normalizeTranscript(rawTranscript);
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
      if (pairMatch) return pairMatch;
    }

    const token = tokens[i];
    if (!token) continue;
    const match = SINGLE_TOKEN_MAP[token];
    if (match) return match;
  }

  return null;
}

/**
 * Parses a single speech transcript according to the currently active stage.
 */
export function parseStageVoiceCommand(
  rawTranscript: string,
  stage: VoiceStage = "acuity"
): StageVoiceCommand {
  const cleaned = normalizeTranscript(rawTranscript);
  if (!cleaned) return null;

  if (stage === "waiting" || stage === "complete") {
    return null;
  }

  if (stage === "intermission") {
    for (const phrase of INTERMISSION_START_PHRASES) {
      if (containsWholePhrase(cleaned, phrase)) {
        return { kind: "action", value: "continue", matchedToken: phrase };
      }
    }
    return null;
  }

  if (stage === "duochrome") {
    const tokens = cleaned.split(" ");
    for (let i = tokens.length - 1; i >= 0; i--) {
      if (i > 0) {
        const pair = `${tokens[i - 1]} ${tokens[i]}`;
        if (DUOCHROME_MULTI_MAP[pair]) return DUOCHROME_MULTI_MAP[pair];
      }
      const token = tokens[i];
      if (token && DUOCHROME_SINGLE_MAP[token]) {
        return DUOCHROME_SINGLE_MAP[token];
      }
    }
    for (const phrase of SKIP_PHRASES) {
      if (containsWholePhrase(cleaned, phrase)) {
        return { kind: "skip", matchedToken: phrase };
      }
    }
    return null;
  }

  if (stage === "astigmatism") {
    for (const phrase of ASTIGMATISM_EQUAL_PHRASES) {
      if (containsWholePhrase(cleaned, phrase)) {
        return { kind: "astigmatism_equal", matchedToken: phrase };
      }
    }
    for (const phrase of SKIP_PHRASES) {
      if (containsWholePhrase(cleaned, phrase)) {
        return { kind: "skip", matchedToken: phrase };
      }
    }
    return null;
  }

  return parseVoiceCommand(cleaned);
}

/**
 * Inspects all Web Speech API alternatives (0..N, ignoring Android Chrome `confidence === 0`
 * traps) and returns the first unambiguous match — strictly checking skip phrases across
 * ALL alternatives before matching single-letter homophones so `["can't see", "see"]` -> `skip`.
 */
export function parseVoiceAlternatives(
  alternatives: readonly string[],
  stage: VoiceStage = "acuity"
): StageVoiceCommand {
  if (!alternatives || alternatives.length === 0) return null;

  // First pass on directional stages: prioritize explicit skip phrases across ALL alternatives
  if (stage === "acuity" || stage === "contrast" || stage === "near") {
    for (const raw of alternatives) {
      const cleaned = normalizeTranscript(raw);
      if (!cleaned) continue;
      for (const phrase of SKIP_PHRASES) {
        if (containsWholePhrase(cleaned, phrase)) {
          return { kind: "skip", matchedToken: phrase };
        }
      }
    }
  }

  for (const raw of alternatives) {
    const parsed = parseStageVoiceCommand(raw, stage);
    if (parsed) return parsed;
  }

  return null;
}
