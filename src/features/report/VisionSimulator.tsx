"use client";

import { useState } from "react";
import { Eye, Moon, Presentation, Signpost } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";

type SceneId = "highway" | "classroom" | "night";

interface VisionSimulatorProps {
  worseEyeLogMar: number;
  astigmatismAxisDeg?: number | null;
  contrastPercent?: number | null;
}

/**
 * Interactive Peek-Acuity-inspired before/after Vision Simulator comparing
 * Crystal-Clear 6/6 Reference vs. Simulated Current Screening blur/contrast/axis.
 */
export function VisionSimulator({
  worseEyeLogMar,
  astigmatismAxisDeg = null,
  contrastPercent = null,
}: VisionSimulatorProps) {
  const { lang } = useLanguage();
  const [scene, setScene] = useState<SceneId>("highway");
  const [sliderPct, setSliderPct] = useState(50);

  // Calibrated visual Gaussian blur approximation from uncorrected LogMAR
  const blurPx = Math.max(0, Math.min(11, Math.max(0, worseEyeLogMar - 0.04) * 8.5));
  const contrastRatio =
    contrastPercent !== null
      ? Math.max(0.55, Math.min(1, 1 - (contrastPercent - 2.5) / 80))
      : 1;
  const hasAstigSmear = astigmatismAxisDeg !== null;

  const simulatedFilter = `blur(${blurPx.toFixed(1)}px) contrast(${contrastRatio.toFixed(2)})`;

  const renderScene = (id: SceneId, simulated: boolean) => {
    const astigOverlay =
      simulated && hasAstigSmear ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-28 mix-blend-screen"
          style={{
            background: `linear-gradient(${astigmatismAxisDeg}deg, transparent 40%, rgba(255,255,255,0.22) 50%, transparent 60%)`,
          }}
        />
      ) : null;

    if (id === "highway") {
      return (
        <div className="relative flex h-60 w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-sky-300 via-sky-200 to-slate-300 p-4">
          <div className="absolute bottom-0 left-0 right-0 h-16 bg-slate-700" />
          <div className="absolute bottom-6 left-0 right-0 h-1 border-t-2 border-dashed border-amber-300" />
          <div
            className="relative z-10 flex w-full max-w-xs flex-col items-center gap-1 rounded-xl border-4 border-white bg-emerald-700 px-5 py-3.5 text-white shadow-lg"
            style={simulated ? { filter: simulatedFilter } : undefined}
          >
            <div className="flex w-full items-center justify-between text-[11px] font-semibold tracking-wider text-emerald-100">
              <span>EXIT 42A</span>
              <span>↑ 1.5 KM</span>
            </div>
            <div className="text-xl font-extrabold tracking-wide">
              HYDERABAD
            </div>
            <div className="text-xs font-medium text-emerald-100">
              AIRPORT · CITY CENTER
            </div>
          </div>
          {astigOverlay}
        </div>
      );
    }

    if (id === "classroom") {
      return (
        <div className="relative flex h-60 w-full items-center justify-center overflow-hidden bg-slate-200 p-4">
          <div
            className="relative z-10 w-full max-w-md rounded-xl border-8 border-amber-800 bg-emerald-950 p-4 text-left font-mono text-white shadow-xl"
            style={simulated ? { filter: simulatedFilter } : undefined}
          >
            <div className="text-xs text-emerald-300">Physics · Unit 4</div>
            <div className="mt-1.5 text-lg font-bold tracking-tight">
              F = G · (m₁ · m₂) / r²
            </div>
            <div className="mt-2 space-y-1 text-[11px] text-slate-200">
              <div>• Speed of light: c = 3.0 × 10⁸ m/s</div>
              <div>• Read line 4 and solve examples 1–3</div>
              <div>• Exam reminder: Friday 9:30 AM</div>
            </div>
          </div>
          {astigOverlay}
        </div>
      );
    }

    return (
      <div className="relative flex h-60 w-full flex-col items-center justify-end overflow-hidden bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900 p-4">
        <div
          className="relative z-10 flex w-full max-w-md items-center justify-around pb-12"
          style={simulated ? { filter: simulatedFilter } : undefined}
        >
          <span className="h-6 w-6 rounded-full bg-amber-200 shadow-[0_0_28px_10px_rgba(251,191,36,0.75)]" />
          <span className="h-5 w-5 rounded-full bg-rose-400 shadow-[0_0_24px_9px_rgba(251,113,133,0.7)]" />
          <span className="h-6 w-6 rounded-full bg-cyan-100 shadow-[0_0_30px_12px_rgba(165,243,252,0.75)]" />
          <span className="h-5 w-5 rounded-full bg-amber-300 shadow-[0_0_24px_9px_rgba(252,211,77,0.7)]" />
        </div>
        <div
          className="relative z-10 mb-2 rounded-lg border border-white/25 bg-slate-900/90 px-3 py-1 font-mono text-xs font-bold tracking-widest text-amber-200"
          style={simulated ? { filter: simulatedFilter } : undefined}
        >
          TS 09 EX 2027
        </div>
        {astigOverlay}
      </div>
    );
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
            <Eye className="h-4 w-4" />
            <span>
              {lang === "te"
                ? "మీరు ప్రపంచాన్ని ఎలా చూస్తున్నారు (లైవ్ సిమ్యులేటర్)"
                : "How You See The World (Live Vision Simulator)"}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {lang === "te"
              ? "స్లయిడర్‌ను ఎడమ/కుడికి జరిపి 6/6 స్పష్టమైన చూపుతో మీ ప్రస్తుత అంచనాను పోల్చండి."
              : "Drag the slider to compare crystal-clear 6/6 reference vs. your simulated screening view."}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setScene("highway")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
              scene === "highway"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600"
            }`}
          >
            <Signpost className="h-3.5 w-3.5" />
            {lang === "te" ? "రోడ్ సైన్" : "Road Sign"}
          </button>
          <button
            type="button"
            onClick={() => setScene("classroom")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
              scene === "classroom"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600"
            }`}
          >
            <Presentation className="h-3.5 w-3.5" />
            {lang === "te" ? "బోర్డు" : "Board"}
          </button>
          <button
            type="button"
            onClick={() => setScene("night")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
              scene === "night"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600"
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            {lang === "te" ? "రాత్రి లైట్లు" : "Night Lights"}
          </button>
        </div>
      </div>

      {/* Split Before / After Canvas */}
      <div className="relative mt-4 overflow-hidden rounded-2xl border border-slate-300 select-none">
        {/* Base layer: Crystal Clear 6/6 Reference */}
        {renderScene(scene, false)}

        {/* Top clipped layer: Simulated View */}
        <div
          className="absolute inset-0"
          style={{
            clipPath: `inset(0 ${100 - sliderPct}% 0 0)`,
          }}
        >
          {renderScene(scene, true)}
        </div>

        {/* Labels */}
        <span className="pointer-events-none absolute left-3 top-3 z-20 rounded-full bg-slate-950/75 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
          {lang === "te"
            ? `ప్రస్తుత అంచనా (${blurPx.toFixed(1)}px blur)`
            : `Simulated View (${blurPx.toFixed(1)}px defocus)`}
        </span>
        <span className="pointer-events-none absolute right-3 top-3 z-20 rounded-full bg-slate-950/75 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
          {lang === "te" ? "స్పష్టమైన 6/6" : "Crystal-Clear 6/6"}
        </span>

        {/* Divider line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-white shadow"
          style={{ left: `${sliderPct}%` }}
        />
      </div>

      <input
        type="range"
        min={0}
        max={100}
        value={sliderPct}
        onChange={(e) => setSliderPct(Number(e.target.value))}
        aria-label="Compare simulated view against clear 6/6 reference"
        className="cal-slider mt-3 w-full"
      />
    </div>
  );
}
