"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Glasses, Sparkles } from "lucide-react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import {
  FRAME_COLORS,
  LENS_COATINGS,
  type FrameColorId,
  type LensCoatingId,
} from "@/features/tryon/frameModels3d";
import {
  FRAME_STYLE_LABELS,
  classifyFaceShape,
  computeOpticalFrameSize,
  getLensThicknessAdvice,
  type FaceShapeAnalysis,
  type FrameStyleId,
} from "@/lib/tryon/faceFitMath";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { loadSessions } from "@/lib/storage/history";

const ArTryOnStage = dynamic(
  () => import("@/features/tryon/ArTryOnStage").then((m) => m.ArTryOnStage),
  { ssr: false }
);

const FRAME_IDS: readonly FrameStyleId[] = [
  "wayfarer",
  "rimless",
  "round",
  "aviator",
  "cat-eye",
  "cosmic-shield",
];

const emptySubscribe = () => () => {};

export default function TryOnStudioPage() {
  const { lang } = useLanguage();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const latestSession = useMemo(
    () => (isClient ? loadSessions()[0] ?? null : null),
    [isClient]
  );

  const defaultPd = latestSession?.pdResult?.binocularPdMm ?? 63;
  const leftSph = latestSession?.diopterLeft?.sphDiopter ?? 0;
  const rightSph = latestSession?.diopterRight?.sphDiopter ?? 0;

  const [styleId, setStyleId] = useState<FrameStyleId>("wayfarer");
  const [colorId, setColorId] = useState<FrameColorId>("obsidian");
  const [coatingId, setCoatingId] = useState<LensCoatingId>("clear");
  const [pdOverride, setPdOverride] = useState<number | null>(null);
  const [detectedFace, setDetectedFace] = useState<FaceShapeAnalysis | null>(null);

  const pdMm = pdOverride ?? defaultPd;
  const frameSize = computeOpticalFrameSize(pdMm);
  const lensAdvice = getLensThicknessAdvice(leftSph, rightSph);
  const faceInfo =
    detectedFace ??
    classifyFaceShape({
      foreheadWidth: 1,
      cheekboneWidth: 1.04,
      jawlineWidth: 0.84,
      faceHeight: 1.38,
    });

  const heading =
    lang === "hi"
      ? "OptiAI 3D AR चश्मा ट्राई-ऑन स्टूडियो"
      : lang === "te"
        ? "OptiAI 3D AR కళ్ళద్దాల ట్రై-ఆన్ స్టూడియో"
        : "OptiAI 3D AR Eyewear Studio";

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
              {lang === "hi"
                ? "OptiAI पर वापस जाएँ"
                : lang === "te"
                  ? "OptiAI కు తిరిగి వెళ్లండి"
                  : "Back to OptiAI"}
            </Link>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-500 text-white shadow-sm">
                <Glasses className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {heading}
                </h1>
                <p className="text-xs text-slate-600">
                  {lang === "hi"
                    ? "लाइव 3D फ्रेम ट्राई-ऑन, चेहरा-आकार विश्लेषण और PD के आधार पर फ्रेम साइज़"
                    : lang === "te"
                      ? "లైవ్ 3D ఫ్రేమ్ ట్రై-ఆన్, ముఖ ఆకారం విశ్లేషణ మరియు PD ఆధారిత ఫ్రేమ్ సైజ్"
                      : "Procedural 3D luxury frames, AI face-shape match, and PD-calibrated optical sizing."}
                </p>
              </div>
            </div>
          </div>

          <LanguageToggle variant="light" />
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Live AR Stage / 3D Turntable */}
          <div className="lg:col-span-8">
            <ArTryOnStage
              styleId={styleId}
              colorId={colorId}
              coatingId={coatingId}
              frameNotation={frameSize.notation}
              pdMm={pdMm}
              onFaceShapeDetected={setDetectedFace}
            />

            {/* 6 Procedural Frame Selector */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {FRAME_IDS.map((id) => {
                const active = id === styleId;
                const recommended = faceInfo.recommendedFrames.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setStyleId(id)}
                    className={`rounded-2xl border p-3 text-left transition ${
                      active
                        ? "border-[#E2C275]/60 bg-[#E2C275]/14 text-[#F8FAFC] shadow-xs ring-1 ring-[#E2C275]/35"
                        : "border-white/[0.11] bg-white/[0.04] text-[#CBD5E1] hover:border-[#38BDF8]/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold">{FRAME_STYLE_LABELS[id]}</span>
                      {recommended && (
                        <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[9px] font-bold text-indigo-700">
                          FIT
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                      {frameSize.notation}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Swatches, Coatings, PD Fit & Lens Advice */}
          <div className="space-y-4 lg:col-span-4">
            <SpatialCard className="p-4" disableTilt>
              <div className="text-xs font-semibold text-slate-900">
                Frame Material Color
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {FRAME_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    onClick={() => setColorId(c.id)}
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      colorId === c.id
                        ? "border-teal-600 bg-teal-50 text-teal-950"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full ring-1 ring-black/20"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>
                      {c.id === "obsidian"
                        ? "Black"
                        : c.id === "gold"
                          ? "Gold"
                          : c.id === "tortoise"
                            ? "Tortoise"
                            : c.id === "titanium"
                              ? "Silver"
                              : "Indigo"}
                    </span>
                  </button>
                ))}
              </div>

              <div className="mt-4 text-xs font-semibold text-slate-900">
                Lens Coating
              </div>
              <div className="mt-2 grid gap-1.5">
                {LENS_COATINGS.map((coat) => (
                  <button
                    key={coat.id}
                    type="button"
                    onClick={() => setCoatingId(coat.id)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                      coatingId === coat.id
                        ? "border-teal-600 bg-teal-50 text-teal-950"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {coat.label}
                  </button>
                ))}
              </div>
            </SpatialCard>

            <SpatialCard className="space-y-3 p-4" disableTilt>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                <span>PD Frame-Fit Calculator</span>
                <span className="font-mono text-teal-800">{pdMm.toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min={54}
                max={74}
                step={0.5}
                value={pdMm}
                onChange={(e) => setPdOverride(Number(e.target.value))}
                aria-label="Pupillary Distance in millimeters"
                className="cal-slider w-full"
              />
              <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3 text-xs">
                <div className="font-semibold text-teal-950">
                  {frameSize.category} Fit · <span className="font-mono">{frameSize.notation}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-teal-800">
                  Lens {frameSize.lensWidthMm} mm · Bridge {frameSize.bridgeWidthMm} mm · Temple {frameSize.templeLengthMm} mm
                </p>
              </div>
            </SpatialCard>

            <SpatialCard className="space-y-2 p-4" disableTilt>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                Face Shape: <span className="text-indigo-700">{faceInfo.shape}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-600">
                {faceInfo.summary}
              </p>
              <div className="border-t border-slate-100 pt-2">
                <div className="text-[11px] font-semibold text-slate-900">
                  Lens Index Advice: <span className="text-teal-800">{lensAdvice.indexLabel}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600">{lensAdvice.reason}</p>
              </div>
            </SpatialCard>
          </div>
        </div>
      </div>
    </SpatialBackdrop>
  );
}
