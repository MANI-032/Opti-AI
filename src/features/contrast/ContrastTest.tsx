"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Mic,
  MicOff,
  Smartphone,
  SunMedium,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { TumblingE } from "@/components/TumblingE";
import {
  effectiveCssPixelsPerMm,
  heightMmToCssPx,
  logMarToHeightMm,
} from "@/lib/optics";
import {
  KEY_TO_ORIENTATION,
  randomOrientation,
  type Orientation,
} from "@/lib/psychophysics/quest";
import {
  DISTANCE_TOLERANCE_RATIO,
  type CalibrationData,
  type VisionTelemetryState,
} from "@/features/calibration/types";
import { useVoiceGuide } from "@/lib/audio/useVoiceGuide";
import { GuardrailOverlay } from "@/features/test-session/GuardrailOverlay";
import { useStageGuardrail } from "@/features/test-session/useStageGuardrail";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { useRemoteController } from "@/features/remote/useRemoteController";
import type { RemoteStageState } from "@/features/remote/types";
import { OrientationPad } from "@/features/test-session/OrientationPad";
import {
  playVoiceConfirmationBeep,
  useVoiceControl,
} from "@/features/test-session/useVoiceControl";
import {
  ContrastStaircaseEngine,
  computeSuprathresholdLogMar,
  weberContrastToCssColor,
  type ContrastResult,
} from "./contrastEngine";

interface ContrastTestProps {
  calibration: CalibrationData;
  telemetry?: VisionTelemetryState | null;
  worseEyeLogMar: number | null;
  onComplete: (result: ContrastResult) => void;
  onSkipStage: () => void;
}

export function ContrastTest({
  calibration,
  telemetry = null,
  worseEyeLogMar,
  onComplete,
  onSkipStage,
}: ContrastTestProps) {
  const { lang, t } = useLanguage();
  const voiceGuide = useVoiceGuide(lang);
  const [started, setStarted] = useState(false);

  const minAllowedCm = calibration.targetDistanceCm * (1 - DISTANCE_TOLERANCE_RATIO);
  const maxAllowedCm = calibration.targetDistanceCm * (1 + DISTANCE_TOLERANCE_RATIO);
  const guardrail = useStageGuardrail({
    enabled: started && calibration.telemetryMode === "webcam",
    telemetry,
    targetDistanceCm: calibration.targetDistanceCm,
    minAllowedCm,
    maxAllowedCm,
  });

  useEffect(() => {
    if (!voiceGuide.enabled || !guardrail.pauseReason) return;
    if (guardrail.pauseReason === "too-close") voiceGuide.speakCue("distance-close", { isNudge: true });
    else if (guardrail.pauseReason === "too-far") voiceGuide.speakCue("distance-far", { isNudge: true });
    else if (guardrail.pauseReason === "squinting") voiceGuide.speakCue("squint", { isNudge: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guardrail.pauseReason, voiceGuide.enabled]);
  const [orientation, setOrientation] = useState<Orientation>("right");
  const [contrastPercent, setContrastPercent] = useState(40);
  const [trialCount, setTrialCount] = useState(0);
  const [blankMask, setBlankMask] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [highlightedAction, setHighlightedAction] = useState<
    Orientation | "skip" | null
  >(null);

  const engineRef = useRef<ContrastStaircaseEngine>(new ContrastStaircaseEngine());
  const startedAtRef = useRef(0);
  const blankTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const stimulusLogMar = computeSuprathresholdLogMar(worseEyeLogMar);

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

  const dpr =
    typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  const cssPpm = effectiveCssPixelsPerMm(
    calibration.screen.physicalPixelsPerMm,
    dpr
  );
  const sizeCssPx = Math.min(
    240,
    Math.max(
      48,
      heightMmToCssPx(
        logMarToHeightMm(stimulusLogMar, calibration.targetDistanceCm * 10),
        cssPpm
      )
    )
  );

  const submitTrial = useCallback(
    (responseOrientation: Orientation | null, skipped = false) => {
      if (!started || blankMask || guardrail.pauseReason !== null) return;
      const engine = engineRef.current;
      const rt = Math.max(50, performance.now() - startedAtRef.current);
      const correct = !skipped && responseOrientation === orientation;

      engine.recordTrial(correct, rt, orientation, responseOrientation, skipped);
      const count = engine.getTrials().length;
      setTrialCount(count);

      if (engine.shouldStop()) {
        onComplete(engine.getResult(stimulusLogMar));
        return;
      }

      setBlankMask(true);
      const next = engine.getCurrentLevel();
      const nextOrient = randomOrientation();
      blankTimerRef.current = window.setTimeout(() => {
        setContrastPercent(next.contrastPercent);
        setOrientation(nextOrient);
        setBlankMask(false);
        startedAtRef.current = performance.now();
      }, 120);
    },
    [started, blankMask, orientation, onComplete, stimulusLogMar, guardrail.pauseReason]
  );

  const voice = useVoiceControl({
    canListen: started,
    stage: "contrast",
    lang,
    trialKey: trialCount,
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
    engineRef.current = new ContrastStaircaseEngine();
    setContrastPercent(engineRef.current.getCurrentLevel().contrastPercent);
    setOrientation(randomOrientation());
    setTrialCount(0);
    startedAtRef.current = performance.now();
    setStarted(true);
  }, []);

  const remoteStageState: RemoteStageState = useMemo(
    () =>
      started
        ? {
            stage: "contrast",
            title: t.contrast.badge,
            instruction: t.test.remoteAcuityInst,
            progress: `Step ${trialCount + 1} / ~10`,
            lang,
            guardrailPaused: Boolean(guardrail.pauseReason),
            guardrailCue: guardrail.remoteCue,
          }
        : {
            stage: "intermission",
            title: t.contrast.badge,
            instruction: t.contrast.desc,
            ctaLabel: t.contrast.remoteStartCta,
            lang,
          },
    [started, trialCount, lang, t, guardrail.pauseReason, guardrail.remoteCue]
  );

  const { phoneConnected: remotePhoneConnected } = useRemoteController({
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

  useEffect(() => {
    return () => {
      if (blankTimerRef.current) window.clearTimeout(blankTimerRef.current);
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    };
  }, []);

  const progressPct = Math.min(100, Math.round((trialCount / 12) * 100));

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white text-slate-900">
      <div className="relative flex items-center justify-between border-b border-slate-100 px-4 py-2.5 sm:px-6">
        <div
          className="absolute bottom-0 left-0 h-0.5 bg-teal-600 transition-all duration-300"
          style={{ width: started ? `${progressPct}%` : "0%" }}
        />
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white">
            <SunMedium className="h-3.5 w-3.5 text-teal-300" />
            Contrast Sensitivity
          </span>
          {started && (
            <span className="text-xs font-medium text-slate-500">
              Both eyes open · Step {trialCount + 1} of ~10
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {remotePhoneConnected && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              <Smartphone className="h-3 w-3" />
              Remote live
            </span>
          )}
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
              <SunMedium className="h-8 w-8" />
            </div>
            <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-teal-700">
              {t.contrast.eyebrow}
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
              {t.contrast.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {t.contrast.desc}
            </p>
            <div className="mt-7 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={handleStart}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
              >
                <span>{t.contrast.startBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onSkipStage}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                {t.contrast.skipNext}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex w-full max-w-2xl flex-1 flex-col items-center justify-between py-2">
            {guardrail.pauseReason ? (
              <div className="my-auto py-4">
                <GuardrailOverlay
                  reason={guardrail.pauseReason}
                  liveDistanceCm={guardrail.liveDistanceCm}
                  targetDistanceCm={calibration.targetDistanceCm}
                  minAllowedCm={minAllowedCm}
                  maxAllowedCm={maxAllowedCm}
                />
              </div>
            ) : (
            <>
            <div className="flex min-h-8 items-center justify-center">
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

            <div className="flex flex-1 items-center justify-center bg-white">
              <TumblingE
                sizeCssPx={sizeCssPx}
                orientation={orientation}
                color={weberContrastToCssColor(contrastPercent)}
                dimmed={blankMask}
              />
            </div>

            <div className="space-y-2">
              <OrientationPad
                disabled={blankMask}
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
            </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
