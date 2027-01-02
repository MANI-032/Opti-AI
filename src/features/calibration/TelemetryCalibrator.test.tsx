import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/lib/i18n/LanguageProvider";
import { TelemetryCalibrator } from "./TelemetryCalibrator";
import type { ScreenCalibration, VisionTelemetryState } from "./types";

const MOCK_SCREEN: ScreenCalibration = {
  boxWidthCssPx: 476,
  pixelsPerMm: 5.56,
  physicalPixelsPerMm: 5.56,
  ppi: 141,
  calibratedDpr: 1,
  calibrationMethod: "screen-diagonal",
  diagonalInches: 15.6,
  calibratedAt: "2027-01-02T00:00:00.000Z",
};

const READY_TELEMETRY: VisionTelemetryState = {
  status: "ready",
  errorMessage: null,
  faceDetected: true,
  distanceCm: 100,
  rawDistanceCm: 100,
  irisDiameterPx: 22,
  focalLengthPx: 540,
  ambientLightScore: 78,
  ambientLightStatus: "optimal",
  meanLuma: 132,
  isSquinting: false,
  squintScoreLeft: 0.05,
  squintScoreRight: 0.05,
  earLeft: 0.28,
  earRight: 0.28,
  coveredEye: "none",
  fps: 24,
  videoWidth: 640,
  videoHeight: 480,
};

function renderStep2(mode: "webcam" | "manual-fallback"): string {
  const videoRef = { current: null };
  return renderToStaticMarkup(
    <LanguageProvider>
      <TelemetryCalibrator
        screenCalibration={MOCK_SCREEN}
        telemetryMode={mode}
        onChangeMode={vi.fn()}
        targetDistanceCm={160}
        lockedDistanceCm={160}
        distanceOverrideActive={false}
        onChangeTargetDistance={vi.fn()}
        onResetLockedDistance={vi.fn()}
        manualDistanceCm={160}
        onChangeManualDistance={vi.fn()}
        includeContrast
        onToggleContrast={vi.fn()}
        includeAstigmatism
        onToggleAstigmatism={vi.fn()}
        includeRefraction
        onToggleRefraction={vi.fn()}
        includePd={false}
        onTogglePd={vi.fn()}
        includeAmsler={false}
        onToggleAmsler={vi.fn()}
        includeColor={false}
        onToggleColor={vi.fn()}
        optotypeKind="tumbling-e"
        onChangeOptotypeKind={vi.fn()}
        crowdedMode={false}
        onToggleCrowdedMode={vi.fn()}
        ageBracket="under-40"
        onChangeAgeBracket={vi.fn()}
        blurSymptom="far"
        onChangeBlurSymptom={vi.fn()}
        phoneConnected={false}
        onOpenRemoteModal={vi.fn()}
        videoRef={videoRef}
        telemetry={READY_TELEMETRY}
        focalCalibration={null}
        onLockReference={() => true}
        onRetryCamera={vi.fn()}
        onBack={vi.fn()}
        onStartTest={vi.fn()}
      />
    </LanguageProvider>
  );
}

const DISTANCE_CHIP_BUTTON_RE =
  /<button[^>]*>\s*(?:80\s*cm|100\s*cm|150\s*cm|2\s*m|3\s*m)\s*<\/button>/i;

describe("TelemetryCalibrator locked distance guard", () => {
  it("renders Locked Distance card with zero 80/100/150/2m/3m chips in Live Webcam mode", () => {
    const html = renderStep2("webcam");
    expect(html).toContain("Locked Distance: 160 cm (1.6 m)");
    expect(html).toContain("Advanced: Small Room Override");
    expect(html).not.toMatch(DISTANCE_CHIP_BUTTON_RE);
    expect(html).not.toContain("Small room distance override in cm");
    expect(html).not.toContain("Test distance");
    expect(html).not.toContain("Adjust position");
  });

  it("renders Locked Distance card with zero 80/100/150/2m/3m chips in Manual Distance mode", () => {
    const html = renderStep2("manual-fallback");
    expect(html).toContain("Locked Distance: 160 cm (1.6 m)");
    expect(html).toContain("Sit 160 cm (1.6 m) from your screen");
    expect(html).toContain("Advanced: Small Room Override");
    expect(html).not.toMatch(DISTANCE_CHIP_BUTTON_RE);
    expect(html).not.toContain("Small room distance override in cm");
    expect(html).not.toContain("Test distance");
    expect(html).not.toContain("Adjust position");
  });
});
