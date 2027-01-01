"use client";

import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { DISTANCE_TOLERANCE_RATIO } from "./types";

interface DistanceCorridor3DProps {
  targetDistanceCm: number;
  liveDistanceCm: number | null;
  recommendedCm: number;
  sweetSpotUpperCm: number;
}

/**
 * Sleek 3D perspective depth-corridor gauge showing the user's live distance
 * sliding along a glowing optical track into the green Sweet Spot zone.
 */
export function DistanceCorridor3D({
  targetDistanceCm,
  liveDistanceCm,
  recommendedCm,
  sweetSpotUpperCm,
}: DistanceCorridor3DProps) {
  const { lang } = useLanguage();
  const minRange = 30;
  const maxRange = 280;

  const pct = (cm: number) =>
    Math.max(4, Math.min(96, ((cm - minRange) / (maxRange - minRange)) * 100));

  const minAllowed = targetDistanceCm * (1 - DISTANCE_TOLERANCE_RATIO);
  const maxAllowed = targetDistanceCm * (1 + DISTANCE_TOLERANCE_RATIO);
  const current = liveDistanceCm ?? targetDistanceCm;
  const inSweetSpot = current >= minAllowed && current <= maxAllowed;

  const sweetLeft = pct(Math.max(minRange, recommendedCm));
  const sweetWidth = Math.max(
    10,
    pct(Math.min(maxRange, sweetSpotUpperCm)) - sweetLeft
  );
  const markerLeft = pct(current);

  return (
    <div className="overflow-hidden rounded-2xl border border-indigo-400/20 bg-gradient-to-b from-[#060b1e] to-[#0f172a] p-4 text-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold uppercase tracking-widest text-cyan-200">
          {lang === "te" ? "3D దూర ట్రాకింగ్ కారిడార్" : "3D Optical Depth Corridor"}
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
            inSweetSpot
              ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40"
              : "bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40"
          }`}
        >
          {Math.round(current)} cm · {inSweetSpot ? "LOCKED" : "ADJUST"}
        </span>
      </div>

      {/* Perspective floor corridor */}
      <div
        className="relative mt-3 h-16 overflow-hidden rounded-xl border border-white/10 bg-[#040714]"
        style={{ perspective: "260px" }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-30"
          style={{
            transform: "rotateX(58deg) translateY(8px)",
            transformOrigin: "bottom center",
            backgroundImage:
              "linear-gradient(to right, rgba(56,189,248,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.35) 1px, transparent 1px)",
            backgroundSize: "24px 18px",
          }}
        />

        {/* Optimal screen sweet-spot band */}
        <div
          className="absolute inset-y-2 rounded-lg border border-emerald-400/45 bg-emerald-500/18"
          style={{ left: `${sweetLeft}%`, width: `${sweetWidth}%` }}
        >
          <div className="mt-0.5 truncate px-1 text-center text-[9px] font-semibold uppercase tracking-wider text-emerald-200">
            Sweet Spot
          </div>
        </div>

        {/* Live viewer marker orb */}
        <div
          className="absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-all duration-300"
          style={{ left: `${markerLeft}%` }}
        >
          <span
            className={`h-4 w-4 rounded-full border-2 border-white shadow-lg ${
              inSweetSpot
                ? "bg-emerald-400 shadow-emerald-400/70"
                : "bg-amber-400 shadow-amber-400/70"
            }`}
          />
          <span className="mt-1 rounded bg-slate-950/90 px-1 font-mono text-[9px] font-semibold text-white">
            {Math.round(current)}
          </span>
        </div>
      </div>

      <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-slate-400">
        <span>30 cm</span>
        <span>Target: {targetDistanceCm} cm</span>
        <span>280 cm</span>
      </div>
    </div>
  );
}
