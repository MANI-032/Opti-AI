"use client";

import { Suspense, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import { formatDiopter } from "@/lib/clinical/diopterEstimator";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { decodeSummaryPayload } from "@/lib/report/shareCodec";

const EyeOptics3DLab = dynamic(
  () => import("@/features/report/EyeOptics3DLab").then((m) => m.EyeOptics3DLab),
  { ssr: false }
);

function SummaryContent() {
  const searchParams = useSearchParams();
  const { lang } = useLanguage();
  const encoded = searchParams.get("d");
  const payload = useMemo(() => decodeSummaryPayload(encoded), [encoded]);

  if (!payload) {
    return (
      <SpatialCard className="mx-auto max-w-lg p-8 text-center" disableTilt>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-slate-900">
          {lang === "te"
            ? "సారాంశ లింక్ చెల్లదు లేదా గడువు ముగిసింది"
            : "Invalid or Incomplete Summary Link"}
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          {lang === "te"
            ? "దయచేసి OptiAI PDF లోని QR కోడ్‌ని మళ్లీ స్కాన్ చేయండి లేదా కొత్త పరీక్ష ప్రారంభించండి."
            : "Please rescan the QR code printed on the OptiAI A4 Clinical PDF or start a new vision screening."}
        </p>
        <Link
          href="/"
          prefetch={false}
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
        >
          <Eye className="h-3.5 w-3.5" />
          Open OptiAI
        </Link>
      </SpatialCard>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <SpatialCard className="p-6" disableTilt>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              {lang === "te" ? "ధృవీకరించబడిన స్క్రీనింగ్ సారాంశం" : "Verified Clinical Screening Summary"}
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              {payload.cn ? `${payload.cn} · ` : ""}OptiAI Vision Summary
            </h1>
            <p className="mt-1 font-mono text-xs text-slate-500">
              Date: {payload.d} · Model: {payload.mv}
              {payload.dist ? ` · Distance: ${payload.dist} cm` : ""}
            </p>
          </div>
          <span className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-center">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-800">
              Reliability
            </div>
            <div className="font-mono text-xl font-bold text-teal-900">{payload.rel}%</div>
          </span>
        </div>

        <div className="mt-3">
          <Link
            href={`/doctor?d=${encodeURIComponent(encoded ?? "")}`}
            prefetch={false}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Stethoscope className="h-3.5 w-3.5" />
            Open in Optometrist Review Mode
          </Link>
        </div>

        {/* OD / OS Table */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {lang === "te" ? "కుడి కన్ను (OD)" : "Right Eye (OD)"}
            </div>
            <div className="mt-1 font-mono text-3xl font-bold text-slate-900">
              {formatDiopter(payload.od.sph)}
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Acuity: <strong className="font-mono">{payload.od.ac}</strong> ({payload.od.lm.toFixed(2)} LogMAR)
            </div>
            {payload.od.add ? (
              <div className="mt-0.5 text-xs text-teal-800">
                Est. ADD: +{payload.od.add.toFixed(2)} D
              </div>
            ) : null}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {lang === "te" ? "ఎడమ కన్ను (OS)" : "Left Eye (OS)"}
            </div>
            <div className="mt-1 font-mono text-3xl font-bold text-slate-900">
              {formatDiopter(payload.os.sph)}
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Acuity: <strong className="font-mono">{payload.os.ac}</strong> ({payload.os.lm.toFixed(2)} LogMAR)
            </div>
            {payload.os.add ? (
              <div className="mt-0.5 text-xs text-teal-800">
                Est. ADD: +{payload.os.add.toFixed(2)} D
              </div>
            ) : null}
          </div>
        </div>

        {/* Supplementary Checks */}
        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          {payload.pd !== null && payload.pd !== undefined && (
            <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-slate-800">
              PD: <strong>{payload.pd.toFixed(1)} mm</strong>
            </span>
          )}
          {payload.ast && (
            <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-800">
              Astigmatism:{" "}
              <strong>
                {payload.ast.flag
                  ? payload.ast.axis !== null
                    ? `Flagged · Axis ${payload.ast.axis}°`
                    : "Flagged"
                  : "Even / None"}
              </strong>
            </span>
          )}
          {payload.ams && (
            <span
              className={`rounded-lg border px-3 py-1.5 font-semibold ${
                payload.ams === "flag"
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              Amsler: {payload.ams === "flag" ? "Distortion Flagged" : "Straight & Clear"}
            </span>
          )}
          {payload.col && (
            <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-slate-800">
              Color Plates: <strong>{payload.col}</strong>
            </span>
          )}
        </div>
      </SpatialCard>

      {/* Interactive 3D Eye Refraction Lab */}
      <EyeOptics3DLab
        leftSphD={payload.os.sph}
        rightSphD={payload.od.sph}
        astigmatismAxisDeg={payload.ast?.axis ?? null}
        hasAstigmatism={Boolean(payload.ast?.flag)}
      />

      {/* Disclaimer */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <p className="leading-relaxed">
          <strong>AI Vision Screening Estimate — Not a Medical Prescription.</strong>{" "}
          This non-PII summary is generated client-side from optical defocus modeling.
          Confirm final lens prescription via in-person subjective refraction /
          retinoscopy by a licensed optometrist.
        </p>
      </div>
    </div>
  );
}

export default function SummaryPage() {
  const { lang } = useLanguage();

  return (
    <SpatialBackdrop variant="clinical" className="px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            prefetch={false}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {lang === "te" ? "OptiAI కు తిరిగి వెళ్లండి" : "Back to OptiAI"}
          </Link>
          <LanguageToggle variant="light" />
        </div>

        <Suspense
          fallback={
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Loading screening summary…
            </div>
          }
        >
          <SummaryContent />
        </Suspense>
      </div>
    </SpatialBackdrop>
  );
}
