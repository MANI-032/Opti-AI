"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  Glasses,
  Mic,
  MicOff,
  Ruler,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { CrowdedOptotype } from "@/components/CrowdedOptotype";
import type { OptotypeKind } from "@/lib/optics/crowding";
import {
  effectiveCssPixelsPerMm,
  getMinRenderableLogMar,
  heightMmToCssPx,
  logMarToHeightMm,
} from "@/lib/optics";
import {
  DEFAULT_QUEST_CONFIG,
  KEY_TO_ORIENTATION,
  QuestEngine,
  randomOrientation,
  type Orientation,
} from "@/lib/psychophysics/quest";
import {
  DISTANCE_TOLERANCE_RATIO,
  type CalibrationData,
  type VisionTelemetryState,
} from "@/features/calibration/types";
import { useVisionTelemetry } from "@/features/calibration/useVisionTelemetry";
import { generateRemoteSessionId } from "@/features/remote/sessionBus";
import { RemotePairingModal } from "@/features/remote/RemotePairingModal";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { useVoiceGuide } from "@/lib/audio/useVoiceGuide";
import { useRemoteController } from "@/features/remote/useRemoteController";
import type { RemoteStageState } from "@/features/remote/types";
import { GuardrailOverlay } from "./GuardrailOverlay";
import { OrientationPad } from "./OrientationPad";
import {
  playVoiceConfirmationBeep,
  useVoiceControl,
} from "./useVoiceControl";
import type {
  CompletedSessionData,
  EyeTestResult,
  PauseReason,
  TelemetryComplianceStats,
  TestedEye,
} from "./types";

interface TestSessionProps {
  calibration: CalibrationData;
  /** Optional persistent telemetry lifted by parent so camera never restarts across stages. */
  sharedTelemetry?: VisionTelemetryState | null;
  onRemoteSessionChange?: (sessionId: string) => void;
  onComplete: (data: CompletedSessionData) => void;
  onAbort: () => void;
}

type SessionStage = "prep-left" | "test-left" | "prep-right" | "test-right";

interface ComplianceAccumulator {
  totalSamples: number;
  inRangeSamples: number;
  distances: number[];
  lightScores: number[];
  distancePauseCount: number;
  squintPauseCount: number;
  wrongEyeCoverSamples: number;
}

function emptyAccumulator(): ComplianceAccumulator {
  return {
    totalSamples: 0,
    inRangeSamples: 0,
    distances: [],
    lightScores: [],
    distancePauseCount: 0,
    squintPauseCount: 0,
    wrongEyeCoverSamples: 0,
  };
}

function finalizeCompliance(acc: ComplianceAccumulator): TelemetryComplianceStats {
  const n = acc.distances.length;
  let meanDistanceCm: number | null = null;
  let distanceSdCm: number | null = null;
  if (n > 0) {
    meanDistanceCm = acc.distances.reduce((a, b) => a + b, 0) / n;
    const variance =
      acc.distances.reduce((sum, d) => sum + (d - meanDistanceCm!) ** 2, 0) / n;
    distanceSdCm = Math.sqrt(variance);
  }
  const avgLight =
    acc.lightScores.length > 0
      ? acc.lightScores.reduce((a, b) => a + b, 0) / acc.lightScores.length
      : null;

  return {
    totalSamples: acc.totalSamples,
    inRangeSamples: acc.inRangeSamples,
    inRangeRatio: acc.totalSamples > 0 ? acc.inRangeSamples / acc.totalSamples : 1,
    meanDistanceCm,
    distanceSdCm,
    distancePauseCount: acc.distancePauseCount,
    squintPauseCount: acc.squintPauseCount,
    averageLightScore: avgLight,
    wrongEyeCoverSamples: acc.wrongEyeCoverSamples,
  };
}

export function TestSession({
  calibration,
  sharedTelemetry = null,
  onRemoteSessionChange,
  onComplete,
  onAbort,
}: TestSessionProps) {
  const { lang, t } = useLanguage();
  const voiceGuide = useVoiceGuide(lang);
  const [stage, setStage] = useState<SessionStage>("prep-left");
  const [dpr, setDpr] = useState(calibration.screen.calibratedDpr || 1);
  const [currentStimulusLogMar, setCurrentStimulusLogMar] = useState<number>(0.3);
  const [currentOrientation, setCurrentOrientation] =
    useState<Orientation>("right");
  const [trialCount, setTrialCount] = useState(0);
  const [blankMask, setBlankMask] = useState(false);
  const [pauseReason, setPauseReason] = useState<PauseReason>(null);
  const [leftResult, setLeftResult] = useState<EyeTestResult | null>(null);
  const [optotypeKind, setOptotypeKind] = useState<OptotypeKind>(
    calibration.optotypeKind ?? "tumbling-e"
  );
  const [crowdedMode, setCrowdedMode] = useState<boolean>(
    Boolean(calibration.crowdedMode)
  );
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [highlightedAction, setHighlightedAction] = useState<
    Orientation | "skip" | null
  >(null);
  const [remoteSessionId, setRemoteSessionId] = useState<string | null>(
    calibration.remoteSessionId
  );
  const [showRemoteModal, setShowRemoteModal] = useState(false);

  const startedAtRef = useRef<string>(new Date().toISOString());
  const questRef = useRef<QuestEngine>(new QuestEngine({ enableJitter: true }));
  const trialStartedAtRef = useRef<number>(0);
  const blankTimerRef = useRef<number | null>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const noFaceSinceRef = useRef<number | null>(null);
  const prevPauseRef = useRef<PauseReason>(null);
  const complianceRef = useRef<ComplianceAccumulator>(emptyAccumulator());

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

  const activeEye: TestedEye =
    stage === "prep-left" || stage === "test-left" ? "left" : "right";
  const isTesting = stage === "test-left" || stage === "test-right";
  const isWebcamMode = calibration.telemetryMode === "webcam";
  const expectedCoverEye = activeEye === "left" ? "right" : "left";

  const minAllowedCm = calibration.targetDistanceCm * (1 - DISTANCE_TOLERANCE_RATIO);
  const maxAllowedCm = calibration.targetDistanceCm * (1 + DISTANCE_TOLERANCE_RATIO);

  // Strict Nyquist pixel-floor bound: QUEST never selects an optotype smaller than the screen can draw sharply
  const minRenderableLogMar = useMemo(
    () =>
      Math.max(
        -0.2,
        getMinRenderableLogMar(
          calibration.targetDistanceCm * 10,
          calibration.screen.physicalPixelsPerMm,
          1.5,
          dpr
        )
      ),
    [calibration.targetDistanceCm, calibration.screen.physicalPixelsPerMm, dpr]
  );

  useEffect(() => {
    const syncDpr = () => setDpr(window.devicePixelRatio || 1);
    syncDpr();
    window.addEventListener("resize", syncDpr);
    return () => window.removeEventListener("resize", syncDpr);
  }, []);

  const { videoRef, telemetry: localTelemetry } = useVisionTelemetry({
    enabled: isWebcamMode && !sharedTelemetry,
    calibratedFocal: calibration.focal.referenceLocked ? calibration.focal : null,
    monitoredEye: isTesting ? activeEye : "both",
  });
  const telemetry = sharedTelemetry ?? localTelemetry;

  const guardrailActive = isTesting && isWebcamMode && telemetry.status === "ready";
  const activePauseReason: PauseReason = guardrailActive ? pauseReason : null;

  // Sample telemetry compliance and drive live guardrail pauses during active trials
  useEffect(() => {
    if (!guardrailActive) {
      if (resumeTimerRef.current) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      noFaceSinceRef.current = null;
      prevPauseRef.current = null;
      return;
    }

    const now = performance.now();
    const acc = complianceRef.current;
    acc.totalSamples++;
    acc.lightScores.push(telemetry.ambientLightScore);

    let rawReason: PauseReason = null;
    if (!telemetry.faceDetected) {
      if (noFaceSinceRef.current === null) noFaceSinceRef.current = now;
      if (now - noFaceSinceRef.current >= 900) {
        rawReason = "no-face";
      }
    } else {
      noFaceSinceRef.current = null;
      if (telemetry.distanceCm !== null) {
        acc.distances.push(telemetry.distanceCm);
        if (
          telemetry.distanceCm >= minAllowedCm &&
          telemetry.distanceCm <= maxAllowedCm
        ) {
          acc.inRangeSamples++;
        } else if (telemetry.distanceCm < minAllowedCm) {
          rawReason = "too-close";
        } else {
          rawReason = "too-far";
        }
      }

      if (rawReason === null && telemetry.isSquinting) {
        rawReason = "squinting";
      }

      if (
        telemetry.coveredEye !== "none" &&
        telemetry.coveredEye !== expectedCoverEye
      ) {
        acc.wrongEyeCoverSamples++;
      }
    }

    if (rawReason !== null) {
      if (resumeTimerRef.current) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      if (prevPauseRef.current !== rawReason) {
        if (rawReason === "too-close" || rawReason === "too-far") {
          acc.distancePauseCount++;
        } else if (rawReason === "squinting") {
          acc.squintPauseCount++;
        }
        prevPauseRef.current = rawReason;
      }
      setPauseReason(rawReason);
    } else if (prevPauseRef.current !== null && !resumeTimerRef.current) {
      resumeTimerRef.current = window.setTimeout(() => {
        prevPauseRef.current = null;
        setPauseReason(null);
        trialStartedAtRef.current = performance.now();
        resumeTimerRef.current = null;
      }, 450);
    }
  }, [
    guardrailActive,
    telemetry,
    minAllowedCm,
    maxAllowedCm,
    expectedCoverEye,
  ]);

  useEffect(() => {
    return () => {
      if (blankTimerRef.current) window.clearTimeout(blankTimerRef.current);
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    };
  }, []);

  const startEyeRun = useCallback(
    (eye: TestedEye) => {
      const engine = new QuestEngine({
        enableJitter: true,
        maxLogMar: 1.5,
        minStimulusLogMar: minRenderableLogMar,
      });
      questRef.current = engine;
      complianceRef.current = emptyAccumulator();
      prevPauseRef.current = null;
      noFaceSinceRef.current = null;

      const firstStimulus = engine.nextStimulus();
      setCurrentStimulusLogMar(Math.max(minRenderableLogMar, firstStimulus));
      setCurrentOrientation(randomOrientation());
      setTrialCount(0);
      setPauseReason(null);
      setBlankMask(false);
      trialStartedAtRef.current = performance.now();
      setStage(eye === "left" ? "test-left" : "test-right");
    },
    [minRenderableLogMar]
  );

  const submitTrial = useCallback(
    (responseOrientation: Orientation | null, skipped = false) => {
      if (!isTesting || blankMask || activePauseReason !== null) return;

      const engine = questRef.current;
      const reactionTimeMs = Math.max(
        50,
        performance.now() - trialStartedAtRef.current
      );
      const correct =
        !skipped && responseOrientation === currentOrientation;

      engine.update(currentStimulusLogMar, correct, reactionTimeMs, {
        orientation: currentOrientation,
        responseOrientation,
        skipped,
        distanceCm:
          isWebcamMode && telemetry.distanceCm !== null
            ? Math.round(telemetry.distanceCm * 10) / 10
            : calibration.targetDistanceCm,
      });

      const estimate = engine.getEstimate();
      setTrialCount(estimate.trialsCompleted);

      if (estimate.shouldStop) {
        const result: EyeTestResult = {
          eye: activeEye,
          label: activeEye === "left" ? "Left Eye (OS)" : "Right Eye (OD)",
          estimate,
          trials: engine.getTrials(),
          compliance: finalizeCompliance(complianceRef.current),
          minRenderableLogMar,
          hitResolutionCeiling: engine.isAtResolutionCeiling(),
          completedAt: new Date().toISOString(),
        };

        if (activeEye === "left") {
          setLeftResult(result);
          setStage("prep-right");
        } else if (leftResult) {
          onComplete({
            leftEye: leftResult,
            rightEye: result,
            startedAt: startedAtRef.current,
            completedAt: new Date().toISOString(),
          });
        }
        return;
      }

      // Smooth 120 ms opacity fade without unmounting the optotype (zero blank frames)
      setBlankMask(true);
      const nextStim = Math.max(minRenderableLogMar, engine.nextStimulus());
      const nextOrient = randomOrientation();
      blankTimerRef.current = window.setTimeout(() => {
        setCurrentStimulusLogMar(nextStim);
        setCurrentOrientation(nextOrient);
        setBlankMask(false);
        trialStartedAtRef.current = performance.now();
      }, 120);
    },
    [
      isTesting,
      blankMask,
      activePauseReason,
      currentOrientation,
      currentStimulusLogMar,
      isWebcamMode,
      telemetry.distanceCm,
      calibration.targetDistanceCm,
      activeEye,
      leftResult,
      onComplete,
      minRenderableLogMar,
    ]
  );

  // Spoken transition cues (prep-left / prep-right) when user toggled Spoken Guide ON
  useEffect(() => {
    if (!voiceGuide.enabled) return;
    if (stage === "prep-left") {
      voiceGuide.speakCue("prep-left");
    } else if (stage === "prep-right") {
      voiceGuide.speakCue("prep-right");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, voiceGuide.enabled]);

  // Debounced posture/distance spoken nudge (max once every 8 seconds)
  useEffect(() => {
    if (!voiceGuide.enabled || !isTesting || !activePauseReason) return;
    if (activePauseReason === "too-close") {
      voiceGuide.speakCue("distance-close", { isNudge: true });
    } else if (activePauseReason === "too-far") {
      voiceGuide.speakCue("distance-far", { isNudge: true });
    } else if (activePauseReason === "squinting") {
      voiceGuide.speakCue("squint", { isNudge: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePauseReason, isTesting, voiceGuide.enabled]);

  // Hands-free Web Speech voice control (EN + Telugu + Hindi + W / M / E / 3, Skip)
  const voice = useVoiceControl({
    canListen: isTesting,
    stage: "acuity",
    lang,
    trialKey: `${activeEye}-${trialCount}`,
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

  const maxTrials = DEFAULT_QUEST_CONFIG.maxTrials;

  const remoteGuardrailCue =
    activePauseReason === "too-close" && telemetry.distanceCm !== null
      ? `Step back ${Math.max(1, Math.round(calibration.targetDistanceCm - telemetry.distanceCm))} cm`
      : activePauseReason === "too-far" && telemetry.distanceCm !== null
        ? `Move closer ${Math.max(1, Math.round(telemetry.distanceCm - calibration.targetDistanceCm))} cm`
        : activePauseReason === "squinting"
          ? "Relax your eyes — avoid squinting"
          : activePauseReason === "no-face"
            ? "Center your face in the webcam"
            : undefined;

  const remoteStageState: RemoteStageState = useMemo(() => {
    if (stage === "prep-left") {
      return {
        stage: "intermission",
        title: t.test.leftEye,
        instruction: t.test.remotePrepLeftInst,
        ctaLabel: t.test.remoteStartLeftCta,
        lang,
      };
    }
    if (stage === "test-left") {
      return {
        stage: "acuity",
        title: t.test.leftEye,
        instruction: t.test.remoteAcuityInst,
        progress: `Trial ${Math.min(trialCount + 1, maxTrials)} / ${maxTrials}`,
        lang,
        guardrailPaused: Boolean(activePauseReason),
        guardrailCue: remoteGuardrailCue,
      };
    }
    if (stage === "prep-right") {
      return {
        stage: "intermission",
        title: t.test.remoteSwitchTitle,
        instruction: t.test.remotePrepRightInst,
        ctaLabel: t.test.remoteStartRightCta,
        lang,
      };
    }
    return {
      stage: "acuity",
      title: t.test.rightEye,
      instruction: t.test.remoteAcuityInst,
      progress: `Trial ${Math.min(trialCount + 1, maxTrials)} / ${maxTrials}`,
      lang,
      guardrailPaused: Boolean(activePauseReason),
      guardrailCue: remoteGuardrailCue,
    };
  }, [stage, trialCount, maxTrials, lang, t, activePauseReason, remoteGuardrailCue]);

  // Wireless Phone-as-Remote control (Supabase Realtime + SSE fallback)
  const { phoneConnected: remotePhoneConnected } = useRemoteController({
    sessionId: remoteSessionId,
    stageState: remoteStageState,
    onCommand: (cmd) => {
      if (cmd.type === "action" && cmd.value === "continue" && !isTesting) {
        startEyeRun(activeEye);
        return;
      }
      if (cmd.type === "direction" && isTesting) {
        if (cmd.value === "skip") {
          submitTrial(null, true);
        } else {
          submitTrial(cmd.value, false);
        }
      }
    },
  });

  // Keyboard shortcuts during active trials (Arrow keys + Space/S for Skip)
  useEffect(() => {
    if (!isTesting) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const mapped = KEY_TO_ORIENTATION[e.key];
      if (mapped) {
        e.preventDefault();
        submitTrial(mapped, false);
        return;
      }
      if (e.key === " " || e.key.toLowerCase() === "s") {
        e.preventDefault();
        submitTrial(null, true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isTesting, submitTrial]);

  // Real-time optically calibrated optotype size in CSS px (kept exact, hidden from patient)
  const activeDistanceCm = useMemo(() => {
    if (
      isWebcamMode &&
      telemetry.distanceCm !== null &&
      telemetry.distanceCm >= minAllowedCm &&
      telemetry.distanceCm <= maxAllowedCm
    ) {
      return telemetry.distanceCm;
    }
    return calibration.targetDistanceCm;
  }, [
    isWebcamMode,
    telemetry.distanceCm,
    minAllowedCm,
    maxAllowedCm,
    calibration.targetDistanceCm,
  ]);

  const effectiveCssPpm = effectiveCssPixelsPerMm(
    calibration.screen.physicalPixelsPerMm,
    dpr
  );
  const safeStimulusLogMar = Math.max(minRenderableLogMar, currentStimulusLogMar);
  const optotypeHeightMm = logMarToHeightMm(
    safeStimulusLogMar,
    activeDistanceCm * 10
  );
  const optotypeCssPx = Math.max(
    6,
    heightMmToCssPx(optotypeHeightMm, effectiveCssPpm)
  );

  const wrongCoverWarning =
    isWebcamMode &&
    telemetry.status === "ready" &&
    telemetry.coveredEye !== "none" &&
    telemetry.coveredEye !== expectedCoverEye;

  const progressPct = Math.min(100, Math.round((trialCount / maxTrials) * 100));

  const openRemote = () => {
    if (!remoteSessionId) {
      const nextId = generateRemoteSessionId();
      setRemoteSessionId(nextId);
      onRemoteSessionChange?.(nextId);
    }
    setShowRemoteModal(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white text-slate-900">
      {/* Keep live video mounted continuously so browsers decode frames uninterruptedly */}
      {isWebcamMode && !sharedTelemetry && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          aria-hidden="true"
          className={
            isTesting
              ? "pointer-events-none fixed left-0 top-0 h-px w-px opacity-0"
              : "fixed bottom-4 right-4 z-10 h-24 w-32 scale-x-[-1] rounded-xl border border-slate-200 object-cover shadow-md"
          }
        />
      )}

      {/* Minimal, calm, unbiased top focus bar (no LogMAR or sigma leaks!) */}
      <div className="relative flex items-center justify-between border-b border-slate-100 bg-white px-4 py-2.5 sm:px-6">
        <div
          className="absolute bottom-0 left-0 h-0.5 bg-teal-600 transition-all duration-300"
          style={{
            width: isTesting ? `${progressPct}%` : activeEye === "left" ? "0%" : "50%",
          }}
        />

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white">
            <Eye className="h-3 w-3 text-teal-300" />
            <span>{activeEye === "left" ? t.test.leftEye : t.test.rightEye}</span>
          </span>

          {isTesting && (
            <span className="text-xs font-medium text-slate-500">
              {Math.min(trialCount + 1, maxTrials)} / {maxTrials}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Spoken AI Voice Guide toggle (echo-safe with mic) */}
          {voiceGuide.supported && (
            <button
              type="button"
              onClick={voiceGuide.toggle}
              aria-pressed={voiceGuide.enabled}
              aria-label={voiceGuide.enabled ? "Turn off spoken guide" : "Turn on spoken guide"}
              title={voiceGuide.enabled ? "Spoken AI Guide ON" : "Spoken AI Guide OFF"}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                voiceGuide.enabled
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {voiceGuide.enabled ? (
                <Volume2 className={`h-3.5 w-3.5 text-emerald-600 ${voiceGuide.isSpeaking ? "animate-pulse" : ""}`} />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-slate-400" />
              )}
              <span className="hidden md:inline">
                {voiceGuide.enabled ? "Guide On" : "Guide"}
              </span>
            </button>
          )}

          {/* Voice Control toggle + mute button */}
          {isTesting && (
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
                title={
                  !voice.supported
                    ? "Speech recognition unavailable in this browser"
                    : voice.status === "permission-denied" ||
                        voice.status === "unsupported-engine" ||
                        voice.status === "error"
                      ? "Tap to retry voice recognition"
                      : undefined
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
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
                  <Mic className="h-3.5 w-3.5 animate-pulse text-emerald-600" />
                ) : (
                  <MicOff className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {!voice.supported
                    ? t.test.noVoice
                    : voice.status === "listening"
                      ? t.test.voiceOn
                      : voice.status === "starting"
                        ? t.test.startingMic
                        : voice.status === "permission-denied" ||
                            voice.status === "unsupported-engine" ||
                            voice.status === "error"
                          ? t.test.tryAgain
                          : t.test.enableMic}
                </span>
              </button>

              {voice.active && voice.supported && (
                <button
                  type="button"
                  onClick={() => setVoiceMuted((m) => !m)}
                  aria-label={voiceMuted ? "Unmute voice beep" : "Mute voice beep"}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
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

          {/* Phone Remote pill */}
          <button
            type="button"
            onClick={openRemote}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
              remotePhoneConnected
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Smartphone className="h-3 w-3" />
            <span className="hidden sm:inline">
              {remotePhoneConnected ? t.test.phoneLive : t.test.remote}
            </span>
          </button>

          {/* Calm distance chip */}
          {isWebcamMode ? (
            <span
              className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium md:inline-flex ${
                activePauseReason
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {telemetry.distanceCm !== null
                ? `${Math.round(telemetry.distanceCm)} cm`
                : "Tracking…"}
            </span>
          ) : (
            <span className="hidden items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-600 md:inline-flex">
              <Ruler className="h-3 w-3" />
              {calibration.targetDistanceCm} cm
            </span>
          )}

          <button
            type="button"
            onClick={onAbort}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <X className="h-3.5 w-3.5" />
            <span>{t.test.exit}</span>
          </button>
        </div>
      </div>

      {/* Main Pure #FFFFFF Stage */}
      <main className="relative flex flex-1 flex-col items-center justify-center bg-white px-4 py-6">
        {!isTesting ? (
          <div className="mx-auto max-w-md text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 ring-1 ring-teal-200">
              <Eye className="h-8 w-8" />
            </div>

            <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-teal-700">
              {activeEye === "left" ? t.test.eye1Of2 : t.test.eye2Of2}
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
              {activeEye === "left"
                ? t.test.prepLeftTitle
                : t.test.prepRightTitle}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {activeEye === "left"
                ? t.test.coverRightPrompt
                : t.test.coverLeftPrompt}
            </p>

            {/* Practical everyday guidance */}
            <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
              <Glasses className="h-4 w-4 shrink-0 text-teal-700" />
              <span>{t.test.glassesHint}</span>
            </div>

            {/* Clinical Optotype & ISO 8596 Crowding toggles */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px]">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 font-semibold">
                <button
                  type="button"
                  onClick={() => setOptotypeKind("tumbling-e")}
                  className={`rounded-md px-2.5 py-1 ${
                    optotypeKind === "tumbling-e"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500"
                  }`}
                >
                  Tumbling E
                </button>
                <button
                  type="button"
                  onClick={() => setOptotypeKind("landolt-c")}
                  className={`rounded-md px-2.5 py-1 ${
                    optotypeKind === "landolt-c"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500"
                  }`}
                >
                  Landolt C
                </button>
              </div>
              <button
                type="button"
                onClick={() => setCrowdedMode((v) => !v)}
                aria-pressed={crowdedMode}
                className={`rounded-lg border px-2.5 py-1 font-semibold transition ${
                  crowdedMode
                    ? "border-teal-300 bg-teal-50 text-teal-900"
                    : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                ISO 8596 Crowded {crowdedMode ? "ON" : "OFF"}
              </button>
            </div>

            {isWebcamMode && telemetry.status === "ready" && (
              <div
                className={`mt-4 block text-xs font-medium ${
                  telemetry.coveredEye === expectedCoverEye
                    ? "text-emerald-700"
                    : "text-slate-500"
                }`}
              >
                {telemetry.coveredEye === expectedCoverEye ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Great — {expectedCoverEye} eye covered
                  </span>
                ) : (
                  <span>
                    Respond with Arrow keys, Voice, or your paired Phone Remote
                  </span>
                )}
              </div>
            )}

            <div className="mt-7">
              <button
                type="button"
                onClick={() => startEyeRun(activeEye)}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
              >
                <span>
                  {activeEye === "left"
                    ? t.test.startLeftBtn
                    : t.test.startRightBtn}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : activePauseReason ? (
          <GuardrailOverlay
            reason={activePauseReason}
            liveDistanceCm={telemetry.distanceCm}
            targetDistanceCm={calibration.targetDistanceCm}
            minAllowedCm={minAllowedCm}
            maxAllowedCm={maxAllowedCm}
          />
        ) : (
          <div className="flex w-full max-w-2xl flex-1 flex-col items-center justify-between py-2">
            {/* Calm advisory row — zero clinical score leakage */}
            <div className="flex min-h-8 flex-wrap items-center justify-center gap-2">
              {wrongCoverWarning && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                  <span>
                    Make sure your{" "}
                    <strong>{expectedCoverEye === "right" ? "RIGHT" : "LEFT"}</strong>{" "}
                    eye is covered
                  </span>
                </div>
              )}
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

            {/* Pure white optotype stage — ISO 8596 Crowded Mode & Tumbling E / Landolt C */}
            <div className="flex min-h-[260px] flex-1 items-center justify-center bg-white">
              <div className="flex items-center justify-center bg-white p-6">
                <CrowdedOptotype
                  kind={optotypeKind}
                  crowded={crowdedMode}
                  sizeCssPx={optotypeCssPx}
                  orientation={currentOrientation}
                  dimmed={blankMask}
                />
              </div>
            </div>

            {/* Controls + simple voice tip */}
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
          </div>
        )}
      </main>

      {showRemoteModal && remoteSessionId && (
        <RemotePairingModal
          sessionId={remoteSessionId}
          phoneConnected={remotePhoneConnected}
          onClose={() => setShowRemoteModal(false)}
        />
      )}
    </div>
  );
}
