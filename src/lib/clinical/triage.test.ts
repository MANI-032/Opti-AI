import { describe, expect, it } from "vitest";
import { evaluateClinicalTriage, exportClinicQueueCsv } from "./triage";
import { EMPTY_RED_FLAGS } from "@/features/safety/RedFlagTriage";

describe("automated traffic-light clinical triage", () => {
  it("assigns GREEN for normal binocular screening with no flags", () => {
    const res = evaluateClinicalTriage({
      leftLogMar: 0.0,
      rightLogMar: 0.08,
      asymmetryLogMar: 0.08,
      hasAstigmatismFlag: false,
      redFlags: EMPTY_RED_FLAGS,
    });
    expect(res.level).toBe("GREEN");
  });

  it("assigns AMBER for mild/moderate blur (0.12-0.50) or astigmatism flag", () => {
    expect(
      evaluateClinicalTriage({
        leftLogMar: 0.25,
        rightLogMar: 0.1,
        asymmetryLogMar: 0.15,
      }).level
    ).toBe("AMBER");

    expect(
      evaluateClinicalTriage({
        leftLogMar: 0.0,
        rightLogMar: 0.0,
        asymmetryLogMar: 0.0,
        hasAstigmatismFlag: true,
      }).level
    ).toBe("AMBER");
  });

  it("assigns RED for >0.50 LogMAR, >=0.30 asymmetry, Amsler distortion, or Red Flags", () => {
    expect(
      evaluateClinicalTriage({
        leftLogMar: 0.6,
        rightLogMar: 0.0,
        asymmetryLogMar: 0.6,
      }).level
    ).toBe("RED");

    expect(
      evaluateClinicalTriage({
        leftLogMar: 0.0,
        rightLogMar: 0.0,
        asymmetryLogMar: 0.0,
        amslerResult: {
          status: "distortion_flagged",
          leftEye: { allStraight: false, distortedCells: [{ row: 9, col: 9 }], affectedQuadrants: ["Superior-Left"] },
          rightEye: { allStraight: true, distortedCells: [], affectedQuadrants: [] },
          summary: "Flagged",
          completedAt: "2027-01-01T00:00:00.000Z",
        },
      }).level
    ).toBe("RED");

    expect(
      evaluateClinicalTriage({
        leftLogMar: 0.0,
        rightLogMar: 0.0,
        asymmetryLogMar: 0.0,
        redFlags: { ...EMPTY_RED_FLAGS, flashesOrFloaters: true },
      }).level
    ).toBe("RED");
  });

  it("exports clinic queue rows safely as escaped CSV", () => {
    const csv = exportClinicQueueCsv(
      [
        {
          id: "c1",
          tokenName: "Ramesh, K.",
          age: 42,
          phoneOrNotes: "Walk-in",
          screenedAt: "2027-01-01T10:00:00.000Z",
          triage: {
            level: "AMBER",
            headline: "Optometrist Check",
            actionSummary: "Routine",
            reasons: [],
          },
          odSph: "-1.00 D",
          osSph: "-0.75 D",
          odAcuity: "6/12",
          osAcuity: "6/9",
          pdMm: "63.0 mm",
          amsler: "normal",
          colorVision: "6/6",
        },
      ],
      "Sri Sai Opticals"
    );
    expect(csv).toContain("Sri Sai Opticals");
    expect(csv).toContain('"Ramesh, K."');
    expect(csv).toContain("AMBER");
  });
});
