"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Gamepad2,
  Glasses,
  HeartPulse,
  Info,
  Layers,
  Lock,
  Mic,
  Rocket,
  Shield,
  Smartphone,
  Sparkles,
  Stethoscope,
  SunMedium,
  Target,
  TrendingDown,
  Users,
  X,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { DataVaultModal } from "@/components/DataVaultModal";
import { FeedbackWidget } from "@/features/feedback/FeedbackWidget";
import { DisclaimerBanner } from "@/components/DisclaimerBanner";
import { IosInstallBanner } from "@/components/InstallPwaButton";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialButton } from "@/components/spatial/SpatialButton";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import {
  parseChallengeParams,
  type ChallengeInfo,
} from "@/features/certificate/challengeLink";
import {
  DEFAULT_SELF_PROFILE,
  filterSessionsByProfile,
  loadActiveProfileId,
  loadFamilyProfiles,
  saveActiveProfileId,
  saveFamilyProfiles,
  type FamilyProfile,
} from "@/features/family/familyStore";
import { ProfileSwitcher } from "@/features/family/ProfileSwitcher";
import type { HeroOpticalMode } from "@/features/hero3d/OpticalEyeHero3D";

const AstraOpticalSculpture3D = dynamic(
  () =>
    import("@/features/hero3d/AstraOpticalSculpture3D").then(
      (m) => m.AstraOpticalSculpture3D
    ),
  { ssr: false }
);
import { AuthModal } from "@/features/auth/AuthModal";
import { useAuth } from "@/features/auth/useAuth";
import { AmslerGridTest } from "@/features/amsler/AmslerGridTest";
import type { AmslerResult } from "@/features/amsler/amslerTypes";
import { AstigmatismDial } from "@/features/astigmatism/AstigmatismDial";
import type { AstigmatismResult } from "@/features/astigmatism/astigmatismMath";
import { CalibrationStudio } from "@/features/calibration/CalibrationStudio";
import type { CalibrationData } from "@/features/calibration/types";
import { useVisionTelemetry } from "@/features/calibration/useVisionTelemetry";
import { ColorVisionTest } from "@/features/color-vision/ColorVisionTest";
import type { ColorVisionResult } from "@/features/color-vision/plateGenerator";
import { ContrastTest } from "@/features/contrast/ContrastTest";
import type { ContrastResult } from "@/features/contrast/contrastEngine";
import { PdMeasurement } from "@/features/pd/PdMeasurement";
import type { PdMeasurementResult } from "@/lib/optics/pdMath";
import { DuochromeTest } from "@/features/refraction/DuochromeTest";
import { NearVisionTest } from "@/features/refraction/NearVisionTest";
import { LongitudinalChart } from "@/features/report/LongitudinalChart";
import { ScreeningReport } from "@/features/report/ScreeningReport";
import type { StoredSession } from "@/features/report/types";
import { useRemoteController } from "@/features/remote/useRemoteController";
import { TestSession } from "@/features/test-session/TestSession";
import type { CompletedSessionData } from "@/features/test-session/types";
import {
  buildClinicalAssessment,
  computeReliabilityBreakdown,
} from "@/lib/clinical/assessment";
import {
  DEFAULT_CALIBRATION_WEIGHTS,
  applyCalibration,
  type CalibrationWeights,
} from "@/lib/clinical/calibrationModel";
import {
  estimateEyeDiopter,
  type DuochromeResult,
  type NearVisionResult,
} from "@/lib/clinical/diopterEstimator";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { loadSessions } from "@/lib/storage/history";
import {
  clearSessionsSynced,
  computeOffsetsFromRecords,
  deleteSessionSynced,
  fetchActiveCalibrationWeights,
  loadGroundTruthMerged,
  loadSessionsMerged,
  saveSessionSynced,
} from "@/lib/storage/sessionRepository";

type AppView =
  | "landing"
  | "calibration"
  | "testing"
  | "duochrome"
  | "near"
  | "contrast"
  | "astigmatism"
  | "pd"
  | "amsler"
  | "color"
  | "report"
  | "history";

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export default function HomePage() {
  const isClient = useIsClient();
  const { lang, t } = useLanguage();
  const auth = useAuth();
  const [view, setView] = useState<AppView>("landing");
  const [calibration, setCalibration] = useState<CalibrationData | null>(null);
  const [sessionState, setSessionState] = useState<StoredSession[] | null>(null);
  const [activeReport, setActiveReport] = useState<StoredSession | null>(null);
  const [autoOpenCertForId, setAutoOpenCertForId] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showVaultModal, setShowVaultModal] = useState(false);
  const [activeWeights, setActiveWeights] = useState<CalibrationWeights>(
    DEFAULT_CALIBRATION_WEIGHTS
  );
  const [personalOffsets, setPersonalOffsets] = useState<{
    odOffsetD: number;
    osOffsetD: number;
  }>({ odOffsetD: 0, osOffsetD: 0 });

  const [pendingAcuity, setPendingAcuity] = useState<CompletedSessionData | null>(null);
  const [pendingDuochrome, setPendingDuochrome] = useState<DuochromeResult | null>(null);
  const [pendingNear, setPendingNear] = useState<NearVisionResult | null>(null);
  const [pendingContrast, setPendingContrast] = useState<ContrastResult | null>(null);
  const [pendingAstigmatism, setPendingAstigmatism] = useState<AstigmatismResult | null>(null);
  const [pendingPd, setPendingPd] = useState<PdMeasurementResult | null>(null);
  const [pendingAmsler, setPendingAmsler] = useState<AmslerResult | null>(null);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [heroMode, setHeroMode] = useState<HeroOpticalMode>("emmetropia");
  const [dismissedChallenge, setDismissedChallenge] = useState(false);
  const [profilesOverride, setProfilesOverride] = useState<FamilyProfile[] | null>(null);
  const [activeProfileOverride, setActiveProfileOverride] = useState<string | null>(null);

  const history = sessionState ?? (isClient ? loadSessions() : []);
  const profiles = profilesOverride ?? (isClient ? loadFamilyProfiles() : [DEFAULT_SELF_PROFILE]);
  const activeProfileId = activeProfileOverride ?? (isClient ? loadActiveProfileId() : DEFAULT_SELF_PROFILE.id);
  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ??
    profiles[0] ??
    DEFAULT_SELF_PROFILE;
  const filteredHistory = filterSessionsByProfile(history, activeProfile);

  const challengeInfo: ChallengeInfo | null =
    isClient && !dismissedChallenge
      ? parseChallengeParams(window.location.search)
      : null;

  // Keep `/remote` synced to `complete` (and active language) once the Results Dashboard loads
  useRemoteController({
    sessionId: view === "report" ? (calibration?.remoteSessionId ?? null) : null,
    stageState:
      view === "report"
        ? {
            stage: "complete",
            title: t.remote.completeTitle,
            instruction: t.remote.completeDesc,
            lang,
          }
        : null,
  });

  useEffect(() => {
    let active = true;
    void fetchActiveCalibrationWeights().then((w) => {
      if (active) setActiveWeights(w);
    });
    void loadGroundTruthMerged(auth.user?.id ?? null).then((rxList) => {
      if (active) setPersonalOffsets(computeOffsetsFromRecords(rxList));
    });
    if (auth.user?.id) {
      void loadSessionsMerged(auth.user.id).then((merged) => {
        if (active) setSessionState(merged);
      });
    }
    return () => {
      active = false;
    };
  }, [auth.user?.id]);

  const finalizeAndShowReport = (params: {
    acuityData: CompletedSessionData;
    duochromeResult: DuochromeResult | null;
    nearVisionResult: NearVisionResult | null;
    contrastResult: ContrastResult | null;
    astigmatismResult: AstigmatismResult | null;
    pdResult: PdMeasurementResult | null;
    amslerResult: AmslerResult | null;
    colorVisionResult: ColorVisionResult | null;
  }) => {
    if (!calibration) return;
    const {
      acuityData,
      duochromeResult,
      nearVisionResult,
      contrastResult,
      astigmatismResult,
      pdResult,
      amslerResult,
      colorVisionResult,
    } = params;

    const reliability = computeReliabilityBreakdown(
      acuityData.leftEye,
      acuityData.rightEye,
      calibration.telemetryMode,
      calibration.focal.referenceLocked
    );
    const assessment = buildClinicalAssessment(
      acuityData.leftEye,
      acuityData.rightEye
    );

    const leftMean = acuityData.leftEye.compliance.meanDistanceCm;
    const rightMean = acuityData.rightEye.compliance.meanDistanceCm;
    const validMeans = [leftMean, rightMean].filter(
      (d): d is number => typeof d === "number" && Number.isFinite(d) && d > 0
    );
    const actualMeanDistanceCm =
      validMeans.length > 0
        ? Math.round((validMeans.reduce((a, b) => a + b, 0) / validMeans.length) * 10) / 10
        : null;
    const effectiveDistanceCm = actualMeanDistanceCm ?? calibration.targetDistanceCm;

    const rawLeft = estimateEyeDiopter({
      distanceLogMar: acuityData.leftEye.estimate.mean,
      distanceCm: effectiveDistanceCm,
      posteriorSd: acuityData.leftEye.estimate.sd,
      duochrome: duochromeResult?.leftEye,
      nearLogMar: nearVisionResult?.nearLogMar,
      ageBracket: calibration.ageBracket,
      blurSymptom: calibration.blurSymptom,
      astigmatism: astigmatismResult,
      manualFallback: calibration.telemetryMode === "manual-fallback",
      hitResolutionCeiling: acuityData.leftEye.hitResolutionCeiling,
    });
    const calLeft = applyCalibration(
      rawLeft,
      acuityData.leftEye.estimate.mean,
      activeWeights,
      personalOffsets.osOffsetD,
      effectiveDistanceCm
    );
    const diopterLeft = calLeft.wasAdjusted
      ? {
          ...rawLeft,
          sphDiopter: calLeft.calibratedSphDiopter,
          formattedSph: calLeft.formattedCalibratedSph,
        }
      : rawLeft;

    const rawRight = estimateEyeDiopter({
      distanceLogMar: acuityData.rightEye.estimate.mean,
      distanceCm: effectiveDistanceCm,
      posteriorSd: acuityData.rightEye.estimate.sd,
      duochrome: duochromeResult?.rightEye,
      nearLogMar: nearVisionResult?.nearLogMar,
      ageBracket: calibration.ageBracket,
      blurSymptom: calibration.blurSymptom,
      astigmatism: astigmatismResult,
      manualFallback: calibration.telemetryMode === "manual-fallback",
      hitResolutionCeiling: acuityData.rightEye.hitResolutionCeiling,
    });
    const calRight = applyCalibration(
      rawRight,
      acuityData.rightEye.estimate.mean,
      activeWeights,
      personalOffsets.odOffsetD,
      effectiveDistanceCm
    );
    const diopterRight = calRight.wasAdjusted
      ? {
          ...rawRight,
          sphDiopter: calRight.calibratedSphDiopter,
          formattedSph: calRight.formattedCalibratedSph,
        }
      : rawRight;

    const newSession: StoredSession = {
      id: `optiai-${Date.now()}`,
      createdAt: acuityData.completedAt,
      telemetryMode: calibration.telemetryMode,
      targetDistanceCm: calibration.targetDistanceCm,
      lockedTestDistanceCm: calibration.lockedTestDistanceCm ?? calibration.targetDistanceCm,
      actualMeanDistanceCm,
      pixelsPerMm: calibration.screen.pixelsPerMm,
      calibratedDpr: calibration.screen.calibratedDpr,
      calibrationMethod: calibration.screen.calibrationMethod ?? "card",
      diagonalInches: calibration.screen.diagonalInches ?? null,
      referenceFocalLocked: calibration.focal.referenceLocked,
      leftEye: acuityData.leftEye,
      rightEye: acuityData.rightEye,
      contrastResult,
      astigmatismResult,
      duochromeResult,
      nearVisionResult,
      pdResult,
      amslerResult,
      colorVisionResult,
      redFlags: calibration.redFlags ?? null,
      ageBracket: calibration.ageBracket,
      blurSymptom: calibration.blurSymptom,
      diopterLeft,
      diopterRight,
      profileLabel: activeProfile.name,
      reliability,
      assessment,
    };

    const localImmediate = [newSession, ...history.filter((s) => s.id !== newSession.id)];
    setSessionState(localImmediate);
    setActiveReport(newSession);
    setAutoOpenCertForId(newSession.id);
    setPendingAcuity(null);
    setPendingDuochrome(null);
    setPendingNear(null);
    setPendingContrast(null);
    setPendingAstigmatism(null);
    setPendingPd(null);
    setPendingAmsler(null);
    setView("report");

    void saveSessionSynced(newSession, auth.user?.id ?? null).then(({ sessions }) => {
      setSessionState(sessions);
    });
  };

  const advanceAfter = (
    current:
      | "testing"
      | "duochrome"
      | "near"
      | "contrast"
      | "astigmatism"
      | "pd"
      | "amsler"
      | "color",
    overrides: {
      acuity?: CompletedSessionData;
      duochrome?: DuochromeResult | null;
      near?: NearVisionResult | null;
      contrast?: ContrastResult | null;
      astigmatism?: AstigmatismResult | null;
      pd?: PdMeasurementResult | null;
      amsler?: AmslerResult | null;
      color?: ColorVisionResult | null;
    }
  ) => {
    if (!calibration) return;
    const acuityData = overrides.acuity ?? pendingAcuity;
    if (!acuityData) return;

    const duo = overrides.duochrome !== undefined ? overrides.duochrome : pendingDuochrome;
    const near = overrides.near !== undefined ? overrides.near : pendingNear;
    const contrast = overrides.contrast !== undefined ? overrides.contrast : pendingContrast;
    const astig = overrides.astigmatism !== undefined ? overrides.astigmatism : pendingAstigmatism;
    const pd = overrides.pd !== undefined ? overrides.pd : pendingPd;
    const amsler = overrides.amsler !== undefined ? overrides.amsler : pendingAmsler;
    const color = overrides.color !== undefined ? overrides.color : null;

    const order: Array<
      "duochrome" | "near" | "contrast" | "astigmatism" | "pd" | "amsler" | "color"
    > = [];
    if (calibration.includeRefractionChecks) {
      order.push("duochrome", "near");
    }
    if (calibration.includeContrastTest) {
      order.push("contrast");
    }
    if (calibration.includeAstigmatismTest) {
      order.push("astigmatism");
    }
    if (calibration.includePdMeasurement) {
      order.push("pd");
    }
    if (calibration.includeAmslerTest) {
      order.push("amsler");
    }
    if (calibration.includeColorVisionTest) {
      order.push("color");
    }

    const nextIdx =
      current === "testing" ? 0 : order.indexOf(current) + 1;
    const nextStage = order[nextIdx];

    if (nextStage) {
      setView(nextStage);
    } else {
      finalizeAndShowReport({
        acuityData,
        duochromeResult: duo,
        nearVisionResult: near,
        contrastResult: contrast,
        astigmatismResult: astig,
        pdResult: pd,
        amslerResult: amsler,
        colorVisionResult: color,
      });
    }
  };

  const handleCalibrationComplete = (cal: CalibrationData) => {
    setCalibration(cal);
    setPendingAcuity(null);
    setPendingDuochrome(null);
    setPendingNear(null);
    setPendingContrast(null);
    setPendingAstigmatism(null);
    setPendingPd(null);
    setPendingAmsler(null);
    setView("testing");
  };

  const handleDeleteSession = (id: string) => {
    void deleteSessionSynced(id, auth.user?.id ?? null).then((updated) => {
      setSessionState(updated);
      if (activeReport?.id === id) {
        if (updated[0]) {
          setActiveReport(updated[0]);
        } else {
          setActiveReport(null);
          setView("landing");
        }
      }
    });
  };

  const handleClearHistory = () => {
    void clearSessionsSynced(auth.user?.id ?? null).then(() => {
      setSessionState([]);
      if (view === "history") setView("landing");
    });
  };

  const handleOpenHistory = () => {
    const latest = history[0];
    if (latest) {
      setAutoOpenCertForId(null);
      setActiveReport(latest);
      setView("report");
    } else {
      setView("history");
    }
  };

  const isFullscreenFlow =
    view === "testing" ||
    view === "duochrome" ||
    view === "near" ||
    view === "contrast" ||
    view === "astigmatism" ||
    view === "pd" ||
    view === "amsler" ||
    view === "color";

  const isDistanceGuardedStage =
    view === "testing" ||
    view === "duochrome" ||
    view === "near" ||
    view === "contrast" ||
    view === "astigmatism" ||
    view === "amsler" ||
    view === "color";

  const persistentWebcamEnabled =
    isDistanceGuardedStage && calibration?.telemetryMode === "webcam";

  // Single persistent MediaPipe stream across OS -> OD -> Duochrome -> Near -> Contrast -> Astigmatism -> Amsler -> Color
  const { videoRef: persistentVideoRef, telemetry: persistentTelemetryState } =
    useVisionTelemetry({
      enabled: persistentWebcamEnabled,
      calibratedFocal: calibration?.focal.referenceLocked ? calibration.focal : null,
      monitoredEye: "both",
    });

  if (isFullscreenFlow) {
    return (
      <div className="clinical-light-room min-h-screen bg-white text-slate-900">
        {persistentWebcamEnabled && (
          <video
            ref={persistentVideoRef}
            autoPlay
            playsInline
            muted
            aria-hidden="true"
            className="pointer-events-none fixed left-0 top-0 h-px w-px opacity-0"
          />
        )}

        {view === "testing" && calibration && (
          <TestSession
            calibration={calibration}
            sharedTelemetry={persistentWebcamEnabled ? persistentTelemetryState : null}
            onRemoteSessionChange={(newId) =>
              setCalibration((prev) => (prev ? { ...prev, remoteSessionId: newId } : prev))
            }
            onComplete={(data) => {
              setPendingAcuity(data);
              advanceAfter("testing", { acuity: data });
            }}
            onAbort={() => setView("calibration")}
          />
        )}

        {view === "duochrome" && pendingAcuity && (
          <DuochromeTest
            remoteSessionId={calibration?.remoteSessionId ?? null}
            targetDistanceCm={calibration?.targetDistanceCm ?? 160}
            telemetry={persistentWebcamEnabled ? persistentTelemetryState : null}
            webcamEnabled={persistentWebcamEnabled}
            onComplete={(res) => {
              setPendingDuochrome(res);
              advanceAfter("duochrome", { duochrome: res });
            }}
            onSkipStage={() => {
              setPendingDuochrome(null);
              advanceAfter("duochrome", { duochrome: null });
            }}
          />
        )}

        {view === "near" && calibration && pendingAcuity && (
          <NearVisionTest
            calibration={calibration}
            telemetry={persistentWebcamEnabled ? persistentTelemetryState : null}
            onComplete={(res) => {
              setPendingNear(res);
              advanceAfter("near", { near: res });
            }}
            onSkipStage={() => {
              setPendingNear(null);
              advanceAfter("near", { near: null });
            }}
          />
        )}

        {view === "contrast" && calibration && pendingAcuity && (
          <ContrastTest
            calibration={calibration}
            telemetry={persistentWebcamEnabled ? persistentTelemetryState : null}
            worseEyeLogMar={Math.max(
              pendingAcuity.leftEye.estimate.mean,
              pendingAcuity.rightEye.estimate.mean
            )}
            onComplete={(res) => {
              setPendingContrast(res);
              advanceAfter("contrast", { contrast: res });
            }}
            onSkipStage={() => {
              setPendingContrast(null);
              advanceAfter("contrast", { contrast: null });
            }}
          />
        )}

        {view === "astigmatism" && pendingAcuity && (
          <AstigmatismDial
            remoteSessionId={calibration?.remoteSessionId ?? null}
            targetDistanceCm={calibration?.targetDistanceCm ?? 160}
            telemetry={persistentWebcamEnabled ? persistentTelemetryState : null}
            webcamEnabled={persistentWebcamEnabled}
            onComplete={(res) => {
              setPendingAstigmatism(res);
              advanceAfter("astigmatism", { astigmatism: res });
            }}
            onSkipStage={() => {
              setPendingAstigmatism(null);
              advanceAfter("astigmatism", { astigmatism: null });
            }}
          />
        )}

        {view === "pd" && pendingAcuity && (
          <PdMeasurement
            onComplete={(res) => {
              setPendingPd(res);
              advanceAfter("pd", { pd: res });
            }}
            onSkipStage={() => {
              setPendingPd(null);
              advanceAfter("pd", { pd: null });
            }}
          />
        )}

        {view === "amsler" && pendingAcuity && (
          <AmslerGridTest
            remoteSessionId={calibration?.remoteSessionId ?? null}
            telemetry={persistentWebcamEnabled ? persistentTelemetryState : null}
            webcamEnabled={persistentWebcamEnabled}
            onComplete={(res) => {
              setPendingAmsler(res);
              advanceAfter("amsler", { amsler: res });
            }}
            onSkipStage={() => {
              setPendingAmsler(null);
              advanceAfter("amsler", { amsler: null });
            }}
          />
        )}

        {view === "color" && pendingAcuity && (
          <ColorVisionTest
            remoteSessionId={calibration?.remoteSessionId ?? null}
            telemetry={persistentWebcamEnabled ? persistentTelemetryState : null}
            webcamEnabled={persistentWebcamEnabled}
            onComplete={(res) => advanceAfter("color", { color: res })}
            onSkipStage={() => advanceAfter("color", { color: null })}
          />
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#03050C] text-[#F8FAFC]">
      {view !== "landing" && (
        <SpatialBackdrop variant="clinical">
          <AppHeader
            variant="dark"
            historyCount={history.length}
            userEmail={auth.user?.email ?? null}
            onGoHome={() => setView("landing")}
            onOpenHistory={handleOpenHistory}
            onOpenAuth={() => setShowAuthModal(true)}
          />

          {view === "calibration" && (
            <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
              <CalibrationStudio
                onBackHome={() => setView("landing")}
                onComplete={handleCalibrationComplete}
              />
            </main>
          )}

          {view === "report" && activeReport && (
            <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
              <ScreeningReport
                key={activeReport.id}
                session={activeReport}
                history={history}
                userId={auth.user?.id ?? null}
                autoOpenCertificate={autoOpenCertForId === activeReport.id}
                onSelectSession={(s) => {
                  setAutoOpenCertForId(null);
                  setActiveReport(s);
                }}
                onDeleteSession={handleDeleteSession}
                onClearHistory={handleClearHistory}
                onStartNewTest={() => setView("calibration")}
              />
            </main>
          )}

          {view === "history" && (
            <main className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-[#E2C275]">
                <Eye className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-xl font-semibold text-[#F8FAFC]">
                No saved checks yet
              </h2>
              <p className="mt-1.5 text-sm text-[#94A3B8]">
                Complete your first guided check to see your estimated eyesight power and
                track changes over time.
              </p>
              <SpatialButton
                variant="cosmic"
                onClick={() => setView("calibration")}
                className="mt-6"
              >
                <Sparkles className="h-4 w-4" />
                Start First Check
              </SpatialButton>
            </main>
          )}
        </SpatialBackdrop>
      )}

      {view === "landing" && (
        <>
          {/* ============ ASTRA COSMIC 3D OPTICAL ASTROLABE HERO ============ */}
          <SpatialBackdrop variant="cosmic" className="pb-14 sm:pb-20">
            <AppHeader
              variant="dark"
              historyCount={history.length}
              userEmail={auth.user?.email ?? null}
              onGoHome={() => setView("landing")}
              onOpenHistory={handleOpenHistory}
              onOpenAuth={() => setShowAuthModal(true)}
            />

            <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-12">
              {challengeInfo && (
                <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2C275]/35 bg-[#E2C275]/10 px-4 py-3 text-xs text-[#F8FAFC] backdrop-blur-md">
                  <div className="flex items-center gap-2.5">
                    <Rocket className="h-4 w-4 shrink-0 text-[#E2C275]" />
                    <span>
                      <strong>{challengeInfo.by}</strong> unlocked{" "}
                      <strong className="text-[#F3D796]">{challengeInfo.rankLabel}</strong>
                      {challengeInfo.acuity ? ` (${challengeInfo.acuity})` : ""} on OptiAI —
                      Can you beat their vision rank?
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setView("calibration")}
                      className="rounded-lg bg-[#E2C275] px-3 py-1.5 text-[11px] font-semibold text-[#050814] hover:brightness-105"
                    >
                      Accept Challenge →
                    </button>
                    <button
                      type="button"
                      aria-label="Dismiss challenge banner"
                      onClick={() => setDismissedChallenge(true)}
                      className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-8">
                {/* Left Column: Editorial Astra Typography & Trust Strip */}
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  className="lg:col-span-5"
                >
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E2C275]/30 bg-[#E2C275]/[0.08] px-3 py-1 text-[11px] font-medium tracking-wide text-[#F3D796] backdrop-blur-md">
                    <Lock className="h-3 w-3" />
                    <span>{t.landing.privacyBadge}</span>
                  </div>

                  <h1 className="font-display mt-5 text-4xl font-semibold tracking-tight text-[#F8FAFC] sm:text-5xl lg:text-[54px] lg:leading-[1.05]">
                    {t.landing.headlineStart}{" "}
                    <span className="bg-gradient-to-r from-[#F8FAFC] via-[#E2C275] to-[#38BDF8] bg-clip-text text-transparent">
                      {t.landing.headlineAccent}
                    </span>
                  </h1>

                  <p className="mt-5 max-w-lg text-sm leading-relaxed text-[#94A3B8] sm:text-base">
                    {t.landing.subtitle}
                  </p>

                  {/* Refined Monospace Clinical Trust Strip */}
                  <div className="mt-6 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 font-mono text-[11px] font-medium text-[#CBD5E1]">
                    <span>144 Optical Tests</span>
                    <span className="text-white/25">·</span>
                    <span>Bayesian QUEST</span>
                    <span className="text-white/25">·</span>
                    <span>17 Live Studios</span>
                    <span className="text-white/25">·</span>
                    <span className="text-[#E2C275]">EN / తెలుగు / हिंदी</span>
                  </div>

                  <div className="mt-8 flex min-h-[54px] flex-wrap items-center gap-3">
                    <SpatialButton
                      variant="cosmic"
                      onClick={() => setView("calibration")}
                      className="px-7 py-3.5"
                    >
                      <span>{t.landing.startCta}</span>
                      <ArrowRight className="h-4 w-4" />
                    </SpatialButton>

                    {history.length > 0 && (
                      <SpatialButton
                        variant="glass"
                        onClick={handleOpenHistory}
                        className="px-5 py-3.5"
                      >
                        <span>{t.landing.viewLatest}</span>
                      </SpatialButton>
                    )}
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#94A3B8]">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                      {t.landing.bulletCard}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                      {t.landing.bulletNoAccount}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                      {t.landing.bulletSteps}
                    </span>
                  </div>

                  <div className="mt-3">
                    <IosInstallBanner />
                  </div>
                </motion.div>

                {/* Right Column: Procedural 3D Optical Astrolabe Sculpture */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{
                    duration: 0.78,
                    delay: 0.1,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="lg:col-span-7"
                >
                  <AstraOpticalSculpture3D mode={heroMode} onChangeMode={setHeroMode} />
                </motion.div>
              </div>
            </section>
          </SpatialBackdrop>

          {/* ============ SMOKED OBSIDIAN SPATIAL BENTO GRID ============ */}
          <SpatialBackdrop variant="clinical">
            <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.55 }}
                className="grid gap-4 sm:grid-cols-3"
              >
                <StepCard num="1" title={t.landing.step1Title} desc={t.landing.step1Desc} />
                <StepCard num="2" title={t.landing.step2Title} desc={t.landing.step2Desc} />
                <StepCard num="3" title={t.landing.step3Title} desc={t.landing.step3Desc} />
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.55, delay: 0.08 }}
                className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
              >
                <MiniPill
                  icon={<Mic className="h-4 w-4 text-[#E2C275]" />}
                  label={t.landing.pillVoiceTitle}
                  desc={t.landing.pillVoiceDesc}
                />
                <MiniPill
                  icon={<Smartphone className="h-4 w-4 text-[#38BDF8]" />}
                  label={t.landing.pillRemoteTitle}
                  desc={t.landing.pillRemoteDesc}
                />
                <MiniPill
                  icon={<SunMedium className="h-4 w-4 text-[#E2C275]" />}
                  label={t.landing.pillContrastTitle}
                  desc={t.landing.pillContrastDesc}
                />
                <MiniPill
                  icon={<Compass className="h-4 w-4 text-[#818CF8]" />}
                  label={t.landing.pillAstigTitle}
                  desc={t.landing.pillAstigDesc}
                />
              </motion.div>

              <SpatialCard className="mt-8" disableTilt>
                <button
                  type="button"
                  onClick={() => setShowHowItWorks((v) => !v)}
                  className="flex w-full items-center justify-between px-5 py-3.5 text-xs font-semibold text-[#E2E8F0] hover:text-[#F8FAFC]"
                >
                  <span>{t.landing.howItWorks}</span>
                  {showHowItWorks ? (
                    <ChevronUp className="h-4 w-4 text-[#E2C275]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#E2C275]" />
                  )}
                </button>
                {showHowItWorks && (
                  <div className="grid gap-4 border-t border-white/[0.09] px-5 py-4 text-xs leading-relaxed text-[#94A3B8] sm:grid-cols-3">
                    <div>
                      <strong className="font-semibold text-[#F8FAFC]">Nyquist-Safe Optics</strong>
                      <p className="mt-1">
                        5-arcminute Tumbling E &amp; Landolt C optotypes enforce ≥1.5
                        physical device pixels per stroke with HiDPI canvas snapping at
                        small sizes so bars never blur into dots.
                      </p>
                    </div>
                    <div>
                      <strong className="font-semibold text-[#F8FAFC]">Bayesian QUEST + Defocus Model</strong>
                      <p className="mt-1">
                        Adaptive 4-AFC LogMAR thresholds map via published Blendowske (2015) /
                        Smith (1991) curves into 0.25 D steps, refined by Red–Green Duochrome
                        and 40 cm Near Vision checks.
                      </p>
                    </div>
                    <div>
                      <strong className="font-semibold text-[#F8FAFC]">Local Computer Vision</strong>
                      <p className="mt-1">
                        Self-hosted MediaPipe iris tracking runs in WebAssembly/WebGL for live
                        distance, PD, lighting, and anti-squint guardrails with zero video uploads.
                      </p>
                    </div>
                  </div>
                )}
              </SpatialCard>

              <SpatialCard className="mt-8 p-4 sm:p-5" disableTilt>
                <ProfileSwitcher
                  profiles={profiles}
                  activeProfileId={activeProfile.id}
                  onSelect={(id) => {
                    setActiveProfileOverride(id);
                    saveActiveProfileId(id);
                  }}
                  onAdd={(p) => {
                    const next = [...profiles, p];
                    setProfilesOverride(next);
                    saveFamilyProfiles(next);
                    setActiveProfileOverride(p.id);
                    saveActiveProfileId(p.id);
                  }}
                  onDelete={(id) => {
                    const next = profiles.filter((p) => p.id !== id);
                    const safe = next.length > 0 ? next : [DEFAULT_SELF_PROFILE];
                    setProfilesOverride(safe);
                    saveFamilyProfiles(safe);
                    setActiveProfileOverride(DEFAULT_SELF_PROFILE.id);
                    saveActiveProfileId(DEFAULT_SELF_PROFILE.id);
                  }}
                />
              </SpatialCard>

              {filteredHistory.length > 0 && (
                <div className="mt-6">
                  <LongitudinalChart sessions={filteredHistory} />
                </div>
              )}

              <div className="mt-8">
                <DisclaimerBanner />
              </div>

              {/* Explore Studios & DPDP/GDPR Privacy Vault Strip */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.09] pt-6 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/atlas"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2C275]/35 bg-[#E2C275]/[0.08] px-3 py-2 font-semibold text-[#F3D796] transition hover:border-[#E2C275]/60 hover:bg-[#E2C275]/[0.14]"
                  >
                    <Layers className="h-3.5 w-3.5 text-[#E2C275]" />
                    3D Eye Atlas
                  </Link>
                  <Link
                    href="/eyetrack"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/[0.08] px-3 py-2 font-semibold text-[#7DD3FC] transition hover:border-[#38BDF8]/60 hover:bg-[#38BDF8]/[0.14]"
                  >
                    <Target className="h-3.5 w-3.5 text-[#38BDF8]" />
                    Gaze Lab
                  </Link>
                  <Link
                    href="/lens-lab"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3 py-2 font-semibold text-[#E2E8F0] transition hover:border-[#E2C275]/40 hover:bg-white/[0.08]"
                  >
                    <Layers className="h-3.5 w-3.5 text-[#38BDF8]" />
                    Lens Lab
                  </Link>
                  <Link
                    href="/myopia-risk"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3 py-2 font-semibold text-[#E2E8F0] transition hover:border-[#E2C275]/40 hover:bg-white/[0.08]"
                  >
                    <TrendingDown className="h-3.5 w-3.5 text-emerald-400" />
                    Myopia Risk
                  </Link>
                  <Link
                    href="/tryon"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3 py-2 font-semibold text-[#E2E8F0] transition hover:border-[#E2C275]/40 hover:bg-white/[0.08]"
                  >
                    <Glasses className="h-3.5 w-3.5 text-[#818CF8]" />
                    AR Try-On
                  </Link>
                  <Link
                    href="/games"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3 py-2 font-semibold text-[#E2E8F0] transition hover:border-[#E2C275]/40 hover:bg-white/[0.08]"
                  >
                    <Gamepad2 className="h-3.5 w-3.5 text-[#E2C275]" />
                    Vision Gym
                  </Link>
                  <Link
                    href="/coach"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3 py-2 font-semibold text-[#E2E8F0] transition hover:border-[#E2C275]/40 hover:bg-white/[0.08]"
                  >
                    <HeartPulse className="h-3.5 w-3.5 text-[#38BDF8]" />
                    Eye Coach
                  </Link>
                  <Link
                    href="/campaigns"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3 py-2 font-semibold text-[#E2E8F0] transition hover:border-[#E2C275]/40 hover:bg-white/[0.08]"
                  >
                    <Users className="h-3.5 w-3.5 text-[#38BDF8]" />
                    Campaigns
                  </Link>
                  <Link
                    href="/doctor"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3 py-2 font-semibold text-[#E2E8F0] transition hover:border-[#E2C275]/40 hover:bg-white/[0.08]"
                  >
                    <Stethoscope className="h-3.5 w-3.5 text-[#E2C275]" />
                    Doctor Portal
                  </Link>
                  <Link
                    href="/about"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3 py-2 font-semibold text-[#E2E8F0] transition hover:border-[#E2C275]/40 hover:bg-white/[0.08]"
                  >
                    <Info className="h-3.5 w-3.5 text-[#818CF8]" />
                    Science &amp; Partners
                  </Link>
                  <Link
                    href="/calibration"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3 py-2 font-semibold text-[#E2E8F0] transition hover:border-[#E2C275]/40 hover:bg-white/[0.08] md:hidden"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#E2C275]" />
                    Calibration
                  </Link>
                  <Link
                    href="/clinic"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3 py-2 font-semibold text-[#E2E8F0] transition hover:border-[#E2C275]/40 hover:bg-white/[0.08] md:hidden"
                  >
                    <Building2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                    Clinic
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <FeedbackWidget route="/" userId={auth.user?.id ?? null} />
                  <button
                    type="button"
                    onClick={() => setShowVaultModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.08] px-3 py-2 font-semibold text-emerald-200 transition hover:border-emerald-400/45 hover:bg-emerald-500/[0.14]"
                  >
                    <Shield className="h-3.5 w-3.5 text-emerald-400" />
                    Data &amp; Privacy Vault
                  </button>
                </div>
              </div>
            </main>
          </SpatialBackdrop>
        </>
      )}

      {showVaultModal && (
        <DataVaultModal
          onClose={() => setShowVaultModal(false)}
          onDataChanged={() => {
            setSessionState(loadSessions());
            setProfilesOverride(loadFamilyProfiles());
            setActiveProfileOverride(loadActiveProfileId());
          }}
        />
      )}

      {showAuthModal && (
        <AuthModal
          configured={auth.configured}
          user={auth.user}
          localSessionCount={isClient ? loadSessions().length : 0}
          onClose={() => setShowAuthModal(false)}
          onSignInPassword={auth.signInWithPassword}
          onSignUpPassword={auth.signUpWithPassword}
          onSignInMagicLink={auth.signInWithMagicLink}
          onSignOut={auth.signOut}
          onMigrated={() => {
            if (auth.user?.id) {
              void loadSessionsMerged(auth.user.id).then((merged) =>
                setSessionState(merged)
              );
            }
          }}
        />
      )}
    </div>
  );
}

function StepCard({
  num,
  title,
  desc,
}: {
  num: string;
  title: string;
  desc: string;
}) {
  return (
    <SpatialCard className="p-5">
      <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2C275]/45 bg-[#E2C275]/14 font-mono text-xs font-bold text-[#F3D796]">
        {num}
      </div>
      <h2 className="mt-3.5 text-sm font-semibold text-[#F8FAFC]">{title}</h2>
      <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">{desc}</p>
    </SpatialCard>
  );
}

function MiniPill({
  icon,
  label,
  desc,
}: {
  icon: React.ReactNode;
  label: string;
  desc: string;
}) {
  return (
    <SpatialCard className="px-4 py-3.5" maxTiltDeg={4.5}>
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.04]">
          {icon}
        </span>
        <div>
          <div className="text-xs font-semibold text-[#F8FAFC]">{label}</div>
          <div className="text-[11px] text-[#94A3B8]">{desc}</div>
        </div>
      </div>
    </SpatialCard>
  );
}
