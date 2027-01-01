"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  CalendarPlus,
  Camera,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  FileText,
  Glasses,
  MapPin,
  MessageCircle,
  Microscope,
  Printer,
  RotateCcw,
  Ruler,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  SunMedium,
  Trash2,
} from "lucide-react";
import { PrescriptionCompareCard } from "@/features/calibration-flywheel/PrescriptionCompareCard";
import { getCosmicTier } from "@/features/certificate/cosmicTier";
import { VisionCertificateModal } from "@/features/certificate/VisionCertificateModal";
import {
  estimateEyeDiopter,
  type EyeDiopterEstimate,
} from "@/lib/clinical/diopterEstimator";
import { buildUnifiedVisionProfile } from "@/lib/clinical/unifiedProfile";
import { formatLogMar, logMarToSnellen } from "@/lib/optics";
import {
  buildGoogleCalendarReminderUrl,
  downloadEyeCheckReminderIcs,
} from "@/lib/calendar/reminderIcs";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { useVoiceGuide } from "@/lib/audio/useVoiceGuide";
import { InlineFeedbackCard } from "@/features/feedback/FeedbackWidget";
import { hasAnyRedFlag } from "@/features/safety/RedFlagTriage";
import { downloadClinicalPdf } from "./generateClinicalPdf";
import {
  buildSummaryPayloadFromSession,
  buildSummaryShareUrl,
} from "@/lib/report/shareCodec";
import { AskOptiAiDrawer } from "./AskOptiAiDrawer";
import { VisionSimulator } from "./VisionSimulator";
import { EyeSummaryCard } from "./EyeSummaryCard";
import { LongitudinalChart } from "./LongitudinalChart";
import { PsychometricChart } from "./PsychometricChart";
import type { StoredSession } from "./types";

const EyeOptics3DLab = dynamic(
  () => import("./EyeOptics3DLab").then((m) => m.EyeOptics3DLab),
  { ssr: false }
);

interface ScreeningReportProps {
  session: StoredSession;
  history: StoredSession[];
  userId?: string | null;
  autoOpenCertificate?: boolean;
  onSelectSession: (session: StoredSession) => void;
  onDeleteSession: (sessionId: string) => void;
  onClearHistory: () => void;
  onStartNewTest: () => void;
}

export function ScreeningReport({
  session,
  history,
  userId = null,
  autoOpenCertificate = false,
  onSelectSession,
  onDeleteSession,
  onClearHistory,
  onStartNewTest,
}: ScreeningReportProps) {
  const { lang, t } = useLanguage();
  const voiceGuide = useVoiceGuide(lang);

  useEffect(() => {
    if (voiceGuide.enabled && autoOpenCertificate) {
      voiceGuide.speakCue("complete");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenCertificate, voiceGuide.enabled]);
  const [activeTab, setActiveTab] = useState<"summary" | "clinical">("summary");
  const [showCertificate, setShowCertificate] = useState(autoOpenCertificate);
  const [reminderSaved, setReminderSaved] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const {
    reliability,
    assessment,
    contrastResult,
    astigmatismResult,
    duochromeResult,
    nearVisionResult,
  } = session;

  const estLeft =
    session.diopterLeft ??
    estimateEyeDiopter({
      distanceLogMar: session.leftEye.estimate.mean,
      distanceCm: session.actualMeanDistanceCm ?? session.targetDistanceCm,
      posteriorSd: session.leftEye.estimate.sd,
      duochrome: duochromeResult?.leftEye,
      nearLogMar: nearVisionResult?.nearLogMar,
      ageBracket: session.ageBracket,
      blurSymptom: session.blurSymptom,
      astigmatism: astigmatismResult,
      manualFallback: session.telemetryMode === "manual-fallback",
      hitResolutionCeiling: session.leftEye.hitResolutionCeiling,
    });

  const estRight =
    session.diopterRight ??
    estimateEyeDiopter({
      distanceLogMar: session.rightEye.estimate.mean,
      distanceCm: session.actualMeanDistanceCm ?? session.targetDistanceCm,
      posteriorSd: session.rightEye.estimate.sd,
      duochrome: duochromeResult?.rightEye,
      nearLogMar: nearVisionResult?.nearLogMar,
      ageBracket: session.ageBracket,
      blurSymptom: session.blurSymptom,
      astigmatism: astigmatismResult,
      manualFallback: session.telemetryMode === "manual-fallback",
      hitResolutionCeiling: session.rightEye.hitResolutionCeiling,
    });

  const profile = buildUnifiedVisionProfile({
    leftEye: session.leftEye,
    rightEye: session.rightEye,
    reliability,
    contrast: contrastResult,
    astigmatism: astigmatismResult,
  });

  const bestEyeLogMar = Math.min(
    session.rightEye.estimate.mean,
    session.leftEye.estimate.mean
  );
  const cosmicTier = getCosmicTier(bestEyeLogMar);
  const odSnellen = logMarToSnellen(session.rightEye.estimate.mean);
  const osSnellen = logMarToSnellen(session.leftEye.estimate.mean);
  const calibrationBadge =
    session.calibrationMethod === "screen-diagonal" && session.diagonalInches
      ? `${session.diagonalInches}" Display Cal.`
      : session.telemetryMode === "webcam"
        ? "Card + Camera Verified"
        : "ID-1 Card Calibrated";

  const certificateData = {
    dateLabel: new Date(session.createdAt).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
    calibrationBadge,
    tier: cosmicTier,
    odSph: estRight.formattedSph,
    odAcuity: session.rightEye.hitResolutionCeiling
      ? "6/6+ · 20/20+"
      : `${odSnellen.metric} · ${odSnellen.imperial}`,
    odSubtitle: estRight.conditionLabel,
    osSph: estLeft.formattedSph,
    osAcuity: session.leftEye.hitResolutionCeiling
      ? "6/6+ · 20/20+"
      : `${osSnellen.metric} · ${osSnellen.imperial}`,
    osSubtitle: estLeft.conditionLabel,
    reliabilityPct: reliability.overallScore,
    contrastLabel: contrastResult ? contrastResult.category : null,
    astigmatismLabel: astigmatismResult
      ? astigmatismResult.hasFlag
        ? astigmatismResult.estimatedAxisDeg !== null
          ? `Axis ${astigmatismResult.estimatedAxisDeg}°`
          : "Check"
        : "Clear"
      : null,
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          { ...session, diopterLeft: estLeft, diopterRight: estRight, unifiedProfile: profile },
          null,
          2
        ),
      ],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `optiai-screening-${session.createdAt.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadClinicalPdf = () => {
    setDownloadingPdf(true);
    try {
      downloadClinicalPdf(session, { estLeft, estRight });
    } finally {
      window.setTimeout(() => setDownloadingPdf(false), 300);
    }
  };

  const handleDownloadIcs = () => {
    downloadEyeCheckReminderIcs(session);
    setReminderSaved(true);
    window.setTimeout(() => setReminderSaved(false), 3200);
  };

  const googleCalendarUrl = buildGoogleCalendarReminderUrl(session);

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      {/* Header & actions */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 font-semibold text-teal-800">
              {t.report.badge}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              {session.telemetryMode === "webcam" ? (
                <>
                  <Camera className="h-3 w-3 text-emerald-600" />
                  {t.report.cameraVerified}
                </>
              ) : (
                <>
                  <Ruler className="h-3 w-3 text-slate-500" />
                  {t.report.manualDistance} ({session.targetDistanceCm} cm)
                </>
              )}
            </span>
            <span>{new Date(session.createdAt).toLocaleString()}</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {t.report.title}
          </h1>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCertificate(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-3.5 py-2 text-xs font-semibold text-cyan-200 shadow-sm ring-1 ring-cyan-400/40 transition hover:brightness-115"
          >
            <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
            {t.report.shareCosmic}
          </button>
          <button
            type="button"
            onClick={handleDownloadClinicalPdf}
            disabled={downloadingPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-900 shadow-xs transition hover:bg-teal-100 disabled:opacity-60"
          >
            <FileText className="h-3.5 w-3.5 text-teal-700" />
            {downloadingPdf ? t.report.pdfDownloading : t.report.downloadClinicalPdf}
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            {t.report.exportJson}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            {t.report.printPdf}
          </button>
          <button
            type="button"
            onClick={onStartNewTest}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t.report.newCheck}
          </button>
        </div>
      </div>

      {/* Urgent Red-Flag Banner when flagged pre-screening */}
      {session.redFlags && hasAnyRedFlag(session.redFlags) && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs leading-relaxed text-rose-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <p>
            <strong className="font-bold">Urgent Eye Care Referral:</strong>{" "}
            You reported sudden/painful eye symptoms before testing. Please see
            an ophthalmologist promptly for an in-person clinical exam.
          </p>
        </div>
      )}

      {/* Trustworthy optometry screening disclaimer right beneath header */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/85 px-4 py-3 text-xs leading-relaxed text-amber-950"
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <p>
          <strong className="font-semibold">{t.report.disclaimerStrong}</strong>{" "}
          {t.report.disclaimerBody}
        </p>
      </div>

      {/* Tab Bar */}
      <div className="no-print inline-flex w-full rounded-2xl border border-slate-200 bg-slate-100/80 p-1 sm:w-auto">
        <button
          type="button"
          onClick={() => setActiveTab("summary")}
          className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:flex-none ${
            activeTab === "summary"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Glasses className="h-3.5 w-3.5 text-teal-700" />
          {t.report.summaryTab}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("clinical")}
          className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:flex-none ${
            activeTab === "clinical"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Microscope className="h-3.5 w-3.5 text-teal-700" />
          {t.report.clinicalTab}
        </button>
      </div>

      {/* 3-Month Eye Check Calendar Reminder Card */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#818CF8]/30 bg-gradient-to-r from-[#818CF8]/14 via-[#0B1124]/85 to-[#38BDF8]/12 px-5 py-4 backdrop-blur-xl">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
            <CalendarPlus className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {t.report.reminderTitle}
            </h2>
            <p className="mt-0.5 max-w-xl text-xs text-slate-600">
              {t.report.reminderDesc}
            </p>
            {reminderSaved && (
              <p className="mt-1 text-xs font-semibold text-emerald-700">
                {t.report.reminderSavedNote}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={googleCalendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-800"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            {t.report.addGoogleCal}
          </a>
          <button
            type="button"
            onClick={handleDownloadIcs}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            {t.report.downloadIcs}
          </button>
        </div>
      </div>

      {/* ============ PRESCRIPTION-STYLE POWER SUMMARY (default & print) ============ */}
      <div className={activeTab === "summary" ? "space-y-5" : "hidden space-y-5 print:block"}>
        {/* Prescription-style OD (Right) & OS (Left) hero cards — standard optometry order */}
        <div className="grid gap-5 md:grid-cols-2">
          <PrescriptionEyeCard
            code="OD"
            title="Right Eye (OD)"
            estimate={estRight}
            acuityLogMar={session.rightEye.estimate.mean}
            hitResolutionCeiling={Boolean(session.rightEye.hitResolutionCeiling)}
            duochrome={duochromeResult?.rightEye ?? null}
          />
          <PrescriptionEyeCard
            code="OS"
            title="Left Eye (OS)"
            estimate={estLeft}
            acuityLogMar={session.leftEye.estimate.mean}
            hitResolutionCeiling={Boolean(session.leftEye.hitResolutionCeiling)}
            duochrome={duochromeResult?.leftEye ?? null}
          />
        </div>

        {/* Opt-in real prescription comparison & personal calibration drawer */}
        <PrescriptionCompareCard
          sessionId={session.id}
          userId={userId}
          predictedOdSph={estRight.sphDiopter}
          predictedOsSph={estLeft.sphDiopter}
          odDistanceLogMar={session.rightEye.estimate.mean}
          osDistanceLogMar={session.leftEye.estimate.mean}
        />

        {/* Compact secondary Wellness & Screening Signals bar */}
        <div className="print-break-avoid flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-teal-200 bg-teal-50 font-mono text-sm font-bold text-teal-800">
              {profile.score}
            </span>
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Vision Wellness Index: {profile.score}/100
              </div>
              <p className="text-[11px] text-slate-500">
                {profile.nextStepAction}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
            <span>{reliability.label} Tracking Confidence ({reliability.overallScore}%)</span>
          </div>
        </div>

        {/* Supporting Check Badges (Near / Contrast / Astigmatism) */}
        <div className="print-break-avoid grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <BookOpen className="h-4 w-4 text-teal-700" />
                Near Check (40 cm)
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  !nearVisionResult
                    ? "bg-slate-100 text-slate-500"
                    : nearVisionResult.nearLogMar <= 0.2
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-amber-50 text-amber-800"
                }`}
              >
                {nearVisionResult ? nearVisionResult.snellenImperial : "Not run"}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {nearVisionResult
                ? nearVisionResult.nearLogMar <= 0.2
                  ? "Comfortable near focus at 40 cm (helps distinguish + vs − power)."
                  : `Reading acuity ~${nearVisionResult.snellenMetric} (${nearVisionResult.snellenImperial}) at 40 cm.`
                : "Include the 25-second near check next time to refine + vs − power."}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <SunMedium className="h-4 w-4 text-teal-700" />
                Contrast &amp; Low-Light
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  !contrastResult
                    ? "bg-slate-100 text-slate-500"
                    : contrastResult.category === "Excellent" ||
                        contrastResult.category === "Good"
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-amber-50 text-amber-800"
                }`}
              >
                {contrastResult ? contrastResult.category : "Not run"}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {contrastResult
                ? `Smallest faint shape spotted: ${contrastResult.thresholdPercent}% contrast (${contrastResult.logCs.toFixed(2)} logCS).`
                : "Optional 45-second check screens glare & night-driving comfort."}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <Compass className="h-4 w-4 text-teal-700" />
                Astigmatism Dial
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  !astigmatismResult
                    ? "bg-slate-100 text-slate-500"
                    : astigmatismResult.hasFlag
                      ? "bg-amber-50 text-amber-800"
                      : "bg-emerald-50 text-emerald-800"
                }`}
              >
                {!astigmatismResult
                  ? "Not run"
                  : astigmatismResult.hasFlag
                    ? astigmatismResult.estimatedAxisDeg !== null
                      ? `Axis ${astigmatismResult.estimatedAxisDeg}°`
                      : "Flagged"
                    : "Even"}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {astigmatismResult
                ? astigmatismResult.summary
                : "Optional 20-second clock dial checks uneven line sharpness."}
            </p>
          </div>
        </div>

        {/* Phase 5 Supplementary Clinical Screening Strip (PD / Amsler / Color Vision) */}
        {(session.pdResult || session.amslerResult || session.colorVisionResult) && (
          <div className="grid gap-3 sm:grid-cols-3">
            {session.pdResult && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-[11px] font-medium text-slate-500">
                  Pupillary Distance (PD)
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
                  {session.pdResult.binocularPdMm.toFixed(1)} mm
                </div>
                <div className="text-[11px] text-slate-500">
                  OD {session.pdResult.monocularOdMm.toFixed(1)} · OS{" "}
                  {session.pdResult.monocularOsMm.toFixed(1)} (±
                  {session.pdResult.uncertaintyMm.toFixed(1)} mm)
                </div>
              </div>
            )}
            {session.amslerResult && (
              <div
                className={`rounded-2xl border p-4 ${
                  session.amslerResult.status === "distortion_flagged"
                    ? "border-rose-200 bg-rose-50"
                    : "border-emerald-200 bg-emerald-50/70"
                }`}
              >
                <div className="text-[11px] font-medium text-slate-600">
                  Amsler Grid (Macular)
                </div>
                <div
                  className={`mt-1 text-base font-bold ${
                    session.amslerResult.status === "distortion_flagged"
                      ? "text-rose-800"
                      : "text-emerald-800"
                  }`}
                >
                  {session.amslerResult.status === "distortion_flagged"
                    ? "Distortion Flagged"
                    : "Straight & Clear"}
                </div>
                <div className="text-[11px] text-slate-600">
                  {session.amslerResult.summary}
                </div>
              </div>
            )}
            {session.colorVisionResult && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-[11px] font-medium text-slate-500">
                  Color Vision Screening
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-900">
                  {session.colorVisionResult.score}/{session.colorVisionResult.totalPlates}
                </div>
                <div className="text-[11px] text-slate-600">
                  {session.colorVisionResult.category}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Interactive Personalized 3D Eye Refraction Lab */}
        <EyeOptics3DLab
          leftSphD={estLeft.sphDiopter}
          rightSphD={estRight.sphDiopter}
          astigmatismAxisDeg={astigmatismResult?.estimatedAxisDeg ?? null}
          hasAstigmatism={Boolean(astigmatismResult?.hasFlag)}
        />

        {/* On-Device Trilingual "Ask OptiAI" Result Explainer */}
        <AskOptiAiDrawer
          context={{
            odSph: estRight.sphDiopter,
            osSph: estLeft.sphDiopter,
            odAcuity: odSnellen.metric,
            osAcuity: osSnellen.metric,
            asymmetryLogMar: assessment.asymmetryLogMar,
            contrastCategory: contrastResult?.category ?? null,
            astigmatismLabel: astigmatismResult
              ? astigmatismResult.hasFlag
                ? `Flagged (${astigmatismResult.estimatedAxisDeg ?? "—"}°)`
                : "Even"
              : null,
            amslerStatus: session.amslerResult?.status ?? null,
            colorCategory: session.colorVisionResult?.category ?? null,
            reliabilityPct: reliability.overallScore,
          }}
        />

        {/* Interactive Live Vision Simulator */}
        <div className="no-print">
          <VisionSimulator
            worseEyeLogMar={Math.max(
              session.leftEye.estimate.mean,
              session.rightEye.estimate.mean
            )}
            astigmatismAxisDeg={astigmatismResult?.estimatedAxisDeg ?? null}
            contrastPercent={contrastResult?.thresholdPercent ?? null}
          />
        </div>

        {/* 1-Tap Optometrist & WhatsApp Clinic Handoff */}
        {(() => {
          const sharePayload = buildSummaryPayloadFromSession(
            session,
            estLeft,
            estRight,
            { clinicName: session.clinicName }
          );
          const origin =
            typeof window !== "undefined" && !window.location.hostname.includes("localhost")
              ? window.location.origin
              : "https://opti-ai-vision.netlify.app";
          const summaryUrl = buildSummaryShareUrl(sharePayload, origin);
          const waText = encodeURIComponent(
            `OptiAI Vision Screening Summary (${sharePayload.d})\nOD (Right): ${estRight.formattedSph} (${odSnellen.metric})\nOS (Left): ${estLeft.formattedSph} (${osSnellen.metric})\nReliability: ${reliability.overallScore}%\nInteractive 3D Summary: ${summaryUrl}\n(Screening estimate only — not a prescription.)`
          );
          return (
            <div className="no-print rounded-2xl border border-[#38BDF8]/30 bg-gradient-to-r from-[#38BDF8]/12 via-[#0B1124]/85 to-[#818CF8]/12 p-4 backdrop-blur-xl sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Next Step: Confirm With a Licensed Optometrist
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Share your non-PII screening summary (with interactive 3D eye model)
                    directly with your eye clinic or family.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/tryon"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-900 shadow-2xs transition hover:bg-indigo-100"
                  >
                    <Glasses className="h-3.5 w-3.5 text-indigo-700" />
                    Try On Frames ({estRight.formattedSph}
                    {session.pdResult ? ` / ${Math.round(session.pdResult.binocularPdMm)} mm PD` : ""})
                  </Link>
                  <a
                    href="https://www.google.com/maps/search/optometrist+eye+clinic+near+me"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50"
                  >
                    <MapPin className="h-3.5 w-3.5 text-teal-700" />
                    Find Nearby Eye Clinics
                  </a>
                  <a
                    href={`https://wa.me/?text=${waText}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Share via WhatsApp
                  </a>
                  <a
                    href={summaryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900 hover:bg-teal-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    QR Summary
                  </a>
                </div>
              </div>
            </div>
          );
        })()}

        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 px-5 py-3.5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-teal-700" />
            Inspect LogMAR, 95% credible intervals, QUEST convergence curves, and power trend over time.
          </span>
          <button
            type="button"
            onClick={() => setActiveTab("clinical")}
            className="font-semibold text-teal-800 hover:underline"
          >
            Open Clinical Deep Dive →
          </button>
        </div>
      </div>

      {/* ============ CLINICAL DEEP DIVE ============ */}
      <div className={activeTab === "clinical" ? "space-y-5" : "hidden space-y-5 print:block"}>
        {assessment.hasAnisometropiaFlag && (
          <div className="print-break-avoid flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-rose-950">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <h2 className="text-sm font-semibold">
                Inter-Ocular Asymmetry Flag (Possible Anisometropia)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-rose-900">
                Difference between OS and OD is{" "}
                <strong className="font-mono font-semibold">
                  {assessment.asymmetryLogMar.toFixed(2)} LogMAR
                </strong>{" "}
                (flag threshold: ≥ 0.20 LogMAR). {assessment.recommendation}
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          <EyeSummaryCard
            result={session.leftEye}
            category={assessment.leftCategory}
            refractiveBracket={estLeft.formattedRange}
          />
          <EyeSummaryCard
            result={session.rightEye}
            category={assessment.rightCategory}
            refractiveBracket={estRight.formattedRange}
          />
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="print-break-avoid rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Data Quality &amp; Reliability
                </h3>
                <p className="text-xs text-slate-500">Composite tracking score</p>
              </div>
              <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xl font-bold text-slate-900">
                {reliability.overallScore}%
              </span>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <ScoreBar label="Distance Stability" score={reliability.distanceScore} max={40} />
              <ScoreBar label="Anti-Squint Compliance" score={reliability.antiSquintScore} max={25} />
              <ScoreBar label="Psychometric Convergence" score={reliability.convergenceScore} max={25} />
              <ScoreBar label="Ambient Lighting" score={reliability.lightingScore} max={10} />
            </div>

            <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-600">
              {reliability.notes.map((note, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="print-break-avoid rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
            <h3 className="text-sm font-semibold text-slate-900">
              Defocus Model &amp; Optical Telemetry
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Estimated spherical power derives from Blendowske (2015) / Smith (1991)
              uncorrected acuity vs. defocus curves rounded to 0.25 D steps, with sign
              resolved via Red–Green Duochrome ({duochromeResult ? `OS: ${duochromeResult.leftEye}, OD: ${duochromeResult.rightEye}` : "not run"}),
              Distance vs. Near (40 cm), and age/symptom profile.
            </p>
            <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-slate-50 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Left–Right Gap
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-900">
                  {assessment.asymmetryLogMar.toFixed(2)} LogMAR
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Optical Scale
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-900">
                  {session.pixelsPerMm.toFixed(2)} px/mm
                </div>
                <div className="text-[10px] text-slate-500">
                  {session.calibrationMethod === "screen-diagonal" && session.diagonalInches
                    ? `${session.diagonalInches}" diag`
                    : "ID-1 card"}{" "}
                  · DPR {session.calibratedDpr.toFixed(2)} · {session.targetDistanceCm} cm
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Lens Lock
                </div>
                <div className="mt-1 flex items-center gap-1 text-sm font-semibold text-slate-900">
                  {session.referenceFocalLocked ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Locked (50 cm)
                    </>
                  ) : (
                    <span className="text-slate-600">Default FOV</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <PsychometricChart
          leftEye={session.leftEye}
          rightEye={session.rightEye}
        />

        <LongitudinalChart sessions={history} />

        {/* History table */}
        {history.length > 0 && (
          <div className="no-print rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Saved Checks (Local Browser Storage)
              </h3>
              {history.length > 1 && (
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All
                </button>
              )}
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    <th className="py-2 px-3 font-semibold">Right (OD)</th>
                    <th className="py-2 px-3 font-semibold">Left (OS)</th>
                    <th className="py-2 px-3 font-semibold">Quality</th>
                    <th className="py-2 pl-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((item) => {
                    const isCurrent = item.id === session.id;
                    const rEst =
                      item.diopterRight ??
                      estimateEyeDiopter({
                        distanceLogMar: item.rightEye.estimate.mean,
                        distanceCm: item.actualMeanDistanceCm ?? item.targetDistanceCm,
                      });
                    const lEst =
                      item.diopterLeft ??
                      estimateEyeDiopter({
                        distanceLogMar: item.leftEye.estimate.mean,
                        distanceCm: item.actualMeanDistanceCm ?? item.targetDistanceCm,
                      });
                    return (
                      <tr key={item.id} className={isCurrent ? "bg-teal-50/40" : "hover:bg-slate-50"}>
                        <td className="py-2.5 pr-3 font-medium text-slate-800">
                          {new Date(item.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">
                          {rEst.formattedSph}{" "}
                          <span className="font-normal text-slate-400">
                            ({formatLogMar(item.rightEye.estimate.mean)})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">
                          {lEst.formattedSph}{" "}
                          <span className="font-normal text-slate-400">
                            ({formatLogMar(item.leftEye.estimate.mean)})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700">
                          {item.reliability.overallScore}%
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {!isCurrent && (
                              <button
                                type="button"
                                onClick={() => onSelectSession(item)}
                                className="font-semibold text-teal-700 hover:underline"
                              >
                                View
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteSession(item.id)}
                              aria-label="Delete session"
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <InlineFeedbackCard userId={userId} />

      {showCertificate && (
        <VisionCertificateModal
          createdAtIso={session.createdAt}
          renderData={certificateData}
          onClose={() => setShowCertificate(false)}
        />
      )}
    </div>
  );
}

function PrescriptionEyeCard({
  code,
  title,
  estimate,
  acuityLogMar,
  hitResolutionCeiling,
  duochrome,
}: {
  code: "OD" | "OS";
  title: string;
  estimate: EyeDiopterEstimate;
  acuityLogMar: number;
  hitResolutionCeiling: boolean;
  duochrome: string | null;
}) {
  const snellen = logMarToSnellen(acuityLogMar);
  const toneBorder =
    estimate.sphDiopter === 0 && !estimate.nearAddDiopter
      ? "border-emerald-400/35 bg-gradient-to-br from-emerald-500/14 via-[#0B1124]/85 to-[#0B1124]/75"
      : estimate.sign === -1
        ? "border-[#38BDF8]/35 bg-gradient-to-br from-[#38BDF8]/14 via-[#0B1124]/85 to-[#0B1124]/75"
        : "border-[#818CF8]/35 bg-gradient-to-br from-[#818CF8]/14 via-[#0B1124]/85 to-[#0B1124]/75";

  const conditionBadge =
    estimate.sphDiopter === 0 && !estimate.nearAddDiopter
      ? "bg-emerald-100 text-emerald-900"
      : estimate.sign === -1
        ? "bg-teal-100 text-teal-900"
        : "bg-indigo-100 text-indigo-900";

  return (
    <div
      className={`print-break-avoid flex flex-col justify-between rounded-3xl border p-6 shadow-xs ${toneBorder}`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-slate-400">
              {code} · Estimated SPH
            </span>
            <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${conditionBadge}`}
          >
            {estimate.conditionLabel}
          </span>
        </div>

        {/* Hero Power Readout */}
        <div className="mt-4 flex flex-wrap items-baseline gap-3">
          <span className="font-mono text-5xl font-extrabold tracking-tight text-slate-950">
            {estimate.formattedSph}
          </span>
          {estimate.formattedAdd && (
            <span className="rounded-lg bg-amber-100 px-2.5 py-1 font-mono text-xs font-bold text-amber-900">
              {estimate.formattedAdd}
            </span>
          )}
        </div>

        <p className="mt-1 font-mono text-xs text-slate-500">
          Est. range: <strong className="text-slate-700">{estimate.formattedRange}</strong>
          {duochrome && duochrome !== "skipped" ? ` · Duochrome: ${duochrome}` : ""}
        </p>

        {/* Prescription Strip: CYL/Axis + Acuity */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200/80 bg-white/90 p-3 text-xs">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              CYL / Axis
            </div>
            <div className="mt-0.5 font-medium text-slate-800">
              {estimate.cylinderNote}
            </div>
          </div>
          <div className="border-l border-slate-100 pl-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Visual Acuity
            </div>
            <div className="mt-0.5 font-mono font-semibold text-slate-800">
              {hitResolutionCeiling
                ? "6/6 or better*"
                : `${snellen.metric} (${snellen.imperial})`}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-1.5 border-t border-slate-200/60 pt-3">
        <p className="text-xs leading-relaxed text-slate-700">
          {estimate.plainEnglishSummary}
        </p>
        {hitResolutionCeiling && (
          <p className="text-[11px] font-medium text-teal-800">
            *Screen resolution limit reached — step back to 200 cm for finer precision.
          </p>
        )}
        <p className="text-[10px] text-slate-400">
          Sign confidence: {estimate.signConfidence} ({estimate.signBasis})
        </p>
      </div>
    </div>
  );
}

function ScoreBar({
  label,
  score,
  max,
}: {
  label: string;
  score: number;
  max: number;
}) {
  const pct = Math.max(0, Math.min(100, (score / max) * 100));
  const barColor =
    pct >= 80 ? "bg-emerald-500" : pct >= 55 ? "bg-amber-500" : "bg-rose-500";

  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-600">{label}</span>
        <span className="font-mono font-semibold text-slate-800">
          {score}/{max}
        </span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
