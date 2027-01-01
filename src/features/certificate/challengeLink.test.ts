import { describe, expect, it } from "vitest";
import {
  buildChallengeUrl,
  parseChallengeParams,
  sanitizeChallengeText,
} from "./challengeLink";

describe("Viral Challenge Link Generator & Sanitizer", () => {
  it("builds and parses valid challenge links cleanly", () => {
    const url = buildChallengeUrl({
      origin: "https://opti-ai-vision.netlify.app",
      rankBadgeText: "EAGLE NEBULA",
      by: "Mani",
      acuity: "6/6 · 20/20",
    });
    expect(url).toContain("challenge=EAGLE-NEBULA");
    expect(url).toContain("by=Mani");

    const parsed = parseChallengeParams(new URL(url).search);
    expect(parsed).toEqual({
      rankSlug: "EAGLE-NEBULA",
      rankLabel: "EAGLE NEBULA",
      by: "Mani",
      acuity: "6/6",
    });
  });

  it("sanitizes XSS vectors and enforces length & rank allowlists", () => {
    expect(sanitizeChallengeText(`<script>alert("x")</script>`, 20)).not.toContain("<");
    expect(sanitizeChallengeText(`"hello'\\`, 20)).toBe("hello");

    const parsed = parseChallengeParams(
      "?challenge=EAGLE-NEBULA&by=<img+src=x>&acuity=javascript:alert(1)"
    );
    expect(parsed?.by).toBe("img src=x");
    expect(parsed?.acuity).toBe(""); // rejected non-acuity pattern

    expect(parseChallengeParams("?challenge=FAKE-RANK&by=Bob")).toBeNull();
  });
});
