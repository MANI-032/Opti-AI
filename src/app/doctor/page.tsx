"use client";

import { Suspense, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  FileSignature,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import {
  downloadClinicianReviewPdf,
  type ClinicianFollowUpPlan,
} from "@/features/doctor/clinicianPdf";
import { formatDiopter } from "@/lib/clinical/diopterEstimator";
import {
  decodeSummaryPayload,
  type ShareableSummaryPayload,
} from "@/lib/report/shareCodec";

const EyeOptics3DLab = dynamic(
  () => import("@/features/report/EyeOptics3DLab").then((m) => m.EyeOptics3DLab),
  { ssr: false }
);

const DEMO_PATIENT_CASE: ShareableSummaryPayload = {
  v: 1,
  d: new Date().toISOString().slice(0, 10),
  mv: "v1.0-baseline",
  rel: 93,
  od: { sph: -1.75, lm: 0.56, ac: "6/22 (20/73)", add: null },
  os: { sph: -1.25, lm: 0.42, ac: "6/16 (20/53)", add: null },
  ast: { flag: true, axis: 90 },
  pd: 63.0,
  ams: "ok",
  col: "6/6",
  dist: 150,
  cn: "OptiAI Demo Case",
};

const FOLLOW_UP_OPTIONS: readonly ClinicianFollowUpPlan[] = [
  "Routine 12-Month Review",
  "Prescription Glasses Recommended",
  "Dilated Fundus / Slit-Lamp Exam Required",
  "Urgent Ophthalmologist Referral",
];

function extractPayloadParam(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";
  try {
    if (trimmed.includes("?d=") || trimmed.includes("&d=")) {
      const u = new URL(trimmed.startsWith("http") ? trimmed : `https://x.local/${trimmed}`);
      return u.searchParams.get("d") ?? "";
    }
  } catch {
    // Fall through to raw payload decode
  }
  return trimmed;
}

function DoctorPortalInner() {
  const searchParams = useSearchParams();
  const initialEncoded = searchParams.get("d");
  const initialDecoded = useMemo(
    () => decodeSummaryPayload(initialEncoded),
    [initialEncoded]
  );

  const [manualPayload, setManualPayload] = useState<ShareableSummaryPayload | null>(null);
  const [pasteInput, setPasteInput] = useState("");
  const [pasteError, setPasteError] = useState<string | null>(null);

  // Clinician review form
  const [clinicianName, setClinicianName] = useState("");
  const [licenseId, setLicenseId] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [verifiedOdSph, setVerifiedOdSph] = useState("");
  const [verifiedOdCyl, setVerifiedOdCyl] = useState("");
  const [verifiedOdAxis, setVerifiedOdAxis] = useState("");
  const [verifiedOsSph, setVerifiedOsSph] = useState("");
  const [verifiedOsCyl, setVerifiedOsCyl] = useState("");
  const [verifiedOsAxis, setVerifiedOsAxis] = useState("");
  const [followUpPlan, setFollowUpPlan] = useState<ClinicianFollowUpPlan>(
    "Prescription Glasses Recommended"
  );
  const [notes, setNotes] = useState("");
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const patient = manualPayload ?? initialDecoded;

  const handleLoadPaste = () => {
    setPasteError(null);
    const decoded = decodeSummaryPayload(extractPayloadParam(pasteInput));
    if (!decoded) {
      setPasteError("Invalid OptiAI summary URL or base64url payload.");
      return;
    }
    setManualPayload(decoded);
  };

  const computeDelta = (aiSph: number, verifiedRaw: string): string | null => {
    const n = Number(verifiedRaw);
    if (!verifiedRaw.trim() || !Number.isFinite(n)) return null;
    const d = n - aiSph;
    return `${d >= 0 ? "+" : ""}${d.toFixed(2)} D`;
  };

  const handleDownloadPdf = () => {
    if (!patient) return;
    downloadClinicianReviewPdf(patient, {
      clinicianName,
      licenseId,
      clinicName: clinicName || patient.cn || "Licensed Eye Clinic",
      verifiedOdSph,
      verifiedOdCyl,
      verifiedOdAxis,
      verifiedOsSph,
      verifiedOsCyl,
      verifiedOsAxis,
      followUpPlan,
      notes,
      reviewedDate: new Date().toISOString().slice(0, 10),
    });
    setPdfNotice("Co-Signed Clinician Review A4 PDF downloaded!");
    window.setTimeout(() => setPdfNotice(null), 2600);
  };

  return (
    <div className="space-y-6">
      {/* Loader Card */}
      <SpatialCard className="p-5" disableTilt>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ClipboardPaste className="h-4 w-4 text-teal-700" />
            Load Patient Screening Payload
          </div>
          <button
            type="button"
            onClick={() => {
              setPasteError(null);
              setManualPayload(DEMO_PATIENT_CASE);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Load Demo Patient Case
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={pasteInput}
            onChange={(e) => setPasteInput(e.target.value)}
            placeholder="Paste OptiAI /summary?d=... URL or raw payload"
            aria-label="Paste OptiAI patient summary URL or payload"
            className="min-w-[240px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          />
          <button
            type="button"
            onClick={handleLoadPaste}
            className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            Load Summary
          </button>
        </div>
        {pasteError && <p className="mt-2 text-xs text-rose-700">{pasteError}</p>}
      </SpatialCard>

      {patient ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: AI Screening Summary + 3D Lab */}
          <div className="space-y-5 lg:col-span-7">
            <SpatialCard className="p-5" disableTilt>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-800">
                    Section 1 · OptiAI Automated Telemetry
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">
                    {patient.cn ? `${patient.cn} — ` : ""}Pre-Exam Screening
                  </h2>
                  <p className="font-mono text-[11px] text-slate-500">
                    Date: {patient.d} · Model: {patient.mv} · Reliability: {patient.rel}%
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-[11px] font-semibold text-slate-500">OD (Right Eye)</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
                    {formatDiopter(patient.od.sph)}
                  </div>
                  <div className="text-xs text-slate-600">
                    {patient.od.ac} · {patient.od.lm.toFixed(2)} LogMAR
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-[11px] font-semibold text-slate-500">OS (Left Eye)</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
                    {formatDiopter(patient.os.sph)}
                  </div>
                  <div className="text-xs text-slate-600">
                    {patient.os.ac} · {patient.os.lm.toFixed(2)} LogMAR
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono">
                  PD: {patient.pd ? `${patient.pd.toFixed(1)} mm` : "—"}
                </span>
                <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                  Astigmatism:{" "}
                  {patient.ast?.flag ? `Flagged (${patient.ast.axis ?? "—"}°)` : "None"}
                </span>
                <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                  Amsler: {patient.ams === "flag" ? "Distortion" : patient.ams === "ok" ? "Clear" : "—"}
                </span>
                <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono">
                  Color: {patient.col ?? "—"}
                </span>
              </div>
            </SpatialCard>

            <EyeOptics3DLab
              leftSphD={patient.os.sph}
              rightSphD={patient.od.sph}
              astigmatismAxisDeg={patient.ast?.axis ?? null}
              hasAstigmatism={Boolean(patient.ast?.flag)}
            />
          </div>

          {/* Right: Clinician Assessment & Co-Sign Form */}
          <SpatialCard className="space-y-4 p-5 lg:col-span-5" disableTilt>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                Section 2 · Licensed Clinician Sign-Off
              </div>
              <h2 className="mt-1 text-base font-bold text-slate-900">
                Manifest Refraction &amp; Assessment
              </h2>
            </div>

            <div className="grid gap-2.5">
              <input
                type="text"
                placeholder="Clinician Name (e.g. Dr. Ramesh Rao)"
                value={clinicianName}
                onChange={(e) => setClinicianName(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="License / Reg. ID"
                  value={licenseId}
                  onChange={(e) => setLicenseId(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Clinic Name"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Verified Manifest Refraction with AI vs Clinician Delta */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex items-center justify-between font-semibold text-slate-800">
                <span>OD Verified Rx</span>
                {computeDelta(patient.od.sph, verifiedOdSph) && (
                  <span className="font-mono text-[11px] text-teal-800">
                    Δ {computeDelta(patient.od.sph, verifiedOdSph)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="0.25"
                  placeholder="SPH"
                  value={verifiedOdSph}
                  onChange={(e) => setVerifiedOdSph(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono"
                />
                <input
                  type="number"
                  step="0.25"
                  placeholder="CYL"
                  value={verifiedOdCyl}
                  onChange={(e) => setVerifiedOdCyl(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono"
                />
                <input
                  type="number"
                  min={0}
                  max={180}
                  placeholder="AXIS°"
                  value={verifiedOdAxis}
                  onChange={(e) => setVerifiedOdAxis(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono"
                />
              </div>

              <div className="flex items-center justify-between pt-2 font-semibold text-slate-800">
                <span>OS Verified Rx</span>
                {computeDelta(patient.os.sph, verifiedOsSph) && (
                  <span className="font-mono text-[11px] text-teal-800">
                    Δ {computeDelta(patient.os.sph, verifiedOsSph)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="0.25"
                  placeholder="SPH"
                  value={verifiedOsSph}
                  onChange={(e) => setVerifiedOsSph(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono"
                />
                <input
                  type="number"
                  step="0.25"
                  placeholder="CYL"
                  value={verifiedOsCyl}
                  onChange={(e) => setVerifiedOsCyl(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono"
                />
                <input
                  type="number"
                  min={0}
                  max={180}
                  placeholder="AXIS°"
                  value={verifiedOsAxis}
                  onChange={(e) => setVerifiedOsAxis(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="follow-up-plan"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Clinical Impression &amp; Follow-Up Plan
              </label>
              <select
                id="follow-up-plan"
                value={followUpPlan}
                onChange={(e) => setFollowUpPlan(e.target.value as ClinicianFollowUpPlan)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {FOLLOW_UP_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={3}
              placeholder="Clinician notes (e.g., slit-lamp findings, lens recommendation, follow-up interval)…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
            />

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              <FileSignature className="h-4 w-4" />
              Download Co-Signed Clinician Review PDF
            </button>

            {pdfNotice && (
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                <span>{pdfNotice}</span>
              </div>
            )}
          </SpatialCard>
        </div>
      ) : (
        <SpatialCard className="p-10 text-center" disableTilt>
          <Stethoscope className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            Paste a patient&apos;s QR summary URL above or click{" "}
            <strong className="text-indigo-700">Load Demo Patient Case</strong> to begin review.
          </p>
        </SpatialCard>
      )}
    </div>
  );
}

export default function DoctorPortalPage() {
  return (
    <SpatialBackdrop variant="clinical" className="px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              prefetch={false}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to OptiAI
            </Link>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
                <Stethoscope className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  OptiAI Tele-Optometry Portal
                </h1>
                <p className="text-xs text-slate-600">
                  Licensed Optometrist Verification · AI-vs-Clinician Delta · Co-Signed A4 PDF
                </p>
              </div>
            </div>
          </div>

          <LanguageToggle variant="light" />
        </div>

        <Suspense
          fallback={
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Loading clinician review workspace…
            </div>
          }
        >
          <DoctorPortalInner />
        </Suspense>
      </div>
    </SpatialBackdrop>
  );
}
