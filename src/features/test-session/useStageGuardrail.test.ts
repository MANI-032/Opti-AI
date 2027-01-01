import { describe, expect, it } from "vitest";
import { formatGuardrailCue } from "./useStageGuardrail";

describe("formatGuardrailCue", () => {
  it("formats default distance cues for primary and acuity stages", () => {
    expect(
      formatGuardrailCue({
        pauseReason: "too-close",
        liveDistanceCm: 120,
        targetDistanceCm: 160,
      })
    ).toBe("Step back 40 cm");
    expect(
      formatGuardrailCue({
        pauseReason: "too-far",
        liveDistanceCm: 195,
        targetDistanceCm: 160,
      })
    ).toBe("Move closer 35 cm");
    expect(
      formatGuardrailCue({
        pauseReason: "squinting",
        liveDistanceCm: 160,
        targetDistanceCm: 160,
      })
    ).toBe("Relax your eyes — avoid squinting");
    expect(
      formatGuardrailCue({
        pauseReason: "no-face",
        liveDistanceCm: null,
        targetDistanceCm: 160,
      })
    ).toBe("Center your face in the webcam");
    expect(
      formatGuardrailCue({
        pauseReason: null,
        liveDistanceCm: 160,
        targetDistanceCm: 160,
      })
    ).toBeUndefined();
  });

  it("supports exact custom cues for Color Vision (60 cm) and Amsler Grid (35 cm)", () => {
    expect(
      formatGuardrailCue({
        pauseReason: "too-close",
        liveDistanceCm: 42,
        targetDistanceCm: 60,
        tooCloseCue: (deltaCm) => `Move back ${deltaCm} cm`,
        tooFarCue: (deltaCm) => `Move closer ${deltaCm} cm`,
      })
    ).toBe("Move back 18 cm");
    expect(
      formatGuardrailCue({
        pauseReason: "too-far",
        liveDistanceCm: 82,
        targetDistanceCm: 60,
        tooCloseCue: (deltaCm) => `Move back ${deltaCm} cm`,
        tooFarCue: (deltaCm) => `Move closer ${deltaCm} cm`,
      })
    ).toBe("Move closer 22 cm");

    expect(
      formatGuardrailCue({
        pauseReason: "too-close",
        liveDistanceCm: 22,
        targetDistanceCm: 35,
        tooCloseCue: () => "Move back slightly to 35 cm",
        tooFarCue: () => "Move closer to 35 cm",
      })
    ).toBe("Move back slightly to 35 cm");
    expect(
      formatGuardrailCue({
        pauseReason: "too-far",
        liveDistanceCm: 52,
        targetDistanceCm: 35,
        tooCloseCue: () => "Move back slightly to 35 cm",
        tooFarCue: () => "Move closer to 35 cm",
      })
    ).toBe("Move closer to 35 cm");
  });
});
