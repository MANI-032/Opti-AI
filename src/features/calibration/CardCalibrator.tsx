"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  RotateCcw,
} from "lucide-react";
import {
  ID1_CARD_HEIGHT_MM,
  ID1_CARD_WIDTH_MM,
  computeCalibrationMetrics,
  logMarToHeightMm,
} from "@/lib/optics";
import type { ScreenCalibration } from "./types";

interface CardCalibratorProps {
  initialCalibration: ScreenCalibration | null;
  targetDistanceCm: number;
  onBackHome: () => void;
  onConfirm: (screen: ScreenCalibration) => void;
}

const DEFAULT_BOX_WIDTH_PX = 323.5; // ~96 DPI initial guess
const MIN_BOX_WIDTH_PX = 180;
const MAX_BOX_WIDTH_PX = 600;

const CARD_PRESETS = [
  { id: "bank", label: "Bank / Credit Card", note: "Standard flat edge" },
  { id: "gov", label: "Aadhaar / PAN / ID", note: "Same ISO ID-1 size" },
  { id: "license", label: "Driver's License", note: "85.6 × 54.0 mm" },
] as const;

export function CardCalibrator({
  initialCalibration,
  targetDistanceCm,
  onBackHome,
  onConfirm,
}: CardCalibratorProps) {
  const [dpr, setDpr] = useState(1);
  const [boxWidthPx, setBoxWidthPx] = useState<number>(
    initialCalibration?.boxWidthCssPx ?? DEFAULT_BOX_WIDTH_PX
  );
  const [activePreset, setActivePreset] = useState<string>("bank");
  const [showTechDetails, setShowTechDetails] = useState(false);
  const [justAdjusted, setJustAdjusted] = useState(false);

  useEffect(() => {
    const syncDpr = () => setDpr(window.devicePixelRatio || 1);
    syncDpr();
    window.addEventListener("resize", syncDpr);
    return () => window.removeEventListener("resize", syncDpr);
  }, []);

  const clampedWidth = Math.max(
    MIN_BOX_WIDTH_PX,
    Math.min(MAX_BOX_WIDTH_PX, boxWidthPx)
  );
  const boxHeightPx = clampedWidth * (ID1_CARD_HEIGHT_MM / ID1_CARD_WIDTH_MM);

  const metrics = computeCalibrationMetrics(clampedWidth, dpr);
  const sixSixStrokePhysicalPx =
    (logMarToHeightMm(0, targetDistanceCm * 10) * metrics.pixelsPerMm * dpr) / 5;

  const triggerSnapPulse = () => {
    setJustAdjusted(true);
    window.setTimeout(() => setJustAdjusted(false), 180);
  };

  const setWidth = (next: number) => {
    const bounded =
      Math.round(Math.max(MIN_BOX_WIDTH_PX, Math.min(MAX_BOX_WIDTH_PX, next)) * 2) / 2;
    setBoxWidthPx(bounded);
    triggerSnapPulse();
  };

  const handleConfirm = () => {
    onConfirm({
      boxWidthCssPx: clampedWidth,
      pixelsPerMm: metrics.pixelsPerMm,
      physicalPixelsPerMm: metrics.physicalPixelsPerMm,
      ppi: metrics.ppi,
      calibratedDpr: dpr,
      calibratedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Match your screen to a real card
          </h2>
          <p className="mt-1 max-w-xl text-sm text-slate-600">
            Place any card flat against the outline below and slide until the left
            and right edges line up cleanly. This calibrates exact letter sizes.
          </p>
        </div>

        {initialCalibration && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Saved size ready
          </span>
        )}
      </div>

      {/* Friendly quick card-type selector (all ISO/IEC 7810 ID-1) */}
      <div className="flex flex-wrap items-center gap-2">
        {CARD_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => setActivePreset(preset.id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              activePreset === preset.id
                ? "border-teal-300 bg-teal-50 text-teal-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>{preset.label}</span>
          </button>
        ))}
        <span className="text-[11px] text-slate-400">
          All share the exact same physical width (85.6 mm).
        </span>
      </div>

      {/* Crisp flat alignment stage — high contrast corners, zero blurred outer shadow */}
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50/90 px-4 py-7">
        <div
          className={`relative flex flex-col items-center justify-center border border-slate-900 bg-white transition-colors ${
            justAdjusted ? "border-teal-600" : "border-slate-900"
          }`}
          style={{
            width: `${clampedWidth}px`,
            height: `${boxHeightPx}px`,
            borderRadius: "10px",
          }}
        >
          {/* Crisp high-contrast corner alignment brackets */}
          <span className="pointer-events-none absolute -left-[2px] -top-[2px] h-5 w-5 rounded-tl-[10px] border-l-[3px] border-t-[3px] border-teal-600" />
          <span className="pointer-events-none absolute -right-[2px] -top-[2px] h-5 w-5 rounded-tr-[10px] border-r-[3px] border-t-[3px] border-teal-600" />
          <span className="pointer-events-none absolute -bottom-[2px] -left-[2px] h-5 w-5 rounded-bl-[10px] border-b-[3px] border-l-[3px] border-teal-600" />
          <span className="pointer-events-none absolute -bottom-[2px] -right-[2px] h-5 w-5 rounded-br-[10px] border-b-[3px] border-r-[3px] border-teal-600" />

          {/* Center alignment cue */}
          <div className="flex w-full items-center justify-between px-3 text-[11px] font-medium text-teal-700">
            <span>◀</span>
            <span className="h-px flex-1 mx-2 bg-teal-200" />
            <div className="flex flex-col items-center px-2">
              <span className="rounded-md bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-900 ring-1 ring-teal-200">
                Hold card flush here
              </span>
              <span className="mt-1 font-mono text-[10px] text-slate-400">
                {clampedWidth.toFixed(0)} px wide
              </span>
            </div>
            <span className="h-px flex-1 mx-2 bg-teal-200" />
            <span>▶</span>
          </div>
        </div>

        {/* Consolidated ergonomic controls (single slider + 4 clear steps + Reset) */}
        <div className="mt-6 w-full max-w-md space-y-3">
          <input
            type="range"
            min={MIN_BOX_WIDTH_PX}
            max={MAX_BOX_WIDTH_PX}
            step={1}
            value={clampedWidth}
            onChange={(e) => setWidth(Number(e.target.value))}
            aria-label="Adjust box width to match your card"
            className="cal-slider w-full"
          />

          <div className="flex flex-wrap items-center justify-center gap-2">
            {[-5, -1, 1, 5].map((delta) => (
              <button
                key={delta}
                type="button"
                onClick={() => setWidth(clampedWidth + delta)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-medium text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-900 active:scale-95"
              >
                {delta > 0 ? `+${delta}` : delta} px
              </button>
            ))}
            <button
              type="button"
              onClick={() => setWidth(DEFAULT_BOX_WIDTH_PX)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Display Technical Details (tucked cleanly away from casual users) */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/50">
        <button
          type="button"
          onClick={() => setShowTechDetails((s) => !s)}
          className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <span>Display Technical Details (optional)</span>
          {showTechDetails ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </button>

        {showTechDetails && (
          <div className="space-y-3 border-t border-slate-200 px-4 py-3">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <DetailTile label="CSS Density" value={`${metrics.pixelsPerMm.toFixed(3)} px/mm`} />
              <DetailTile label="Physical Density" value={`${metrics.physicalPixelsPerMm.toFixed(2)} px/mm`} />
              <DetailTile label="Est. Display PPI" value={`${Math.round(metrics.ppi)} ppi`} />
              <DetailTile label="DPR Factor" value={`${dpr.toFixed(2)}×`} />
            </div>
            {sixSixStrokePhysicalPx < 1.2 && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                At {targetDistanceCm} cm, a 20/20 stroke renders at{" "}
                {sixSixStrokePhysicalPx.toFixed(2)} physical px. Stepping back to
                150–200 cm (or using Phone-as-Remote) makes fine letters even crisper.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Inline Back + Primary CTA cleanly above the fold */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <button
          type="button"
          onClick={handleConfirm}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
        >
          <span>Matches My Card — Next</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function DetailTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
      <div className="text-[10px] font-medium text-slate-400">{label}</div>
      <div className="mt-0.5 font-mono text-xs font-semibold text-slate-800">
        {value}
      </div>
    </div>
  );
}
