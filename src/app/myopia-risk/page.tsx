"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  HeartPulse,
  ShieldAlert,
  Sparkles,
  Sun,
  TrendingDown,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import {
  forecastMyopiaProgression,
  type ParentalMyopia,
} from "@/lib/clinical/myopiaRisk";
import { loadSessions } from "@/lib/storage/history";

const emptySubscribe = () => () => {};

export default function MyopiaRiskPage() {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [ageYears, setAgeYears] = useState(13);
  const [currentSphD, setCurrentSphD] = useState(-1.25);
  const [outdoorHours, setOutdoorHours] = useState(1.0);
  const [nearWorkHours, setNearWorkHours] = useState(6.0);
  const [parentalMyopia, setParentalMyopia] = useState<ParentalMyopia>("one");
  const [autoNote, setAutoNote] = useState<string | null>(null);

  const assessment = useMemo(
    () =>
      forecastMyopiaProgression({
        ageYears,
        currentSphD,
        outdoorHoursPerDay: outdoorHours,
        nearWorkHoursPerDay: nearWorkHours,
        parentalMyopia,
      }),
    [ageYears, currentSphD, outdoorHours, nearWorkHours, parentalMyopia]
  );

  const handleLoadLatest = () => {
    if (!isClient) return;
    const latest = loadSessions()[0];
    if (!latest) {
      setAutoNote("No local screening yet — adjust the sliders to simulate!");
      return;
    }
    const minSph = Math.min(
      0,
      latest.diopterRight?.sphDiopter ?? 0,
      latest.diopterLeft?.sphDiopter ?? 0
    );
    setCurrentSphD(Math.max(-8, minSph));
    setAutoNote(`Loaded latest baseline power: ${minSph.toFixed(2)} D`);
    window.setTimeout(() => setAutoNote(null), 2600);
  };

  const bandStyle =
    assessment.band === "Elevated"
      ? "border-rose-200 bg-rose-50 text-rose-900"
      : assessment.band === "Moderate"
        ? "border-amber-200 bg-amber-50 text-amber-900"
        : "border-emerald-200 bg-emerald-50 text-emerald-900";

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
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-sm">
                <TrendingDown className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  Myopia Progression Risk Forecaster
                </h1>
                <p className="text-xs text-slate-600">
                  5-year student &amp; adult habit simulator — outdoor daylight vs. near-work load.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadLatest}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Fill From Latest Check
            </button>
            <LanguageToggle variant="light" />
          </div>
        </div>

        {autoNote && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900">
            {autoNote}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Controls */}
          <SpatialCard className="space-y-4 p-5 lg:col-span-4" disableTilt>
            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-800">
                <span>Age</span>
                <span className="font-mono text-teal-800">{ageYears} yrs</span>
              </div>
              <input
                type="range"
                min={6}
                max={30}
                value={ageYears}
                onChange={(e) => setAgeYears(Number(e.target.value))}
                aria-label="Age in years"
                className="cal-slider mt-2 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-800">
                <span>Current Baseline SPH</span>
                <span className="font-mono text-teal-800">{currentSphD.toFixed(2)} D</span>
              </div>
              <input
                type="range"
                min={-8}
                max={0}
                step={0.25}
                value={currentSphD}
                onChange={(e) => setCurrentSphD(Number(e.target.value))}
                aria-label="Current myopia power in diopters"
                className="cal-slider mt-2 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-800">
                <span className="inline-flex items-center gap-1">
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                  Outdoor Daylight / Day
                </span>
                <span className="font-mono text-teal-800">{outdoorHours.toFixed(1)} hrs</span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={0.5}
                value={outdoorHours}
                onChange={(e) => setOutdoorHours(Number(e.target.value))}
                aria-label="Daily outdoor daylight hours"
                className="cal-slider mt-2 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-800">
                <span>Near-Work / Screens / Day</span>
                <span className="font-mono text-teal-800">{nearWorkHours.toFixed(1)} hrs</span>
              </div>
              <input
                type="range"
                min={1}
                max={12}
                step={0.5}
                value={nearWorkHours}
                onChange={(e) => setNearWorkHours(Number(e.target.value))}
                aria-label="Daily screen and near-work hours"
                className="cal-slider mt-2 w-full"
              />
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-800">
                Parental Myopia
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(["none", "one", "both"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setParentalMyopia(opt)}
                    className={`rounded-xl border py-2 text-xs font-semibold capitalize transition ${
                      parentalMyopia === opt
                        ? "border-teal-600 bg-teal-50 text-teal-950"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {opt === "none" ? "None" : opt === "one" ? "1 Parent" : "Both"}
                  </button>
                ))}
              </div>
            </div>
          </SpatialCard>

          {/* Forecast Output */}
          <div className="space-y-4 lg:col-span-8">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className={`rounded-2xl border p-4 ${bandStyle}`}>
                <div className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                  Risk Score
                </div>
                <div className="mt-1 font-mono text-3xl font-bold">
                  {assessment.riskScore}/100
                </div>
                <div className="text-xs font-semibold">{assessment.band} Risk</div>
              </div>
              <SpatialCard className="p-4" maxTiltDeg={3}>
                <div className="text-[11px] font-medium text-slate-500">
                  Est. Annual Drift (Current)
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-rose-700">
                  −{assessment.annualCurrentDriftD.toFixed(2)} D/yr
                </div>
              </SpatialCard>
              <SpatialCard className="p-4" maxTiltDeg={3}>
                <div className="text-[11px] font-medium text-slate-500">
                  5-Yr Potential Drift Saved
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-emerald-700">
                  +{assessment.fiveYearSavedD.toFixed(2)} D
                </div>
              </SpatialCard>
            </div>

            <SpatialCard className="p-5" disableTilt>
              <h2 className="text-sm font-semibold text-slate-900">
                5-Year Trajectory: Current Habits vs. Protected Path
              </h2>
              <div className="mt-3 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={assessment.projection}
                    margin={{ top: 10, right: 20, left: 4, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <YAxis
                      tickFormatter={(v: number) => `${v.toFixed(1)} D`}
                      tick={{ fontSize: 11, fill: "#94a3b8" }}
                    />
                    <Tooltip
                      formatter={(val: unknown) => [
                        `${Number(val).toFixed(2)} D`,
                        "",
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Line
                      type="monotone"
                      dataKey="currentHabitSphD"
                      name="Current Path"
                      stroke="#fb7185"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="protectedHabitSphD"
                      name="Protected Path (2+ hrs daylight)"
                      stroke="#34d399"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </SpatialCard>

            <SpatialCard className="p-5" disableTilt>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Daily Protective Action Plan
                </h2>
                <Link
                  href="/coach"
                  prefetch={false}
                  className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                >
                  <HeartPulse className="h-3.5 w-3.5" />
                  Open Eye Coach
                </Link>
              </div>
              <ul className="mt-3 grid gap-2 text-xs text-slate-700 sm:grid-cols-2">
                {assessment.recommendations.map((rec, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </SpatialCard>

            <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p>
                <strong>Educational Epidemiological Model — Not a Medical Prognosis.</strong>{" "}
                Individual eye growth varies significantly. Consult a licensed optometrist or
                pediatric ophthalmologist for clinical myopia-control plans (orthokeratology,
                low-dose atropine, or dual-focus contact lenses).
              </p>
            </div>
          </div>
        </div>
      </div>
    </SpatialBackdrop>
  );
}
