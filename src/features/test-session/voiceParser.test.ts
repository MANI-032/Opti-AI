import { describe, expect, it } from "vitest";
import { parseVoiceAlternatives, parseVoiceCommand } from "./voiceParser";

describe("voice command parser", () => {
  it("parses core directional words case-insensitively", () => {
    expect(parseVoiceCommand("Up")).toMatchObject({ kind: "orientation", orientation: "up" });
    expect(parseVoiceCommand("DOWN!")).toMatchObject({ kind: "orientation", orientation: "down" });
    expect(parseVoiceCommand("left.")).toMatchObject({ kind: "orientation", orientation: "left" });
    expect(parseVoiceCommand("Right")).toMatchObject({ kind: "orientation", orientation: "right" });
  });

  it("maps Tumbling E visual shapes W / M / E / 3, punctuation, and Indian/global homophones", () => {
    // W -> up
    expect(parseVoiceCommand("W")).toMatchObject({ kind: "orientation", orientation: "up" });
    expect(parseVoiceCommand("W.")).toMatchObject({ kind: "orientation", orientation: "up" });
    expect(parseVoiceCommand("double u")).toMatchObject({ kind: "orientation", orientation: "up" });
    expect(parseVoiceCommand("double you")).toMatchObject({ kind: "orientation", orientation: "up" });
    expect(parseVoiceCommand("double")).toMatchObject({ kind: "orientation", orientation: "up" });
    expect(parseVoiceCommand("dub")).toMatchObject({ kind: "orientation", orientation: "up" });
    expect(parseVoiceCommand("dablu")).toMatchObject({ kind: "orientation", orientation: "up" });
    expect(parseVoiceCommand("letter w")).toMatchObject({ kind: "orientation", orientation: "up" });
    // M -> down
    expect(parseVoiceCommand("M")).toMatchObject({ kind: "orientation", orientation: "down" });
    expect(parseVoiceCommand("em")).toMatchObject({ kind: "orientation", orientation: "down" });
    expect(parseVoiceCommand("am")).toMatchObject({ kind: "orientation", orientation: "down" });
    expect(parseVoiceCommand("yam")).toMatchObject({ kind: "orientation", orientation: "down" });
    expect(parseVoiceCommand("letter m")).toMatchObject({ kind: "orientation", orientation: "down" });
    // 3 -> left
    expect(parseVoiceCommand("3")).toMatchObject({ kind: "orientation", orientation: "left" });
    expect(parseVoiceCommand("3.")).toMatchObject({ kind: "orientation", orientation: "left" });
    expect(parseVoiceCommand("three")).toMatchObject({ kind: "orientation", orientation: "left" });
    expect(parseVoiceCommand("tree")).toMatchObject({ kind: "orientation", orientation: "left" });
    expect(parseVoiceCommand("free")).toMatchObject({ kind: "orientation", orientation: "left" });
    expect(parseVoiceCommand("tri")).toMatchObject({ kind: "orientation", orientation: "left" });
    expect(parseVoiceCommand("number 3")).toMatchObject({ kind: "orientation", orientation: "left" });
    expect(parseVoiceCommand("number three")).toMatchObject({ kind: "orientation", orientation: "left" });
    // E -> right
    expect(parseVoiceCommand("E")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("ee")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("ea")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("ye")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("letter e")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("he")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("key")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("sea")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("see")).toMatchObject({ kind: "orientation", orientation: "right" });
  });

  it("handles directional speech-recognition homophones cleanly", () => {
    expect(parseVoiceCommand("write")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("rite")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("lift")).toMatchObject({ kind: "orientation", orientation: "left" });
  });

  it("prioritizes skip phrases BEFORE single-letter homophones", () => {
    expect(parseVoiceCommand("I can't see")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("cannot see it")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("can't see the E")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("cant see")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("skip")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("blurry")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("too blurry")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("next")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("pass")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("don't know")).toMatchObject({ kind: "skip" });
  });

  it("honors the latest command when user self-corrects mid-phrase", () => {
    expect(parseVoiceCommand("left no wait right")).toMatchObject({
      kind: "orientation",
      orientation: "right",
    });
    expect(parseVoiceCommand("E no wait 3")).toMatchObject({
      kind: "orientation",
      orientation: "left",
    });
    expect(parseVoiceCommand("W actually M")).toMatchObject({
      kind: "orientation",
      orientation: "down",
    });
    expect(parseVoiceCommand("letter e no double you")).toMatchObject({
      kind: "orientation",
      orientation: "up",
    });
    expect(parseVoiceCommand("hello testing")).toBeNull();
    expect(parseVoiceCommand("compass")).toBeNull();
    expect(parseVoiceCommand("")).toBeNull();
  });

  it("inspects multi-alternative arrays and prioritizes skip across all alternatives", () => {
    expect(parseVoiceAlternatives(["dub", "double you"], "acuity")).toMatchObject({
      kind: "orientation",
      orientation: "up",
    });
    expect(parseVoiceAlternatives(["uhh", "tri."], "acuity")).toMatchObject({
      kind: "orientation",
      orientation: "left",
    });
    expect(parseVoiceAlternatives(["see", "can't see"], "acuity")).toMatchObject({
      kind: "skip",
    });
    expect(parseVoiceAlternatives(["noise", "yam"], "near")).toMatchObject({
      kind: "orientation",
      orientation: "down",
    });
  });

  it("parses stage-aware voice commands for intermission, duochrome, and astigmatism", () => {
    expect(parseVoiceAlternatives(["start"], "intermission")).toMatchObject({
      kind: "action",
      value: "continue",
    });
    expect(parseVoiceAlternatives(["ready"], "intermission")).toMatchObject({
      kind: "action",
      value: "continue",
    });
    expect(parseVoiceAlternatives(["red."], "duochrome")).toMatchObject({
      kind: "duochrome",
      value: "red",
    });
    expect(parseVoiceAlternatives(["green"], "duochrome")).toMatchObject({
      kind: "duochrome",
      value: "green",
    });
    expect(parseVoiceAlternatives(["both equal"], "duochrome")).toMatchObject({
      kind: "duochrome",
      value: "equal",
    });
    expect(parseVoiceAlternatives(["all sharp"], "astigmatism")).toMatchObject({
      kind: "astigmatism_equal",
    });
    expect(parseVoiceAlternatives(["equal"], "astigmatism")).toMatchObject({
      kind: "astigmatism_equal",
    });
    expect(parseVoiceAlternatives(["W"], "complete")).toBeNull();
  });

  it("parses Telugu script and transliterated voice commands alongside English W/M/E/3", () => {
    expect(parseVoiceAlternatives(["పైకి"], "acuity")).toMatchObject({
      kind: "orientation",
      orientation: "up",
    });
    expect(parseVoiceAlternatives(["paiki"], "acuity")).toMatchObject({
      kind: "orientation",
      orientation: "up",
    });
    expect(parseVoiceAlternatives(["కిందికి"], "acuity")).toMatchObject({
      kind: "orientation",
      orientation: "down",
    });
    expect(parseVoiceAlternatives(["kinda"], "acuity")).toMatchObject({
      kind: "orientation",
      orientation: "down",
    });
    expect(parseVoiceAlternatives(["ఎడమ"], "acuity")).toMatchObject({
      kind: "orientation",
      orientation: "left",
    });
    expect(parseVoiceAlternatives(["yedama"], "acuity")).toMatchObject({
      kind: "orientation",
      orientation: "left",
    });
    expect(parseVoiceAlternatives(["కుడి"], "acuity")).toMatchObject({
      kind: "orientation",
      orientation: "right",
    });
    expect(parseVoiceAlternatives(["kudi"], "acuity")).toMatchObject({
      kind: "orientation",
      orientation: "right",
    });
    // Telugu skip priority over homophones
    expect(parseVoiceAlternatives(["see", "కనిపించడం లేదు"], "acuity")).toMatchObject({
      kind: "skip",
    });
    expect(parseVoiceAlternatives(["తెలియదు"], "acuity")).toMatchObject({
      kind: "skip",
    });
    // Telugu stage-aware commands
    expect(parseVoiceAlternatives(["ప్రారంభించు"], "intermission")).toMatchObject({
      kind: "action",
      value: "continue",
    });
    expect(parseVoiceAlternatives(["ఎరుపు"], "duochrome")).toMatchObject({
      kind: "duochrome",
      value: "red",
    });
    expect(parseVoiceAlternatives(["ఆకుపచ్చ"], "duochrome")).toMatchObject({
      kind: "duochrome",
      value: "green",
    });
    expect(parseVoiceAlternatives(["సమానం"], "duochrome")).toMatchObject({
      kind: "duochrome",
      value: "equal",
    });
    expect(parseVoiceAlternatives(["అన్నీ సమానం"], "astigmatism")).toMatchObject({
      kind: "astigmatism_equal",
    });
    // English W/M/E/3 still coexist cleanly
    expect(parseVoiceAlternatives(["W", "పైకి"], "acuity")).toMatchObject({
      kind: "orientation",
      orientation: "up",
    });
  });

  it("parses Hindi Devanagari and transliterated voice commands with skip priority", () => {
    expect(parseVoiceCommand("ऊपर")).toMatchObject({ kind: "orientation", orientation: "up" });
    expect(parseVoiceCommand("upar")).toMatchObject({ kind: "orientation", orientation: "up" });
    expect(parseVoiceCommand("नीचे")).toMatchObject({ kind: "orientation", orientation: "down" });
    expect(parseVoiceCommand("niche")).toMatchObject({ kind: "orientation", orientation: "down" });
    expect(parseVoiceCommand("बाएँ")).toMatchObject({ kind: "orientation", orientation: "left" });
    expect(parseVoiceCommand("बाएं")).toMatchObject({ kind: "orientation", orientation: "left" });
    expect(parseVoiceCommand("दाएँ")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("दाएं")).toMatchObject({ kind: "orientation", orientation: "right" });
    expect(parseVoiceCommand("दिखाई नहीं दे रहा")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("नहीं दिख रहा")).toMatchObject({ kind: "skip" });
    expect(parseVoiceCommand("nahi dikh raha")).toMatchObject({ kind: "skip" });
    expect(parseVoiceAlternatives(["शुरू"], "intermission")).toMatchObject({
      kind: "action",
      value: "continue",
    });
    expect(parseVoiceAlternatives(["लाल"], "duochrome")).toMatchObject({
      kind: "duochrome",
      value: "red",
    });
    expect(parseVoiceAlternatives(["हरा"], "duochrome")).toMatchObject({
      kind: "duochrome",
      value: "green",
    });
    expect(parseVoiceAlternatives(["बराबर"], "duochrome")).toMatchObject({
      kind: "duochrome",
      value: "equal",
    });
    expect(parseVoiceAlternatives(["सभी बराबर"], "astigmatism")).toMatchObject({
      kind: "astigmatism_equal",
    });
    // Coexistence with English W/M/E/3
    expect(parseVoiceAlternatives(["E", "दाएँ"], "acuity")).toMatchObject({
      kind: "orientation",
      orientation: "right",
    });
  });
});
