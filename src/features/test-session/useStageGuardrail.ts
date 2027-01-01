"use client";

import { useEffect, useRef, useState } from "react";
import type { VisionTelemetryState } from "@/features/calibration/types";
import type { PauseReason } from "./types";

interface UseStageGuardrailOptions {
  enabled: boolean;
  telemetry: VisionTelemetryState | null | undefined;
  targetDistanceCm: number;
  minAllowedCm: number;
  maxAllowedCm: number;
  checkSquint?: boolean;
  tooCloseCue?: (deltaCm: number, targetDistanceCm: number) => string;
  tooFarCue?: (deltaCm: number, targetDistanceCm: number) => string;
}

export interface StageGuardrailResult {
  pauseReason: PauseReason;
  liveDistanceCm: number | null;
  remoteCue: string | undefined;
}

/**
 * Pure deterministic helper computing concise distance/squint guardrail cues
 * shared by GuardrailOverlay and `/remote` live sync banners.
 */
export function formatGuardrailCue(params: {
  pauseReason: PauseReason;
  liveDistanceCm: number | null;
  targetDistanceCm: number;
  tooCloseCue?: (deltaCm: number, targetDistanceCm: number) => string;
  tooFarCue?: (deltaCm: number, targetDistanceCm: number) => string;
}): string | undefined {
  const { pauseReason, liveDistanceCm, targetDistanceCm, tooCloseCue, tooFarCue } =
    params;
  if (pauseReason === "too-close" && liveDistanceCm !== null) {
    const deltaCm = Math.max(1, Math.round(targetDistanceCm - liveDistanceCm));
    return tooCloseCue
      ? tooCloseCue(deltaCm, targetDistanceCm)
      : `Step back ${deltaCm} cm`;
  }
  if (pauseReason === "too-far" && liveDistanceCm !== null) {
    const deltaCm = Math.max(1, Math.round(liveDistanceCm - targetDistanceCm));
    return tooFarCue
      ? tooFarCue(deltaCm, targetDistanceCm)
      : `Move closer ${deltaCm} cm`;
  }
  if (pauseReason === "squinting") {
    return "Relax your eyes — avoid squinting";
  }
  if (pauseReason === "no-face") {
    return "Center your face in the webcam";
  }
  return undefined;
}

/**
 * Shared live webcam distance & anti-squint guardrail controller for secondary
 * screening stages (Duochrome, Contrast, Astigmatism, Near Vision, Color Vision, Amsler Grid).
 * Uses gentle 900 ms no-face grace and 450 ms auto-resume hysteresis so cues never flicker.
 */
export function useStageGuardrail({
  enabled,
  telemetry,
  targetDistanceCm,
  minAllowedCm,
  maxAllowedCm,
  checkSquint = true,
  tooCloseCue,
  tooFarCue,
}: UseStageGuardrailOptions): StageGuardrailResult {
  const [pauseReason, setPauseReason] = useState<PauseReason>(null);
  const noFaceSinceRef = useRef<number | null>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const prevReasonRef = useRef<PauseReason>(null);

  useEffect(() => {
    const active = Boolean(enabled && telemetry && telemetry.status === "ready");
    if (!active || !telemetry) {
      if (resumeTimerRef.current) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      noFaceSinceRef.current = null;
      prevReasonRef.current = null;
      if (pauseReason !== null) {
        queueMicrotask(() => setPauseReason(null));
      }
      return;
    }

    const now = performance.now();
    let rawReason: PauseReason = null;

    if (!telemetry.faceDetected) {
      if (noFaceSinceRef.current === null) noFaceSinceRef.current = now;
      if (now - noFaceSinceRef.current >= 900) {
        rawReason = "no-face";
      }
    } else {
      noFaceSinceRef.current = null;
      if (telemetry.distanceCm !== null) {
        if (telemetry.distanceCm < minAllowedCm) {
          rawReason = "too-close";
        } else if (telemetry.distanceCm > maxAllowedCm) {
          rawReason = "too-far";
        }
      }
      if (rawReason === null && checkSquint && telemetry.isSquinting) {
        rawReason = "squinting";
      }
    }

    if (rawReason !== null) {
      if (resumeTimerRef.current) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      if (prevReasonRef.current !== rawReason) {
        prevReasonRef.current = rawReason;
        const captured = rawReason;
        queueMicrotask(() => setPauseReason(captured));
      }
    } else if (prevReasonRef.current !== null && !resumeTimerRef.current) {
      resumeTimerRef.current = window.setTimeout(() => {
        prevReasonRef.current = null;
        setPauseReason(null);
        resumeTimerRef.current = null;
      }, 450);
    }
  }, [enabled, telemetry, minAllowedCm, maxAllowedCm, checkSquint, pauseReason]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const liveDistanceCm = telemetry?.distanceCm ?? null;
  const remoteCue = formatGuardrailCue({
    pauseReason,
    liveDistanceCm,
    targetDistanceCm,
    tooCloseCue,
    tooFarCue,
  });

  return {
    pauseReason: enabled && telemetry?.status === "ready" ? pauseReason : null,
    liveDistanceCm,
    remoteCue,
  };
}
