import { describe, expect, it } from "vitest";
import { QuestEngine, psychometricWeibull } from "./quest";

/** Deterministic Mulberry32 PRNG for reproducible Monte Carlo validation. */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("Bayesian QUEST adaptive psychophysics engine", () => {
  it("initializes an 81-point LogMAR grid (-0.30 to +1.30 step 0.02) with normalized Gaussian prior", () => {
    const engine = new QuestEngine();
    expect(engine.grid.length).toBe(81);
    expect(engine.grid[0]).toBeCloseTo(-0.3, 6);
    expect(engine.grid[engine.grid.length - 1]).toBeCloseTo(1.3, 6);

    const posterior = engine.getPosterior();
    const mass = posterior.reduce((acc, p) => acc + p.probability, 0);
    expect(mass).toBeCloseTo(1, 9);

    const estimate = engine.getEstimate();
    expect(estimate.mode).toBeCloseTo(0.2, 4);
    expect(estimate.shouldStop).toBe(false);
  });

  it("evaluates the 4-AFC Weibull psychometric function monotonically", () => {
    const low = psychometricWeibull(-1.0, 0.2, 0.25, 0.02, 3.5);
    const atThreshold = psychometricWeibull(0.2, 0.2, 0.25, 0.02, 3.5);
    const high = psychometricWeibull(1.2, 0.2, 0.25, 0.02, 3.5);

    expect(low).toBeCloseTo(0.25, 3);
    expect(atThreshold).toBeCloseTo(0.98 - 0.73 * Math.exp(-1), 5);
    expect(high).toBeCloseTo(0.98, 3);
    expect(low).toBeLessThan(atThreshold);
    expect(atThreshold).toBeLessThan(high);
  });

  it("respects minTrials, posterior SD target, and maxTrials stopping rules", () => {
    const engine = new QuestEngine({ minTrials: 12, maxTrials: 22, targetSd: 0.04 });
    for (let i = 0; i < 11; i++) {
      const s = engine.nextStimulus();
      engine.update(s, s >= 0.0, 1100);
      expect(engine.getEstimate().shouldStop).toBe(false);
    }

    while (!engine.getEstimate().shouldStop) {
      const s = engine.nextStimulus();
      engine.update(s, s >= 0.0, 1100);
    }

    const final = engine.getEstimate();
    expect(final.trialsCompleted).toBeGreaterThanOrEqual(12);
    expect(final.trialsCompleted).toBeLessThanOrEqual(22);
    expect(final.ciLow).toBeLessThan(final.mean);
    expect(final.ciHigh).toBeGreaterThan(final.mean);
  });

  it("flags abnormally slow hesitation trials via median + MAD latency analysis", () => {
    const engine = new QuestEngine();
    const rts = [950, 1020, 990, 1050, 1010, 6800, 980];
    rts.forEach((rt, idx) => {
      const s = engine.nextStimulus();
      engine.update(s, idx % 2 === 0, rt);
    });

    const trials = engine.getTrials();
    expect(trials[5]?.isHesitation).toBe(true);
    expect(trials[0]?.isHesitation).toBe(false);
    expect(engine.getEstimate().hesitationCount).toBe(1);
  });

  it("converges with MAE < 0.06 LogMAR across 20 Monte Carlo runs each at 0.00, 0.30, and 0.70 LogMAR", () => {
    const trueThresholds = [0.0, 0.3, 0.7];
    const runsPerThreshold = 20;
    const rng = createSeededRng(20261226);

    for (const trueThreshold of trueThresholds) {
      let absErrorSum = 0;

      for (let run = 0; run < runsPerThreshold; run++) {
        const engine = new QuestEngine();
        while (!engine.getEstimate().shouldStop) {
          const stimulus = engine.nextStimulus(rng);
          const pCorrect = psychometricWeibull(
            stimulus,
            trueThreshold,
            engine.config.gamma,
            engine.config.delta,
            engine.config.beta,
            engine.config.epsilon
          );
          const correct = rng() < pCorrect;
          engine.update(stimulus, correct, 900 + rng() * 500);
        }

        const estimate = engine.getEstimate();
        absErrorSum += Math.abs(estimate.mean - trueThreshold);
      }

      const mae = absErrorSum / runsPerThreshold;
      expect(mae, `MAE at true threshold ${trueThreshold.toFixed(2)}`).toBeLessThan(0.06);
    }
  });
});
