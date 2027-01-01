"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Layers, Sparkles } from "lucide-react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import {
  LENS_MATERIALS,
  computeLensThickness,
  decodePrescriptionPlainLanguage,
  getLensIndexRecommendation,
  type RefractiveIndexValue,
} from "@/lib/optics/lensThickness";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { loadSessions } from "@/lib/storage/history";

const LensThickness3D = dynamic(
  () => import("@/features/lens-lab/LensThickness3D").then((m) => m.LensThickness3D),
  { ssr: false }
);

const emptySubscribe = () => () => {};

export default function LensLabPage() {
  const { lang } = useLanguage();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [sph, setSph] = useState(-3.5);
  const [cyl, setCyl] = useState(-0.75);
  const [axis, setAxis] = useState(90);
  const [add, setAdd] = useState(0);
  const [frameWidthMm, setFrameWidthMm] = useState(52);
  const [compareIndex, setCompareIndex] = useState<RefractiveIndexValue>(1.67);
  const [loadedNote, setLoadedNote] = useState<string | null>(null);

  const allResults = useMemo(
    () =>
      LENS_MATERIALS.map((mat) => ({
        mat,
        res: computeLensThickness({
          sphDiopter: sph,
          cylDiopter: cyl,
          frameWidthMm,
          refractiveIndex: mat.index,
        }),
      })),
    [sph, cyl, frameWidthMm]
  );

  const standard = allResults[0]!.res;
  const compareItem =
    allResults.find((x) => x.mat.index === compareIndex) ?? allResults[2]!;
  const recommendation = useMemo(
    () => getLensIndexRecommendation(sph, cyl),
    [sph, cyl]
  );
  const decoded = useMemo(
    () => decodePrescriptionPlainLanguage({ sph, cyl, axis, add, lang }),
    [sph, cyl, axis, add, lang]
  );

  const handleLoadLatest = () => {
    if (!isClient) return;
    const latest = loadSessions()[0];
    if (!latest) {
      setLoadedNote("No local OptiAI screening found yet — try dragging the sliders!");
      return;
    }
    const od = latest.diopterRight?.sphDiopter ?? 0;
    const os = latest.diopterLeft?.sphDiopter ?? 0;
    const strongest = Math.abs(od) >= Math.abs(os) ? od : os;
    setSph(strongest);
    setCyl(latest.astigmatismResult?.hasFlag ? -0.75 : 0);
    setAxis(latest.astigmatismResult?.estimatedAxisDeg ?? 90);
    setAdd(latest.diopterRight?.nearAddDiopter ?? latest.diopterLeft?.nearAddDiopter ?? 0);
    setLoadedNote(`Loaded your latest OptiAI power (${strongest.toFixed(2)} D)!`);
    window.setTimeout(() => setLoadedNote(null), 2800);
  };

  return (
    <SpatialBackdrop variant="clinical" className="px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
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
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-600 to-indigo-600 text-white shadow-sm">
                <Layers className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  3D Lens Thickness &amp; Rx Decoder
                </h1>
                <p className="text-xs text-slate-600">
                  Sagitta optical physics comparing 1.50 vs. 1.59 / 1.67 / 1.74 — zero upsell bias.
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
              Load My Latest OptiAI Result
            </button>
            <LanguageToggle variant="light" />
          </div>
        </div>

        {loadedNote && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{loadedNote}</span>
          </div>
        )}

        {/* Main Split */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <LensThickness3D
              standard={standard}
              compare={compareItem.res}
              compareLabel={compareItem.mat.shortLabel}
            />

            {/* Index Selector Pills */}
            <div className="grid grid-cols-3 gap-2">
              {LENS_MATERIALS.slice(1).map((m) => {
                const active = compareIndex === m.index;
                return (
                  <button
                    key={m.index}
                    type="button"
                    onClick={() => setCompareIndex(m.index)}
                    className={`rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-teal-600 bg-teal-50 text-teal-950 ring-1 ring-teal-500/40"
                        : "border-slate-200 bg-white text-slate-700 hover:border-teal-300"
                    }`}
                  >
                    <div className="text-xs font-bold">{m.shortLabel}</div>
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      Abbe {m.abbeNumber} · {m.densityGPerCm3} g/cm³
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 4-Material Matrix Table */}
            <SpatialCard className="overflow-x-auto p-4" disableTilt>
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2 pr-3">Material</th>
                    <th className="py-2 pr-3">Center</th>
                    <th className="py-2 pr-3">Edge</th>
                    <th className="py-2 pr-3">Thickness Saved</th>
                    <th className="py-2 text-right">Est. Weight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {allResults.map(({ mat, res }) => (
                    <tr
                      key={mat.index}
                      className={
                        recommendation.recommended.includes(mat.index)
                          ? "bg-emerald-500/[0.11]"
                          : ""
                      }
                    >
                      <td className="py-2.5 pr-3 font-sans font-semibold text-slate-900">
                        {mat.label}{" "}
                        {recommendation.recommended.includes(mat.index) && (
                          <span className="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            BEST
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">{res.centerThicknessMm.toFixed(2)} mm</td>
                      <td className="py-2.5 pr-3">{res.edgeThicknessMm.toFixed(2)} mm</td>
                      <td className="py-2.5 pr-3 text-teal-800">
                        {res.thicknessReductionPct > 0 ? `−${res.thicknessReductionPct}%` : "Baseline"}
                      </td>
                      <td className="py-2.5 text-right">
                        {res.weightReductionPct > 0
                          ? `−${res.weightReductionPct}% lighter`
                          : res.weightReductionPct < 0
                            ? `+${Math.abs(res.weightReductionPct)}% denser`
                            : "Baseline"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </SpatialCard>
          </div>

          {/* Right Sliders + Honest Advice + Trilingual Decoder */}
          <div className="space-y-4 lg:col-span-4">
            <SpatialCard className="space-y-4 p-5" disableTilt>
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-800">
                  <span>Sphere (SPH)</span>
                  <span className="font-mono text-teal-800">
                    {sph > 0 ? "+" : ""}{sph.toFixed(2)} D
                  </span>
                </div>
                <input
                  type="range"
                  min={-10}
                  max={6}
                  step={0.25}
                  value={sph}
                  onChange={(e) => setSph(Number(e.target.value))}
                  aria-label="Sphere power in diopters"
                  className="cal-slider mt-2 w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-800">
                  <span>Cylinder (CYL)</span>
                  <span className="font-mono text-teal-800">
                    {cyl > 0 ? "+" : ""}{cyl.toFixed(2)} D
                  </span>
                </div>
                <input
                  type="range"
                  min={-4}
                  max={0}
                  step={0.25}
                  value={cyl}
                  onChange={(e) => setCyl(Number(e.target.value))}
                  aria-label="Cylinder power in diopters"
                  className="cal-slider mt-2 w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-700">
                    <span>Axis</span>
                    <span className="font-mono">{axis}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={180}
                    step={5}
                    value={axis}
                    onChange={(e) => setAxis(Number(e.target.value))}
                    aria-label="Cylinder axis in degrees"
                    className="cal-slider mt-1.5 w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-700">
                    <span>Near ADD</span>
                    <span className="font-mono">+{add.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    step={0.25}
                    value={add}
                    onChange={(e) => setAdd(Number(e.target.value))}
                    aria-label="Near addition power in diopters"
                    className="cal-slider mt-1.5 w-full"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-800">
                  <span>Frame Lens Width</span>
                  <span className="font-mono text-teal-800">{frameWidthMm} mm</span>
                </div>
                <input
                  type="range"
                  min={44}
                  max={60}
                  step={1}
                  value={frameWidthMm}
                  onChange={(e) => setFrameWidthMm(Number(e.target.value))}
                  aria-label="Optical frame lens width in millimeters"
                  className="cal-slider mt-2 w-full"
                />
              </div>
            </SpatialCard>

            <SpatialCard
              className={`p-4 ${
                recommendation.tier === "standard"
                  ? "border-emerald-400/35 bg-emerald-500/[0.10]"
                  : recommendation.tier === "mid-high"
                    ? "border-[#38BDF8]/35 bg-[#38BDF8]/[0.10]"
                    : "border-[#818CF8]/35 bg-[#818CF8]/[0.10]"
              }`}
              disableTilt
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#7DD3FC]">
                Smart Anti-Upsell Verdict
              </div>
              <div className="mt-1 text-sm font-bold text-[#F8FAFC]">
                {recommendation.headline}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                {recommendation.detail}
              </p>
            </SpatialCard>

            <SpatialCard className="space-y-2 p-4" disableTilt>
              <h2 className="text-xs font-bold text-slate-900">{decoded.headline}</h2>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700">
                {decoded.bullets.map((b, i) => (
                  <li key={i}>• {b}</li>
                ))}
              </ul>
            </SpatialCard>
          </div>
        </div>
      </div>
    </SpatialBackdrop>
  );
}
