import { describe, expect, it } from "vitest";
import { parseVoiceCommand } from "./voiceParser";

describe("voice command parser", () => {
  it("parses core directional words case-insensitively", () => {
    expect(parseVoiceCommand("Up")).toMatchObject({ kind: "orientation", orientation: "up" });
    expect(parseVoiceCommand("DOWN!")).toMatchObject({ kind: "orientation", orientation: "down" });
    expect(parseVoiceCommand("left.")).toMatchObject({ kind: "orientation", orientation: "left" });
    expect(parseVoiceCommand("Right")).toMatchObject({ kind: "orientation", orientation: "right" });
  });

  it("handles common speech-recognition homophones cleanly", () => {
    expect(parseVoiceCommand("write")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("rite")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("lift")).toMatchObject({ kind: "orientation", orientation: "left" });
  });

  it("parses skip phrases and keywords", () => {
    expect(parseVoiceCommand("skip")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("I can't see it")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("too blurry")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("don't know")).toMatchObject({ kind: "skip" });
  });

  it("honors the latest command when user self-corrects mid-phrase", () => {
    expect(parseVoiceCommand("left no wait right")).toMatchObject({
      kind: "orientation",
      orientation: "right",
    });
    expect(parseVoiceCommand("hello testing")).toBeNull();
    expect(parseVoiceCommand("")).toBeNull();
  });
});
