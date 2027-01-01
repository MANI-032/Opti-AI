"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import {
  loadFocalCalibration,
  loadPreferences,
  loadScreenCalibration,
  saveCalibrationBundle,
  saveFocalCalibration,
} from "@/lib/storage/history";
import { generateRemoteSessionId } from "@/features/remote/sessionBus";
import {
  EMPTY_RED_FLAGS,
  RedFlagTriage,
  type RedFlagSymptoms,
} from "@/features/safety/RedFlagTriage";
import type { OptotypeKind } from "@/lib/optics/crowding";
import { computeLockedTestDistanceCm } from "@/lib/optics";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { RemotePairingModal } from "@/features/remote/RemotePairingModal";
import { useRemoteController } from "@/features/remote/useRemoteController";
import { CardCalibrator } from "./CardCalibrator";
import { TelemetryCalibrator } from "./TelemetryCalibrator";
import { useVisionTelemetry } from "./useVisionTelemetry";
import type { AgeBracket, BlurSymptom } from "@/lib/clinical/diopterEstimator";
import {
  DEFAULT_TARGET_DISTANCE_CM,
  REFERENCE_LOCK_DISTANCE_CM,
  type CalibrationData,
  type FocalCalibration,
  type ScreenCalibration,
  type TelemetryMode,
} from "./types";

interface CalibrationStudioProps {
  onBackHome: () => void;
  onComplete: (calibration: CalibrationData) => void;
}

export function CalibrationStudio({
  onBackHome,
  onComplete,
}: CalibrationStudioProps) {
  const { t } = useLanguage();
  const [step, setStep] = useState<1 | 2>(1);
  const [screenCal, setScreenCal] = useState<ScreenCalibration | null>(() =>
    loadScreenCalibration()
  );
  const [focalCal, setFocalCal] = useState<FocalCalibration | null>(() =>
    loadFocalCalibration()
  );
  const [telemetryMode, setTelemetryMode] = useState<TelemetryMode>("webcam");
  const [distanceOverrideActive, setDistanceOverrideActive] = useState(false);
  const [lockedDistanceCm, setLockedDistanceCm] = useState<number>(() => {
    const sc = loadScreenCalibration();
    return sc
      ? computeLockedTestDistanceCm(sc.physicalPixelsPerMm, sc.diagonalInches)
      : DEFAULT_TARGET_DISTANCE_CM;
  });
  const [targetDistanceCm, setTargetDistanceCm] = useState<number>(() => {
    const sc = loadScreenCalibration();
    return sc
      ? computeLockedTestDistanceCm(sc.physicalPixelsPerMm, sc.diagonalInches)
      : DEFAULT_TARGET_DISTANCE_CM;
  });
  const [manualDistanceCm, setManualDistanceCm] = useState<number>(() => {
    const sc = loadScreenCalibration();
    return sc
      ? computeLockedTestDistanceCm(sc.physicalPixelsPerMm, sc.diagonalInches)
      : loadPreferences()?.manualDistanceCm ?? DEFAULT_TARGET_DISTANCE_CM;
  });
  const [includeContrast, setIncludeContrast] = useState(true);
  const [includeAstigmatism, setIncludeAstigmatism] = useState(true);
  const [includeRefraction, setIncludeRefraction] = useState(true);
  const [includePd, setIncludePd] = useState(false);
  const [includeAmsler, setIncludeAmsler] = useState(false);
  const [includeColor, setIncludeColor] = useState(false);
  const [optotypeKind, setOptotypeKind] = useState<OptotypeKind>("tumbling-e");
  const [crowdedMode, setCrowdedMode] = useState(false);
  const [redFlags, setRedFlags] = useState<RedFlagSymptoms>(EMPTY_RED_FLAGS);
  const [ageBracket, setAgeBracket] = useState<AgeBracket>("under-40");
  const [blurSymptom, setBlurSymptom] = useState<BlurSymptom>("far");
  const [remoteSessionId, setRemoteSessionId] = useState<string | null>(null);
  const [showRemoteModal, setShowRemoteModal] = useState(false);

  const webcamEnabled = step === 2 && telemetryMode === "webcam";
  const { videoRef, telemetry, lockReferenceDistance, retryCamera } =
    useVisionTelemetry({
      enabled: webcamEnabled,
      calibratedFocal: focalCal,
      monitoredEye: "both",
    });

  const remote = useRemoteController({
    sessionId: remoteSessionId,
  });

  const handleOpenRemoteModal = () => {
    if (!remoteSessionId) {
      setRemoteSessionId(generateRemoteSessionId());
    }
    setShowRemoteModal(true);
  };

  const handleScreenConfirm = (screen: ScreenCalibration) => {
    setScreenCal(screen);
    const autoLocked = computeLockedTestDistanceCm(
      screen.physicalPixelsPerMm,
      screen.diagonalInches
    );
    setLockedDistanceCm(autoLocked);
    setTargetDistanceCm(autoLocked);
    setManualDistanceCm(autoLocked);
    setDistanceOverrideActive(false);
    setStep(2);
  };

  const handleLockReference = (): boolean => {
    const locked = lockReferenceDistance(REFERENCE_LOCK_DISTANCE_CM);
    if (!locked) return false;
    setFocalCal(locked);
    saveFocalCalibration(locked);
    return true;
  };

  const handleStartTest = () => {
    if (!screenCal) return;
    const resolvedDistance =
      telemetryMode === "manual-fallback"
        ? Math.max(40, Math.min(300, manualDistanceCm || lockedDistanceCm))
        : targetDistanceCm;

    const focal: FocalCalibration = focalCal ?? {
      focalLengthPx: telemetry.focalLengthPx ?? 538,
      referenceVideoWidth: telemetry.videoWidth || 640,
      referenceLocked: false,
      lockedAt: null,
    };

    const bundle: CalibrationData = {
      screen: screenCal,
      telemetryMode,
      targetDistanceCm: resolvedDistance,
      lockedTestDistanceCm: lockedDistanceCm,
      distanceOverrideActive:
        distanceOverrideActive || resolvedDistance < lockedDistanceCm,
      manualDistanceCm: resolvedDistance,
      focal,
      ambientLightSnapshot:
        telemetryMode === "webcam" ? telemetry.ambientLightScore : null,
      includeContrastTest: includeContrast,
      includeAstigmatismTest: includeAstigmatism,
      includeRefractionChecks: includeRefraction,
      includePdMeasurement: includePd,
      includeAmslerTest: includeAmsler,
      includeColorVisionTest: includeColor,
      optotypeKind,
      crowdedMode,
      redFlags,
      ageBracket,
      blurSymptom,
      remoteSessionId,
      completedAt: new Date().toISOString(),
    };

    saveCalibrationBundle(bundle);
    onComplete(bundle);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Clean 3-step visual progress bar */}
      <div className="flex items-center justify-center gap-2 sm:gap-3">
        <StepPill index={1} label={t.calibration.step1} active={step === 1} done={step > 1} />
        <div className={`h-px w-8 sm:w-14 ${step > 1 ? "bg-teal-600" : "bg-slate-200"}`} />
        <StepPill index={2} label={t.calibration.step2} active={step === 2} done={false} />
        <div className="h-px w-8 bg-slate-200 sm:w-14" />
        <StepPill index={3} label={t.calibration.step3} active={false} done={false} />
      </div>

      {/* 10-Second Clinical Red-Flag Safety Triage */}
      <RedFlagTriage flags={redFlags} onChange={setRedFlags} />

      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
        {step === 1 ? (
          <CardCalibrator
            initialCalibration={screenCal}
            targetDistanceCm={targetDistanceCm}
            onBackHome={onBackHome}
            onConfirm={handleScreenConfirm}
          />
        ) : screenCal ? (
          <TelemetryCalibrator
            screenCalibration={screenCal}
            telemetryMode={telemetryMode}
            onChangeMode={setTelemetryMode}
            targetDistanceCm={targetDistanceCm}
            lockedDistanceCm={lockedDistanceCm}
            distanceOverrideActive={distanceOverrideActive}
            onChangeTargetDistance={(cm) => {
              setTargetDistanceCm(cm);
              setDistanceOverrideActive(cm !== lockedDistanceCm);
            }}
            onResetLockedDistance={() => {
              setTargetDistanceCm(lockedDistanceCm);
              setManualDistanceCm(lockedDistanceCm);
              setDistanceOverrideActive(false);
            }}
            manualDistanceCm={manualDistanceCm}
            onChangeManualDistance={setManualDistanceCm}
            includeContrast={includeContrast}
            onToggleContrast={setIncludeContrast}
            includeAstigmatism={includeAstigmatism}
            onToggleAstigmatism={setIncludeAstigmatism}
            includeRefraction={includeRefraction}
            onToggleRefraction={setIncludeRefraction}
            includePd={includePd}
            onTogglePd={setIncludePd}
            includeAmsler={includeAmsler}
            onToggleAmsler={setIncludeAmsler}
            includeColor={includeColor}
            onToggleColor={setIncludeColor}
            optotypeKind={optotypeKind}
            onChangeOptotypeKind={setOptotypeKind}
            crowdedMode={crowdedMode}
            onToggleCrowdedMode={setCrowdedMode}
            ageBracket={ageBracket}
            onChangeAgeBracket={setAgeBracket}
            blurSymptom={blurSymptom}
            onChangeBlurSymptom={setBlurSymptom}
            phoneConnected={remote.phoneConnected}
            onOpenRemoteModal={handleOpenRemoteModal}
            videoRef={videoRef}
            telemetry={telemetry}
            focalCalibration={focalCal}
            onLockReference={handleLockReference}
            onRetryCamera={retryCamera}
            onBack={() => setStep(1)}
            onStartTest={handleStartTest}
          />
        ) : null}
      </div>

      {showRemoteModal && remoteSessionId && (
        <RemotePairingModal
          sessionId={remoteSessionId}
          phoneConnected={remote.phoneConnected}
          onClose={() => setShowRemoteModal(false)}
        />
      )}
    </div>
  );
}

function StepPill({
  index,
  label,
  active,
  done,
}: {
  index: number;
  label: string;
  active: boolean;
  done: boolean;
}) {
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
        done
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : active
            ? "border-teal-300 bg-teal-50 text-teal-900"
            : "border-slate-200 bg-white text-slate-400"
      }`}
    >
      <span
        className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
          done
            ? "bg-emerald-600 text-white"
            : active
              ? "bg-teal-700 text-white"
              : "bg-slate-200 text-slate-500"
        }`}
      >
        {done ? <Check className="h-3 w-3" /> : index}
      </span>
      <span className="hidden sm:inline">{label}</span>
    </div>
  );
}
