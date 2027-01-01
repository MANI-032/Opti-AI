"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  VOICE_GUIDE_POST_SPEECH_MS,
  shouldSuppressForEcho,
} from "@/lib/audio/voiceGuide";
import {
  getVoiceCommandHeardLabel,
  getVoiceCommandTargetLabel,
  parseVoiceAlternatives,
  type StageVoiceCommand,
  type VoiceCommand,
  type VoiceStage,
} from "./voiceParser";
import {
  createVoiceRetryState,
  reduceVoiceEnd,
  reduceVoiceError,
  reduceVoiceStartSuccess,
  reduceVoiceTranscriptReceived,
  type VoiceRetryState,
  type VoiceStatus,
} from "./voiceStateMachine";

export type { VoiceStatus };

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  lang: string;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const emptySubscribe = () => () => {};

function useSpeechSupported(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => getSpeechRecognitionCtor() !== null,
    () => false
  );
}

export interface HeardFeedback {
  raw: string;
  targetLabel: string;
  command: Exclude<StageVoiceCommand, null>;
  timestamp: number;
}

export interface UseVoiceControlOptions {
  /** Guard flag: when false, any active session is stopped immediately (never auto-starts). */
  canListen?: boolean;
  /** Active screening stage so voice adapts to intermission / duochrome / astigmatism / acuity. */
  stage?: VoiceStage;
  /** UI language ("en", "te", or "hi"): uses "te-IN"/"hi-IN" while keeping English W/M/E/3. */
  lang?: "en" | "te" | "hi";
  /** Changing this key (e.g. trial counter or stage change) resets per-trial debounce cleanly. */
  trialKey?: string | number;
  /** Callback for directional/skip commands (acuity, contrast, near). */
  onCommand?: (cmd: Exclude<VoiceCommand, null>) => void;
  /** Callback for full stage-aware commands (includes continue, red/green/equal, astigmatism). */
  onStageCommand?: (cmd: Exclude<StageVoiceCommand, null>) => void;
  /** Optional ref indicating the spoken AI voice guide is currently speaking (echo suppression). */
  isGuideSpeakingRef?: React.RefObject<boolean>;
  /** Optional ref with performance.now() timestamp when the spoken guide last finished (400 ms cooldown). */
  guideEndedAtRef?: React.RefObject<number>;
}

export interface VoiceControlState {
  supported: boolean;
  active: boolean;
  status: VoiceStatus;
  listening: boolean;
  liveTranscript: string;
  lastHeard: string | null;
  heardFeedback: HeardFeedback | null;
  errorMessage: string | null;
  enable: () => void;
  disable: () => void;
  toggle: () => void;
  retryStart: () => void;
}

const SAME_TRIAL_DEBOUNCE_MS = 650;
const DEDUPE_WINDOW_MS = 1100;

let sharedAudioCtx: AudioContext | null = null;

/**
 * Plays a crisp, subtle Web Audio confirmation chime so hands-free users standing
 * 2–3 meters back know immediately that their voice answer registered.
 */
export function playVoiceConfirmationBeep(
  kind: "orientation" | "skip",
  muted: boolean
): void {
  if (muted || typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume();
    }

    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(kind === "orientation" ? 784 : 330, now);
    if (kind === "orientation") {
      osc.frequency.exponentialRampToValueAtTime(988, now + 0.085);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  } catch {
    // Ignore autoplay/Web Audio restrictions gracefully
  }
}

/**
 * Gesture-compliant, loop-proof, mobile-accent-aware Web Speech API hook:
 * - Starts `recognition.start()` synchronously inside the user's click handler.
 * - Inspects up to 5 alternatives (ignoring Android Chrome `confidence === 0` traps).
 * - Fires immediately on unambiguous interim transcripts with a 650 ms per-trial debounce
 *   that resets cleanly when `trialKey` or `stage` advances.
 * - Exposes `liveTranscript` for real-time visual feedback.
 */
export function useVoiceControl({
  canListen = true,
  stage = "acuity",
  lang = "en",
  trialKey,
  onCommand,
  onStageCommand,
  isGuideSpeakingRef,
  guideEndedAtRef,
}: UseVoiceControlOptions): VoiceControlState {
  const supported = useSpeechSupported();
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [heardFeedback, setHeardFeedback] = useState<HeardFeedback | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const onCommandRef = useRef(onCommand);
  const onStageCommandRef = useRef(onStageCommand);
  const stageRef = useRef<VoiceStage>(stage);
  const langRef = useRef<"en" | "te" | "hi">(lang);
  const canListenRef = useRef(canListen);
  const activeRef = useRef(false);
  const retryStateRef = useRef<VoiceRetryState>(createVoiceRetryState());
  const restartTimerRef = useRef<number | null>(null);
  const errorRetryQueuedRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const lastCommandAtRef = useRef(0);
  const lastDedupeKeyRef = useRef("");
  const lastDedupeAtRef = useRef(0);
  const lastTrialKeyRef = useRef<string | number | undefined>(trialKey);
  const lastStageRef = useRef<VoiceStage>(stage);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    onStageCommandRef.current = onStageCommand;
  }, [onStageCommand]);

  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    canListenRef.current = canListen;
  }, [canListen]);

  // Reset per-trial debounce cleanly when advancing to a new trial or stage
  useEffect(() => {
    if (trialKey !== lastTrialKeyRef.current || stage !== lastStageRef.current) {
      lastTrialKeyRef.current = trialKey;
      lastStageRef.current = stage;
      lastCommandAtRef.current = 0;
    }
  }, [trialKey, stage]);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    errorRetryQueuedRef.current = false;
  }, []);

  const detachAndStopRecognition = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (!rec) return;
    rec.onstart = null;
    rec.onend = null;
    rec.onerror = null;
    rec.onresult = null;
    try {
      rec.stop();
    } catch {
      try {
        rec.abort?.();
      } catch {
        // Ignore already-stopped instance errors
      }
    }
  }, []);

  const applyRetryState = useCallback((next: VoiceRetryState) => {
    retryStateRef.current = next;
    setStatus(next.status);
    setErrorMessage(next.errorMessage);
    if (next.fatalStop) {
      activeRef.current = false;
      setActive(false);
    }
  }, []);

  const startSessionRef = useRef<() => void>(() => {});

  const startSession = useCallback(() => {
    if (!activeRef.current || !canListenRef.current) return;
    if (retryStateRef.current.fatalStop) return;

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      activeRef.current = false;
      setActive(false);
      setStatus("unsupported");
      return;
    }

    clearRestartTimer();
    detachAndStopRecognition();

    const handledFinalIndices = new Set<number>();
    const handledInterimKeys = new Map<number, string>();

    const recognition = new Ctor();
    recognitionRef.current = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;
    recognition.lang =
      langRef.current === "te"
        ? "te-IN"
        : langRef.current === "hi"
          ? "hi-IN"
          : typeof navigator !== "undefined" && navigator.language
            ? navigator.language
            : "en-IN";

    recognition.onstart = () => {
      if (recognitionRef.current !== recognition || !activeRef.current) return;
      errorRetryQueuedRef.current = false;
      applyRetryState(reduceVoiceStartSuccess(retryStateRef.current));
    };

    recognition.onerror = (ev) => {
      if (recognitionRef.current !== recognition) return;
      const err = ev.error ?? "unknown";
      const transition = reduceVoiceError(retryStateRef.current, err);
      applyRetryState(transition.state);

      if (transition.state.fatalStop) {
        clearRestartTimer();
        detachAndStopRecognition();
        return;
      }

      if (transition.shouldRetry && activeRef.current && canListenRef.current) {
        errorRetryQueuedRef.current = true;
        if (restartTimerRef.current !== null) {
          window.clearTimeout(restartTimerRef.current);
        }
        restartTimerRef.current = window.setTimeout(() => {
          errorRetryQueuedRef.current = false;
          restartTimerRef.current = null;
          if (activeRef.current && canListenRef.current && !retryStateRef.current.fatalStop) {
            startSessionRef.current();
          }
        }, transition.retryDelayMs);
      }
    };

    recognition.onresult = (event) => {
      if (recognitionRef.current !== recognition || !activeRef.current) return;

      // Echo-safe guard: ignore recognition while the spoken AI guide speaks or within 400 ms after
      const nowForEcho = performance.now();
      if (
        shouldSuppressForEcho(
          nowForEcho,
          Boolean(isGuideSpeakingRef?.current),
          guideEndedAtRef?.current ?? 0,
          VOICE_GUIDE_POST_SPEECH_MS
        )
      ) {
        return;
      }

      const results = event.results;

      for (let i = event.resultIndex; i < results.length; i++) {
        const res = results[i];
        if (!res) continue;

        const alternatives: string[] = [];
        for (let altIdx = 0; altIdx < res.length; altIdx++) {
          const t = res[altIdx]?.transcript?.trim() ?? "";
          if (t) alternatives.push(t);
        }
        if (alternatives.length === 0) continue;

        const primaryRaw = alternatives[0] ?? "";
        setLiveTranscript(primaryRaw);
        applyRetryState(reduceVoiceTranscriptReceived(retryStateRef.current));

        const matchedCmd = parseVoiceAlternatives(alternatives, stageRef.current);
        if (!matchedCmd) continue;

        const commandKey =
          matchedCmd.kind === "orientation"
            ? `orientation:${matchedCmd.orientation}`
            : matchedCmd.kind === "duochrome"
              ? `duochrome:${matchedCmd.value}`
              : matchedCmd.kind === "action"
                ? `action:${matchedCmd.value}`
                : matchedCmd.kind;

        const now = performance.now();

        if (res.isFinal) {
          if (handledFinalIndices.has(i)) continue;
          handledFinalIndices.add(i);
          if (handledInterimKeys.get(i) === commandKey) continue;
        } else {
          if (handledInterimKeys.get(i) === commandKey) continue;
        }

        const sameAsRecentDedupe =
          commandKey === lastDedupeKeyRef.current &&
          now - lastDedupeAtRef.current < DEDUPE_WINDOW_MS &&
          !res.isFinal;
        if (sameAsRecentDedupe) continue;

        if (now - lastCommandAtRef.current < SAME_TRIAL_DEBOUNCE_MS) continue;

        lastCommandAtRef.current = now;
        lastDedupeKeyRef.current = commandKey;
        lastDedupeAtRef.current = now;
        if (!res.isFinal) {
          handledInterimKeys.set(i, commandKey);
        }

        const raw = primaryRaw || getVoiceCommandHeardLabel(matchedCmd);
        const targetLabel = getVoiceCommandTargetLabel(matchedCmd);
        setHeardFeedback({
          raw,
          targetLabel,
          command: matchedCmd,
          timestamp: Date.now(),
        });

        onStageCommandRef.current?.(matchedCmd);
        if (matchedCmd.kind === "orientation" || matchedCmd.kind === "skip") {
          onCommandRef.current?.(matchedCmd);
        }
      }
    };

    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      recognitionRef.current = null;

      if (errorRetryQueuedRef.current) return;

      const transition = reduceVoiceEnd(
        retryStateRef.current,
        activeRef.current && canListenRef.current
      );
      applyRetryState(transition.state);

      if (transition.shouldRestart) {
        if (restartTimerRef.current !== null) {
          window.clearTimeout(restartTimerRef.current);
        }
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          if (activeRef.current && canListenRef.current && !retryStateRef.current.fatalStop) {
            startSessionRef.current();
          }
        }, transition.restartDelayMs);
      }
    };

    try {
      setStatus("starting");
      recognition.start();
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      const errCode = name === "NotAllowedError" ? "not-allowed" : "unknown";
      const transition = reduceVoiceError(retryStateRef.current, errCode);
      applyRetryState(transition.state);
      if (transition.state.fatalStop) {
        detachAndStopRecognition();
      } else {
        const endTransition = reduceVoiceEnd(
          retryStateRef.current,
          activeRef.current && canListenRef.current
        );
        applyRetryState(endTransition.state);
        if (endTransition.shouldRestart) {
          restartTimerRef.current = window.setTimeout(() => {
            restartTimerRef.current = null;
            if (activeRef.current && canListenRef.current && !retryStateRef.current.fatalStop) {
              startSessionRef.current();
            }
          }, endTransition.restartDelayMs);
        }
      }
    }
  }, [applyRetryState, clearRestartTimer, detachAndStopRecognition, isGuideSpeakingRef, guideEndedAtRef]);

  useEffect(() => {
    startSessionRef.current = startSession;
  }, [startSession]);

  const disable = useCallback(() => {
    activeRef.current = false;
    clearRestartTimer();
    detachAndStopRecognition();
    retryStateRef.current = {
      ...createVoiceRetryState(),
      status: "idle",
    };
    setActive(false);
    setStatus("idle");
    setLiveTranscript("");
    setErrorMessage(null);
  }, [clearRestartTimer, detachAndStopRecognition]);

  const enable = useCallback(() => {
    if (!supported) {
      setStatus("unsupported");
      return;
    }
    if (!canListenRef.current) return;

    retryStateRef.current = createVoiceRetryState();
    activeRef.current = true;
    setActive(true);
    setLiveTranscript("");
    setErrorMessage(null);
    setStatus("starting");
    startSession();
  }, [supported, startSession]);

  const toggle = useCallback(() => {
    if (activeRef.current && !retryStateRef.current.fatalStop) {
      disable();
    } else {
      enable();
    }
  }, [disable, enable]);

  useEffect(() => {
    if (!canListen && activeRef.current) {
      activeRef.current = false;
      clearRestartTimer();
      detachAndStopRecognition();
      retryStateRef.current = {
        ...createVoiceRetryState(),
        status: "idle",
      };
      const t = window.setTimeout(() => {
        setActive(false);
        setStatus("idle");
        setLiveTranscript("");
        setErrorMessage(null);
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [canListen, clearRestartTimer, detachAndStopRecognition]);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      clearRestartTimer();
      detachAndStopRecognition();
    };
  }, [clearRestartTimer, detachAndStopRecognition]);

  const effectiveStatus: VoiceStatus = !supported
    ? "unsupported"
    : !canListen
      ? "idle"
      : status;

  return {
    supported,
    active: supported && canListen ? active : false,
    status: effectiveStatus,
    listening: effectiveStatus === "listening",
    liveTranscript: canListen && active ? liveTranscript : "",
    lastHeard: heardFeedback?.raw ?? null,
    heardFeedback: canListen && active ? heardFeedback : null,
    errorMessage: supported && canListen ? errorMessage : null,
    enable,
    disable,
    toggle,
    retryStart: enable,
  };
}
