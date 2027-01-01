import { describe, expect, it } from "vitest";
import {
  classifyBlinkStrain,
  computeBlinkMetrics,
  createBlinkDetectorState,
  processBlinkSample,
} from "./blinkMath";

describe("Blink-Rate Hysteresis & Strain Classifier", () => {
  it("counts distinct blinks cleanly without double-counting mid-blink jitter", () => {
    let state = createBlinkDetectorState();
    const samples = [
      { timestampMs: 0, blinkLeft: 0.1, blinkRight: 0.1 },
      { timestampMs: 60, blinkLeft: 0.65, blinkRight: 0.7 }, // close
      { timestampMs: 100, blinkLeft: 0.48, blinkRight: 0.45 }, // jitter (still closed hysteresis)
      { timestampMs: 140, blinkLeft: 0.72, blinkRight: 0.68 }, // still closed
      { timestampMs: 220, blinkLeft: 0.12, blinkRight: 0.15 }, // open -> blink #1
      { timestampMs: 260, blinkLeft: 0.6, blinkRight: 0.6 }, // too rapid refractory
      { timestampMs: 310, blinkLeft: 0.1, blinkRight: 0.1 }, // ignored (<160ms since last)
      { timestampMs: 3000, blinkLeft: 0.7, blinkRight: 0.7 }, // close #2
      { timestampMs: 3180, blinkLeft: 0.1, blinkRight: 0.1 }, // open -> blink #2
    ];

    let detected = 0;
    for (const s of samples) {
      const out = processBlinkSample(state, s);
      state = out.state;
      if (out.blinkDetected) detected += 1;
    }

    expect(detected).toBe(2);
    expect(state.blinkTimestampsMs).toHaveLength(2);
  });

  it("supports EAR fallback when blendshapes are absent", () => {
    let state = createBlinkDetectorState();
    state = processBlinkSample(state, { timestampMs: 0, earMean: 0.28 }).state;
    state = processBlinkSample(state, { timestampMs: 100, earMean: 0.14 }).state;
    const opened = processBlinkSample(state, { timestampMs: 260, earMean: 0.26 });
    expect(opened.blinkDetected).toBe(true);
  });

  it("computes BPM, average interval, and classifies strain levels accurately", () => {
    const timestamps = Array.from({ length: 18 }, (_, i) => i * 3300);
    const metrics = computeBlinkMetrics(timestamps, 60_000);
    expect(metrics.blinkCount).toBe(18);
    expect(metrics.bpm).toBe(18);
    expect(metrics.avgIntervalSec).toBeCloseTo(3.3, 1);
    expect(metrics.strain.level).toBe("healthy");

    expect(classifyBlinkStrain(12, 60).level).toBe("mild");
    expect(classifyBlinkStrain(7, 60).level).toBe("high");
    expect(classifyBlinkStrain(0, 2).level).toBe("insufficient");
  });
});
