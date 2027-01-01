import { describe, expect, it } from "vitest";
import {
  VOICE_GUIDE_CUES,
  VOICE_GUIDE_NUDGE_COOLDOWN_MS,
  VOICE_GUIDE_POST_SPEECH_MS,
  getVoiceGuideCue,
  selectBestVoice,
  shouldSpeakNudge,
  shouldSuppressForEcho,
  type VoiceGuideCueKey,
} from "./voiceGuide";

describe("voiceGuide", () => {
  const sampleVoices = [
    { name: "Google US English", lang: "en-US", localService: false },
    { name: "Microsoft Heera", lang: "en-IN", localService: true },
    { name: "Microsoft Ravi", lang: "te-IN", localService: true },
    { name: "Google हिन्दी", lang: "hi-IN", localService: false },
    { name: "Microsoft Swara Natural", lang: "hi-IN", localService: true },
  ];

  it("prefers local exact-locale voices for en, te, and hi", () => {
    expect(selectBestVoice(sampleVoices, "en")?.lang).toBe("en-IN");
    expect(selectBestVoice(sampleVoices, "te")?.lang).toBe("te-IN");
    expect(selectBestVoice(sampleVoices, "hi")?.name).toBe(
      "Microsoft Swara Natural"
    );
  });

  it("falls back cleanly to same-language prefix or null when missing", () => {
    const englishOnly = [
      { name: "Samantha", lang: "en-US", localService: true },
    ];
    expect(selectBestVoice(englishOnly, "en")?.name).toBe("Samantha");
    expect(selectBestVoice(englishOnly, "te")).toBeNull();
    expect(selectBestVoice([], "hi")).toBeNull();
  });

  it("provides localized cues in English, Telugu, and Hindi for every stage", () => {
    const keys = Object.keys(VOICE_GUIDE_CUES) as VoiceGuideCueKey[];
    expect(keys).toContain("prep-left");
    expect(keys).toContain("prep-right");
    expect(keys).toContain("duochrome");
    expect(keys).toContain("near");
    expect(keys).toContain("astigmatism");
    expect(keys).toContain("complete");

    for (const key of keys) {
      expect(getVoiceGuideCue(key, "en").length).toBeGreaterThan(10);
      expect(getVoiceGuideCue(key, "te").length).toBeGreaterThan(10);
      expect(getVoiceGuideCue(key, "hi").length).toBeGreaterThan(10);
    }
  });

  it("enforces echo suppression during speech and 400 ms post-speech", () => {
    expect(shouldSuppressForEcho(1000, true, 0)).toBe(true);
    expect(shouldSuppressForEcho(1200, false, 1000)).toBe(true);
    expect(
      shouldSuppressForEcho(1000 + VOICE_GUIDE_POST_SPEECH_MS - 1, false, 1000)
    ).toBe(true);
    expect(
      shouldSuppressForEcho(1000 + VOICE_GUIDE_POST_SPEECH_MS, false, 1000)
    ).toBe(false);
    expect(shouldSuppressForEcho(500, false, 0)).toBe(false);
  });

  it("debounces spoken distance/squint nudges to max once per 8 seconds", () => {
    expect(shouldSpeakNudge(0, 1000)).toBe(true);
    expect(shouldSpeakNudge(1000, 1000 + VOICE_GUIDE_NUDGE_COOLDOWN_MS - 500)).toBe(
      false
    );
    expect(shouldSpeakNudge(1000, 1000 + VOICE_GUIDE_NUDGE_COOLDOWN_MS)).toBe(
      true
    );
  });
});
