/**
 * Structured multi-stage protocol for OptiAI Phone-as-Remote control.
 * Shared across host PC test screens, the `/remote` mobile controller,
 * Supabase Realtime Broadcast, and the local SSE fallback bus.
 * Zero DOM or browser dependencies so it is 100% unit-testable in Node.
 */

export type RemoteStage =
  | "waiting"
  | "intermission"
  | "acuity"
  | "contrast"
  | "duochrome"
  | "near"
  | "astigmatism"
  | "amsler"
  | "color"
  | "complete";

export interface RemoteStageState {
  stage: RemoteStage;
  title: string;
  instruction: string;
  ctaLabel?: string;
  progress?: string;
  /** Currently toggled meridian angles on the host astigmatism dial (0..165 in 15 deg steps). */
  astigmatismSelected?: number[];
  /** Synced UI language so switching EN/తెలుగు/हिंदी on the host updates `/remote` live. */
  lang?: "en" | "te" | "hi";
  /** True when the host's live webcam guardrail pauses the active test stage. */
  guardrailPaused?: boolean;
  /** Short cue displayed on the phone while paused (e.g. "Step back 35 cm"). */
  guardrailCue?: string;
}

export type RemoteDirectionValue = "up" | "down" | "left" | "right" | "skip";
export type RemoteDuochromeValue = "red" | "green" | "equal";

export type RemoteCommand =
  | { type: "direction"; value: RemoteDirectionValue }
  | { type: "action"; value: "continue" }
  | { type: "duochrome"; value: RemoteDuochromeValue }
  | { type: "astigmatism_equal" }
  | { type: "astigmatism_toggle"; angle: number }
  | { type: "astigmatism_submit" }
  | { type: "sync_request" };

const DIRECTION_VALUES = new Set<string>(["up", "down", "left", "right", "skip"]);
const DUOCHROME_VALUES = new Set<string>(["red", "green", "equal"]);
const STAGE_VALUES = new Set<string>([
  "waiting",
  "intermission",
  "acuity",
  "contrast",
  "duochrome",
  "near",
  "astigmatism",
  "amsler",
  "color",
  "complete",
]);

export const DEFAULT_WAITING_STAGE_STATE: RemoteStageState = {
  stage: "waiting",
  title: "Paired Controller",
  instruction: "Waiting for the vision screening stage to start on your screen.",
};

/**
 * Normalizes either a structured RemoteCommand or a legacy bare directional string
 * ("up" | "down" | "left" | "right" | "skip") into a validated RemoteCommand.
 */
export function normalizeRemoteCommand(input: unknown): RemoteCommand | null {
  if (typeof input === "string" && DIRECTION_VALUES.has(input)) {
    return { type: "direction", value: input as RemoteDirectionValue };
  }

  if (!input || typeof input !== "object") return null;
  const obj = input as Record<string, unknown>;
  const type = obj.type;

  if (
    type === "direction" &&
    typeof obj.value === "string" &&
    DIRECTION_VALUES.has(obj.value)
  ) {
    return { type: "direction", value: obj.value as RemoteDirectionValue };
  }

  if (type === "action" && obj.value === "continue") {
    return { type: "action", value: "continue" };
  }

  if (
    type === "duochrome" &&
    typeof obj.value === "string" &&
    DUOCHROME_VALUES.has(obj.value)
  ) {
    return { type: "duochrome", value: obj.value as RemoteDuochromeValue };
  }

  if (type === "astigmatism_equal") {
    return { type: "astigmatism_equal" };
  }

  if (
    type === "astigmatism_toggle" &&
    typeof obj.angle === "number" &&
    Number.isFinite(obj.angle)
  ) {
    const normalized = ((Math.round(obj.angle) % 180) + 180) % 180;
    return { type: "astigmatism_toggle", angle: normalized };
  }

  if (type === "astigmatism_submit") {
    return { type: "astigmatism_submit" };
  }

  if (type === "sync_request") {
    return { type: "sync_request" };
  }

  return null;
}

/**
 * Safely validates and sanitizes a RemoteStageState payload from network broadcast.
 */
export function sanitizeRemoteStageState(input: unknown): RemoteStageState | null {
  if (!input || typeof input !== "object") return null;
  const obj = input as Record<string, unknown>;
  const stage = typeof obj.stage === "string" && STAGE_VALUES.has(obj.stage)
    ? (obj.stage as RemoteStage)
    : null;
  if (!stage) return null;

  const title =
    typeof obj.title === "string" && obj.title.trim()
      ? obj.title.trim().slice(0, 80)
      : "OptiAI Screening";
  const instruction =
    typeof obj.instruction === "string"
      ? obj.instruction.trim().slice(0, 180)
      : "";

  const state: RemoteStageState = {
    stage,
    title,
    instruction,
  };

  if (typeof obj.ctaLabel === "string" && obj.ctaLabel.trim()) {
    state.ctaLabel = obj.ctaLabel.trim().slice(0, 60);
  }
  if (typeof obj.progress === "string" && obj.progress.trim()) {
    state.progress = obj.progress.trim().slice(0, 40);
  }
  if (Array.isArray(obj.astigmatismSelected)) {
    state.astigmatismSelected = Array.from(
      new Set(
        obj.astigmatismSelected
          .filter((n): n is number => typeof n === "number" && Number.isFinite(n))
          .map((n) => ((Math.round(n) % 180) + 180) % 180)
      )
    ).sort((a, b) => a - b);
  }

  if (obj.lang === "en" || obj.lang === "te" || obj.lang === "hi") {
    state.lang = obj.lang;
  }

  if (typeof obj.guardrailPaused === "boolean") {
    state.guardrailPaused = obj.guardrailPaused;
  }
  if (typeof obj.guardrailCue === "string" && obj.guardrailCue.trim()) {
    state.guardrailCue = obj.guardrailCue.trim().slice(0, 80);
  }

  return state;
}

/**
 * Concise display string summarizing a RemoteCommand for toast/status badges.
 */
export function formatRemoteCommandLabel(cmd: RemoteCommand): string {
  switch (cmd.type) {
    case "direction":
      if (cmd.value === "up") return "W ↑";
      if (cmd.value === "down") return "M ↓";
      if (cmd.value === "left") return "3 ←";
      if (cmd.value === "right") return "E →";
      return "Skip";
    case "action":
      return "Continue";
    case "duochrome":
      if (cmd.value === "red") return "Red Sharper";
      if (cmd.value === "green") return "Green Sharper";
      return "Both Equal";
    case "astigmatism_equal":
      return "All Equally Sharp";
    case "astigmatism_toggle":
      return `${cmd.angle}° Line`;
    case "astigmatism_submit":
      return "Confirm Lines";
    case "sync_request":
      return "Sync";
  }
}
