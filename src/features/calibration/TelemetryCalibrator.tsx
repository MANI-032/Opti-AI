"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Glasses,
  Grid3x3,
  Loader2,
  Lock,
  Palette,
  RefreshCw,
  Ruler,
  Smartphone,
  Sparkles,
  SunMedium,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useVoiceGuide } from "@/lib/audio/useVoiceGuide";
import type { AgeBracket, BlurSymptom } from "@/lib/clinical/diopterEstimator";
import type { OptotypeKind } from "@/lib/optics/crowding";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import {
  getMinRenderableLogMar,
  getRecommendedDistanceCm,
  logMarToSnellen,
} from "@/lib/optics";
import {
  DISTANCE_TOLERANCE_RATIO,
  REFERENCE_LOCK_DISTANCE_CM,
  type FocalCalibration,
  type ScreenCalibration,
  type TelemetryMode,
  type VisionTelemetryState,
} from "./types";
import { DistanceCorridor3D } from "./DistanceCorridor3D";

interface TelemetryCalibratorProps {
  screenCalibration: ScreenCalibration;
  telemetryMode: TelemetryMode;
  onChangeMode: (mode: TelemetryMode) => void;
  targetDistanceCm: number;
  lockedDistanceCm?: number;
  distanceOverrideActive?: boolean;
  onChangeTargetDistance: (cm: number) => void;
  onResetLockedDistance?: () => void;
  manualDistanceCm: number;
  onChangeManualDistance: (cm: number) => void;
  includeContrast: boolean;
  onToggleContrast: (val: boolean) => void;
  includeAstigmatism: boolean;
  onToggleAstigmatism: (val: boolean) => void;
  includeRefraction: boolean;
  onToggleRefraction: (val: boolean) => void;
  includePd: boolean;
  onTogglePd: (val: boolean) => void;
  includeAmsler: boolean;
  onToggleAmsler: (val: boolean) => void;
  includeColor: boolean;
  onToggleColor: (val: boolean) => void;
  optotypeKind: OptotypeKind;
  onChangeOptotypeKind: (val: OptotypeKind) => void;
  crowdedMode: boolean;
  onToggleCrowdedMode: (val: boolean) => void;
  ageBracket: AgeBracket;
  onChangeAgeBracket: (val: AgeBracket) => void;
  blurSymptom: BlurSymptom;
  onChangeBlurSymptom: (val: BlurSymptom) => void;
  phoneConnected: boolean;
  onOpenRemoteModal: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  telemetry: VisionTelemetryState;
  focalCalibration: FocalCalibration | null;
  onLockReference: () => boolean;
  onRetryCamera: () => void;
  onBack: () => void;
  onStartTest: () => void;
}

export function TelemetryCalibrator({
  screenCalibration,
  telemetryMode,
  onChangeMode,
  targetDistanceCm,
  lockedDistanceCm,
  distanceOverrideActive = false,
  onChangeTargetDistance,
  onResetLockedDistance,
  manualDistanceCm,
  onChangeManualDistance,
  includeContrast,
  onToggleContrast,
  includeAstigmatism,
  onToggleAstigmatism,
  includeRefraction,
  onToggleRefraction,
  includePd,
  onTogglePd,
  includeAmsler,
  onToggleAmsler,
  includeColor,
  onToggleColor,
  optotypeKind,
  onChangeOptotypeKind,
  crowdedMode,
  onToggleCrowdedMode,
  ageBracket,
  onChangeAgeBracket,
  blurSymptom,
  onChangeBlurSymptom,
  phoneConnected,
  onOpenRemoteModal,
  videoRef,
  telemetry,
  focalCalibration,
  onLockReference,
  onRetryCamera,
  onBack,
  onStartTest,
}: TelemetryCalibratorProps) {
  const { lang, t } = useLanguage();
  const voiceGuide = useVoiceGuide(lang);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showDistanceOverride, setShowDistanceOverride] = useState(false);
  const [faceWaitExpired, setFaceWaitExpired] = useState(false);
  const effectiveLockedCm = lockedDistanceCm ?? targetDistanceCm;

  // Never trap users at 160 cm in a dim room: unlock Start after 3 s if face hasn't locked
  useEffect(() => {
    const waitingForFace =
      telemetryMode === "webcam" &&
      telemetry.status === "ready" &&
      !telemetry.faceDetected;
    if (!waitingForFace) {
      queueMicrotask(() => setFaceWaitExpired(false));
      return;
    }
    const timer = window.setTimeout(() => {
      setFaceWaitExpired(true);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [telemetryMode, telemetry.status, telemetry.faceDetected]);
  const [lockMessage, setLockMessage] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  const minAllowedCm = targetDistanceCm * (1 - DISTANCE_TOLERANCE_RATIO);
  const maxAllowedCm = targetDistanceCm * (1 + DISTANCE_TOLERANCE_RATIO);
  const distanceInRange =
    telemetry.distanceCm !== null &&
    telemetry.distanceCm >= minAllowedCm &&
    telemetry.distanceCm <= maxAllowedCm;
  const lightGood =
    telemetry.ambientLightStatus === "optimal" ||
    telemetry.ambientLightStatus === "dim";

  // Live face-positioning ring status + 3-word calm cue (localized EN / Telugu)
  let ringTone: "neutral" | "amber" | "emerald" = "neutral";
  let ringCue = t.calibration.cuePosition;
  if (telemetry.status === "ready") {
    if (!telemetry.faceDetected || telemetry.faceCentered === false || telemetry.distanceCm === null) {
      ringTone = "amber";
      ringCue = t.calibration.cueCenter;
    } else if (telemetry.isSquinting) {
      ringTone = "amber";
      ringCue = t.calibration.cueRelaxEyes;
    } else if (telemetry.distanceCm < minAllowedCm) {
      const diff = Math.max(1, Math.round(targetDistanceCm - telemetry.distanceCm));
      ringTone = "amber";
      ringCue = `${t.calibration.cueMoveBackPrefix}${diff}${t.calibration.cueMoveBackSuffix}`;
    } else if (telemetry.distanceCm > maxAllowedCm) {
      const diff = Math.max(1, Math.round(telemetry.distanceCm - targetDistanceCm));
      ringTone = "amber";
      ringCue = `${t.calibration.cueMoveCloserPrefix}${diff}${t.calibration.cueMoveCloserSuffix}`;
    } else if (telemetry.ambientLightStatus === "dark") {
      ringTone = "amber";
      ringCue = t.calibration.cueAddLight;
    } else if (telemetry.ambientLightStatus === "glare") {
      ringTone = "amber";
      ringCue = t.calibration.cueReduceGlare;
    } else {
      ringTone = "emerald";
      ringCue = t.calibration.cuePerfect;
    }
  }

  const ringBorderClass =
    ringTone === "emerald"
      ? "border-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.45)]"
      : ringTone === "amber"
        ? "border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.35)]"
        : "border-white/50";

  const cuePillClass =
    ringTone === "emerald"
      ? "bg-emerald-600 text-white"
      : ringTone === "amber"
        ? "bg-amber-500 text-slate-950"
        : "bg-slate-900/75 text-white";

  const handleLockClick = () => {
    const ok = onLockReference();
    if (ok) {
      setLockMessage({
        kind: "ok",
        text: `Lens locked at ${REFERENCE_LOCK_DISTANCE_CM} cm reference.`,
      });
    } else {
      setLockMessage({
        kind: "error",
        text: "Face the camera steadily before locking.",
      });
    }
  };

  const canStart =
    telemetryMode === "manual-fallback"
      ? manualDistanceCm >= 40 && manualDistanceCm <= 300
      : telemetry.status === "ready" && (telemetry.faceDetected || faceWaitExpired);

  const activeDistanceCm =
    telemetryMode === "manual-fallback" ? manualDistanceCm : targetDistanceCm;
  const recommendedCm = getRecommendedDistanceCm(
    screenCalibration.physicalPixelsPerMm,
    0,
    1.5
  );
  const currentDpr =
    typeof window !== "undefined" ? window.devicePixelRatio || 1 : screenCalibration.calibratedDpr;
  const minLogMarHere = getMinRenderableLogMar(
    Math.max(40, activeDistanceCm) * 10,
    screenCalibration.physicalPixelsPerMm,
    1.5,
    currentDpr
  );
  const minSnellenHere = logMarToSnellen(minLogMarHere).metric;
  const sweetSpotUpperCm = Math.min(300, Math.max(recommendedCm + 50, 200));

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
          Camera, distance &amp; test options
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Everything runs privately on your device — no video is ever sent or saved.
        </p>
      </div>

      {/* 3D Depth Corridor Distance Gauge */}
      <DistanceCorridor3D
        targetDistanceCm={targetDistanceCm}
        liveDistanceCm={
          telemetryMode === "manual-fallback"
            ? manualDistanceCm
            : telemetry.distanceCm
        }
        recommendedCm={recommendedCm}
        sweetSpotUpperCm={sweetSpotUpperCm}
      />

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
        <button
          type="button"
          onClick={() => onChangeMode("webcam")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
            telemetryMode === "webcam"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <Camera className="h-3.5 w-3.5" />
          Smart Camera Guide
        </button>
        <button
          type="button"
          onClick={() => onChangeMode("manual-fallback")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
            telemetryMode === "manual-fallback"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <Ruler className="h-3.5 w-3.5" />
          No Camera? Manual Distance
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left pane: Live Camera Ring OR Clean Manual Distance Card */}
        <div className="lg:col-span-7">
          {telemetryMode === "webcam" ? (
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-sm">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full scale-x-[-1] object-cover"
              />

              {/* Live face-positioning ring overlay */}
              {telemetry.status === "ready" && (
                <>
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div
                      className={`h-[64%] w-[44%] rounded-full border-[3px] transition-all duration-300 ${ringBorderClass}`}
                    />
                  </div>

                  {/* Calm 3-word live guidance pill */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold shadow-md transition-colors ${cuePillClass}`}
                    >
                      {ringTone === "emerald" && (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {ringCue}
                    </span>
                  </div>

                  {/* Minimal top status badges */}
                  <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                    <Lock className="h-3 w-3 text-emerald-400" />
                    <span>Private · On-device</span>
                  </div>

                  {telemetry.distanceCm !== null && (
                    <div className="absolute right-3 top-3 rounded-full bg-slate-900/75 px-3 py-1 font-mono text-xs font-semibold text-white backdrop-blur">
                      {Math.round(telemetry.distanceCm)} cm
                    </div>
                  )}
                </>
              )}

              {/* Loading / denied / error state */}
              {telemetry.status !== "ready" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 px-6 text-center text-white">
                  {telemetry.status === "requesting-camera" ||
                  telemetry.status === "loading-model" ||
                  telemetry.status === "idle" ? (
                    <>
                      <Loader2 className="h-8 w-8 animate-spin text-teal-400" />
                      <p className="mt-3 text-sm font-medium">
                        {telemetry.status === "loading-model"
                          ? "Warming up on-device guide…"
                          : "Waiting for camera permission…"}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Loaded locally from your browser cache — zero uploads.
                      </p>
                    </>
                  ) : (
                    <>
                      <CameraOff className="h-9 w-9 text-amber-400" />
                      <p className="mt-3 text-sm font-semibold">
                        Camera unavailable
                      </p>
                      <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-300">
                        {telemetry.errorMessage}
                      </p>
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={onRetryCamera}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/25"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Retry AI Guide
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeMode("manual-fallback")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500"
                        >
                          <Ruler className="h-3.5 w-3.5" />
                          Use Manual Distance
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Single Clean Manual Distance Card synced to auto-locked distance (zero 80/100/150/2m/3m chips) */
            <div className="flex flex-col justify-start rounded-2xl border border-slate-200 bg-slate-50/80 p-6">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                Manual Distance Mode
              </span>
              <h3 className="mt-3 text-base font-semibold text-slate-900">
                Sit {targetDistanceCm} cm ({(targetDistanceCm / 100).toFixed(1)} m) from your screen
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Measure from your eyes to the monitor with a tape measure and keep that
                posture steady throughout every test stage.
              </p>
              <div className="mt-4 inline-flex w-fit items-center gap-2 rounded-xl border border-teal-200 bg-white px-4 py-2.5 font-mono text-lg font-bold text-slate-900">
                <Lock className="h-4 w-4 text-teal-600" />
                <span>{targetDistanceCm} cm</span>
                <span className="text-xs font-medium text-slate-500">
                  ({(targetDistanceCm / 100).toFixed(1)} m)
                </span>
              </div>
              <p className="mt-3 text-[11px] text-slate-500">
                Need to test closer in a small room? Open{" "}
                <strong>Advanced: Small Room Override</strong> on the right.
              </p>
            </div>
          )}
        </div>

        {/* Right pane: Simple Settings, Phone Remote & Optional Phase 2 Checks */}
        <div className="flex flex-col gap-3.5 lg:col-span-5">
          {/* Authoritative Auto-Locked Test Distance Card (shown in BOTH Live Webcam & Manual modes) */}
          <div className="rounded-xl border border-teal-200 bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                  <Lock className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Locked Distance: {targetDistanceCm} cm ({(targetDistanceCm / 100).toFixed(1)} m)
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                    Auto-set from your{" "}
                    {screenCalibration.diagonalInches
                      ? `${screenCalibration.diagonalInches}" screen`
                      : "calibrated screen"}{" "}
                    ({screenCalibration.pixelsPerMm.toFixed(2)} px/mm) so letters never
                    pixelate and myopia power stays accurate.
                  </p>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  telemetryMode === "manual-fallback"
                    ? "bg-teal-50 text-teal-800"
                    : telemetry.status !== "ready"
                      ? "bg-slate-100 text-slate-500"
                      : distanceInRange && lightGood
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-800"
                }`}
              >
                {telemetryMode === "manual-fallback"
                  ? distanceOverrideActive
                    ? "Override"
                    : "Locked"
                  : telemetry.status !== "ready"
                    ? "Waiting…"
                    : distanceInRange
                      ? "Locked ✓"
                      : "Adjust"}
              </span>
            </div>

            <p className="mt-2.5 text-[11px] text-teal-800">
              Tip: Pair <strong>Phone-as-Remote</strong> or enable <strong>Voice Mode (W/M/E/3)</strong> to test comfortably from {(targetDistanceCm / 100).toFixed(1)} m.
            </p>

            {/* Collapsed Small-Room Override Drawer */}
            <div className="mt-3 border-t border-slate-100 pt-2">
              <button
                type="button"
                onClick={() => setShowDistanceOverride((v) => !v)}
                className="flex w-full items-center justify-between text-[11px] font-medium text-slate-500 hover:text-slate-800"
              >
                <span>Advanced: Small Room Override</span>
                {showDistanceOverride ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {showDistanceOverride && (
                <div className="mt-2 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                  <p>
                    <strong>Accuracy note:</strong> Testing closer than {effectiveLockedCm} cm
                    reduces pixel resolution and increases near-vergence relief (compensated
                    automatically, though {effectiveLockedCm} cm+ is best).
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={60}
                      max={250}
                      step={10}
                      value={targetDistanceCm}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val) && val >= 60 && val <= 250) {
                          const rounded = Math.round(val);
                          onChangeTargetDistance(rounded);
                          onChangeManualDistance(rounded);
                        }
                      }}
                      aria-label="Small room distance override in cm"
                      className="w-20 rounded-lg border border-amber-300 bg-white px-2 py-1 font-mono text-xs font-bold text-slate-900"
                    />
                    <span>cm</span>
                    {distanceOverrideActive && onResetLockedDistance && (
                      <button
                        type="button"
                        onClick={onResetLockedDistance}
                        className="ml-auto rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-[10px] font-semibold text-teal-800"
                      >
                        Restore {effectiveLockedCm} cm
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Spoken AI Voice Guide toggle (default OFF for quiet rooms) */}
          {voiceGuide.supported && (
            <button
              type="button"
              onClick={voiceGuide.toggle}
              aria-pressed={voiceGuide.enabled}
              className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-xs transition ${
                voiceGuide.enabled
                  ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-2">
                {voiceGuide.enabled ? (
                  <Volume2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-400" />
                )}
                <span>
                  <strong className="block font-semibold">
                    Spoken Guide ({voiceGuide.enabled ? "On" : "Off"})
                  </strong>
                  <span className="text-[11px] text-slate-500">
                    Hands-free audio cues in EN / తెలుగు / हिंदी
                  </span>
                </span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                  voiceGuide.enabled
                    ? "bg-emerald-500/20 text-emerald-700"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {voiceGuide.enabled ? "ON" : "OFF"}
              </span>
            </button>
          )}

          {/* Phone-as-Remote Pairing Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                  <Smartphone className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Use Phone as Remote
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Best for standing back 2–3 meters.
                  </p>
                </div>
              </div>
              {phoneConnected && (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Linked
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenRemoteModal}
              className="mt-3 w-full rounded-lg border border-teal-200 bg-teal-50/70 py-2 text-xs font-semibold text-teal-900 transition hover:bg-teal-100/70"
            >
              {phoneConnected ? "Manage Paired Phone" : "Show QR Code to Pair Phone"}
            </button>
          </div>

          {/* Optional Phase 2 & 2.5 Quick Checks */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-slate-700">
              Included Quick Checks
            </div>
            <div className="mt-2.5 space-y-2">
              <CheckToggle
                icon={<Glasses className="h-3.5 w-3.5 text-teal-700" />}
                label="Red–Green & Near (40 cm)"
                meta="~40 sec · +/− D"
                checked={includeRefraction}
                onChange={onToggleRefraction}
              />
              <CheckToggle
                icon={<SunMedium className="h-3.5 w-3.5 text-teal-700" />}
                label="Contrast & Night-Vision Check"
                meta="~45 sec"
                checked={includeContrast}
                onChange={onToggleContrast}
              />
              <CheckToggle
                icon={<Compass className="h-3.5 w-3.5 text-teal-700" />}
                label="Astigmatism Line Dial"
                meta="~20 sec"
                checked={includeAstigmatism}
                onChange={onToggleAstigmatism}
              />
              <CheckToggle
                icon={<Ruler className="h-3.5 w-3.5 text-teal-700" />}
                label="Pupillary Distance (PD)"
                meta="Webcam · mm"
                checked={includePd}
                onChange={onTogglePd}
              />
              <CheckToggle
                icon={<Grid3x3 className="h-3.5 w-3.5 text-teal-700" />}
                label="Amsler Grid (Macular)"
                meta="~20 sec"
                checked={includeAmsler}
                onChange={onToggleAmsler}
              />
              <CheckToggle
                icon={<Palette className="h-3.5 w-3.5 text-teal-700" />}
                label="Color Vision (6 Plates)"
                meta="~35 sec"
                checked={includeColor}
                onChange={onToggleColor}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px]">
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={crowdedMode}
                    onChange={(e) => onToggleCrowdedMode(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-teal-700"
                  />
                  ISO 8596 Crowded Bars
                </label>
                <div className="inline-flex rounded-md bg-slate-200/80 p-0.5 font-semibold">
                  <button
                    type="button"
                    onClick={() => onChangeOptotypeKind("tumbling-e")}
                    className={`rounded px-2 py-0.5 ${
                      optotypeKind === "tumbling-e"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600"
                    }`}
                  >
                    E
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeOptotypeKind("landolt-c")}
                    className={`rounded px-2 py-0.5 ${
                      optotypeKind === "landolt-c"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600"
                    }`}
                  >
                    C
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Quick 2-Toggle Clinical Intake for Accurate + vs - Power Sign */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-700">
              Quick Profile (helps estimate + vs − power)
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">Age</span>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                {(
                  [
                    ["under-40", "Under 40"],
                    ["40-plus", "40+"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChangeAgeBracket(val)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      ageBracket === val
                        ? "bg-white text-teal-800 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] text-slate-500">Where feels blurry?</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ["clear", "Mostly clear"],
                    ["far", "Far blurry (−)"],
                    ["near", "Near blurry (+)"],
                    ["both", "Both / unsure"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChangeBlurSymptom(val)}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                      blurSymptom === val
                        ? "border-teal-300 bg-teal-50 text-teal-900"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Screen Optical Sweet Spot Guidance */}
          <div className="flex items-start gap-2.5 rounded-xl border border-teal-200/80 bg-teal-50/70 px-3.5 py-2.5 text-[11px] leading-relaxed text-teal-950">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
            <span>
              <strong>Screen Optical Sweet Spot:</strong> For your display,{" "}
              <strong>{recommendedCm}–{sweetSpotUpperCm} cm</strong> gives the
              sharpest precision.{" "}
              {minLogMarHere > 0.04
                ? `At ${activeDistanceCm} cm, letters finer than ${minSnellenHere} hit pixel limits and are safely floored.`
                : `At ${activeDistanceCm} cm, 6/6 letters render cleanly.`}
            </span>
          </div>

          {/* Collapsible Advanced Camera Calibration */}
          {telemetryMode === "webcam" && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60">
              <button
                type="button"
                onClick={() => setShowAdvanced((s) => !s)}
                className="flex w-full items-center justify-between px-3.5 py-2 text-[11px] font-medium text-slate-600 hover:text-slate-900"
              >
                <span>Advanced Camera Calibration</span>
                {showAdvanced ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {showAdvanced && (
                <div className="space-y-2.5 border-t border-slate-200 px-3.5 py-3 text-[11px]">
                  <div className="flex flex-wrap justify-between gap-2 font-mono text-slate-500">
                    <span>Iris: {telemetry.irisDiameterPx?.toFixed(1) ?? "--"} px</span>
                    <span>IPD: {telemetry.ipdSpanPx?.toFixed(1) ?? "--"} px ({telemetry.distanceSource ?? "none"})</span>
                    <span>Light: {telemetry.ambientLightScore}/100</span>
                    <span>FPS: {telemetry.fps || "--"}</span>
                  </div>
                  <button
                    type="button"
                    disabled={telemetry.status !== "ready" || !telemetry.faceDetected}
                    onClick={handleLockClick}
                    className="w-full rounded-lg border border-slate-300 bg-white py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {focalCalibration?.referenceLocked
                      ? "Re-lock 50 cm Lens Reference"
                      : "Lock Lens at 50 cm Reference"}
                  </button>
                  {lockMessage && (
                    <p
                      className={
                        lockMessage.kind === "ok"
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }
                    >
                      {lockMessage.text}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Footer navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          {t.calibration.back}
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {telemetryMode === "webcam" &&
            telemetry.status === "ready" &&
            !telemetry.faceDetected &&
            faceWaitExpired && (
              <button
                type="button"
                onClick={onStartTest}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
              >
                <span>I&apos;m at {targetDistanceCm} cm — Start Test</span>
              </button>
            )}

          <button
            type="button"
            disabled={!canStart}
            onClick={onStartTest}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>{t.calibration.startVisionCheck}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function CheckToggle({
  icon,
  label,
  meta,
  checked,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  meta: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs transition hover:bg-slate-100/70">
      <span className="flex items-center gap-2">
        {icon}
        <span className="font-medium text-slate-800">{label}</span>
        <span className="text-[10px] text-slate-400">{meta}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded accent-teal-700"
      />
    </label>
  );
}
