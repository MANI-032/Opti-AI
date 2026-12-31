"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  getVoiceCommandHeardLabel,
  getVoiceCommandTargetLabel,
  parseVoiceCommand,
  type VoiceCommand,
} from "./voiceParser";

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

export type VoiceStatus =
  | "idle"
  | "starting"
  | "listening"
  | "unsupported"
  | "permission-denied";

export interface HeardFeedback {
  raw: string;
  targetLabel: string;
  command: Exclude<VoiceCommand, null>;
  timestamp: number;
}

export interface UseVoiceControlOptions {
  enabled: boolean;
  onCommand: (cmd: Exclude<VoiceCommand, null>) => void;
}

export interface VoiceControlState {
  supported: boolean;
  status: VoiceStatus;
  listening: boolean;
  lastHeard: string | null;
  heardFeedback: HeardFeedback | null;
  errorMessage: string | null;
  retryStart: () => void;
}

const COMMAND_COOLDOWN_MS = 450;
const RESTART_BACKOFF_MS = 180;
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
 * Resilient Web Speech API hook supporting W / M / E / 3, directional words, and Skip.
 * Automatically restarts on Android Chrome's frequent onend events with a 180 ms backoff,
 * enforces a 450 ms submission cooldown + transcript deduplication, and surfaces explicit
 * status states for one-tap mobile activation.
 */
export function useVoiceControl({
  enabled,
  onCommand,
}: UseVoiceControlOptions): VoiceControlState {
  const supported = useSpeechSupported();
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [heardFeedback, setHeardFeedback] = useState<HeardFeedback | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const onCommandRef = useRef(onCommand);
  const enabledRef = useRef(enabled);
  const lastCommandAtRef = useRef(0);
  const lastDedupeKeyRef = useRef("");
  const lastDedupeAtRef = useRef(0);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const retryStart = useCallback(() => {
    setErrorMessage(null);
    setStatus("starting");
    setRetryNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    if (!supported) {
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    let cancelled = false;
    let permissionDenied = false;
    let restartTimer: number | null = null;
    let activeRecognition: SpeechRecognitionInstance | null = null;
    let handledFinalIndices = new Set<number>();
    let handledInterimKeys = new Map<number, string>();

    const scheduleRestart = () => {
      if (cancelled || permissionDenied || !enabledRef.current) return;
      if (restartTimer !== null) window.clearTimeout(restartTimer);
      restartTimer = window.setTimeout(() => {
        if (cancelled || permissionDenied || !enabledRef.current) return;
        startRecognitionInstance();
      }, RESTART_BACKOFF_MS);
    };

    const startRecognitionInstance = () => {
      if (cancelled || permissionDenied || !enabledRef.current) return;
      handledFinalIndices = new Set<number>();
      handledInterimKeys = new Map<number, string>();

      const recognition = new Ctor();
      activeRecognition = recognition;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;
      recognition.lang = "en-US";

      recognition.onstart = () => {
        if (cancelled || activeRecognition !== recognition) return;
        setStatus("listening");
        setErrorMessage(null);
      };

      recognition.onerror = (ev) => {
        if (cancelled || activeRecognition !== recognition) return;
        const err = ev.error ?? "unknown";
        if (err === "not-allowed" || err === "service-not-allowed") {
          permissionDenied = true;
          setStatus("permission-denied");
          setErrorMessage("Microphone permission denied. Tap Enable Mic after allowing access.");
        } else if (err === "audio-capture") {
          permissionDenied = true;
          setStatus("permission-denied");
          setErrorMessage("No microphone found or mic is busy.");
        } else if (err !== "no-speech" && err !== "aborted") {
          setErrorMessage("Voice reconnecting…");
        }
      };

      recognition.onresult = (event) => {
        if (cancelled || activeRecognition !== recognition) return;
        const results = event.results;

        for (let i = event.resultIndex; i < results.length; i++) {
          const res = results[i];
          if (!res) continue;

          // Parse primary transcript first; inspect alternatives only if primary is unmatched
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
            // Skip duplicate firing when interim already fired this same result slot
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
        if (cancelled || activeRecognition !== recognition) return;
        activeRecognition = null;
        if (!permissionDenied && enabledRef.current) {
          setStatus("starting");
          scheduleRestart();
        } else if (!permissionDenied) {
          setStatus("idle");
        }
      };

      try {
        setStatus("starting");
        recognition.start();
      } catch {
        scheduleRestart();
      }
    };

    startRecognitionInstance();

    return () => {
      cancelled = true;
      if (restartTimer !== null) window.clearTimeout(restartTimer);
      if (activeRecognition) {
        const rec = activeRecognition;
        activeRecognition = null;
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
            // ignore detached stop errors
          }
        }
      }
    };
  }, [enabled, supported, retryNonce]);

  const effectiveStatus: VoiceStatus = !supported
    ? "unsupported"
    : !enabled
      ? "idle"
      : status;

  return {
    supported,
    status: effectiveStatus,
    listening: effectiveStatus === "listening",
    lastHeard: enabled && heardFeedback ? heardFeedback.raw : null,
    heardFeedback: enabled ? heardFeedback : null,
    errorMessage: enabled ? errorMessage : null,
    retryStart,
  };
}
