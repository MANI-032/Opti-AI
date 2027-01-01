import { describe, expect, it } from "vitest";
import {
  formatRemoteCommandLabel,
  normalizeRemoteCommand,
  sanitizeRemoteStageState,
} from "./types";
import {
  getLastRemoteStageState,
  publishRemoteMessage,
  subscribeRemoteSession,
  type RemoteMessage,
} from "./sessionBus";

describe("multi-stage remote protocol & sync", () => {
  it("normalizes structured RemoteCommands and legacy bare directional strings", () => {
    expect(normalizeRemoteCommand("up")).toEqual({ type: "direction", value: "up" });
    expect(normalizeRemoteCommand("skip")).toEqual({ type: "direction", value: "skip" });
    expect(normalizeRemoteCommand({ type: "direction", value: "left" })).toEqual({
      type: "direction",
      value: "left",
    });
    expect(normalizeRemoteCommand({ type: "action", value: "continue" })).toEqual({
      type: "action",
      value: "continue",
    });
    expect(normalizeRemoteCommand({ type: "duochrome", value: "red" })).toEqual({
      type: "duochrome",
      value: "red",
    });
    expect(normalizeRemoteCommand({ type: "astigmatism_equal" })).toEqual({
      type: "astigmatism_equal",
    });
    expect(normalizeRemoteCommand({ type: "astigmatism_toggle", angle: 195 })).toEqual({
      type: "astigmatism_toggle",
      angle: 15,
    });
    expect(normalizeRemoteCommand({ type: "astigmatism_submit" })).toEqual({
      type: "astigmatism_submit",
    });
    expect(normalizeRemoteCommand({ type: "sync_request" })).toEqual({
      type: "sync_request",
    });
    expect(normalizeRemoteCommand({ type: "bogus" })).toBeNull();
  });

  it("sanitizes stage state payloads cleanly across all screening stages", () => {
    const clean = sanitizeRemoteStageState({
      stage: "astigmatism",
      title: "  Astigmatism Dial ",
      instruction: "Tap darker lines",
      astigmatismSelected: [180, 90, 15, 90, -15],
    });
    expect(clean).toEqual({
      stage: "astigmatism",
      title: "Astigmatism Dial",
      instruction: "Tap darker lines",
      astigmatismSelected: [0, 15, 90, 165],
    });

    const intermission = sanitizeRemoteStageState({
      stage: "intermission",
      title: "Switch to Right Eye",
      instruction: "Cover your Left Eye",
      ctaLabel: "Start Right Eye (OD)",
    });
    expect(intermission?.ctaLabel).toBe("Start Right Eye (OD)");

    const colorState = sanitizeRemoteStageState({
      stage: "color",
      title: "Color Vision Check",
      instruction: "Pick the number shown (~60 cm).",
      guardrailPaused: true,
      guardrailCue: "Move back 18 cm",
    });
    expect(colorState?.stage).toBe("color");
    expect(colorState?.guardrailPaused).toBe(true);
    expect(colorState?.guardrailCue).toBe("Move back 18 cm");

    const amslerState = sanitizeRemoteStageState({
      stage: "amsler",
      title: "Amsler Grid · Left Eye (1/2)",
      instruction: "Complete on main screen (~35 cm).",
      guardrailPaused: true,
      guardrailCue: "Move closer to 35 cm",
    });
    expect(amslerState?.stage).toBe("amsler");
    expect(amslerState?.guardrailCue).toBe("Move closer to 35 cm");

    expect(sanitizeRemoteStageState({ stage: "invalid" })).toBeNull();
  });

  it("hydrates newly connected phone subscribers with the latest stage state (sync_request flow)", () => {
    const sessionId = "OPT-SYNC1";
    const states: RemoteMessage[] = [];

    publishRemoteMessage(sessionId, {
      type: "state",
      sessionId,
      stageState: {
        stage: "duochrome",
        title: "Red–Green Check · Right Eye (2/2)",
        instruction: "Which side looks sharper?",
        progress: "Eye 2 / 2",
      },
      timestamp: Date.now(),
    });

    const unsub = subscribeRemoteSession(sessionId, "phone", (msg) => {
      if (msg.type === "state") states.push(msg);
    });
    unsub();

    expect(states[0]?.stageState?.stage).toBe("duochrome");
    expect(states[0]?.stageState?.title).toContain("Right Eye");
    expect(getLastRemoteStageState(sessionId).stage).toBe("duochrome");

    publishRemoteMessage(sessionId, {
      type: "state",
      sessionId,
      stageState: {
        stage: "complete",
        title: "Screening Complete!",
        instruction: "View your Power Card.",
      },
      timestamp: Date.now(),
    });
    expect(getLastRemoteStageState(sessionId).stage).toBe("complete");
    expect(formatRemoteCommandLabel({ type: "duochrome", value: "green" })).toBe(
      "Green Sharper"
    );
  });
});
