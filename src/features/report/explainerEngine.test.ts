import { describe, expect, it } from "vitest";
import {
  answerExplainerQuestion,
  matchExplainerTopic,
  type ExplainerContext,
} from "./explainerEngine";

describe("Trilingual Ask OptiAI Explainer Engine", () => {
  const myopeCtx: ExplainerContext = {
    odSph: -2.25,
    osSph: -1.0,
    odAcuity: "6/30",
    osAcuity: "6/15",
    asymmetryLogMar: 0.3,
    contrastCategory: "Good",
    astigmatismLabel: "Flagged (90°)",
    amslerStatus: "normal",
    colorCategory: "Normal Color Vision",
    reliabilityPct: 92,
  };

  it("routes English, Telugu, and Hindi keywords cleanly", () => {
    expect(matchExplainerTopic("Why are my left and right eyes different?")).toBe("asymmetry");
    expect(matchExplainerTopic("నా ఎడమ మరియు కుడి కళ్ళు ఎందుకు వేరుగా")).toBe("asymmetry");
    expect(matchExplainerTopic("मेरी दोनों आँखों में अंतर")).toBe("asymmetry");
    expect(matchExplainerTopic("Do I need blue-light lenses?")).toBe("lenses");
    expect(matchExplainerTopic("బ్లూ లైట్ లెన్స్")).toBe("lenses");
    expect(matchExplainerTopic("हाई-इंडेक्स लेंस")).toBe("lenses");
    expect(matchExplainerTopic("What should I ask my doctor?")).toBe("questions");
  });

  it("produces grounded personalized answers in EN, TE, and HI", () => {
    const enPower = answerExplainerQuestion("power", myopeCtx, "en");
    expect(enPower).toContain("−2.25 D");
    expect(enPower).toContain("nearsightedness");

    const teAsym = answerExplainerQuestion("asymmetry", myopeCtx, "te");
    expect(teAsym).toContain("1.25 D");

    const hiLenses = answerExplainerQuestion("lenses", myopeCtx, "hi");
    expect(hiLenses).toContain("1.60 Mid-Index");

    const hyperopeCtx: ExplainerContext = { ...myopeCtx, odSph: 1.75, osSph: 1.5 };
    expect(answerExplainerQuestion("power", hyperopeCtx, "en")).toContain("farsightedness");
  });
});
