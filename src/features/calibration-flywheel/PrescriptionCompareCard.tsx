"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { formatDiopter } from "@/lib/clinical/diopterEstimator";
import {
  computeOffsetsFromRecords,
  savePrescriptionGroundTruth,
  type PrescriptionGroundTruthRecord,
} from "@/lib/storage/sessionRepository";

interface PrescriptionCompareCardProps {
  sessionId: string;
  userId: string | null;
  predictedOdSph: number;
  predictedOsSph: number;
  odDistanceLogMar: number;
  osDistanceLogMar: number;
  onSaved?: (record: PrescriptionGroundTruthRecord) => void;
}

const SPH_OPTIONS: number[] = [];
for (let d = -10.0; d <= 6.001; d += 0.25) {
  SPH_OPTIONS.push(Number(d.toFixed(2)));
}

export function PrescriptionCompareCard({
  sessionId,
  userId,
  predictedOdSph,
  predictedOsSph,
  odDistanceLogMar,
  osDistanceLogMar,
  onSaved,
}: PrescriptionCompareCardProps) {
  const [open, setOpen] = useState(false);
  const [odSph, setOdSph] = useState(Math.max(-10, Math.min(6, predictedOdSph)));
  const [osSph, setOsSph] = useState(Math.max(-10, Math.min(6, predictedOsSph)));
  const [odCyl, setOdCyl] = useState("");
  const [odAxis, setOdAxis] = useState("");
  const [osCyl, setOsCyl] = useState("");
  const [osAxis, setOsAxis] = useState("");
  const [examDate, setExamDate] = useState("");
  const [optIn, setOptIn] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedSummary, setSavedSummary] = useState<{
    odDiff: number;
    osDiff: number;
    odOffset: number;
    osOffset: number;
    syncedToCloud: boolean;
  } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    const record: PrescriptionGroundTruthRecord = {
      id: `rx-${Date.now()}`,
      sessionId,
      createdAt: new Date().toISOString(),
      examDate: examDate || null,
      odSph,
      odCyl: odCyl.trim() ? Number(odCyl) : null,
      odAxis: odAxis.trim() ? Math.round(Number(odAxis)) : null,
      osSph,
      osCyl: osCyl.trim() ? Number(osCyl) : null,
      osAxis: osAxis.trim() ? Math.round(Number(osAxis)) : null,
      predictedOdSph,
      predictedOsSph,
      odDistanceLogMar,
      osDistanceLogMar,
      optInAnonymizedTraining: optIn,
    };

    const { records, syncedToCloud } = await savePrescriptionGroundTruth(
      record,
      userId
    );
    const { odOffsetD, osOffsetD } = computeOffsetsFromRecords(records);

    setSavedSummary({
      odDiff: Math.abs(Number((odSph - predictedOdSph).toFixed(2))),
      osDiff: Math.abs(Number((osSph - predictedOsSph).toFixed(2))),
      odOffset: odOffsetD,
      osOffset: osOffsetD,
      syncedToCloud,
    });
    setSaving(false);
    onSaved?.(record);
  };

  return (
    <div className="print-break-avoid rounded-2xl border border-teal-200/90 bg-white shadow-2xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-teal-50/40 rounded-2xl"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-100">
            <Stethoscope className="h-4 w-4" />
          </span>
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Have a recent optometrist prescription?
            </div>
            <p className="text-xs text-slate-500">
              Compare &amp; calibrate OptiAI to improve future estimates (opt-in).
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
          <span>{open ? "Hide" : "Compare"}</span>
          {open ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </span>
      </button>

      {open && (
        <div className="border-t border-slate-100 px-5 py-5">
          {savedSummary ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  Prescription saved{" "}
                  {savedSummary.syncedToCloud
                    ? "to your cloud account"
                    : "locally in your browser"}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <ComparisonTile
                  label="Right Eye (OD)"
                  estimated={predictedOdSph}
                  actual={odSph}
                  diff={savedSummary.odDiff}
                  offset={savedSummary.odOffset}
                />
                <ComparisonTile
                  label="Left Eye (OS)"
                  estimated={predictedOsSph}
                  actual={osSph}
                  diff={savedSummary.osDiff}
                  offset={savedSummary.osOffset}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <span className="text-slate-500">
                  Personal calibration offsets are safety-clamped to ±0.50 D.
                </span>
                <Link
                  href="/calibration"
                  prefetch={false}
                  className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  View AI Calibration Flywheel →
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                {/* OD */}
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      Right Eye (OD)
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      OptiAI: {formatDiopter(predictedOdSph)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-1">
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                        SPH (D)
                      </label>
                      <select
                        value={odSph}
                        onChange={(e) => setOdSph(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs text-slate-900"
                      >
                        {SPH_OPTIONS.map((v) => (
                          <option key={v} value={v}>
                            {formatDiopter(v)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                        CYL (opt.)
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        min="-6"
                        max="6"
                        value={odCyl}
                        onChange={(e) => setOdCyl(e.target.value)}
                        placeholder="-0.50"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                        Axis (opt.)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="180"
                        value={odAxis}
                        onChange={(e) => setOdAxis(e.target.value)}
                        placeholder="90"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>

                {/* OS */}
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      Left Eye (OS)
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      OptiAI: {formatDiopter(predictedOsSph)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-1">
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                        SPH (D)
                      </label>
                      <select
                        value={osSph}
                        onChange={(e) => setOsSph(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs text-slate-900"
                      >
                        {SPH_OPTIONS.map((v) => (
                          <option key={v} value={v}>
                            {formatDiopter(v)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                        CYL (opt.)
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        min="-6"
                        max="6"
                        value={osCyl}
                        onChange={(e) => setOsCyl(e.target.value)}
                        placeholder="-0.50"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                        Axis (opt.)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="180"
                        value={osAxis}
                        onChange={(e) => setOsAxis(e.target.value)}
                        placeholder="180"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <label htmlFor="rx-exam-date">Exam date:</label>
                    <input
                      id="rx-exam-date"
                      type="date"
                      value={examDate}
                      onChange={(e) => setExamDate(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
                    />
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={optIn}
                      onChange={(e) => setOptIn(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-teal-700"
                    />
                    <span>Opt in to anonymized model calibration</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Compare &amp; Save Calibration
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

function ComparisonTile({
  label,
  estimated,
  actual,
  diff,
  offset,
}: {
  label: string;
  estimated: number;
  actual: number;
  diff: number;
  offset: number;
}) {
  const great = diff <= 0.5;
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-slate-900">{label}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            great
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-100 text-amber-800"
          }`}
        >
          {great ? `Within ${diff.toFixed(2)} D ✓` : `${diff.toFixed(2)} D gap`}
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-600">
        <span>Est: {formatDiopter(estimated)}</span>
        <span>Actual Rx: {formatDiopter(actual)}</span>
      </div>
      <div className="mt-1 text-[10px] text-slate-400">
        Updated personal offset: {offset >= 0 ? "+" : ""}
        {offset.toFixed(2)} D (max ±0.50 D)
      </div>
    </div>
  );
}
