"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  Download,
  Play,
  Sparkles,
} from "lucide-react";
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "@/features/auth/useAuth";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import {
  DEFAULT_CALIBRATION_WEIGHTS,
  refitDefocusModel,
  type CalibrationWeights,
  type RefitModelResult,
  type TrainingPair,
} from "@/lib/clinical/calibrationModel";
import { formatDiopter } from "@/lib/clinical/diopterEstimator";
import {
  computeValidationStats,
  exportValidationCsv,
} from "@/lib/clinical/validationStats";
import {
  fetchActiveCalibrationWeights,
  loadGroundTruthMerged,
  type PrescriptionGroundTruthRecord,
} from "@/lib/storage/sessionRepository";

const SYNTHETIC_DEMO_PAIRS: readonly TrainingPair[] = [
  { distanceLogMar: 0.15, sign: -1, actualSph: -0.5 },
  { distanceLogMar: 0.25, sign: -1, actualSph: -0.75 },
  { distanceLogMar: 0.35, sign: -1, actualSph: -1.25 },
  { distanceLogMar: 0.5, sign: -1, actualSph: -1.75 },
  { distanceLogMar: 0.65, sign: -1, actualSph: -2.25 },
  { distanceLogMar: 0.8, sign: -1, actualSph: -2.75 },
  { distanceLogMar: 1.0, sign: -1, actualSph: -3.5 },
  { distanceLogMar: 0.2, sign: 1, actualSph: 0.5 },
  { distanceLogMar: 0.4, sign: 1, actualSph: 1.0 },
  { distanceLogMar: 0.6, sign: 1, actualSph: 1.5 },
];

export default function CalibrationFlywheelPage() {
  const { user, configured } = useAuth();
  const [activeWeights, setActiveWeights] = useState<CalibrationWeights>(
    DEFAULT_CALIBRATION_WEIGHTS
  );
  const [records, setRecords] = useState<PrescriptionGroundTruthRecord[]>([]);
  const [useSyntheticPreview, setUseSyntheticPreview] = useState(false);
  const [refitPreview, setRefitPreview] = useState<RefitModelResult | null>(null);

  useEffect(() => {
    void fetchActiveCalibrationWeights().then((w) => setActiveWeights(w));
    void loadGroundTruthMerged(user?.id ?? null).then((list) => setRecords(list));
  }, [user?.id]);

  const realPairs: TrainingPair[] = useMemo(() => {
    const out: TrainingPair[] = [];
    for (const r of records) {
      if (r.odDistanceLogMar !== null && r.odSph !== undefined) {
        out.push({
          distanceLogMar: r.odDistanceLogMar,
          sign: r.odSph > 0 ? 1 : r.odSph < 0 ? -1 : 0,
          actualSph: r.odSph,
        });
      }
      if (r.osDistanceLogMar !== null && r.osSph !== undefined) {
        out.push({
          distanceLogMar: r.osDistanceLogMar,
          sign: r.osSph > 0 ? 1 : r.osSph < 0 ? -1 : 0,
          actualSph: r.osSph,
        });
      }
    }
    return out;
  }, [records]);

  const displayedPairs = useSyntheticPreview ? SYNTHETIC_DEMO_PAIRS : realPairs;
  const baselineEval = useMemo(
    () => refitDefocusModel(displayedPairs),
    [displayedPairs]
  );

  const chartPoints = useMemo(() => {
    const source = refitPreview ? refitPreview.predictions : baselineEval.predictions;
    return source.map((p) => ({
      actual: p.actualSph,
      predicted: refitPreview ? p.refitPredSph : p.baselinePredSph,
      baseline: p.baselinePredSph,
      logMar: p.distanceLogMar,
    }));
  }, [refitPreview, baselineEval]);

  const validationStats = useMemo(
    () =>
      computeValidationStats(
        chartPoints.map((pt) => ({
          actual: pt.actual,
          predicted: pt.predicted,
        }))
      ),
    [chartPoints]
  );

  const baYDomain: [number, number] = useMemo(() => {
    if (validationStats.n < 2) return [-1, 1];
    const diffs = validationStats.blandAltmanPoints.map((p) => p.diff);
    const minVal = Math.min(...diffs, validationStats.loaLower);
    const maxVal = Math.max(...diffs, validationStats.loaUpper);
    const pad = Math.max(0.08, (maxVal - minVal) * 0.22);
    return [
      Number((minVal - pad).toFixed(2)),
      Number((maxVal + pad).toFixed(2)),
    ];
  }, [validationStats]);

  const scatterDomain: [number, number] = useMemo(() => {
    if (chartPoints.length === 0) return [-4, 2];
    const allVals = chartPoints.flatMap((pt) => [pt.actual, pt.predicted]);
    const minV = Math.floor(Math.min(-4, ...allVals) - 0.5);
    const maxV = Math.ceil(Math.max(2, ...allVals) + 0.5);
    return [minV, maxV];
  }, [chartPoints]);

  const handleExportCsv = () => {
    const csv = exportValidationCsv(
      chartPoints.map((pt) => ({ actual: pt.actual, predicted: pt.predicted }))
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `optiai-clinical-validation-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunPreview = () => {
    const pairs = displayedPairs.length >= 2 ? displayedPairs : SYNTHETIC_DEMO_PAIRS;
    if (displayedPairs.length < 2) {
      setUseSyntheticPreview(true);
    }
    setRefitPreview(refitDefocusModel(pairs));
  };

  return (
    <SpatialBackdrop variant="clinical" className="px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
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
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              AI Calibration Flywheel
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Continuous optometric defocus calibration grounded in real opt-in
              prescriptions (zero server video data).
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
            <Database className="h-3.5 w-3.5 text-teal-700" />
            {configured ? "Supabase Connected" : "Local Guest Mode"}
          </span>
        </div>

        {/* Metrics Strip */}
        <div className="grid gap-4 sm:grid-cols-4">
          <MetricCard
            label="Active Model Version"
            value={refitPreview ? refitPreview.weights.version : activeWeights.version}
            sub={`k = ${(refitPreview ? refitPreview.weights.blendowskeK : activeWeights.blendowskeK).toFixed(4)} · bias ${(refitPreview ? refitPreview.weights.biasOffsetD : activeWeights.biasOffsetD).toFixed(2)} D`}
          />
          <MetricCard
            label="Sample Eye Pairs"
            value={String(displayedPairs.length)}
            sub={useSyntheticPreview ? "Synthetic preview cohort" : "Saved Rx pairs"}
          />
          <MetricCard
            label="Live MAE (Diopters)"
            value={
              displayedPairs.length > 0
                ? `${(refitPreview ? refitPreview.weights.maeDiopters ?? 0 : baselineEval.baselineMaeDiopters).toFixed(2)} D`
                : "—"
            }
            sub={
              refitPreview && refitPreview.maeReductionD > 0
                ? `Improved by ${refitPreview.maeReductionD.toFixed(2)} D`
                : "Mean absolute error"
            }
            tone={refitPreview && refitPreview.maeReductionD > 0 ? "good" : "neutral"}
          />
          <MetricCard
            label="Within ±0.50 D"
            value={
              displayedPairs.length > 0
                ? `${(refitPreview ? refitPreview.weights.within050dPct ?? 0 : baselineEval.baselineWithin050dPct).toFixed(0)}%`
                : "—"
            }
            sub="Clinical screening target"
          />
        </div>

        {/* Interactive Refit Preview Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Sparkles className="h-4 w-4 text-teal-700" />
              Regularized Defocus Curve Refit
            </div>
            <p className="text-xs text-slate-500">
              {realPairs.length >= 2
                ? `Ready to preview parameter refitting on your ${realPairs.length} recorded eye pairs.`
                : "No real Rx pairs saved yet — click below to preview live ridge regression on a clearly labeled 10-pair synthetic cohort."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {chartPoints.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export Research CSV
              </button>
            )}
            {useSyntheticPreview && (
              <button
                type="button"
                onClick={() => {
                  setUseSyntheticPreview(false);
                  setRefitPreview(null);
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Use Real Data Only
              </button>
            )}
            <button
              type="button"
              onClick={handleRunPreview}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800"
            >
              <Play className="h-3.5 w-3.5" />
              Run Calibration Refit Preview
            </button>
          </div>
        </div>

        {/* Predicted vs Actual Diopters Scatter Plot */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Predicted vs. Actual Diopters
              </h2>
              <p className="text-xs text-slate-500">
                Points closer to the dashed diagonal (y = x) indicate exact agreement
                with clinical optometrist prescriptions.
              </p>
            </div>
            {useSyntheticPreview && (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                Synthetic Preview Data
              </span>
            )}
          </div>

          {chartPoints.length === 0 ? (
            <div className="mt-4 flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-center text-xs text-slate-500">
              <p>No prescription comparison pairs recorded yet.</p>
              <p className="mt-1">
                Complete a screening and use <strong>&ldquo;Compare &amp; calibrate&rdquo;</strong>{" "}
                or click <strong>&ldquo;Run Calibration Refit Preview&rdquo;</strong> above.
              </p>
            </div>
          ) : (
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 16, right: 24, left: 8, bottom: 18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis
                    type="number"
                    dataKey="actual"
                    name="Actual Rx"
                    domain={scatterDomain}
                    tickCount={7}
                    tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)}`}
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    label={{
                      value: "Actual Optometrist SPH (D)",
                      position: "insideBottom",
                      offset: -10,
                      fontSize: 11,
                      fill: "#cbd5e1",
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="predicted"
                    name="Predicted"
                    domain={scatterDomain}
                    tickCount={7}
                    tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)}`}
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    label={{
                      value: "OptiAI Predicted (D)",
                      angle: -90,
                      position: "insideLeft",
                      fontSize: 11,
                      fill: "#cbd5e1",
                    }}
                  />
                  <ReferenceLine
                    segment={[
                      { x: scatterDomain[0], y: scatterDomain[0] },
                      { x: scatterDomain[1], y: scatterDomain[1] },
                    ]}
                    stroke="#38bdf8"
                    strokeDasharray="5 4"
                    strokeOpacity={0.85}
                  />
                  <Tooltip
                    cursor={{ strokeDasharray: "3 3", stroke: "rgba(255,255,255,0.2)" }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0]?.payload as (typeof chartPoints)[number] | undefined;
                      if (!pt) return null;
                      return (
                        <div className="rounded-xl border border-white/15 bg-[#070C1B]/95 px-3 py-2 text-xs text-[#F8FAFC] shadow-xl">
                          <div className="font-mono">
                            Actual: <strong>{formatDiopter(pt.actual)}</strong>
                          </div>
                          <div className="font-mono text-[#38BDF8]">
                            {refitPreview ? "Refit" : "Baseline"}:{" "}
                            <strong>{formatDiopter(pt.predicted)}</strong>
                          </div>
                          <div className="text-[11px] text-[#94A3B8]">
                            Δ = {Math.abs(pt.predicted - pt.actual).toFixed(2)} D
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Scatter
                    name={refitPreview ? "Refitted Model" : "Baseline Model"}
                    data={chartPoints}
                    fill="#E2C275"
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          )}

          {refitPreview && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-950">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Preview fit updated <strong>blendowske_k</strong> from{" "}
                <span className="font-mono">0.3800</span> →{" "}
                <span className="font-mono font-semibold">
                  {refitPreview.weights.blendowskeK.toFixed(4)}
                </span>{" "}
                and <strong>bias_offset_d</strong> to{" "}
                <span className="font-mono font-semibold">
                  {refitPreview.weights.biasOffsetD >= 0 ? "+" : ""}
                  {refitPreview.weights.biasOffsetD.toFixed(3)} D
                </span>{" "}
                (Baseline MAE: <span className="font-mono">{refitPreview.baselineMaeDiopters.toFixed(2)} D</span> →
                Refit MAE:{" "}
                <span className="font-mono font-semibold">
                  {(refitPreview.weights.maeDiopters ?? 0).toFixed(2)} D
                </span>
                ).
              </span>
            </div>
          )}
        </div>

        {/* Hospital-Grade Bland-Altman Agreement & Biostatistics */}
        {validationStats.n >= 2 && (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Bland-Altman Agreement &amp; Clinical Biostatistics
              </h2>
              <p className="text-xs text-slate-500">
                Mean Bias and 95% Limits of Agreement (LoA = Mean ± 1.96 SD) for
                peer-reviewed validation reporting.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-5">
              <MetricCard
                label="ICC (Agreement)"
                value={
                  validationStats.icc !== null
                    ? validationStats.icc.toFixed(3)
                    : "—"
                }
                sub="Two-way mixed"
              />
              <MetricCard
                label="Pearson r"
                value={
                  validationStats.pearsonR !== null
                    ? validationStats.pearsonR.toFixed(3)
                    : "—"
                }
                sub="Linear correlation"
              />
              <MetricCard
                label="Mean Bias"
                value={`${validationStats.meanBias >= 0 ? "+" : ""}${validationStats.meanBias.toFixed(2)} D`}
                sub={`95% LoA [${validationStats.loaLower.toFixed(2)}, ${validationStats.loaUpper.toFixed(2)}]`}
              />
              <MetricCard
                label="Within ±0.25 D"
                value={`${validationStats.within025Pct.toFixed(0)}%`}
                sub="Exact quarter-diopter"
              />
              <MetricCard
                label="Within ±0.50 D"
                value={`${validationStats.within050Pct.toFixed(0)}%`}
                sub={`RMSE ${validationStats.rmse.toFixed(2)} D`}
                tone={validationStats.within050Pct >= 75 ? "good" : "neutral"}
              />
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 18, right: 112, left: 8, bottom: 18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis
                    type="number"
                    dataKey="mean"
                    name="Mean SPH"
                    domain={["dataMin - 0.25", "dataMax + 0.25"]}
                    tickCount={5}
                    tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}`}
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    label={{
                      value: "Mean of Predicted & Actual SPH (D)",
                      position: "insideBottom",
                      offset: -10,
                      fontSize: 11,
                      fill: "#cbd5e1",
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="diff"
                    name="Difference"
                    domain={baYDomain}
                    tickCount={5}
                    tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}`}
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    label={{
                      value: "Predicted − Actual (D)",
                      angle: -90,
                      position: "insideLeft",
                      fontSize: 11,
                      fill: "#cbd5e1",
                    }}
                  />
                  <ReferenceLine
                    y={validationStats.meanBias}
                    stroke="#38bdf8"
                    strokeWidth={1.8}
                    label={{
                      value:
                        Math.abs(validationStats.loaUpper - validationStats.loaLower) < 0.02
                          ? `Bias ${validationStats.meanBias.toFixed(2)} (±0 SD)`
                          : `Bias ${validationStats.meanBias.toFixed(2)}`,
                      position: "right",
                      fontSize: 10,
                      fill: "#7dd3fc",
                    }}
                  />
                  {Math.abs(validationStats.loaUpper - validationStats.loaLower) >= 0.02 && (
                    <>
                      <ReferenceLine
                        y={validationStats.loaUpper}
                        stroke="#e2c275"
                        strokeDasharray="4 4"
                        label={{
                          value: `+1.96SD`,
                          position: "right",
                          fontSize: 10,
                          fill: "#f3d796",
                        }}
                      />
                      <ReferenceLine
                        y={validationStats.loaLower}
                        stroke="#e2c275"
                        strokeDasharray="4 4"
                        label={{
                          value: `-1.96SD`,
                          position: "right",
                          fontSize: 10,
                          fill: "#f3d796",
                        }}
                      />
                    </>
                  )}
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0]?.payload as
                        | (typeof validationStats.blandAltmanPoints)[number]
                        | undefined;
                      if (!pt) return null;
                      return (
                        <div className="rounded-xl border border-white/15 bg-[#070C1B]/95 px-3 py-2 text-xs text-[#F8FAFC] shadow-xl">
                          <div className="font-mono">Mean: {formatDiopter(pt.mean)}</div>
                          <div className="font-mono text-[#38BDF8]">
                            Diff: {pt.diff >= 0 ? "+" : ""}
                            {pt.diff.toFixed(2)} D
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Scatter
                    name="Bland-Altman"
                    data={validationStats.blandAltmanPoints}
                    fill="#818cf8"
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </SpatialBackdrop>
  );
}

function MetricCard({
  label,
  value,
  sub,
  tone = "neutral",
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "neutral" | "good";
}) {
  return (
    <SpatialCard className="p-4" maxTiltDeg={4}>
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div
        className={`mt-1 font-mono text-2xl font-bold ${
          tone === "good" ? "text-emerald-700" : "text-slate-900"
        }`}
      >
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-slate-400">{sub}</div>
    </SpatialCard>
  );
}
