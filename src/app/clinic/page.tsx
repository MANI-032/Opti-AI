"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  Play,
  Plus,
  Trash2,
  UserCheck,
} from "lucide-react";
import {
  loadCampaignRecords,
  loadCampaigns,
  saveCampaignRecords,
} from "@/features/campaigns/campaignAnalytics";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import { AmslerGridTest } from "@/features/amsler/AmslerGridTest";
import type { AmslerResult } from "@/features/amsler/amslerTypes";
import { ColorVisionTest } from "@/features/color-vision/ColorVisionTest";
import type { ColorVisionResult } from "@/features/color-vision/plateGenerator";
import { PdMeasurement } from "@/features/pd/PdMeasurement";
import type { PdMeasurementResult } from "@/lib/optics/pdMath";
import { downloadClinicalPdf } from "@/features/report/generateClinicalPdf";
import type { StoredSession } from "@/features/report/types";
import {
  EMPTY_RED_FLAGS,
  RedFlagTriage,
  type RedFlagSymptoms,
} from "@/features/safety/RedFlagTriage";
import { TestSession } from "@/features/test-session/TestSession";
import type { CompletedSessionData } from "@/features/test-session/types";
import {
  buildClinicalAssessment,
  computeReliabilityBreakdown,
} from "@/lib/clinical/assessment";
import { estimateEyeDiopter } from "@/lib/clinical/diopterEstimator";
import {
  evaluateClinicalTriage,
  exportClinicQueueCsv,
  type ClinicQueueEntry,
} from "@/lib/clinical/triage";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { computeCalibrationFromScreenDiagonal, logMarToSnellen } from "@/lib/optics";
import { loadScreenCalibration } from "@/lib/storage/history";

const QUEUE_KEY = "optiai_clinic_queue_v1";
const BRAND_KEY = "optiai_clinic_brand_v1";

interface KioskStoredRecord extends ClinicQueueEntry {
  session: StoredSession;
}

const emptySubscribe = () => () => {};

function readStoredQueue(): KioskStoredRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readStoredBrand(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(BRAND_KEY) ?? "";
  } catch {
    return "";
  }
}

type KioskStep = "queue" | "acuity" | "pd" | "amsler" | "color";

export default function ClinicKioskPage() {
  const { lang } = useLanguage();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [queueState, setQueueState] = useState<KioskStoredRecord[] | null>(null);
  const [brandState, setBrandState] = useState<string | null>(null);
  const [patientName, setPatientName] = useState("");
  const [patientAge, setPatientAge] = useState("28");
  const [patientPhone, setPatientPhone] = useState("");
  const [includePd, setIncludePd] = useState(false);
  const [includeAmsler, setIncludeAmsler] = useState(false);
  const [includeColor, setIncludeColor] = useState(false);
  const [redFlags, setRedFlags] = useState<RedFlagSymptoms>(EMPTY_RED_FLAGS);
  const [step, setStep] = useState<KioskStep>("queue");
  const [distanceCm, setDistanceCm] = useState(100);
  const [activeCampaignId, setActiveCampaignId] = useState("");
  const campaigns = isClient ? loadCampaigns() : [];

  const [pendingAcuity, setPendingAcuity] = useState<CompletedSessionData | null>(null);
  const [pendingPd, setPendingPd] = useState<PdMeasurementResult | null>(null);
  const [pendingAmsler, setPendingAmsler] = useState<AmslerResult | null>(null);

  const queue = queueState ?? (isClient ? readStoredQueue() : []);
  const clinicBrand = brandState ?? (isClient ? readStoredBrand() : "");

  const saveBrand = (next: string) => {
    setBrandState(next);
    try {
      window.localStorage.setItem(BRAND_KEY, next);
    } catch {
      // Ignore storage error
    }
  };

  const persistQueue = useCallback((next: KioskStoredRecord[]) => {
    setQueueState(next);
    try {
      window.localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }, []);

  const getKioskCalibration = () => {
    const existing = isClient ? loadScreenCalibration() : null;
    const screen =
      existing ??
      (() => {
        const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
        const m = computeCalibrationFromScreenDiagonal(15.6, 1440, 900, dpr);
        return {
          boxWidthCssPx: m.equivalentCardWidthPx,
          pixelsPerMm: m.pixelsPerMm,
          physicalPixelsPerMm: m.physicalPixelsPerMm,
          ppi: m.ppi,
          calibratedDpr: m.calibratedDpr,
          calibrationMethod: "screen-diagonal" as const,
          diagonalInches: 15.6,
          calibratedAt: new Date().toISOString(),
        };
      })();

    return {
      screen,
      telemetryMode: "manual-fallback" as const,
      targetDistanceCm: distanceCm,
      manualDistanceCm: distanceCm,
      focal: {
        focalLengthPx: 538,
        referenceVideoWidth: 640,
        referenceLocked: false,
        lockedAt: null,
      },
      ambientLightSnapshot: null,
      includeContrastTest: false,
      includeAstigmatismTest: false,
      includeRefractionChecks: false,
      ageBracket: Number(patientAge) >= 40 ? ("40-plus" as const) : ("under-40" as const),
      blurSymptom: "far" as const,
      remoteSessionId: null,
      optotypeKind: "tumbling-e" as const,
      crowdedMode: true, // ISO 8596 crowding ON by default in Clinic Kiosk
      completedAt: new Date().toISOString(),
    };
  };

  const finalizePatient = (
    acuityData: CompletedSessionData,
    pdRes: PdMeasurementResult | null,
    amslerRes: AmslerResult | null,
    colorRes: ColorVisionResult | null
  ) => {
    const cal = getKioskCalibration();
    const reliability = computeReliabilityBreakdown(
      acuityData.leftEye,
      acuityData.rightEye,
      "manual-fallback",
      false
    );
    const assessment = buildClinicalAssessment(
      acuityData.leftEye,
      acuityData.rightEye
    );
    const ageNum = Math.max(4, Math.min(110, Number(patientAge) || 28));
    const estLeft = estimateEyeDiopter({
      distanceLogMar: acuityData.leftEye.estimate.mean,
      distanceCm,
      posteriorSd: acuityData.leftEye.estimate.sd,
      ageBracket: ageNum >= 40 ? "40-plus" : "under-40",
      manualFallback: true,
      hitResolutionCeiling: acuityData.leftEye.hitResolutionCeiling,
    });
    const estRight = estimateEyeDiopter({
      distanceLogMar: acuityData.rightEye.estimate.mean,
      distanceCm,
      posteriorSd: acuityData.rightEye.estimate.sd,
      ageBracket: ageNum >= 40 ? "40-plus" : "under-40",
      manualFallback: true,
      hitResolutionCeiling: acuityData.rightEye.hitResolutionCeiling,
    });

    const session: StoredSession = {
      id: `clinic-${Date.now()}`,
      createdAt: acuityData.completedAt,
      telemetryMode: "manual-fallback",
      targetDistanceCm: distanceCm,
      pixelsPerMm: cal.screen.pixelsPerMm,
      calibratedDpr: cal.screen.calibratedDpr,
      calibrationMethod: cal.screen.calibrationMethod,
      diagonalInches: cal.screen.diagonalInches,
      referenceFocalLocked: false,
      leftEye: acuityData.leftEye,
      rightEye: acuityData.rightEye,
      diopterLeft: estLeft,
      diopterRight: estRight,
      pdResult: pdRes,
      amslerResult: amslerRes,
      colorVisionResult: colorRes,
      redFlags,
      clinicName: clinicBrand.trim() || null,
      patientName: patientName.trim() || `Token-${queue.length + 1}`,
      reliability,
      assessment,
    };

    const triage = evaluateClinicalTriage({
      leftLogMar: acuityData.leftEye.estimate.mean,
      rightLogMar: acuityData.rightEye.estimate.mean,
      asymmetryLogMar: assessment.asymmetryLogMar,
      amslerResult: amslerRes,
      redFlags,
    });

    const odS = logMarToSnellen(acuityData.rightEye.estimate.mean);
    const osS = logMarToSnellen(acuityData.leftEye.estimate.mean);

    const record: KioskStoredRecord = {
      id: session.id,
      tokenName: patientName.trim() || `Walk-In #${queue.length + 1}`,
      age: ageNum,
      phoneOrNotes: patientPhone.trim() || "—",
      screenedAt: session.createdAt,
      triage,
      odSph: estRight.formattedSph,
      osSph: estLeft.formattedSph,
      odAcuity: `${odS.metric} (${odS.imperial})`,
      osAcuity: `${osS.metric} (${osS.imperial})`,
      pdMm: pdRes ? `${pdRes.binocularPdMm.toFixed(1)} mm` : "—",
      amsler: amslerRes ? amslerRes.status : "—",
      colorVision: colorRes ? `${colorRes.score}/${colorRes.totalPlates}` : "—",
      session,
    };

    persistQueue([record, ...queue]);
    if (activeCampaignId) {
      const prevCampRecords = loadCampaignRecords();
      saveCampaignRecords([
        {
          id: record.id,
          campaignId: activeCampaignId,
          tokenName: record.tokenName,
          age: record.age,
          screenedAt: record.screenedAt,
          triageLevel: record.triage.level,
          odSph: estRight.sphDiopter,
          osSph: estLeft.sphDiopter,
          hasAstigmatism: false,
          hasColorFlag: Boolean(colorRes && colorRes.score < colorRes.totalPlates - 1),
        },
        ...prevCampRecords,
      ]);
    }
    setPatientName("");
    setPatientPhone("");
    setRedFlags(EMPTY_RED_FLAGS);
    setPendingAcuity(null);
    setPendingPd(null);
    setPendingAmsler(null);
    setStep("queue");
  };

  const advanceAfter = (
    current: "acuity" | "pd" | "amsler" | "color",
    overrides: {
      acuity?: CompletedSessionData;
      pd?: PdMeasurementResult | null;
      amsler?: AmslerResult | null;
      color?: ColorVisionResult | null;
    }
  ) => {
    const acuity = overrides.acuity ?? pendingAcuity;
    if (!acuity) return;
    const pd = overrides.pd !== undefined ? overrides.pd : pendingPd;
    const amsler = overrides.amsler !== undefined ? overrides.amsler : pendingAmsler;
    const color = overrides.color !== undefined ? overrides.color : null;

    if (current === "acuity") {
      if (includePd) setStep("pd");
      else if (includeAmsler) setStep("amsler");
      else if (includeColor) setStep("color");
      else finalizePatient(acuity, null, null, null);
      return;
    }
    if (current === "pd") {
      if (includeAmsler) setStep("amsler");
      else if (includeColor) setStep("color");
      else finalizePatient(acuity, pd, null, null);
      return;
    }
    if (current === "amsler") {
      if (includeColor) setStep("color");
      else finalizePatient(acuity, pd, amsler, null);
      return;
    }
    finalizePatient(acuity, pd, amsler, color);
  };

  const handleBatchCsv = () => {
    const csv = exportClinicQueueCsv(queue, clinicBrand);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `optiai-clinic-queue-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = clinicBrand.trim()
        ? `${clinicBrand.trim()} · OptiAI Clinic Kiosk`
        : "OptiAI — Clinic & Optical Shop Kiosk";
    }
  }, [clinicBrand]);

  if (step === "acuity") {
    return (
      <div className="clinical-light-room min-h-screen bg-white text-slate-900">
        <TestSession
          calibration={getKioskCalibration()}
          onComplete={(data) => {
            setPendingAcuity(data);
            advanceAfter("acuity", { acuity: data });
          }}
          onAbort={() => setStep("queue")}
        />
      </div>
    );
  }

  if (step === "pd") {
    return (
      <div className="clinical-light-room min-h-screen bg-white text-slate-900">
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
      </div>
    );
  }

  if (step === "amsler") {
    return (
      <div className="clinical-light-room min-h-screen bg-white text-slate-900">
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
      </div>
    );
  }

  if (step === "color") {
    return (
      <div className="clinical-light-room min-h-screen bg-white text-slate-900">
        <ColorVisionTest
          onComplete={(res) => advanceAfter("color", { color: res })}
          onSkipStage={() => advanceAfter("color", { color: null })}
        />
      </div>
    );
  }

  const greenCount = queue.filter((q) => q.triage.level === "GREEN").length;
  const amberCount = queue.filter((q) => q.triage.level === "AMBER").length;
  const redCount = queue.filter((q) => q.triage.level === "RED").length;

  return (
    <SpatialBackdrop variant="clinical" className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Branded Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/"
              prefetch={false}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {lang === "hi"
                ? "OptiAI पर वापस जाएँ"
                : lang === "te"
                  ? "OptiAI కు తిరిగి వెళ్లండి"
                  : "Back to OptiAI"}
            </Link>
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
                <Building2 className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {clinicBrand.trim()
                    ? `${clinicBrand.trim()}`
                    : lang === "hi"
                      ? "OptiAI क्लिनिक एवं ऑप्टिकल कियोस्क"
                      : lang === "te"
                        ? "OptiAI క్లినిక్ & ఆప్టికల్ కియోస్క్"
                        : "OptiAI Clinic & Optical Kiosk"}
                </h1>
                <p className="text-xs text-slate-500">
                  {clinicBrand.trim()
                    ? lang === "hi"
                      ? "OptiAI द्वारा संचालित · त्वरित ISO 8596 स्क्रीनिंग एवं ट्राइएज"
                      : lang === "te"
                        ? "OptiAI ఆధారిత · వేగవంతమైన ISO 8596 స్క్రీనింగ్ & ట్రయేజ్"
                        : "Powered by OptiAI · Rapid ISO 8596 Crowded Screening & Triage"
                    : lang === "hi"
                      ? "B2B वॉक-इन सूची · ट्रैफ़िक-लाइट ट्राइएज · A4 PDF और CSV"
                      : lang === "te"
                        ? "B2B వాక్-ఇన్ జాబితా · ట్రాఫిక్-లైట్ ట్రయేజ్ · A4 PDF & CSV"
                        : "B2B Walk-In Queue · Traffic-Light Triage · 1-Click A4 PDF & Batch CSV"}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/campaigns"
              prefetch={false}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {lang === "hi" ? "अभियान" : lang === "te" ? "క్యాంపెయిన్లు" : "Campaigns"}
            </Link>
            <LanguageToggle variant="light" />
            <input
              type="text"
              placeholder={
                lang === "hi"
                  ? "स्टोर / क्लिनिक का नाम"
                  : lang === "te"
                    ? "స్టోర్ / క్లినిక్ పేరు"
                    : "Partner Store / Clinic Name"
              }
              value={clinicBrand}
              onChange={(e) => saveBrand(e.target.value)}
              aria-label="Custom clinic or optical store branding name"
              className="w-56 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 shadow-2xs focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Summary Triage Counts */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SpatialCard className="p-4" maxTiltDeg={4}>
            <div className="text-[11px] font-medium text-slate-500">
              {lang === "hi"
                ? "आज की जाँच"
                : lang === "te"
                  ? "ఈరోజు పరీక్షించినవారు"
                  : "Screened Today"}
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900">{queue.length}</div>
          </SpatialCard>
          <SpatialCard className="border-emerald-200/90 bg-emerald-50/75 p-4" maxTiltDeg={4}>
            <div className="text-[11px] font-semibold text-emerald-800">
              {lang === "hi"
                ? "हरा — सामान्य"
                : lang === "te"
                  ? "ఆకుపచ్చ — సాధారణం"
                  : "GREEN — Normal"}
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-900">{greenCount}</div>
          </SpatialCard>
          <SpatialCard className="border-amber-200/90 bg-amber-50/75 p-4" maxTiltDeg={4}>
            <div className="text-[11px] font-semibold text-amber-800">
              {lang === "hi"
                ? "पीला — जाँच सुझाव"
                : lang === "te"
                  ? "పసుపు — కంటి పరీక్ష సూచన"
                  : "AMBER — Optometrist"}
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-amber-900">{amberCount}</div>
          </SpatialCard>
          <SpatialCard className="border-rose-200/90 bg-rose-50/75 p-4" maxTiltDeg={4}>
            <div className="text-[11px] font-semibold text-rose-800">
              {lang === "hi"
                ? "लाल — त्वरित रेफरल"
                : lang === "te"
                  ? "ఎరుపు — తక్షణ రిఫరల్"
                  : "RED — Urgent Refer"}
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-rose-900">{redCount}</div>
          </SpatialCard>
        </div>

        {/* Fast Walk-In Intake Form */}
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-teal-700" />
              <h2 className="text-base font-semibold text-slate-900">
                {lang === "hi"
                  ? "नई वॉक-इन रोगी स्क्रीनिंग"
                  : lang === "te"
                    ? "కొత్త రోగి స్క్రీనింగ్"
                    : "New Walk-In Patient Screening"}
              </h2>
            </div>
            <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
              {lang === "hi"
                ? "ISO 8596 क्राउडेड मोड ON"
                : lang === "te"
                  ? "ISO 8596 క్రౌడెడ్ మోడ్ ON"
                  : "ISO 8596 Crowded Mode ON"}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <input
              type="text"
              placeholder={
                lang === "hi"
                  ? "रोगी का नाम / टोकन संख्या"
                  : lang === "te"
                    ? "రోగి పేరు / టోకెన్ సంఖ్య"
                    : "Patient Name / Token ID"
              }
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none sm:col-span-2"
            />
            <input
              type="number"
              min={4}
              max={110}
              placeholder={lang === "hi" ? "उम्र" : lang === "te" ? "వయస్సు" : "Age"}
              value={patientAge}
              onChange={(e) => setPatientAge(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
            <input
              type="text"
              placeholder={
                lang === "hi"
                  ? "फ़ोन / नोट्स (वैकल्पिक)"
                  : lang === "te"
                    ? "ఫోన్ / గమనికలు (ఐచ్ఛికం)"
                    : "Phone / Notes (optional)"
              }
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
            {campaigns.length > 0 && (
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-indigo-900">
                <span>{lang === "hi" ? "अभियान:" : lang === "te" ? "క్యాంపెయిన్:" : "Campaign:"}</span>
                <select
                  value={activeCampaignId}
                  onChange={(e) => setActiveCampaignId(e.target.value)}
                  className="bg-transparent font-semibold focus:outline-none"
                >
                  <option value="">—</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              <span>{lang === "hi" ? "दूरी:" : lang === "te" ? "దూరం:" : "Distance:"}</span>
              <select
                value={distanceCm}
                onChange={(e) => setDistanceCm(Number(e.target.value))}
                className="bg-transparent font-semibold text-slate-900 focus:outline-none"
              >
                {[80, 100, 150, 200, 300].map((cm) => (
                  <option key={cm} value={cm}>
                    {cm} cm
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              <input
                type="checkbox"
                checked={includePd}
                onChange={(e) => setIncludePd(e.target.checked)}
                className="accent-teal-700"
              />
              {lang === "hi" ? "PD (कैमरा)" : lang === "te" ? "PD (కెమెరా)" : "Include PD (Webcam)"}
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              <input
                type="checkbox"
                checked={includeAmsler}
                onChange={(e) => setIncludeAmsler(e.target.checked)}
                className="accent-teal-700"
              />
              {lang === "hi" ? "एम्सलर ग्रिड" : lang === "te" ? "ఆమ్స్లర్ గ్రిడ్" : "Include Amsler Grid"}
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              <input
                type="checkbox"
                checked={includeColor}
                onChange={(e) => setIncludeColor(e.target.checked)}
                className="accent-teal-700"
              />
              {lang === "hi" ? "रंग दृष्टि" : lang === "te" ? "వర్ణ దృష్టి" : "Include Color Vision"}
            </label>
          </div>

          <RedFlagTriage flags={redFlags} onChange={setRedFlags} />

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setStep("acuity")}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
            >
              <Play className="h-4 w-4" />
              <span>
                {lang === "hi"
                  ? "त्वरित जाँच शुरू करें (~90 से)"
                  : lang === "te"
                    ? "త్వరిత పరీక్ష ప్రారంభించు (~90 సె)"
                    : "Launch Rapid Screening (~90s)"}
              </span>
            </button>
          </div>
        </div>

        {/* Queue Table */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-teal-700" />
              <h2 className="text-base font-semibold text-slate-900">
                {lang === "hi"
                  ? "रोगी स्क्रीनिंग सूची"
                  : lang === "te"
                    ? "రోగుల స్క్రీనింగ్ జాబితా"
                    : "Patient Screening Queue"}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={queue.length === 0}
                onClick={handleBatchCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5" />
                {lang === "hi" ? "CSV निर्यात" : lang === "te" ? "CSV ఎగుమతి" : "Batch CSV Export"}
              </button>
              {queue.length > 0 && (
                <button
                  type="button"
                  onClick={() => persistQueue([])}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {lang === "hi" ? "साफ़ करें" : lang === "te" ? "తొలగించు" : "Clear"}
                </button>
              )}
            </div>
          </div>

          {queue.length === 0 ? (
            <div className="mt-4 flex h-36 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
              <CheckCircle2 className="h-6 w-6 text-slate-300" />
              <p className="mt-2">
                {lang === "hi"
                  ? "आज अभी तक कोई रोगी जाँचा नहीं गया। शुरू करने के लिए ऊपर नाम दर्ज करें।"
                  : lang === "te"
                    ? "ఈరోజు ఇంకా ఏ రోగిని పరీక్షించలేదు. ప్రారంభించడానికి పైన పేరు నమోదు చేయండి."
                    : "No walk-in patients screened yet today. Enter a name/token above to begin."}
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-3">
                      {lang === "hi" ? "टोकन / रोगी" : lang === "te" ? "టోకెన్ / రోగి" : "Token / Patient"}
                    </th>
                    <th className="py-2.5 pr-3">
                      {lang === "hi" ? "उम्र" : lang === "te" ? "వయస్సు" : "Age"}
                    </th>
                    <th className="py-2.5 pr-3">
                      {lang === "hi" ? "दाएँ (OD)" : lang === "te" ? "కుడి (OD)" : "OD (Right)"}
                    </th>
                    <th className="py-2.5 pr-3">
                      {lang === "hi" ? "बाएँ (OS)" : lang === "te" ? "ఎడమ (OS)" : "OS (Left)"}
                    </th>
                    <th className="py-2.5 pr-3">
                      {lang === "hi"
                        ? "PD / एम्सलर / रंग"
                        : lang === "te"
                          ? "PD / ఆమ్స్లర్ / రంగులు"
                          : "PD / Amsler / Color"}
                    </th>
                    <th className="py-2.5 pr-3">
                      {lang === "hi" ? "स्तर" : lang === "te" ? "స్థాయి" : "Triage"}
                    </th>
                    <th className="py-2.5 text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {queue.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-slate-900">{row.tokenName}</div>
                        <div className="text-[11px] text-slate-400">{row.phoneOrNotes}</div>
                      </td>
                      <td className="py-3 pr-3 font-mono text-slate-700">{row.age}</td>
                      <td className="py-3 pr-3">
                        <div className="font-mono font-bold text-slate-900">{row.odSph}</div>
                        <div className="text-[11px] text-slate-500">{row.odAcuity}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-mono font-bold text-slate-900">{row.osSph}</div>
                        <div className="text-[11px] text-slate-500">{row.osAcuity}</div>
                      </td>
                      <td className="py-3 pr-3 font-mono text-[11px] text-slate-600">
                        PD: {row.pdMm} · Ams: {row.amsler} · Col: {row.colorVision}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            row.triage.level === "GREEN"
                              ? "bg-emerald-100 text-emerald-800"
                              : row.triage.level === "AMBER"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {lang === "hi"
                            ? row.triage.level === "GREEN"
                              ? "सामान्य"
                              : row.triage.level === "AMBER"
                                ? "जाँच सुझाव"
                                : "रेफरल"
                            : lang === "te"
                              ? row.triage.level === "GREEN"
                                ? "సాధారణం"
                                : row.triage.level === "AMBER"
                                  ? "పరీక్ష సూచన"
                                  : "రిఫరల్"
                              : row.triage.level}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            downloadClinicalPdf(row.session, {
                              patientName: row.tokenName,
                              clinicName: clinicBrand.trim() || undefined,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-900 hover:bg-teal-100"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          A4 PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </SpatialBackdrop>
  );
}
