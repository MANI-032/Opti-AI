import { describe, expect, it } from "vitest";
import {
  buildGoogleCalendarReminderUrl,
  generateEyeCheckReminderIcs,
  getFollowUpWindow,
} from "./reminderIcs";
import type { StoredSession } from "@/features/report/types";

function makeMockSession(): StoredSession {
  const createdAt = "2026-12-01T08:00:00.000Z";
  return {
    id: "optiai-test-90d",
    createdAt,
    telemetryMode: "webcam",
    targetDistanceCm: 100,
    pixelsPerMm: 3.78,
    calibratedDpr: 1,
    calibrationMethod: "card",
    diagonalInches: null,
    referenceFocalLocked: true,
    leftEye: {
      eye: "left",
      label: "Left Eye (OS)",
      estimate: {
        mean: 0.1,
        mode: 0.1,
        sd: 0.04,
        ciLow: 0.02,
        ciHigh: 0.18,
        ciHalfWidth: 0.08,
        entropyBits: 1.2,
        trialsCompleted: 12,
        converged: true,
        shouldStop: true,
        stopReason: "converged",
        medianReactionTimeMs: 880,
        hesitationCount: 0,
      },
      trials: [],
      compliance: {
        totalSamples: 10,
        inRangeSamples: 10,
        inRangeRatio: 1,
        meanDistanceCm: 100,
        distanceSdCm: 1,
        distancePauseCount: 0,
        squintPauseCount: 0,
        averageLightScore: 65,
        wrongEyeCoverSamples: 0,
      },
      completedAt: createdAt,
    },
    rightEye: {
      eye: "right",
      label: "Right Eye (OD)",
      estimate: {
        mean: 0.0,
        mode: 0.0,
        sd: 0.04,
        ciLow: -0.08,
        ciHigh: 0.08,
        ciHalfWidth: 0.08,
        entropyBits: 1.2,
        trialsCompleted: 12,
        converged: true,
        shouldStop: true,
        stopReason: "converged",
        medianReactionTimeMs: 880,
        hesitationCount: 0,
      },
      trials: [],
      compliance: {
        totalSamples: 10,
        inRangeSamples: 10,
        inRangeRatio: 1,
        meanDistanceCm: 100,
        distanceSdCm: 1,
        distancePauseCount: 0,
        squintPauseCount: 0,
        averageLightScore: 65,
        wrongEyeCoverSamples: 0,
      },
      completedAt: createdAt,
    },
    reliability: {
      overallScore: 92,
      label: "High",
      distanceScore: 38,
      antiSquintScore: 25,
      convergenceScore: 22,
      lightingScore: 7,
      notes: [],
    },
    assessment: {
      leftCategory: "Normal",
      rightCategory: "Normal",
      betterEyeCategory: "Normal",
      asymmetryLogMar: 0.1,
      hasAnisometropiaFlag: false,
      refractiveBracketLeft: "0.00 D to -0.25 D",
      refractiveBracketRight: "0.00 D",
      summaryHeadline: "Normal Distance Vision",
      recommendation: "Routine eye exam every 1-2 years.",
    },
  };
}

describe("3-month eye check calendar reminder", () => {
  it("computes +90 day follow-up window at 10:00-10:15 AM local time", () => {
    const { start, end } = getFollowUpWindow("2026-12-01T08:00:00.000Z", 90);
    expect(start.getFullYear()).toBe(2027);
    expect(start.getMonth()).toBe(2); // March (Dec 1 + 90d = Mar 1, 2027)
    expect(start.getDate()).toBe(1);
    expect(start.getHours()).toBe(10);
    expect(start.getMinutes()).toBe(0);
    expect(end.getHours()).toBe(10);
    expect(end.getMinutes()).toBe(15);
  });

  it("generates a valid RFC 5545 .ics file with VALARM and OptiAI details", () => {
    const session = makeMockSession();
    const ics = generateEyeCheckReminderIcs(session);

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("VERSION:2.0");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("SUMMARY:OptiAI — 3-Month Eyesight Follow-Up Check");
    expect(ics).toContain("DTSTART:20270301T100000");
    expect(ics).toContain("DTEND:20270301T101500");
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("TRIGGER:-P1D");
    expect(ics).toContain("END:VALARM");
    expect(ics).toContain("https://opti-ai-vision.netlify.app");
    expect(ics).toContain("END:VCALENDAR");
  });

  it("builds a properly URL-encoded Google Calendar template link", () => {
    const session = makeMockSession();
    const url = buildGoogleCalendarReminderUrl(session);
    const parsed = new URL(url);

    expect(parsed.origin).toBe("https://calendar.google.com");
    expect(parsed.pathname).toBe("/calendar/render");
    expect(parsed.searchParams.get("action")).toBe("TEMPLATE");
    expect(parsed.searchParams.get("dates")).toBe("20270301T100000/20270301T101500");
    expect(parsed.searchParams.get("text")).toBe(
      "OptiAI — 3-Month Eyesight Follow-Up Check"
    );
    expect(parsed.searchParams.get("details")).toContain(
      "https://opti-ai-vision.netlify.app"
    );
  });
});
