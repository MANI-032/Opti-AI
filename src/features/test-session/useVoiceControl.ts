"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { parseVoiceCommand, type VoiceCommand } from "./voiceParser";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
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

export interface UseVoiceControlOptions {
  enabled: boolean;
  onCommand: (cmd: Exclude<VoiceCommand, null>) => void;
}

export interface VoiceControlState {
  supported: boolean;
  listening: boolean;
  lastHeard: string | null;
  errorMessage: string | null;
}

const COMMAND_COOLDOWN_MS = 680;

/**
 * Hands-free voice input powered by the browser Web Speech API.
 * Listens for "Up", "Down", "Left", "Right", and "Skip / Can't see".
 * Falls back cleanly on browsers without SpeechRecognition support.
 */
export function useVoiceControl({
  enabled,
  onCommand,
}: UseVoiceControlOptions): VoiceControlState {
  const supported = useSpeechSupported();
  const [listening, setListening] = useState(false);
  const [lastHeard, setLastHeard] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const onCommandRef = useRef(onCommand);
  const lastCommandAtRef = useRef(0);
  const lastFinalIdxRef = useRef(-1);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    if (!enabled || !supported) return;

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    let cancelled = false;
    let restartTimer: number | null = null;
    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onstart = () => {
      if (!cancelled) {
        setListening(true);
        setErrorMessage(null);
      }
    };

    recognition.onerror = (ev) => {
      if (cancelled) return;
      const err = ev.error ?? "unknown";
      if (err === "not-allowed" || err === "service-not-allowed") {
        setErrorMessage("Microphone permission denied.");
        setListening(false);
      } else if (err !== "no-speech" && err !== "aborted") {
        setErrorMessage("Voice input paused briefly.");
      }
    };

    recognition.onresult = (event) => {
      if (cancelled) return;
      const results = event.results;
      for (let i = event.resultIndex; i < results.length; i++) {
        const res = results[i];
        const transcript = res?.[0]?.transcript ?? "";
        if (!transcript) continue;

        const cmd = parseVoiceCommand(transcript);
        if (!cmd) continue;

        const now = performance.now();
        // Fire promptly on clear interim match or final match while respecting cooldown
        if (
          now - lastCommandAtRef.current >= COMMAND_COOLDOWN_MS &&
          (res?.isFinal || i > lastFinalIdxRef.current)
        ) {
          lastCommandAtRef.current = now;
          if (res?.isFinal) lastFinalIdxRef.current = i;
          setLastHeard(cmd.matchedToken);
          onCommandRef.current(cmd);
        }
      }
    };

    recognition.onend = () => {
      if (cancelled) return;
      setListening(false);
      restartTimer = window.setTimeout(() => {
        if (cancelled) return;
        try {
          recognition.start();
        } catch {
          // Already restarting or permission lost
        }
      }, 300);
    };

    try {
      recognition.start();
    } catch {
      // Safe guard if browser blocks rapid restart
    }

    return () => {
      cancelled = true;
      if (restartTimer !== null) window.clearTimeout(restartTimer);
      try {
        recognition.stop();
      } catch {
        // ignore stop failure on detached instance
      }
    };
  }, [enabled, supported]);

  return {
    supported,
    listening: enabled && supported ? listening : false,
    lastHeard: enabled ? lastHeard : null,
    errorMessage: enabled ? errorMessage : null,
  };
}
