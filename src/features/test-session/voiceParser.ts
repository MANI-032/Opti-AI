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

const SKIP_PHRASES = [
  "can't see",
  "cannot see",
  "cant see",
  "don't know",
  "dont know",
  "too blurry",
  "no idea",
  "not sure",
];

const SINGLE_TOKEN_MAP: Record<string, VoiceCommand> = {
  // Up
  up: { kind: "orientation", orientation: "up", matchedToken: "up" },
  top: { kind: "orientation", orientation: "up", matchedToken: "top" },
  north: { kind: "orientation", orientation: "up", matchedToken: "north" },
  // Down
  down: { kind: "orientation", orientation: "down", matchedToken: "down" },
  bottom: { kind: "orientation", orientation: "down", matchedToken: "bottom" },
  south: { kind: "orientation", orientation: "down", matchedToken: "south" },
  // Left
  left: { kind: "orientation", orientation: "left", matchedToken: "left" },
  west: { kind: "orientation", orientation: "left", matchedToken: "left" },
  lift: { kind: "orientation", orientation: "left", matchedToken: "lift→left" },
  // Right (+ common ASR homophones)
  right: { kind: "orientation", orientation: "right", matchedToken: "right" },
  rite: { kind: "orientation", orientation: "right", matchedToken: "rite→right" },
  write: { kind: "orientation", orientation: "right", matchedToken: "write→right" },
  east: { kind: "orientation", orientation: "right", matchedToken: "east→right" },
  // Skip
  skip: { kind: "skip", matchedToken: "skip" },
  pass: { kind: "skip", matchedToken: "pass" },
  blur: { kind: "skip", matchedToken: "blur" },
  blurry: { kind: "skip", matchedToken: "blurry" },
  next: { kind: "skip", matchedToken: "next" },
};

/**
 * Parses a speech recognition transcript into the most recent actionable command.
 * Checks multi-word skip phrases first, then scans words right-to-left so users
 * correcting themselves mid-utterance ("left, wait right") get the intended choice.
 */
export function parseVoiceCommand(rawTranscript: string): VoiceCommand {
  const cleaned = rawTranscript
    .toLowerCase()
    .replace(/[^a-z'\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return null;

  for (const phrase of SKIP_PHRASES) {
    if (cleaned.includes(phrase)) {
      return { kind: "skip", matchedToken: phrase };
    }
  }

  const tokens = cleaned.split(" ");
  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i];
    if (!token) continue;
    const match = SINGLE_TOKEN_MAP[token];
    if (match) {
      return match;
    }
  }

  return null;
}
