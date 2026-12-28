"use client";

import { CheckCircle2, Clock, AlertTriangle } from "lucide-react";
import { formatLogMar, logMarToSnellen } from "@/lib/optics";
import type { EyeTestResult } from "@/features/test-session/types";
import type { AcuityCategory } from "./types";

interface EyeSummaryCardProps {
  result: EyeTestResult;
  category: AcuityCategory;
  refractiveBracket: string;
}

const CATEGORY_STYLES: Record<AcuityCategory, string> = {
  Normal: "bg-emerald-50 text-emerald-800 border-emerald-200",
  "Mild Reduction": "bg-amber-50 text-amber-800 border-amber-200",
  "Moderate Reduction": "bg-orange-50 text-orange-800 border-orange-200",
  "Significant Reduction": "bg-rose-50 text-rose-800 border-rose-200",
};

export function EyeSummaryCard({
  result,
  category,
  refractiveBracket,
}: EyeSummaryCardProps) {
  const { estimate, compliance } = result;
  const snellen = logMarToSnellen(estimate.mean);
  const snellenLow = logMarToSnellen(estimate.ciLow);
  const snellenHigh = logMarToSnellen(estimate.ciHigh);

  return (
    <div className="print-break-avoid flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {result.eye === "left" ? "Oculus Sinister" : "Oculus Dexter"}
            </p>
            <h3 className="text-lg font-semibold text-slate-900">{result.label}</h3>
          </div>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${CATEGORY_STYLES[category]}`}
          >
            {category}
          </span>
        </div>

        {/* Primary Acuity Trio */}
        <div className="mt-5 grid grid-cols-3 gap-2.5 rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-100">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              LogMAR
            </div>
            <div className="mt-0.5 font-mono text-2xl font-bold tracking-tight text-slate-900">
              {formatLogMar(estimate.mean)}
            </div>
            <div className="font-mono text-[10px] text-slate-500">
              ±{estimate.ciHalfWidth.toFixed(2)} (95% CI)
            </div>
          </div>

          <div className="border-l border-slate-200 pl-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Metric
            </div>
            <div className="mt-0.5 font-mono text-2xl font-bold tracking-tight text-teal-800">
              {snellen.metric}
            </div>
            <div className="font-mono text-[10px] text-slate-500">
              {snellenLow.metric}–{snellenHigh.metric}
            </div>
          </div>

          <div className="border-l border-slate-200 pl-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Imperial
            </div>
            <div className="mt-0.5 font-mono text-2xl font-bold tracking-tight text-teal-800">
              {snellen.imperial}
            </div>
            <div className="font-mono text-[10px] text-slate-500">
              {snellenLow.imperial}–{snellenHigh.imperial}
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 text-xs">
          <span className="text-slate-500">Screening Bracket (non-Rx)</span>
          <span className="font-mono font-medium text-slate-800">
            {refractiveBracket}
          </span>
        </div>
      </div>

      {/* Psychometric & Latency Metadata */}
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-100 pt-3.5 text-xs text-slate-600">
        <div className="flex items-center justify-between">
          <span>95% Credible Int.</span>
          <span className="font-mono font-medium text-slate-800">
            [{formatLogMar(estimate.ciLow)}, {formatLogMar(estimate.ciHigh)}]
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Posterior SD</span>
          <span className="font-mono font-medium text-slate-800">
            {estimate.sd.toFixed(3)} LogMAR
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1">
            {estimate.converged ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            )}
            Trials
          </span>
          <span className="font-medium text-slate-800">
            {estimate.trialsCompleted} ({estimate.converged ? "converged" : "max cap"})
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            Median RT
          </span>
          <span className="font-mono font-medium text-slate-800">
            {estimate.medianReactionTimeMs !== null
              ? `${(estimate.medianReactionTimeMs / 1000).toFixed(2)} s`
              : "—"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Hesitation Flags</span>
          <span
            className={`font-medium ${
              estimate.hesitationCount > 1 ? "text-amber-700" : "text-slate-800"
            }`}
          >
            {estimate.hesitationCount}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Squint / Dist Pauses</span>
          <span className="font-mono font-medium text-slate-800">
            {compliance.squintPauseCount} / {compliance.distancePauseCount}
          </span>
        </div>
      </div>
    </div>
  );
}
