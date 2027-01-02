"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, BookOpen, Mic, MicOff, Volume2, VolumeX, X } from "lucide-react";
import { TumblingE } from "@/components/TumblingE";
import type { NearVisionResult } from "@/lib/clinical/diopterEstimator";
import {
  effectiveCssPixelsPerMm,
  getMinRenderableLogMar,
  heightMmToCssPx,
  logMarToHeightMm,
  logMarToSnellen,
} from "@/lib/optics";
import {
  KEY_TO_ORIENTATION,
  randomOrientation,
  type Orientation,
} from "@/lib/psychophysics/quest";
import type {
  CalibrationData,
  VisionTelemetryState,
} from "@/features/calibration/types";
import { GuardrailOverlay } from "@/features/test-session/GuardrailOverlay";
import { useStageGuardrail } from "@/features/test-session/useStageGuardrail";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { useVoiceGuide } from "@/lib/audio/useVoiceGuide";
import { useRemoteController } from "@/features/remote/useRemoteController";
import type { RemoteStageState } from "@/features/remote/types";
import { OrientationPad } from "@/features/test-session/OrientationPad";
import {
  playVoiceConfirmationBeep,
  useVoiceControl,
} from "@/features/test-session/useVoiceControl";

interface NearVisionTestProps {
  calibration: CalibrationData;
  telemetry?: VisionTelemetryState | null;
  onComplete: (result: NearVisionResult) => void;
  onSkipStage: () => void;
}

const NEAR_DISTANCE_CM = 40;
const NEAR_MIN_ALLOWED_CM = 32;
const NEAR_MAX_ALLOWED_CM = 50;
const NEAR_TRIALS = 6;
const MAX_NEAR_LOGMAR = 0.9;

export function NearVisionTest({
  calibration,
  telemetry = null,
  onComplete,
  onSkipStage,
}: NearVisionTestProps) {
  const { lang, t } = useLanguage();
  const voiceGuide = useVoiceGuide(lang);
  const [started, setStarted] = useState(false);

  const guardrail = useStageGuardrail({
    enabled: started && calibration.telemetryMode === "webcam",
    telemetry,
    targetDistanceCm: NEAR_DISTANCE_CM,
    minAllowedCm: NEAR_MIN_ALLOWED_CM,
    maxAllowedCm: NEAR_MAX_ALLOWED_CM,
  });

  useEffect(() => {
    if (!voiceGuide.enabled || !guardrail.pauseReason) return;
    if (guardrail.pauseReason === "too-close") voiceGuide.speakCue("distance-close", { isNudge: true });
    else if (guardrail.pauseReason === "too-far") voiceGuide.speakCue("distance-far", { isNudge: true });
    else if (guardrail.pauseReason === "squinting") voiceGuide.speakCue("squint", { isNudge: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guardrail.pauseReason, voiceGuide.enabled]);

  useEffect(() => {
    if (voiceGuide.enabled && !started) {
      voiceGuide.speakCue("near");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceGuide.enabled, started]);
  const [trialIndex, setTrialIndex] = useState(0);
  const [currentLogMar, setCurrentLogMar] = useState(0.35);
  const [orientation, setOrientation] = useState<Orientation>("right");
  const [dimmed, setDimmed] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [highlightedAction, setHighlightedAction] = useState<
    Orientation | "skip" | null
  >(null);

  const historyRef = useRef<Array<{ logMar: number; correct: boolean }>>([]);
  const transitionRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const flashActionButton = useCallback((action: Orientation | "skip") => {
    setHighlightedAction(action);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedAction(null);
      highlightTimerRef.current = null;
    }, 220);
  }, []);

  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  const minNearLogMar = Math.max(
    0.0,
    getMinRenderableLogMar(
      NEAR_DISTANCE_CM * 10,
      calibration.screen.physicalPixelsPerMm,
      1.5,
      dpr
    )
  );
  const cssPpm = effectiveCssPixelsPerMm(
    calibration.screen.physicalPixelsPerMm,
    dpr
  );

  const clampedLogMar = Math.max(minNearLogMar, Math.min(MAX_NEAR_LOGMAR, currentLogMar));
  const sizeCssPx = Math.max(
    6,
    heightMmToCssPx(logMarToHeightMm(clampedLogMar, NEAR_DISTANCE_CM * 10), cssPpm)
  );

  const finalize = useCallback(() => {
    const trials = historyRef.current;
    // Estimate near threshold conservatively from lowest passed level vs missed floor
    const passed = trials.filter((t) => t.correct).map((t) => t.logMar);
    const missed = trials.filter((t) => !t.correct).map((t) => t.logMar);

    let estLogMar = minNearLogMar;
    if (passed.length === 0) {
      estLogMar = MAX_NEAR_LOGMAR;
    } else if (missed.length === 0) {
      estLogMar = Math.min(...passed);
    } else {
      const bestPassed = Math.min(...passed);
      const worstMissed = Math.max(...missed);
      estLogMar = Math.max(
        minNearLogMar,
        Math.min(MAX_NEAR_LOGMAR, (bestPassed + worstMissed) / 2)
      );
    }

    const snellen = logMarToSnellen(estLogMar);
    onComplete({
      nearLogMar: Number(estLogMar.toFixed(2)),
      snellenMetric: snellen.metric,
      snellenImperial: snellen.imperial,
      trialsCompleted: trials.length,
      distanceCm: NEAR_DISTANCE_CM,
      completedAt: new Date().toISOString(),
    });
  }, [minNearLogMar, onComplete]);

  const submitTrial = useCallback(
    (resp: Orientation | null, skipped = false) => {
      if (!started || dimmed || guardrail.pauseReason !== null) return;
      const correct = !skipped && resp === orientation;
      historyRef.current.push({ logMar: clampedLogMar, correct });

      const nextCount = historyRef.current.length;
      if (nextCount >= NEAR_TRIALS) {
        finalize();
        return;
      }

      const step = nextCount <= 2 ? 0.16 : 0.1;
      const nextLogMar = Math.max(
        minNearLogMar,
        Math.min(MAX_NEAR_LOGMAR, correct ? clampedLogMar - step : clampedLogMar + step)
      );

      setDimmed(true);
      const nextOrient = randomOrientation();
      transitionRef.current = window.setTimeout(() => {
        setTrialIndex(nextCount);
        setCurrentLogMar(nextLogMar);
        setOrientation(nextOrient);
        setDimmed(false);
      }, 120);
    },
    [started, dimmed, orientation, clampedLogMar, finalize, minNearLogMar, guardrail.pauseReason]
  );

  useEffect(() => {
    if (!started) return;
    const onKey = (e: KeyboardEvent) => {
      const dir = KEY_TO_ORIENTATION[e.key];
      if (dir) {
        e.preventDefault();
        submitTrial(dir, false);
      } else if (e.key === " " || e.key.toLowerCase() === "s") {
        e.preventDefault();
        submitTrial(null, true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started, submitTrial]);

  const voice = useVoiceControl({
    canListen: started,
    stage: "near",
    lang,
    trialKey: trialIndex,
    isGuideSpeakingRef: voiceGuide.isSpeakingRef,
    guideEndedAtRef: voiceGuide.lastSpeechEndedAtRef,
    onCommand: (cmd) => {
      if (cmd.kind === "skip") {
        flashActionButton("skip");
        playVoiceConfirmationBeep("skip", voiceMuted);
        submitTrial(null, true);
      } else {
        flashActionButton(cmd.orientation);
        playVoiceConfirmationBeep("orientation", voiceMuted);
        submitTrial(cmd.orientation, false);
      }
    },
  });

  const handleStart = useCallback(() => {
    historyRef.current = [];
    setTrialIndex(0);
    setCurrentLogMar(Math.max(minNearLogMar, 0.35));
    setOrientation(randomOrientation());
    setDimmed(false);
    setStarted(true);
  }, [minNearLogMar]);

  const remoteStageState: RemoteStageState = useMemo(
    () =>
      started
        ? {
            stage: "near",
            title: t.near.badge,
            instruction: t.test.remoteAcuityInst,
            progress: `${t.near.shapePrefix} ${trialIndex + 1} / ${NEAR_TRIALS}`,
            lang,
            guardrailPaused: Boolean(guardrail.pauseReason),
            guardrailCue: guardrail.remoteCue,
          }
        : {
            stage: "intermission",
            title: t.near.badge,
            instruction: t.near.desc,
            ctaLabel: t.near.remoteStartCta,
            lang,
          },
    [started, trialIndex, lang, t, guardrail.pauseReason, guardrail.remoteCue]
  );

  useRemoteController({
    sessionId: calibration.remoteSessionId,
    stageState: remoteStageState,
    onCommand: (cmd) => {
      if (cmd.type === "action" && cmd.value === "continue" && !started) {
        handleStart();
        return;
      }
      if (cmd.type === "direction" && started) {
        if (cmd.value === "skip") submitTrial(null, true);
        else submitTrial(cmd.value, false);
      }
    },
  });

  useEffect(() => {
    return () => {
      if (transitionRef.current) window.clearTimeout(transitionRef.current);
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white text-slate-900">
      <div className="relative flex items-center justify-between border-b border-slate-100 px-4 py-2.5 sm:px-6">
        <div
          className="absolute bottom-0 left-0 h-0.5 bg-teal-600 transition-all duration-200"
          style={{ width: started ? `${Math.round((trialIndex / NEAR_TRIALS) * 100)}%` : "0%" }}
        />
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white">
          <BookOpen className="h-3.5 w-3.5 text-teal-300" />
          Near Reading Check (40 cm)
        </span>
        <div className="flex items-center gap-2">
          {started && (
            <>
              <button
                type="button"
                disabled={!voice.supported}
                onClick={() => {
                  if (
                    voice.status === "permission-denied" ||
                    voice.status === "unsupported-engine" ||
                    voice.status === "error"
                  ) {
                    voice.retryStart();
                  } else {
                    voice.toggle();
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                  voice.status === "listening"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : voice.status === "starting"
                      ? "border-teal-300 bg-teal-50 text-teal-800"
                      : voice.status === "permission-denied" ||
                          voice.status === "unsupported-engine" ||
                          voice.status === "error"
                        ? "border-amber-300 bg-amber-50 text-amber-900"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {voice.status === "listening" ? (
                  <Mic className="h-3 w-3 animate-pulse text-emerald-600" />
                ) : (
                  <MicOff className="h-3 w-3" />
                )}
                <span className="hidden sm:inline">
                  {!voice.supported
                    ? "No Voice"
                    : voice.status === "listening"
                      ? "Voice On"
                      : voice.status === "starting"
                        ? "Starting Mic…"
                        : voice.status === "permission-denied" ||
                            voice.status === "unsupported-engine" ||
                            voice.status === "error"
                          ? "Try Again"
                          : "Enable Mic"}
                </span>
              </button>
              {voice.active && voice.supported && (
                <button
                  type="button"
                  onClick={() => setVoiceMuted((m) => !m)}
                  aria-label={voiceMuted ? "Unmute voice beep" : "Mute voice beep"}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                >
                  {voiceMuted ? (
                    <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 text-teal-700" />
                  )}
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={onSkipStage}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" />
            Skip
          </button>
        </div>
      </div>

      <main className="flex flex-1 flex-col items-center justify-center bg-white px-4 py-6">
        {!started ? (
          <div className="mx-auto max-w-md text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 ring-1 ring-teal-200">
              <BookOpen className="h-8 w-8" />
            </div>
            <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-teal-700">
              {t.near.eyebrow}
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
              {t.near.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {t.near.desc}
            </p>
            <div className="mt-7 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={handleStart}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
              >
                <span>{t.near.startBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onSkipStage}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                {t.near.skipNext}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex w-full max-w-2xl flex-1 flex-col items-center justify-between py-2">
            <div className="flex flex-col items-center gap-2">
              <p className="text-xs font-medium text-slate-500">
                Shape {trialIndex + 1} of {NEAR_TRIALS} · Stay ~40 cm away
              </p>
              {voice.errorMessage && (
                <div
                  role="alert"
                  className="inline-flex max-w-lg flex-wrap items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-center text-xs font-medium text-amber-900"
                >
                  <span>{voice.errorMessage}</span>
                  {(voice.status === "permission-denied" ||
                    voice.status === "unsupported-engine" ||
                    voice.status === "error") && (
                    <button
                      type="button"
                      onClick={voice.retryStart}
                      className="rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Try Again
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Always mounted with strict positive pixel size + smooth fade */}
            {guardrail.pauseReason ? (
              <div className="my-auto py-4">
                <GuardrailOverlay
                  reason={guardrail.pauseReason}
                  liveDistanceCm={guardrail.liveDistanceCm}
                  targetDistanceCm={NEAR_DISTANCE_CM}
                  minAllowedCm={NEAR_MIN_ALLOWED_CM}
                  maxAllowedCm={NEAR_MAX_ALLOWED_CM}
                />
              </div>
            ) : (
            <div className="flex min-h-[220px] flex-1 items-center justify-center bg-white">
              <TumblingE
                sizeCssPx={sizeCssPx}
                orientation={orientation}
                dimmed={dimmed}
              />
            </div>
            )}

            <div className="space-y-2">
              <OrientationPad
                disabled={dimmed}
                onRespond={(dir) => submitTrial(dir, false)}
                onSkip={() => submitTrial(null, true)}
                highlightedAction={highlightedAction}
                heardBadge={voice.heardFeedback}
              />
              {voice.listening && (
                <p className="text-center text-[11px] font-medium text-emerald-700">
                  {voice.liveTranscript
                    ? `Listening… Heard: "${voice.liveTranscript}"${voice.heardFeedback ? ` → ${voice.heardFeedback.targetLabel}` : " — say W, M, E, or 3"}`
                    : 'Listening… say "W", "M", "E", "3", or "Skip"'}
                </p>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
