/**
 * Pure blink detection hysteresis & digital eye-strain classifier.
 * Zero DOM, React, or MediaPipe dependencies.
 */

export type BlinkStrainLevel = "healthy" | "mild" | "high" | "insufficient";

export interface BlinkStrainClassification {
  level: BlinkStrainLevel;
  label: string;
  labelTe: string;
  guidance: string;
  guidanceTe: string;
  tone: "emerald" | "amber" | "rose" | "slate";
}

export interface BlinkSampleInput {
  timestampMs: number;
  /** MediaPipe eyeBlinkLeft blendshape score (0..1, 1 = fully closed). */
  blinkLeft?: number | null;
  /** MediaPipe eyeBlinkRight blendshape score (0..1, 1 = fully closed). */
  blinkRight?: number | null;
  /** Eye Aspect Ratio fallback if blendshapes are unavailable. */
  earMean?: number | null;
}

export interface BlinkDetectorState {
  isClosed: boolean;
  closedAtMs: number | null;
  lastBlinkRegisteredMs: number | null;
  blinkTimestampsMs: number[];
}

export interface BlinkMetrics {
  blinkCount: number;
  elapsedSec: number;
  bpm: number;
  avgIntervalSec: number | null;
  strain: BlinkStrainClassification;
}

const CLOSE_BLENDSHAPE_THRESHOLD = 0.52;
const OPEN_BLENDSHAPE_THRESHOLD = 0.32;
const CLOSE_EAR_THRESHOLD = 0.165;
const OPEN_EAR_THRESHOLD = 0.21;
const MIN_BLINK_REFRACTORY_MS = 160;
const MAX_BLINK_DURATION_MS = 1200; // ignore prolonged eye-closing naps/rubbing

export function createBlinkDetectorState(): BlinkDetectorState {
  return {
    isClosed: false,
    closedAtMs: null,
    lastBlinkRegisteredMs: null,
    blinkTimestampsMs: [],
  };
}

/**
 * Processes one frame sample with clean dual-threshold hysteresis so natural
 * lid jitter never double-counts a single blink.
 */
export function processBlinkSample(
  state: BlinkDetectorState,
  sample: BlinkSampleInput
): { state: BlinkDetectorState; blinkDetected: boolean } {
  if (!Number.isFinite(sample.timestampMs)) {
    return { state, blinkDetected: false };
  }

  let closedSignal = false;
  let openSignal = false;

  const hasBlend =
    sample.blinkLeft !== null &&
    sample.blinkLeft !== undefined &&
    sample.blinkRight !== null &&
    sample.blinkRight !== undefined &&
    Number.isFinite(sample.blinkLeft) &&
    Number.isFinite(sample.blinkRight);

  if (hasBlend) {
    const score = ((sample.blinkLeft as number) + (sample.blinkRight as number)) / 2;
    closedSignal = score >= CLOSE_BLENDSHAPE_THRESHOLD;
    openSignal = score <= OPEN_BLENDSHAPE_THRESHOLD;
  } else if (
    sample.earMean !== null &&
    sample.earMean !== undefined &&
    Number.isFinite(sample.earMean)
  ) {
    closedSignal = sample.earMean <= CLOSE_EAR_THRESHOLD;
    openSignal = sample.earMean >= OPEN_EAR_THRESHOLD;
  } else {
    return { state, blinkDetected: false };
  }

  if (!state.isClosed && closedSignal) {
    return {
      state: {
        ...state,
        isClosed: true,
        closedAtMs: sample.timestampMs,
      },
      blinkDetected: false,
    };
  }

  if (state.isClosed && openSignal) {
    const duration =
      state.closedAtMs !== null ? sample.timestampMs - state.closedAtMs : 0;
    const sinceLast =
      state.lastBlinkRegisteredMs !== null
        ? sample.timestampMs - state.lastBlinkRegisteredMs
        : Infinity;

    const validBlink =
      duration >= 20 &&
      duration <= MAX_BLINK_DURATION_MS &&
      sinceLast >= MIN_BLINK_REFRACTORY_MS;

    if (validBlink) {
      return {
        state: {
          isClosed: false,
          closedAtMs: null,
          lastBlinkRegisteredMs: sample.timestampMs,
          blinkTimestampsMs: [...state.blinkTimestampsMs, sample.timestampMs],
        },
        blinkDetected: true,
      };
    }

    return {
      state: {
        ...state,
        isClosed: false,
        closedAtMs: null,
      },
      blinkDetected: false,
    };
  }

  return { state, blinkDetected: false };
}

export function classifyBlinkStrain(
  bpm: number,
  elapsedSec = 60
): BlinkStrainClassification {
  if (!Number.isFinite(bpm) || elapsedSec < 5) {
    return {
      level: "insufficient",
      label: "Measuring…",
      labelTe: "కొలుస్తోంది…",
      guidance: "Keep looking comfortably at the screen while we measure your blink cadence.",
      guidanceTe: "మీ రెప్ప వేగం కొలిచే వరకు సాధారణంగా స్క్రీన్ వైపు చూడండి.",
      tone: "slate",
    };
  }

  if (bpm >= 15) {
    return {
      level: "healthy",
      label: "Healthy Hydration",
      labelTe: "ఆరోగ్యకరమైన కంటి తేమ",
      guidance: "Your natural blink cadence is keeping your tear film well-hydrated.",
      guidanceTe: "మీ రెప్పపాటు వేగం బాగుంది — కళ్ళకు సరైన తేమ అందుతోంది.",
      tone: "emerald",
    };
  }

  if (bpm >= 10) {
    return {
      level: "mild",
      label: "Mild Screen Staring — Blink More",
      labelTe: "కొద్దిపాటి అలసట — ఎక్కువ రెప్ప వేయండి",
      guidance: "Slightly reduced blink rate. Try 5 slow full blinks and follow the 20-20-20 rule.",
      guidanceTe: "రెప్పపాటు కొద్దిగా తగ్గింది. 5 సార్లు నెమ్మదిగా పూర్తిగా రెప్ప వేయండి.",
      tone: "amber",
    };
  }

  return {
    level: "high",
    label: "High Digital Eye Strain / Dry-Eye Risk",
    labelTe: "అధిక డిజిటల్ కంటి అలసట / డ్రై-ఐ ప్రమాదం",
    guidance: "Very low blink rate detected. Pause screen work, do the 60s guided reset, and blink fully.",
    guidanceTe: "రెప్పపాటు చాలా తక్కువగా ఉంది. 60 సెకన్ల విశ్రాంతి వ్యాయామం చేయండి.",
    tone: "rose",
  };
}

export function computeBlinkMetrics(
  blinkTimestampsMs: readonly number[],
  elapsedMs: number
): BlinkMetrics {
  const elapsedSec = Math.max(0, elapsedMs / 1000);
  const blinkCount = blinkTimestampsMs.length;
  const bpm =
    elapsedSec >= 1 ? Math.round((blinkCount / elapsedSec) * 60) : 0;

  let avgIntervalSec: number | null = null;
  if (blinkTimestampsMs.length >= 2) {
    let sumDiff = 0;
    let validPairs = 0;
    for (let i = 1; i < blinkTimestampsMs.length; i++) {
      const prev = blinkTimestampsMs[i - 1];
      const curr = blinkTimestampsMs[i];
      if (prev !== undefined && curr !== undefined && curr > prev) {
        sumDiff += curr - prev;
        validPairs += 1;
      }
    }
    if (validPairs > 0) {
      avgIntervalSec = Number((sumDiff / validPairs / 1000).toFixed(1));
    }
  }

  return {
    blinkCount,
    elapsedSec: Math.round(elapsedSec),
    bpm,
    avgIntervalSec,
    strain: classifyBlinkStrain(bpm, elapsedSec),
  };
}
