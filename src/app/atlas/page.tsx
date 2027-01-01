"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Eye, Layers } from "lucide-react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import {
  ATLAS_LAYERS,
  ATLAS_PATHOLOGIES,
  type AtlasLayerId,
  type AtlasPathologyId,
} from "@/features/atlas/atlasData";
import { useLanguage } from "@/lib/i18n/LanguageProvider";

const LivingEyeAtlas3D = dynamic(
  () =>
    import("@/features/atlas/LivingEyeAtlas3D").then((m) => m.LivingEyeAtlas3D),
  { ssr: false }
);

export default function EyeAtlasPage() {
  const { lang } = useLanguage();
  const [explodeFactor, setExplodeFactor] = useState(0.35);
  const [selectedLayer, setSelectedLayer] = useState<AtlasLayerId>("lens");
  const [pathologyId, setPathologyId] = useState<AtlasPathologyId>("healthy");

  const activePathology =
    ATLAS_PATHOLOGIES.find((p) => p.id === pathologyId) ?? ATLAS_PATHOLOGIES[0]!;

  // CSS optical preview filter reflecting patient's lived visual experience
  const previewFilter =
    pathologyId === "myopia"
      ? "blur(2.8px)"
      : pathologyId === "hyperopia"
        ? "blur(1.4px) contrast(0.95)"
        : pathologyId === "astigmatism"
          ? "blur(1.2px) drop-shadow(4px 0 2px rgba(245,158,11,0.45))"
          : pathologyId === "cataract"
            ? "blur(3.2px) sepia(0.38) brightness(0.9) contrast(0.68)"
            : "none";

  return (
    <SpatialBackdrop variant="clinical" className="px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              prefetch={false}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E2C275] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to OptiAI
            </Link>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2C275]/45 bg-[#E2C275]/15 text-[#E2C275]">
                <Layers className="h-5 w-5" />
              </span>
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
                  3D Living Eye Anatomy &amp; Pathology Atlas
                </h1>
                <p className="text-xs text-[#94A3B8]">
                  Interactive 7-layer exploded Three.js model &amp; 7 live optical conditions in EN / తెలుగు / हिंदी.
                </p>
              </div>
            </div>
          </div>
          <LanguageToggle variant="dark" />
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: 3D Living Eye Explorer + Explode Slider + Layer Picker */}
          <div className="space-y-4 lg:col-span-8">
            <LivingEyeAtlas3D
              explodeFactor={explodeFactor}
              selectedLayer={selectedLayer}
              pathology={activePathology}
              lang={lang}
              onSelectLayer={setSelectedLayer}
            />

            <SpatialCard className="p-4 sm:p-5" disableTilt>
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[#F8FAFC]">Explode Anatomical Layers</span>
                <span className="font-mono text-[#E2C275]">
                  {Math.round(explodeFactor * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={explodeFactor}
                onChange={(e) => setExplodeFactor(Number(e.target.value))}
                aria-label="Explode anatomical eye layers"
                className="cal-slider mt-2.5 w-full"
              />

              <div className="mt-4 flex flex-wrap gap-1.5">
                {ATLAS_LAYERS.map((layer) => (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => setSelectedLayer(layer.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                      selectedLayer === layer.id
                        ? "border-[#E2C275]/60 bg-[#E2C275]/16 text-[#F8FAFC]"
                        : "border-white/[0.11] bg-white/[0.04] text-[#94A3B8] hover:text-[#F8FAFC]"
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: layer.colorHex }}
                    />
                    {layer.label[lang]}
                  </button>
                ))}
              </div>
            </SpatialCard>
          </div>

          {/* Right: 7 Pathology Modes + Live "What The Patient Sees" Preview */}
          <div className="space-y-4 lg:col-span-4">
            <SpatialCard className="p-4" disableTilt>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E2C275]">
                7 Interactive Pathology Modes
              </h2>
              <div className="mt-3 grid gap-1.5">
                {ATLAS_PATHOLOGIES.map((p) => {
                  const active = p.id === pathologyId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPathologyId(p.id)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                        active
                          ? "border-[#E2C275]/55 bg-[#E2C275]/14 text-[#F8FAFC]"
                          : "border-white/[0.09] bg-white/[0.03] text-[#CBD5E1] hover:border-white/20 hover:bg-white/[0.06]"
                      }`}
                    >
                      <span>{p.label[lang]}</span>
                      <span
                        className="rounded-full px-2 py-0.5 font-mono text-[9px] font-bold"
                        style={{
                          backgroundColor: `${p.accentHex}22`,
                          color: p.accentHex,
                        }}
                      >
                        {p.shortTag}
                      </span>
                    </button>
                  );
                })}
              </div>
            </SpatialCard>

            {/* Live "What The Patient Sees" Synchronized Preview */}
            <SpatialCard className="p-4" disableTilt>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
                <Eye className="h-4 w-4 text-[#38BDF8]" />
                <span>What The Patient Sees</span>
              </div>

              <div className="relative mt-3 h-36 overflow-hidden rounded-2xl border border-white/[0.12] bg-gradient-to-b from-sky-500/70 via-sky-300/40 to-emerald-800/70">
                <div
                  className="flex h-full flex-col items-center justify-center p-3 text-center transition-all duration-300"
                  style={{ filter: previewFilter }}
                >
                  <div className="rounded-lg border-2 border-white bg-emerald-800 px-4 py-1.5 shadow-lg">
                    <div className="font-mono text-[10px] font-bold text-white/80">
                      HYDERABAD · 2 KM
                    </div>
                    <div className="font-display text-sm font-bold tracking-wide text-white">
                      OPTICAL ATLAS
                    </div>
                  </div>
                  <div className="mt-2 h-1 w-28 rounded-full bg-white/75" />
                </div>

                {/* Glaucoma Peripheral Tunnel Overlay */}
                {pathologyId === "glaucoma" && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        "radial-gradient(circle at 50% 50%, transparent 22%, rgba(2,6,23,0.96) 66%)",
                    }}
                  />
                )}

                {/* Macular Central Scotoma Distortion Overlay */}
                {pathologyId === "macular" && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        "radial-gradient(circle at 50% 50%, rgba(15,23,42,0.92) 10%, rgba(15,23,42,0.55) 26%, transparent 45%)",
                    }}
                  />
                )}
              </div>

              <p className="mt-3 text-xs font-medium text-[#F8FAFC]">
                {activePathology.summary[lang]}
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#94A3B8]">
                {activePathology.visionEffect[lang]}
              </p>
            </SpatialCard>
          </div>
        </div>
      </div>
    </SpatialBackdrop>
  );
}
