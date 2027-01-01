"use client";

import { useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EyeTestResult } from "@/features/test-session/types";
import { formatLogMar, logMarToSnellen } from "@/lib/optics";

interface PsychometricChartProps {
  leftEye: EyeTestResult;
  rightEye: EyeTestResult;
}

interface ChartDatum {
  trial: number;
  stimulus: number;
  posteriorMean: number;
  ciBand: [number, number];
  correct: boolean;
  skipped: boolean;
  reactionTimeMs: number;
  isHesitation: boolean;
}

function CustomTrialDot(props: {
  cx?: number;
  cy?: number;
  payload?: ChartDatum;
}) {
  const { cx, cy, payload } = props;
  if (typeof cx !== "number" || typeof cy !== "number" || !payload) {
    return null;
  }

  if (payload.skipped) {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={5}
        fill="#ffffff"
        stroke="#d97706"
        strokeWidth={2}
      />
    );
  }

  return (
    <circle
      cx={cx}
      cy={cy}
      r={payload.isHesitation ? 6 : 4.5}
      fill={payload.correct ? "#059669" : "#e11d48"}
      stroke={payload.isHesitation ? "#f59e0b" : "#ffffff"}
      strokeWidth={payload.isHesitation ? 2 : 1.5}
    />
  );
}

function SingleEyeChart({ eyeResult, title }: { eyeResult: EyeTestResult; title: string }) {
  const data: ChartDatum[] = eyeResult.trials.map((t) => ({
    trial: t.trialNumber,
    stimulus: Number(t.stimulusLogMar.toFixed(3)),
    posteriorMean: Number(t.posteriorMean.toFixed(3)),
    ciBand: [
      Math.max(-0.3, Number(t.ciLow.toFixed(3))),
      Math.min(1.3, Number(t.ciHigh.toFixed(3))),
    ],
    correct: t.correct,
    skipped: t.skipped,
    reactionTimeMs: t.reactionTimeMs,
    isHesitation: t.isHesitation,
  }));

  const allValues = data.flatMap((d) => [
    d.stimulus,
    d.posteriorMean,
    d.ciBand[0],
    d.ciBand[1],
  ]);
  const minVal = allValues.length > 0 ? Math.min(...allValues) : -0.2;
  const maxVal = allValues.length > 0 ? Math.max(...allValues) : 0.9;
  const yMin = Math.max(-0.3, Math.floor((minVal - 0.12) * 10) / 10);
  const yMax = Math.min(1.3, Math.ceil((maxVal + 0.12) * 10) / 10);

  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-slate-600">{title}</p>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 16, right: 78, left: -4, bottom: 18 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
            <XAxis
              dataKey="trial"
              tick={{ fontSize: 11, fill: "#94a3b8" }}
              label={{
                value: "Trial Number",
                position: "insideBottom",
                offset: -11,
                fontSize: 11,
                fill: "#cbd5e1",
              }}
            />
            <YAxis
              reversed
              domain={[yMin, yMax]}
              tick={{ fontSize: 11, fill: "#94a3b8" }}
              tickFormatter={(v: number) => formatLogMar(v)}
            />
            <Tooltip
              content={({ active: isHovered, payload }) => {
                if (!isHovered || !payload || payload.length === 0) return null;
                const d = payload[0]?.payload as ChartDatum | undefined;
                if (!d) return null;
                return (
                  <div className="rounded-xl border border-white/15 bg-[#070C1B]/95 px-3 py-2.5 text-xs text-[#F8FAFC] shadow-xl">
                    <div className="font-semibold text-[#F8FAFC]">
                      Trial #{d.trial}
                    </div>
                    <div className="mt-1 space-y-0.5 font-mono text-[11px] text-[#CBD5E1]">
                      <div>
                        Stimulus: {formatLogMar(d.stimulus)} (
                        {logMarToSnellen(d.stimulus).metric})
                      </div>
                      <div>Posterior μ: {formatLogMar(d.posteriorMean)}</div>
                      <div>
                        95% CI: [{formatLogMar(d.ciBand[0])},{" "}
                        {formatLogMar(d.ciBand[1])}]
                      </div>
                      <div>
                        Outcome:{" "}
                        <span
                          className={
                            d.skipped
                              ? "text-[#F3D796]"
                              : d.correct
                                ? "text-[#6EE7B7]"
                                : "text-[#FDA4AF]"
                          }
                        >
                          {d.skipped
                            ? "Skipped"
                            : d.correct
                              ? "Correct"
                              : "Incorrect"}
                        </span>
                      </div>
                      <div>
                        RT: {(d.reactionTimeMs / 1000).toFixed(2)} s
                        {d.isHesitation ? " (hesitation)" : ""}
                      </div>
                    </div>
                  </div>
                );
              }}
            />
            <ReferenceLine
              y={eyeResult.estimate.mean}
              stroke="#38bdf8"
              strokeDasharray="5 4"
              strokeOpacity={0.9}
              label={{
                value: `Est. ${formatLogMar(eyeResult.estimate.mean)}`,
                position: "right",
                offset: 8,
                fontSize: 10,
                fontWeight: 600,
                fill: "#7dd3fc",
              }}
            />
            {eyeResult.minRenderableLogMar !== undefined &&
              eyeResult.minRenderableLogMar > -0.15 && (
                <ReferenceLine
                  y={eyeResult.minRenderableLogMar}
                  stroke="#e2c275"
                  strokeDasharray="3 3"
                  strokeOpacity={0.8}
                  label={{
                    value: "Screen limit",
                    position: "insideTopRight",
                    fontSize: 9,
                    fontWeight: 600,
                    fill: "#f3d796",
                  }}
                />
              )}
            <Area
              type="monotone"
              dataKey="ciBand"
              fill="#38bdf8"
              fillOpacity={0.18}
              stroke="#38bdf8"
              strokeOpacity={0.45}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="posteriorMean"
              stroke="#38bdf8"
              strokeWidth={2.4}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="linear"
              dataKey="stimulus"
              stroke="#64748b"
              strokeWidth={1.1}
              strokeDasharray="2 2"
              dot={<CustomTrialDot />}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function PsychometricChart({
  leftEye,
  rightEye,
}: PsychometricChartProps) {
  const [selectedEye, setSelectedEye] = useState<"left" | "right">("left");

  return (
    <div className="print-break-avoid rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Bayesian QUEST Psychometric Convergence
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Inverted LogMAR axis (↑ sharper vision) matching Longitudinal Trend. Shaded area = 95% credible interval.
          </p>
        </div>

        <div className="no-print inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setSelectedEye("left")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              selectedEye === "left"
                ? "bg-white text-teal-800 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Left Eye (OS)
          </button>
          <button
            type="button"
            onClick={() => setSelectedEye("right")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              selectedEye === "right"
                ? "bg-white text-teal-800 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Right Eye (OD)
          </button>
        </div>
      </div>

      {/* Screen interactive view (selected eye) */}
      <div className="mt-4 print:hidden">
        <SingleEyeChart
          eyeResult={selectedEye === "left" ? leftEye : rightEye}
          title={selectedEye === "left" ? "Left Eye (OS)" : "Right Eye (OD)"}
        />
      </div>

      {/* Print view renders BOTH eyes cleanly */}
      <div className="mt-4 hidden space-y-5 print:block">
        <SingleEyeChart eyeResult={leftEye} title="Left Eye (OS)" />
        <SingleEyeChart eyeResult={rightEye} title="Right Eye (OD)" />
      </div>

      {/* Legend */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
          Correct
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
          Incorrect
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-amber-600 bg-white" />
          Skipped
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-teal-700" />
          Posterior mean
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-xs bg-teal-300/60" />
          95% credible band
        </span>
      </div>
    </div>
  );
}
