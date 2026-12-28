"use client";

import { useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { estimateEyeDiopter, formatDiopter } from "@/lib/clinical/diopterEstimator";
import { formatLogMar } from "@/lib/optics";
import type { StoredSession } from "./types";

interface LongitudinalChartProps {
  sessions: StoredSession[];
}

export function LongitudinalChart({ sessions }: LongitudinalChartProps) {
  const [metricMode, setMetricMode] = useState<"diopter" | "logmar">("diopter");
  if (sessions.length === 0) return null;

  const ordered = [...sessions].reverse();
  const dayCounts = new Map<string, number>();
  for (const s of ordered) {
    const day = new Date(s.createdAt).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
    dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1);
  }

  const data = ordered.map((s, idx) => {
    const dateObj = new Date(s.createdAt);
    const day = dateObj.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
    const label =
      (dayCounts.get(day) ?? 0) > 1
        ? `${day} · ${dateObj.toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
          })}`
        : day;

    const estLeft =
      s.diopterLeft ??
      estimateEyeDiopter({
        distanceLogMar: s.leftEye.estimate.mean,
        duochrome: s.duochromeResult?.leftEye,
        nearLogMar: s.nearVisionResult?.nearLogMar,
        ageBracket: s.ageBracket,
        blurSymptom: s.blurSymptom,
        astigmatism: s.astigmatismResult,
        hitResolutionCeiling: s.leftEye.hitResolutionCeiling,
      });
    const estRight =
      s.diopterRight ??
      estimateEyeDiopter({
        distanceLogMar: s.rightEye.estimate.mean,
        duochrome: s.duochromeResult?.rightEye,
        nearLogMar: s.nearVisionResult?.nearLogMar,
        ageBracket: s.ageBracket,
        blurSymptom: s.blurSymptom,
        astigmatism: s.astigmatismResult,
        hitResolutionCeiling: s.rightEye.hitResolutionCeiling,
      });

    return {
      label,
      fullDate: dateObj.toLocaleString(),
      index: idx + 1,
      leftLogMar: Number(s.leftEye.estimate.mean.toFixed(3)),
      rightLogMar: Number(s.rightEye.estimate.mean.toFixed(3)),
      leftD: estLeft.sphDiopter,
      rightD: estRight.sphDiopter,
      reliability: s.reliability.overallScore,
    };
  });

  const isDiopter = metricMode === "diopter";
  const allVals = data.flatMap((d) =>
    isDiopter ? [d.leftD, d.rightD, 0] : [d.leftLogMar, d.rightLogMar, 0]
  );
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const yMin = isDiopter
    ? Math.min(-0.5, Math.floor((minVal - 0.5) * 2) / 2)
    : Math.max(-0.3, Math.floor((minVal - 0.15) * 10) / 10);
  const yMax = isDiopter
    ? Math.max(0.5, Math.ceil((maxVal + 0.5) * 2) / 2)
    : Math.min(1.5, Math.ceil((maxVal + 0.18) * 10) / 10);

  return (
    <div className="print-break-avoid rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Vision History Over Time
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {isDiopter
              ? "Estimated spherical power (D) across saved screenings."
              : "Higher on the chart means sharper vision (LogMAR scale, inverted)."}
          </p>
        </div>

        <div className="no-print flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setMetricMode("diopter")}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                isDiopter ? "bg-white text-teal-800 shadow-2xs" : "text-slate-600"
              }`}
            >
              Power (D)
            </button>
            <button
              type="button"
              onClick={() => setMetricMode("logmar")}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                !isDiopter ? "bg-white text-teal-800 shadow-2xs" : "text-slate-600"
              }`}
            >
              LogMAR
            </button>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            {sessions.length} saved
          </span>
        </div>
      </div>

      <div className="mt-4 h-60 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 14, right: 24, left: 0, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
            <YAxis
              reversed={!isDiopter}
              domain={[yMin, yMax]}
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickFormatter={(v: number) =>
                isDiopter ? `${v > 0 ? "+" : ""}${v.toFixed(2)}D` : formatLogMar(v)
              }
            />
            <ReferenceLine
              y={0}
              stroke="#10b981"
              strokeDasharray="4 4"
              strokeOpacity={0.7}
              label={{
                value: isDiopter ? "0.00 D" : "20/20 (6/6)",
                position: "insideTopRight",
                fontSize: 10,
                fill: "#047857",
              }}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const d = payload[0]?.payload as (typeof data)[number] | undefined;
                if (!d) return null;
                return (
                  <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                    <div className="font-semibold text-slate-900">
                      Check #{d.index}
                    </div>
                    <div className="text-[11px] text-slate-400">{d.fullDate}</div>
                    <div className="mt-1.5 space-y-0.5 font-mono text-[11px]">
                      <div className="text-teal-700">
                        Left (OS): {formatDiopter(d.leftD)} ({formatLogMar(d.leftLogMar)})
                      </div>
                      <div className="text-indigo-700">
                        Right (OD): {formatDiopter(d.rightD)} ({formatLogMar(d.rightLogMar)})
                      </div>
                      <div className="text-slate-600">Quality: {d.reliability}%</div>
                    </div>
                  </div>
                );
              }}
            />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line
              type="monotone"
              dataKey={isDiopter ? "leftD" : "leftLogMar"}
              name="Left Eye (OS)"
              stroke="#0f766e"
              strokeWidth={2.4}
              dot={{ r: 5, strokeWidth: 2, stroke: "#ffffff" }}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey={isDiopter ? "rightD" : "rightLogMar"}
              name="Right Eye (OD)"
              stroke="#4f46e5"
              strokeWidth={2.4}
              strokeDasharray="4 2"
              dot={{ r: 4, strokeWidth: 1.5, stroke: "#ffffff" }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
