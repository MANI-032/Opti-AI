import { describe, expect, it } from "vitest";
import {
  buildCertificateShareText,
  getCertificateFilename,
  getCosmicTier,
} from "./cosmicTier";

describe("cosmic vision certificate tier engine", () => {
  it("maps best-eye LogMAR cleanly to positive encouraging space ranks", () => {
    expect(getCosmicTier(-0.1).title).toBe("EAGLE NEBULA · LASER FOCUS");
    expect(getCosmicTier(0.05).id).toBe("eagle-nebula");
    expect(getCosmicTier(0.18).title).toBe("ORBITAL CLARITY · SHARP VIEW");
    expect(getCosmicTier(0.4).title).toBe("STARLIGHT VOYAGER · CLEAR HORIZON");
    expect(getCosmicTier(0.95).title).toBe("DEEP SPACE EXPLORER · CHECK-UP READY");
  });

  it("formats deterministic PNG filenames and share copy", () => {
    expect(getCertificateFilename("2026-12-30T22:20:00.000Z")).toBe(
      "OptiAI-Vision-Card-2026-12-30.png"
    );
    const tier = getCosmicTier(0.0);
    const text = buildCertificateShareText({
      userName: "Mani",
      tier,
      odSph: "0.00 D",
      osSph: "−0.25 D",
      odAcuity: "20/20",
      osAcuity: "20/25",
    });
    expect(text).toContain("Mani's OptiAI Cosmic Vision Card");
    expect(text).toContain("EAGLE NEBULA");
    expect(text).toContain("https://opti-ai-vision.netlify.app");
  });
});
