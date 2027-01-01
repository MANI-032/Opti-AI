"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Monitor,
  RotateCcw,
} from "lucide-react";
import {
  ID1_CARD_HEIGHT_MM,
  ID1_CARD_WIDTH_MM,
  MAX_SCREEN_DIAGONAL_INCHES,
  MIN_SCREEN_DIAGONAL_INCHES,
  computeCalibrationFromScreenDiagonal,
  computeCalibrationMetrics,
  logMarToHeightMm,
} from "@/lib/optics";
import { playCalibrationLock } from "@/lib/audio/spatialAudio";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import type { CalibrationMethod, ScreenCalibration } from "./types";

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
  { id: "bank", label: "Bank / Credit Card" },
  { id: "gov", label: "Aadhaar / PAN / ID" },
  { id: "license", label: "Driver's License" },
] as const;

const DIAGONAL_PRESETS = [6.1, 6.7, 13.3, 14, 15.6, 16, 24, 27] as const;

export function CardCalibrator({
  initialCalibration,
  targetDistanceCm,
  onBackHome,
  onConfirm,
}: CardCalibratorProps) {
  const { t } = useLanguage();
  const [dpr, setDpr] = useState(1);
  const [screenDims, setScreenDims] = useState<{ w: number; h: number }>({
    w: 1440,
    h: 900,
  });
  const [method, setMethod] = useState<CalibrationMethod>(
    initialCalibration?.calibrationMethod ?? "card"
  );
  const [boxWidthPx, setBoxWidthPx] = useState<number>(
    initialCalibration?.boxWidthCssPx ?? DEFAULT_BOX_WIDTH_PX
  );
  const [diagonalInches, setDiagonalInches] = useState<number>(
    initialCalibration?.diagonalInches ?? 15.6
  );
  const [diagonalInput, setDiagonalInput] = useState<string>(
    String(initialCalibration?.diagonalInches ?? 15.6)
  );
  const [activePreset, setActivePreset] = useState<string>("bank");
  const [showTechDetails, setShowTechDetails] = useState(false);
  const [justAdjusted, setJustAdjusted] = useState(false);

  useEffect(() => {
    const syncDisplay = () => {
      setDpr(window.devicePixelRatio || 1);
      setScreenDims({
        w: window.screen?.width || window.innerWidth || 1440,
        h: window.screen?.height || window.innerHeight || 900,
      });
    };
    syncDisplay();
    window.addEventListener("resize", syncDisplay);
    return () => window.removeEventListener("resize", syncDisplay);
  }, []);

  const validDiagonal =
    Number.isFinite(diagonalInches) &&
    diagonalInches >= MIN_SCREEN_DIAGONAL_INCHES &&
    diagonalInches <= MAX_SCREEN_DIAGONAL_INCHES;

  const diagMetrics = validDiagonal
    ? computeCalibrationFromScreenDiagonal(
        diagonalInches,
        screenDims.w,
        screenDims.h,
        dpr
      )
    : null;

  const clampedCardWidth = Math.max(
    MIN_BOX_WIDTH_PX,
    Math.min(MAX_BOX_WIDTH_PX, boxWidthPx)
  );
  const activeBoxWidthPx =
    method === "screen-diagonal" && diagMetrics
      ? diagMetrics.equivalentCardWidthPx
      : clampedCardWidth;
  const activeBoxHeightPx =
    activeBoxWidthPx * (ID1_CARD_HEIGHT_MM / ID1_CARD_WIDTH_MM);
  const previewWidthPx = Math.max(120, Math.min(540, activeBoxWidthPx));
  const previewHeightPx =
    previewWidthPx * (ID1_CARD_HEIGHT_MM / ID1_CARD_WIDTH_MM);

  const metrics =
    method === "screen-diagonal" && diagMetrics
      ? diagMetrics
      : computeCalibrationMetrics(clampedCardWidth, dpr);

  const sixSixStrokePhysicalPx =
    (logMarToHeightMm(0, targetDistanceCm * 10) * metrics.pixelsPerMm * dpr) / 5;

  const triggerSnapPulse = () => {
    setJustAdjusted(true);
    window.setTimeout(() => setJustAdjusted(false), 180);
  };

  const setWidth = (next: number) => {
    if (!Number.isFinite(next)) return;
    const bounded =
      Math.round(Math.max(MIN_BOX_WIDTH_PX, Math.min(MAX_BOX_WIDTH_PX, next)) * 2) / 2;
    setBoxWidthPx(bounded);
    triggerSnapPulse();
  };

  const applyDiagonalPreset = (inches: number) => {
    setDiagonalInches(inches);
    setDiagonalInput(String(inches));
    triggerSnapPulse();
  };

  const handleDiagonalChange = (raw: string) => {
    setDiagonalInput(raw);
    const parsed = Number(raw);
    if (
      Number.isFinite(parsed) &&
      parsed >= MIN_SCREEN_DIAGONAL_INCHES &&
      parsed <= MAX_SCREEN_DIAGONAL_INCHES
    ) {
      setDiagonalInches(parsed);
    }
  };

  const handleConfirm = () => {
    if (method === "screen-diagonal" && diagMetrics) {
      playCalibrationLock();
      onConfirm({
        boxWidthCssPx: diagMetrics.equivalentCardWidthPx,
        pixelsPerMm: diagMetrics.pixelsPerMm,
        physicalPixelsPerMm: diagMetrics.physicalPixelsPerMm,
        ppi: diagMetrics.ppi,
        calibratedDpr: diagMetrics.calibratedDpr,
        calibrationMethod: "screen-diagonal",
        diagonalInches: diagMetrics.diagonalInches,
        calibratedAt: new Date().toISOString(),
      });
      return;
    }

    const cardMetrics = computeCalibrationMetrics(clampedCardWidth, dpr);
    playCalibrationLock();
    onConfirm({
      boxWidthCssPx: clampedCardWidth,
      pixelsPerMm: cardMetrics.pixelsPerMm,
      physicalPixelsPerMm: cardMetrics.physicalPixelsPerMm,
      ppi: cardMetrics.ppi,
      calibratedDpr: cardMetrics.calibratedDpr,
      calibrationMethod: "card",
      diagonalInches: null,
      calibratedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            {t.calibration.cardTitle}
          </h2>
          <p className="mt-1 max-w-xl text-sm text-slate-600">
            {method === "card"
              ? t.calibration.cardSubtitle
              : t.calibration.diagSubtitle}
          </p>
        </div>

        {initialCalibration && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Saved ({initialCalibration.calibrationMethod === "screen-diagonal" && initialCalibration.diagonalInches
              ? `${initialCalibration.diagonalInches}" screen`
              : `${Math.round(initialCalibration.boxWidthCssPx)} px card`})
          </span>
        )}
      </div>

      {/* Two-Mode Segmented Toggle */}
      <div className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-slate-100/80 p-1.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setMethod("card")}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
            method === "card"
              ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <CreditCard className="h-4 w-4 text-teal-700" />
          <span>{t.calibration.modeCard}</span>
        </button>

        <button
          type="button"
          onClick={() => setMethod("screen-diagonal")}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
            method === "screen-diagonal"
              ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Monitor className="h-4 w-4 text-teal-700" />
          <span>{t.calibration.modeDiagonal}</span>
        </button>
      </div>

      {method === "card" ? (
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
            All share exact ISO ID-1 dimensions (85.60 × 53.98 mm).
          </span>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-semibold text-slate-800">
              Select or enter your screen&apos;s diagonal size (inches)
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.1"
                min={MIN_SCREEN_DIAGONAL_INCHES}
                max={MAX_SCREEN_DIAGONAL_INCHES}
                value={diagonalInput}
                onChange={(e) => handleDiagonalChange(e.target.value)}
                aria-label="Custom screen diagonal size in inches"
                className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm font-bold text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
              <span className="text-xs font-medium text-slate-500">inches</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {DIAGONAL_PRESETS.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => applyDiagonalPreset(size)}
                className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition ${
                  Math.abs(diagonalInches - size) < 0.05
                    ? "border-teal-400 bg-teal-50 text-teal-900"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {size}&quot;
              </button>
            ))}
          </div>

          {!validDiagonal && (
            <p className="text-xs text-rose-700">
              Enter a diagonal size between {MIN_SCREEN_DIAGONAL_INCHES}&quot; and{" "}
              {MAX_SCREEN_DIAGONAL_INCHES}&quot;.
            </p>
          )}
        </div>
      )}

      {/* Live Scaled Card Preview + Prominent Exact Pixel Readout on Astra obsidian stage (card itself stays strictly 0° flat!) */}
      <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/[0.12] bg-gradient-to-b from-[#050814] via-[#0B1228] to-[#050814] px-4 py-8 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_20px_50px_-20px_rgba(0,0,0,0.85)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 h-40 w-80 rounded-full bg-[#38BDF8]/12 blur-[70px]"
        />
        <div
          className={`relative z-10 flex flex-col items-center justify-center border-[1.5px] bg-[#070C1B]/90 shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_18px_40px_-14px_rgba(0,0,0,0.9)] transition-all duration-150 ${
            justAdjusted
              ? "border-[#E2C275] ring-2 ring-[#E2C275]/30"
              : "border-[#F8FAFC]/80"
          }`}
          style={{
            width: `${previewWidthPx}px`,
            height: `${previewHeightPx}px`,
            borderRadius: "10px",
          }}
        >
          <span className="pointer-events-none absolute -left-[2px] -top-[2px] h-5 w-5 rounded-tl-[10px] border-l-[3px] border-t-[3px] border-[#E2C275]" />
          <span className="pointer-events-none absolute -right-[2px] -top-[2px] h-5 w-5 rounded-tr-[10px] border-r-[3px] border-t-[3px] border-[#E2C275]" />
          <span className="pointer-events-none absolute -bottom-[2px] -left-[2px] h-5 w-5 rounded-bl-[10px] border-b-[3px] border-l-[3px] border-[#E2C275]" />
          <span className="pointer-events-none absolute -bottom-[2px] -right-[2px] h-5 w-5 rounded-br-[10px] border-b-[3px] border-r-[3px] border-[#E2C275]" />

          <div className="flex w-full items-center justify-between px-3 text-[11px] font-medium text-[#E2C275]">
            <span>◀</span>
            <span className="mx-2 h-px flex-1 bg-[#E2C275]/35" />
            <div className="flex flex-col items-center px-2 text-center">
              <span className="rounded-md border border-[#E2C275]/40 bg-[#E2C275]/12 px-2.5 py-0.5 text-xs font-semibold text-[#F8FAFC]">
                {method === "card" ? "Hold card flush here" : `${diagonalInches}" Scaled Preview`}
              </span>
              <span className="mt-1 font-mono text-[11px] font-semibold text-[#CBD5E1]">
                {Math.round(activeBoxWidthPx)} px × {Math.round(activeBoxHeightPx)} px
              </span>
            </div>
            <span className="mx-2 h-px flex-1 bg-[#E2C275]/35" />
            <span>▶</span>
          </div>
        </div>

        {/* Exact Pixel Callout */}
        <p className="mt-4 text-center font-mono text-xs font-semibold text-[#E2E8F0]">
          {method === "screen-diagonal" && diagMetrics ? (
            <>
              On your {diagonalInches}&quot; display ({screenDims.w}×{screenDims.h} CSS), a
              standard ID card is exactly{" "}
              <span className="text-[#E2C275]">
                {Math.round(diagMetrics.equivalentCardWidthPx)} px ×{" "}
                {Math.round(diagMetrics.equivalentCardHeightPx)} px
              </span>{" "}
              ({diagMetrics.pixelsPerMm.toFixed(2)} px/mm)
            </>
          ) : (
            <>
              Card Box:{" "}
              <span className="text-[#E2C275]">
                {Math.round(activeBoxWidthPx)} px × {Math.round(activeBoxHeightPx)} px
              </span>{" "}
              · {metrics.pixelsPerMm.toFixed(2)} px/mm
            </>
          )}
        </p>

        {/* Card Mode Slider + Direct Pixel Input */}
        {method === "card" && (
          <div className="mt-5 w-full max-w-md space-y-3">
            <input
              type="range"
              min={MIN_BOX_WIDTH_PX}
              max={MAX_BOX_WIDTH_PX}
              step={1}
              value={clampedCardWidth}
              onChange={(e) => setWidth(Number(e.target.value))}
              aria-label="Adjust box width to match your card"
              className="cal-slider w-full"
            />

            <div className="flex flex-wrap items-center justify-center gap-2">
              {[-5, -1, 1, 5].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => setWidth(clampedCardWidth + delta)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-900 active:scale-95"
                >
                  {delta > 0 ? `+${delta}` : delta} px
                </button>
              ))}
              <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-500">
                <span>W:</span>
                <input
                  type="number"
                  min={MIN_BOX_WIDTH_PX}
                  max={MAX_BOX_WIDTH_PX}
                  step={1}
                  value={Math.round(clampedCardWidth)}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  aria-label="Exact card width in pixels"
                  className="w-14 font-mono text-xs font-semibold text-slate-900 focus:outline-none"
                />
                <span>px</span>
              </label>
              <button
                type="button"
                onClick={() => setWidth(DEFAULT_BOX_WIDTH_PX)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Expandable Display Technical Details */}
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
              <DetailTile
                label="Method"
                value={method === "screen-diagonal" ? `${diagonalInches}" diagonal` : "ID-1 Card"}
              />
              <DetailTile label="CSS Density" value={`${metrics.pixelsPerMm.toFixed(3)} px/mm`} />
              <DetailTile label="Physical Density" value={`${metrics.physicalPixelsPerMm.toFixed(2)} px/mm`} />
              <DetailTile label="Est. Display PPI" value={`${Math.round(metrics.ppi)} ppi`} />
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

      {/* Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          {t.calibration.back}
        </button>

        <button
          type="button"
          disabled={method === "screen-diagonal" && !validDiagonal}
          onClick={handleConfirm}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-45"
        >
          <span>
            {method === "screen-diagonal"
              ? `${t.calibration.confirmScreenPrefix} ${diagonalInches}" ${t.calibration.confirmScreenSuffix}`
              : t.calibration.matchesCardNext}
          </span>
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
