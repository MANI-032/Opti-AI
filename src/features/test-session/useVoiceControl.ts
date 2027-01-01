"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  getVoiceCommandHeardLabel,
  getVoiceCommandTargetLabel,
  parseVoiceCommand,
  type VoiceCommand,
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
  command: Exclude<VoiceCommand, null>;
  timestamp: number;
}

export interface UseVoiceControlOptions {
  /** Guard flag: when false, any active session is stopped immediately (never auto-starts). */
  canListen?: boolean;
  onCommand: (cmd: Exclude<VoiceCommand, null>) => void;
}

export interface VoiceControlState {
  supported: boolean;
  active: boolean;
  status: VoiceStatus;
  listening: boolean;
  lastHeard: string | null;
  heardFeedback: HeardFeedback | null;
  errorMessage: string | null;
  enable: () => void;
  disable: () => void;
  toggle: () => void;
  retryStart: () => void;
}

const COMMAND_COOLDOWN_MS = 450;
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
 * Gesture-compliant, loop-proof Web Speech API hook supporting W / M / E / 3,
 * directional words, and Skip.
 * - Starts `recognition.start()` synchronously inside the user's click handler.
 * - Never loops infinitely on network failures or embedded Chromium engines.
 * - Restarts cleanly on valid Android Chrome utterance endings while active.
 */
export function useVoiceControl({
  canListen = true,
  onCommand,
}: UseVoiceControlOptions): VoiceControlState {
  const supported = useSpeechSupported();
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [heardFeedback, setHeardFeedback] = useState<HeardFeedback | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const onCommandRef = useRef(onCommand);
  const canListenRef = useRef(canListen);
  const activeRef = useRef(false);
  const retryStateRef = useRef<VoiceRetryState>(createVoiceRetryState());
  const restartTimerRef = useRef<number | null>(null);
  const errorRetryQueuedRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const lastCommandAtRef = useRef(0);
  const lastDedupeKeyRef = useRef("");
  const lastDedupeAtRef = useRef(0);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    canListenRef.current = canListen;
  }, [canListen]);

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
    recognition.maxAlternatives = 3;
    recognition.lang = "en-US";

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
      const results = event.results;

      for (let i = event.resultIndex; i < results.length; i++) {
        const res = results[i];
        if (!res) continue;

        if ((res[0]?.transcript ?? "").trim().length > 0) {
          applyRetryState(reduceVoiceTranscriptReceived(retryStateRef.current));
        }

        let matchedCmd: VoiceCommand = null;
        for (let altIdx = 0; altIdx < res.length; altIdx++) {
          const altTranscript = res[altIdx]?.transcript ?? "";
          if (!altTranscript) continue;
          const parsed = parseVoiceCommand(altTranscript);
          if (parsed) {
            matchedCmd = parsed;
            break;
          }
        }
        if (!matchedCmd) continue;

        const commandKey =
          matchedCmd.kind === "skip"
            ? "skip"
            : `orientation:${matchedCmd.orientation}`;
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

        if (now - lastCommandAtRef.current < COMMAND_COOLDOWN_MS) continue;

        lastCommandAtRef.current = now;
        lastDedupeKeyRef.current = commandKey;
        lastDedupeAtRef.current = now;
        if (!res.isFinal) {
          handledInterimKeys.set(i, commandKey);
        }

        const raw = getVoiceCommandHeardLabel(matchedCmd);
        const targetLabel = getVoiceCommandTargetLabel(matchedCmd);
        setHeardFeedback({
          raw,
          targetLabel,
          command: matchedCmd,
          timestamp: Date.now(),
        });
        onCommandRef.current(matchedCmd);
      }
    };

    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      recognitionRef.current = null;

      // Avoid double-restarting or stacking a shorter backoff while a network retry is pending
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

    // Call start() synchronously in this frame so browser user-gesture activation is preserved
    try {
      setStatus("starting");
      recognition.start();
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      const errCode =
        name === "NotAllowedError" ? "not-allowed" : "unknown";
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
  }, [applyRetryState, clearRestartTimer, detachAndStopRecognition]);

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
    setErrorMessage(null);
  }, [clearRestartTimer, detachAndStopRecognition]);

  /**
   * Call synchronously inside a button click handler so Chrome, Edge, and iOS
   * Safari honor the required user gesture for microphone / speech activation.
   */
  const enable = useCallback(() => {
    if (!supported) {
      setStatus("unsupported");
      return;
    }
    if (!canListenRef.current) return;

    retryStateRef.current = createVoiceRetryState();
    activeRef.current = true;
    setActive(true);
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

  // Teardown only when component unmounts or stage pauses (never auto-starts inside useEffect)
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
    lastHeard: heardFeedback?.raw ?? null,
    heardFeedback: canListen && active ? heardFeedback : null,
    errorMessage: supported && canListen ? errorMessage : null,
    enable,
    disable,
    toggle,
    retryStart: enable,
  };
}
