"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AppLanguage } from "@/lib/i18n/translations";
import {
  VOICE_GUIDE_CHANGE_EVENT,
  VOICE_GUIDE_LANG_TAG,
  VOICE_GUIDE_NUDGE_COOLDOWN_MS,
  getVoiceGuideCue,
  loadVoiceGuideEnabled,
  saveVoiceGuideEnabled,
  selectBestVoice,
  shouldSpeakNudge,
  type VoiceGuideCueKey,
} from "./voiceGuide";

const emptySubscribe = () => () => {};

function subscribeVoiceGuideEnabled(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb();
  window.addEventListener(VOICE_GUIDE_CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(VOICE_GUIDE_CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export interface VoiceGuideState {
  supported: boolean;
  enabled: boolean;
  isSpeaking: boolean;
  isSpeakingRef: React.RefObject<boolean>;
  lastSpeechEndedAtRef: React.RefObject<number>;
  setEnabled: (next: boolean) => void;
  toggle: () => void;
  speakCue: (cue: VoiceGuideCueKey, options?: { isNudge?: boolean; force?: boolean }) => void;
  speakText: (text: string) => void;
  cancel: () => void;
}

/**
 * Browser Web Speech Synthesis narrator (100% local, zero API keys).
 * Exposes `isSpeakingRef` + `lastSpeechEndedAtRef` so `useVoiceControl`
 * enforces a 400 ms echo-suppression window automatically.
 */
export function useVoiceGuide(lang: AppLanguage): VoiceGuideState {
  const supported = useSyncExternalStore(
    emptySubscribe,
    () =>
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof window.SpeechSynthesisUtterance === "function",
    () => false
  );

  const enabled = useSyncExternalStore(
    subscribeVoiceGuideEnabled,
    () => loadVoiceGuideEnabled(),
    () => false
  );

  const [isSpeaking, setIsSpeaking] = useState(false);
  const isSpeakingRef = useRef(false);
  const lastSpeechEndedAtRef = useRef(0);
  const lastNudgeAtRef = useRef(0);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const langRef = useRef<AppLanguage>(lang);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const loadVoices = () => {
      try {
        voicesRef.current = synth.getVoices();
      } catch {
        voicesRef.current = [];
      }
    };
    loadVoices();
    synth.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      synth.removeEventListener?.("voiceschanged", loadVoices);
    };
  }, [supported]);

  const cancel = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors
    }
    if (isSpeakingRef.current) {
      isSpeakingRef.current = false;
      lastSpeechEndedAtRef.current = performance.now();
      setIsSpeaking(false);
    }
  }, []);

  const speakText = useCallback(
    (text: string) => {
      if (!supported || !text.trim()) return;
      try {
        const synth = window.speechSynthesis;
        synth.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        const activeLang = langRef.current;
        const available =
          voicesRef.current.length > 0 ? voicesRef.current : synth.getVoices();
        const chosen = selectBestVoice(available, activeLang);
        if (chosen) {
          utterance.voice = chosen;
          utterance.lang = chosen.lang;
        } else {
          utterance.lang = VOICE_GUIDE_LANG_TAG[activeLang];
        }
        utterance.rate = activeLang === "en" ? 0.96 : 0.92;
        utterance.pitch = 1.0;

        utterance.onstart = () => {
          isSpeakingRef.current = true;
          setIsSpeaking(true);
        };
        const handleFinish = () => {
          isSpeakingRef.current = false;
          lastSpeechEndedAtRef.current = performance.now();
          setIsSpeaking(false);
        };
        utterance.onend = handleFinish;
        utterance.onerror = handleFinish;

        isSpeakingRef.current = true;
        setIsSpeaking(true);
        synth.speak(utterance);
      } catch {
        isSpeakingRef.current = false;
        lastSpeechEndedAtRef.current = performance.now();
        setIsSpeaking(false);
      }
    },
    [supported]
  );

  const speakCue = useCallback(
    (cue: VoiceGuideCueKey, options?: { isNudge?: boolean; force?: boolean }) => {
      if (!supported) return;
      if (!enabledRef.current && !options?.force) return;

      if (options?.isNudge) {
        const now = performance.now();
        if (!shouldSpeakNudge(lastNudgeAtRef.current, now, VOICE_GUIDE_NUDGE_COOLDOWN_MS)) {
          return;
        }
        lastNudgeAtRef.current = now;
      }

      const text = getVoiceGuideCue(cue, langRef.current);
      speakText(text);
    },
    [supported, speakText]
  );

  const setEnabled = useCallback(
    (next: boolean) => {
      saveVoiceGuideEnabled(next);
      enabledRef.current = next;
      if (!next) {
        cancel();
      }
    },
    [cancel]
  );

  const toggle = useCallback(() => {
    setEnabled(!enabledRef.current);
  }, [setEnabled]);

  useEffect(() => {
    return () => {
      cancel();
    };
  }, [cancel]);

  return {
    supported,
    enabled: supported && enabled,
    isSpeaking,
    isSpeakingRef,
    lastSpeechEndedAtRef,
    setEnabled,
    toggle,
    speakCue,
    speakText,
    cancel,
  };
}
