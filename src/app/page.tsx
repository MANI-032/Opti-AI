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
  TrendingDown,
  Users,
  X,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { DataVaultModal } from "@/components/DataVaultModal";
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

const OpticalEyeHero3D = dynamic(
  () =>
    import("@/features/hero3d/OpticalEyeHero3D").then((m) => m.OpticalEyeHero3D),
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

    const rawLeft = estimateEyeDiopter({
      distanceLogMar: acuityData.leftEye.estimate.mean,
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
      personalOffsets.osOffsetD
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
      personalOffsets.odOffsetD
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

  return (
    <div
      className={
        view === "landing"
          ? "min-h-screen bg-[#f4f7fb]"
          : isFullscreenFlow
            ? "min-h-screen bg-white"
            : "min-h-screen bg-[#f4f7fb]"
      }
    >
      {!isFullscreenFlow && view !== "landing" && (
        <AppHeader
          variant="light"
          historyCount={history.length}
          userEmail={auth.user?.email ?? null}
          onGoHome={() => setView("landing")}
          onOpenHistory={handleOpenHistory}
          onOpenAuth={() => setShowAuthModal(true)}
        />
      )}

      {view === "landing" && (
        <>
          {/* ============ COSMIC 3D OPTICAL EYE HERO ============ */}
          <SpatialBackdrop variant="cosmic" className="pb-14 sm:pb-20">
            <AppHeader
              variant="dark"
              historyCount={history.length}
              userEmail={auth.user?.email ?? null}
              onGoHome={() => setView("landing")}
              onOpenHistory={handleOpenHistory}
              onOpenAuth={() => setShowAuthModal(true)}
            />

            <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-10">
              {challengeInfo && (
                <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-400/35 bg-gradient-to-r from-cyan-500/15 via-indigo-500/15 to-fuchsia-500/15 px-4 py-3 text-xs text-white backdrop-blur-md">
                  <div className="flex items-center gap-2.5">
                    <Rocket className="h-4 w-4 shrink-0 text-cyan-300" />
                    <span>
                      <strong>{challengeInfo.by}</strong> unlocked{" "}
                      <strong className="text-cyan-200">{challengeInfo.rankLabel}</strong>
                      {challengeInfo.acuity ? ` (${challengeInfo.acuity})` : ""} on OptiAI —
                      Can you beat their vision rank?
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setView("calibration")}
                      className="rounded-lg bg-cyan-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-cyan-400"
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
                {/* Left Column: Headline, Trust Metrics, Spatial CTA */}
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  className="lg:col-span-5"
                >
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-3 py-1 text-xs font-medium text-emerald-200 backdrop-blur-md">
                    <Lock className="h-3 w-3" />
                    <span>{t.landing.privacyBadge}</span>
                  </div>

                  <h1 className="mt-5 text-4xl font-bold tracking-tight text-white sm:text-5xl lg:leading-[1.08]">
                    {t.landing.headlineStart}{" "}
                    <span className="bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300 bg-clip-text text-transparent">
                      {t.landing.headlineAccent}
                    </span>
                  </h1>

                  <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-300 sm:text-base">
                    {t.landing.subtitle}
                  </p>

                  {/* Live Clinical Trust Strip */}
                  <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-[11px] font-medium text-cyan-200/85">
                    <span>ISO 8596</span>
                    <span className="text-white/25">·</span>
                    <span>Bayesian QUEST</span>
                    <span className="text-white/25">·</span>
                    <span>100% On-Device</span>
                    <span className="text-white/25">·</span>
                    <span>EN / తెలుగు / हिंदी</span>
                  </div>

                  <div className="mt-7 flex min-h-[54px] flex-wrap items-center gap-3">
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

                  <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      {t.landing.bulletCard}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      {t.landing.bulletNoAccount}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      {t.landing.bulletSteps}
                    </span>
                  </div>

                  <div className="mt-3">
                    <IosInstallBanner />
                  </div>
                </motion.div>

                {/* Right Column: Live GLSL 3D Optical Eye Hero + Mode Pills */}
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
                  <OpticalEyeHero3D mode={heroMode} onChangeMode={setHeroMode} />
                </motion.div>
              </div>
            </section>
          </SpatialBackdrop>

          {/* ============ 3D SPATIAL BENTO GRID & DETAILS ============ */}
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
                  icon={<Mic className="h-4 w-4 text-teal-700" />}
                  label={t.landing.pillVoiceTitle}
                  desc={t.landing.pillVoiceDesc}
                />
                <MiniPill
                  icon={<Smartphone className="h-4 w-4 text-teal-700" />}
                  label={t.landing.pillRemoteTitle}
                  desc={t.landing.pillRemoteDesc}
                />
                <MiniPill
                  icon={<SunMedium className="h-4 w-4 text-teal-700" />}
                  label={t.landing.pillContrastTitle}
                  desc={t.landing.pillContrastDesc}
                />
                <MiniPill
                  icon={<Compass className="h-4 w-4 text-teal-700" />}
                  label={t.landing.pillAstigTitle}
                  desc={t.landing.pillAstigDesc}
                />
              </motion.div>

              <SpatialCard className="mt-8" disableTilt>
                <button
                  type="button"
                  onClick={() => setShowHowItWorks((v) => !v)}
                  className="flex w-full items-center justify-between px-5 py-3.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
                >
                  <span>{t.landing.howItWorks}</span>
                  {showHowItWorks ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
                {showHowItWorks && (
                  <div className="grid gap-4 border-t border-slate-100 px-5 py-4 text-xs leading-relaxed text-slate-600 sm:grid-cols-3">
                    <div>
                      <strong className="font-semibold text-slate-800">Nyquist-Safe Optics</strong>
                      <p className="mt-1">
                        5-arcminute Tumbling E &amp; Landolt C optotypes enforce ≥1.5
                        physical device pixels per stroke with HiDPI canvas snapping at
                        small sizes so bars never blur into dots.
                      </p>
                    </div>
                    <div>
                      <strong className="font-semibold text-slate-800">Bayesian QUEST + Defocus Model</strong>
                      <p className="mt-1">
                        Adaptive 4-AFC LogMAR thresholds map via published Blendowske (2015) /
                        Smith (1991) curves into 0.25 D steps, refined by Red–Green Duochrome
                        and 40 cm Near Vision checks.
                      </p>
                    </div>
                    <div>
                      <strong className="font-semibold text-slate-800">Local Computer Vision</strong>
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
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/80 pt-5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/lens-lab"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50/50"
                  >
                    <Layers className="h-3.5 w-3.5 text-cyan-700" />
                    Lens Lab
                  </Link>
                  <Link
                    href="/myopia-risk"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50/50"
                  >
                    <TrendingDown className="h-3.5 w-3.5 text-emerald-700" />
                    Myopia Risk
                  </Link>
                  <Link
                    href="/tryon"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50/50"
                  >
                    <Glasses className="h-3.5 w-3.5 text-indigo-600" />
                    AR Try-On
                  </Link>
                  <Link
                    href="/games"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50/50"
                  >
                    <Gamepad2 className="h-3.5 w-3.5 text-fuchsia-600" />
                    Vision Gym
                  </Link>
                  <Link
                    href="/coach"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50/50"
                  >
                    <HeartPulse className="h-3.5 w-3.5 text-teal-700" />
                    Eye Coach
                  </Link>
                  <Link
                    href="/campaigns"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50/50"
                  >
                    <Users className="h-3.5 w-3.5 text-teal-700" />
                    Campaigns
                  </Link>
                  <Link
                    href="/doctor"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50/50"
                  >
                    <Stethoscope className="h-3.5 w-3.5 text-slate-700" />
                    Doctor Portal
                  </Link>
                  <Link
                    href="/about"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50/50"
                  >
                    <Info className="h-3.5 w-3.5 text-indigo-700" />
                    Science &amp; Partners
                  </Link>
                  <Link
                    href="/calibration"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50/50 md:hidden"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                    Calibration
                  </Link>
                  <Link
                    href="/clinic"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50/50 md:hidden"
                  >
                    <Building2 className="h-3.5 w-3.5 text-teal-700" />
                    Clinic
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => setShowVaultModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50/60"
                >
                  <Shield className="h-3.5 w-3.5 text-emerald-700" />
                  Data &amp; Privacy Vault
                </button>
              </div>
            </main>
          </SpatialBackdrop>
        </>
      )}

      {view === "calibration" && (
        <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
          <CalibrationStudio
            onBackHome={() => setView("landing")}
            onComplete={handleCalibrationComplete}
          />
        </main>
      )}

      {view === "testing" && calibration && (
        <TestSession
          calibration={calibration}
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
          onComplete={(res) => advanceAfter("color", { color: res })}
          onSkipStage={() => advanceAfter("color", { color: null })}
        />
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

      {view === "history" && (
        <main className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Eye className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-xl font-semibold text-slate-900">
            No saved checks yet
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Complete your first guided check to see your estimated eyesight power and
            track changes over time.
          </p>
          <button
            type="button"
            onClick={() => setView("calibration")}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
          >
            <Sparkles className="h-4 w-4" />
            Start First Check
          </button>
        </main>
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
      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-cyan-600 text-xs font-bold text-white shadow-sm shadow-teal-600/25">
        {num}
      </div>
      <h2 className="mt-3 text-sm font-semibold text-slate-900">{title}</h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-600">{desc}</p>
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
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-50 ring-1 ring-teal-200/70">
          {icon}
        </span>
        <div>
          <div className="text-xs font-semibold text-slate-900">{label}</div>
          <div className="text-[11px] text-slate-500">{desc}</div>
        </div>
      </div>
    </SpatialCard>
  );
}
