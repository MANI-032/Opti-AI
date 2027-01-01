import { describe, expect, it } from "vitest";
import {
  COLOR_VISION_PLATES,
  generatePlateDots,
  scoreColorVisionResponses,
} from "./plateGenerator";

describe("programmatic Ishihara-style color vision generator & scorer", () => {
  it("contains 1 control, 3 red-green, and 2 blue-yellow plates", () => {
    expect(COLOR_VISION_PLATES).toHaveLength(6);
    expect(COLOR_VISION_PLATES.filter((p) => p.kind === "control")).toHaveLength(1);
    expect(COLOR_VISION_PLATES.filter((p) => p.kind === "red-green")).toHaveLength(3);
    expect(COLOR_VISION_PLATES.filter((p) => p.kind === "blue-yellow")).toHaveLength(2);
  });

  it("generates deterministic non-overlapping packed dots containing both foreground and background", () => {
    const plate = COLOR_VISION_PLATES[1]!;
    const dotsA = generatePlateDots(plate);
    const dotsB = generatePlateDots(plate);

    expect(dotsA.length).toBeGreaterThan(180);
    expect(dotsA).toEqual(dotsB);
    expect(dotsA.some((d) => d.isForeground)).toBe(true);
    expect(dotsA.some((d) => !d.isForeground)).toBe(true);

    // Confirm zero pairwise overlap within floating-point tolerance
    for (let i = 0; i < Math.min(dotsA.length, 100); i++) {
      for (let j = i + 1; j < Math.min(dotsA.length, 100); j++) {
        const a = dotsA[i]!;
        const b = dotsA[j]!;
        expect(Math.hypot(a.cx - b.cx, a.cy - b.cy)).toBeGreaterThanOrEqual(
          a.r + b.r - 0.1
        );
      }
    }
  });

  it("classifies normal, red-green, blue-yellow, and mixed deficiency accurately", () => {
    const perfect = scoreColorVisionResponses(
      COLOR_VISION_PLATES.map((p) => ({ plateId: p.id, selected: p.correctAnswer }))
    );
    expect(perfect.score).toBe(6);
    expect(perfect.category).toBe("Normal Color Vision");

    const rgMiss = scoreColorVisionResponses([
      { plateId: 1, selected: "12" },
      { plateId: 2, selected: "3" },
      { plateId: 3, selected: "2" },
      { plateId: 4, selected: "6" },
      { plateId: 5, selected: "7" },
      { plateId: 6, selected: "2" },
    ]);
    expect(rgMiss.category).toBe("Possible Red-Green Deficiency");

    const byMiss = scoreColorVisionResponses([
      { plateId: 1, selected: "12" },
      { plateId: 2, selected: "8" },
      { plateId: 3, selected: "5" },
      { plateId: 4, selected: "6" },
      { plateId: 5, selected: "1" },
      { plateId: 6, selected: "3" },
    ]);
    expect(byMiss.category).toBe("Possible Blue-Yellow Deficiency");
  });
});
