import type { AppLanguage } from "@/lib/i18n/translations";

export const VOICE_GUIDE_STORAGE_KEY = "optiai_voice_guide_enabled_v1";
export const VOICE_GUIDE_CHANGE_EVENT = "optiai-voice-guide-changed";
export const VOICE_GUIDE_POST_SPEECH_MS = 400;
export const VOICE_GUIDE_NUDGE_COOLDOWN_MS = 8000;

export type VoiceGuideCueKey =
  | "prep-left"
  | "prep-right"
  | "duochrome"
  | "near"
  | "astigmatism"
  | "distance-close"
  | "distance-far"
  | "squint"
  | "complete";

export interface SpeechVoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

export const VOICE_GUIDE_LANG_TAG: Record<AppLanguage, string> = {
  en: "en-IN",
  te: "te-IN",
  hi: "hi-IN",
};

export const VOICE_GUIDE_CUES: Record<
  VoiceGuideCueKey,
  Record<AppLanguage, string>
> = {
  "prep-left": {
    en: "Cover your right eye gently with your palm. Look at the E and say W, M, E, or 3.",
    te: "మీ కుడి కన్నును అరచేతితో మెల్లగా మూసుకోండి. E ఆకారాన్ని చూసి W, M, E, లేదా 3 అని చెప్పండి.",
    hi: "अपनी दाईं आँख को हथेली से हल्के से ढक लें। E को देखें और W, M, E, या 3 बोलें।",
  },
  "prep-right": {
    en: "Great work. Now switch hands and gently cover your left eye to test your right eye.",
    te: "చాలా బాగుంది. ఇప్పుడు చేతులు మార్చి, కుడి కన్ను పరీక్ష కోసం ఎడమ కన్నును మెల్లగా మూసుకోండి.",
    hi: "बहुत बढ़िया। अब हाथ बदलें और दाईं आँख की जाँच के लिए बाईं आँख को हल्के से ढक लें।",
  },
  duochrome: {
    en: "Compare the red and green sides. Say red, green, or equal.",
    te: "ఎరుపు మరియు ఆకుపచ్చ వైపులను పోల్చి చూడండి. ఎరుపు, ఆకుపచ్చ, లేదా సమానం అని చెప్పండి.",
    hi: "लाल और हरे हिस्से की तुलना करें। लाल, हरा, या बराबर बोलें।",
  },
  near: {
    en: "Hold your screen about forty centimeters away for the near reading check.",
    te: "సమీప దృష్టి పరీక్ష కోసం స్క్రీన్‌ను సుమారు నలభై సెంటీమీటర్ల దూరంలో ఉంచండి.",
    hi: "निकट दृष्टि जाँच के लिए स्क्रीन को लगभग चालीस सेंटीमीटर दूर रखें।",
  },
  astigmatism: {
    en: "Look at the radial clock dial. Tap any darker lines, or say equal if all lines look equally sharp.",
    te: "గీతల చక్రాన్ని చూడండి. ఏవైనా గీతలు ముదురుగా కనిపిస్తే ఎంచుకోండి, అన్నీ ఒకేలా ఉంటే సమానం అని చెప్పండి.",
    hi: "किरण चक्र को देखें। जो रेखाएँ गहरी दिखें उन्हें चुनें, या सभी बराबर हों तो बराबर बोलें।",
  },
  "distance-close": {
    en: "Please move back slightly to stay at your calibrated distance.",
    te: "దయచేసి సరైన దూరం కోసం కొంచెం వెనక్కి జరగండి.",
    hi: "कृपया सही दूरी बनाए रखने के लिए थोड़ा पीछे हटें।",
  },
  "distance-far": {
    en: "Please step slightly closer to stay inside the distance zone.",
    te: "దయచేసి సరైన దూరం కోసం కొంచెం ముందుకు రండి.",
    hi: "कृपया सही दूरी के भीतर रहने के लिए थोड़ा पास आएँ।",
  },
  squint: {
    en: "Please relax your eyes and avoid squinting.",
    te: "దయచేసి కళ్ళను రిలాక్స్ చేసి, కనురెప్పలు బిగించకుండా చూడండి.",
    hi: "कृपया अपनी आँखों को आराम दें और आँखें न सिकोड़ें।",
  },
  complete: {
    en: "Screening complete. Your estimated vision report is ready.",
    te: "స్క్రీనింగ్ పూర్తయింది. మీ దృష్టి అంచనా నివేదిక సిద్ధంగా ఉంది.",
    hi: "स्क्रीनिंग पूरी हुई। आपकी अनुमानित दृष्टि रिपोर्ट तैयार है।",
  },
};

export function getVoiceGuideCue(
  cue: VoiceGuideCueKey,
  lang: AppLanguage
): string {
  return VOICE_GUIDE_CUES[cue][lang];
}

/**
 * Selects the cleanest available SpeechSynthesis voice for the chosen UI language:
 * 1. Exact locale match (prefers en-IN -> en-US for English; te-IN for Telugu; hi-IN for Hindi)
 * 2. Local offline voice preferred over remote network voice
 * 3. Same language prefix fallback (e.g. any en-*)
 * 4. Null cleanly if no matching voice is installed (letting the browser handle fallback)
 */
export function selectBestVoice<T extends SpeechVoiceLike>(
  voices: readonly T[],
  lang: AppLanguage
): T | null {
  if (voices.length === 0) return null;

  const preferredExact =
    lang === "te"
      ? ["te-in"]
      : lang === "hi"
        ? ["hi-in"]
        : ["en-in", "en-us", "en-gb"];
  const prefix = lang;

  const scoreVoice = (v: T): number => {
    const norm = v.lang.toLowerCase().replace("_", "-");
    let score = 0;

    const exactIdx = preferredExact.indexOf(norm);
    if (exactIdx !== -1) {
      score += 100 - exactIdx * 10;
    } else if (norm === prefix || norm.startsWith(`${prefix}-`)) {
      score += 50;
    } else {
      return -1;
    }

    if (v.localService) score += 15;
    if (v.default) score += 5;
    const lowerName = v.name.toLowerCase();
    if (lowerName.includes("natural") || lowerName.includes("google")) {
      score += 6;
    }
    return score;
  };

  let best: T | null = null;
  let bestScore = -1;
  for (const voice of voices) {
    const s = scoreVoice(voice);
    if (s > bestScore) {
      bestScore = s;
      best = voice;
    }
  }
  return best;
}

/**
 * Returns true if microphone input should be ignored to prevent OptiAI's own
 * spoken guidance from triggering the speech recognizer as a user answer.
 */
export function shouldSuppressForEcho(
  nowMs: number,
  isSpeaking: boolean,
  lastSpeechEndedAtMs: number,
  cooldownMs: number = VOICE_GUIDE_POST_SPEECH_MS
): boolean {
  if (isSpeaking) return true;
  if (!Number.isFinite(lastSpeechEndedAtMs) || lastSpeechEndedAtMs <= 0) {
    return false;
  }
  return nowMs - lastSpeechEndedAtMs < cooldownMs;
}

/**
 * Returns true when enough time has elapsed since the previous spoken posture/distance nudge.
 */
export function shouldSpeakNudge(
  lastNudgeAtMs: number,
  nowMs: number,
  cooldownMs: number = VOICE_GUIDE_NUDGE_COOLDOWN_MS
): boolean {
  if (!Number.isFinite(lastNudgeAtMs) || lastNudgeAtMs <= 0) return true;
  return nowMs - lastNudgeAtMs >= cooldownMs;
}

export function loadVoiceGuideEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(VOICE_GUIDE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveVoiceGuideEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(VOICE_GUIDE_STORAGE_KEY, enabled ? "1" : "0");
    window.dispatchEvent(new Event(VOICE_GUIDE_CHANGE_EVENT));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
