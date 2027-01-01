"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Box,
  Building2,
  ChevronDown,
  Cloud,
  Eye,
  Gamepad2,
  Glasses,
  HeartPulse,
  History,
  Info,
  Layers,
  LayoutGrid,
  Search,
  Sparkles,
  Stethoscope,
  Target,
  TrendingDown,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import {
  SPATIAL_SFX_EVENT,
  loadSpatialSfxEnabled,
  playUiTick,
  saveSpatialSfxEnabled,
} from "@/lib/audio/spatialAudio";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { useSpatialMode } from "@/lib/three/SpatialProvider";
import { openCommandPalette } from "./CommandPalette";
import { InstallPwaButton } from "./InstallPwaButton";
import { LanguageToggle } from "./LanguageToggle";

interface AppHeaderProps {
  historyCount: number;
  userEmail?: string | null;
  variant?: "light" | "dark";
  onGoHome: () => void;
  onOpenHistory: () => void;
  onOpenAuth?: () => void;
}

const STUDIO_GROUPS = [
  {
    heading: "Clinical Screening",
    items: [
      { href: "/", label: "Vision Test", desc: "Calibrated acuity & power", icon: Eye },
      { href: "/coach", label: "Eye Coach", desc: "20-20-20, blink & glare", icon: HeartPulse },
      { href: "/lens-lab", label: "Lens & Rx Decoder", desc: "3D sagitta thickness lab", icon: Layers },
      { href: "/myopia-risk", label: "Myopia Forecaster", desc: "5-yr habit risk model", icon: TrendingDown },
    ],
  },
  {
    heading: "3D & Interactive",
    items: [
      { href: "/atlas", label: "3D Eye Atlas", desc: "7-layer anatomy & pathology", icon: Layers },
      { href: "/eyetrack", label: "Gaze & Pursuit Lab", desc: "5-pt iris tracking & heatmap", icon: Target },
      { href: "/tryon", label: "3D AR Try-On", desc: "6 procedural frames", icon: Glasses },
      { href: "/games", label: "Vision Focus Gym", desc: "Gabor, saccadic & reflex", icon: Gamepad2 },
    ],
  },
  {
    heading: "Clinics & Partners",
    items: [
      { href: "/clinic", label: "Clinic Kiosk", desc: "Walk-in triage queue", icon: Building2 },
      { href: "/campaigns", label: "Vision Campaigns", desc: "School & corp cohorts", icon: Users },
      { href: "/doctor", label: "Doctor Portal", desc: "Tele-optometry co-sign", icon: Stethoscope },
      { href: "/calibration", label: "AI Calibration", desc: "Bland-Altman & flywheel", icon: Sparkles },
      { href: "/about", label: "Science & Partners", desc: "Physics, privacy & B2B", icon: Info },
    ],
  },
] as const;

function subscribeSfx(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(SPATIAL_SFX_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(SPATIAL_SFX_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function AppHeader({
  historyCount,
  userEmail = null,
  onGoHome,
  onOpenHistory,
  onOpenAuth,
}: AppHeaderProps) {
  const { t } = useLanguage();
  const { is3DEnabled, ecoMode, toggleEcoMode } = useSpatialMode();
  const sfxEnabled = useSyncExternalStore(
    subscribeSfx,
    () => loadSpatialSfxEnabled(),
    () => false
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [menuOpen]);

  const toggleSfx = () => {
    const next = !sfxEnabled;
    saveSpatialSfxEnabled(next);
    if (next) playUiTick(true);
  };

  return (
    <header className="no-print sticky top-0 z-40 px-2 pt-2 sm:px-6 sm:pt-3">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-1.5 rounded-2xl border border-white/[0.11] bg-[#070C1B]/78 px-2.5 py-2 text-[#F8FAFC] shadow-[0_20px_50px_-24px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl sm:gap-2 sm:px-4 sm:py-2.5">
        <button
          type="button"
          onClick={onGoHome}
          className="group flex shrink-0 items-center gap-1.5 rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E2C275] sm:gap-2.5"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E2C275]/45 bg-gradient-to-br from-[#0F172A] via-[#172554] to-[#0B1124] text-[#E2C275] shadow-[0_0_20px_-6px_rgba(226,194,117,0.5)] transition group-hover:border-[#E2C275]/80 sm:h-9 sm:w-9">
            <Eye className="h-4 w-4 sm:h-5 sm:w-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-semibold tracking-tight text-[#F8FAFC] sm:text-base">
                OptiAI
              </span>
              <span className="hidden rounded-full border border-[#E2C275]/35 bg-[#E2C275]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#F3D796] sm:inline-flex">
                {t.header.liveBadge}
              </span>
            </div>
            <p className="hidden text-[11px] text-[#94A3B8] sm:block">
              {t.header.brandSubtitle}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {/* Desktop ⌘K Command Palette Trigger */}
          <button
            type="button"
            onClick={() => openCommandPalette()}
            aria-label="Open command palette (Ctrl+K)"
            className="hidden items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-[#CBD5E1] transition hover:border-[#E2C275]/40 hover:text-[#F8FAFC] lg:inline-flex"
          >
            <Search className="h-3.5 w-3.5 text-[#E2C275]" />
            <kbd className="font-mono text-[10px] text-[#94A3B8]">⌘K</kbd>
          </button>

          {/* Desktop Smoked-Obsidian "Studios ▾" Mega-Menu */}
          <div ref={menuRef} className="relative hidden md:block">
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E2C275] ${
                menuOpen
                  ? "border-[#E2C275]/55 bg-[#E2C275]/14 text-[#F8FAFC]"
                  : "border-white/[0.12] bg-white/[0.04] text-[#E2E8F0] hover:border-[#E2C275]/40 hover:bg-white/[0.08]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 text-[#E2C275]" />
              <span>Studios</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  menuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-[calc(100%+10px)] z-50 grid w-[640px] grid-cols-3 gap-4 rounded-2xl border border-white/[0.14] bg-[#060A18]/[0.985] p-5 text-[#F8FAFC] shadow-[0_28px_70px_-18px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl"
              >
                {STUDIO_GROUPS.map((group) => (
                  <div key={group.heading} className="space-y-1.5">
                    <div className="px-2 text-[10px] font-bold uppercase tracking-widest text-[#E2C275]/90">
                      {group.heading}
                    </div>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          prefetch={false}
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-start gap-2.5 rounded-xl px-2 py-2 transition hover:bg-white/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E2C275]"
                        >
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-[#38BDF8]/10 text-[#38BDF8]">
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <div>
                            <div className="text-xs font-semibold text-[#F8FAFC]">
                              {item.label}
                            </div>
                            <div className="text-[10px] leading-tight text-[#94A3B8]">
                              {item.desc}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Desktop Sound FX Toggle */}
          <button
            type="button"
            onClick={toggleSfx}
            aria-label={sfxEnabled ? "Mute spatial sound effects" : "Enable spatial sound effects"}
            aria-pressed={sfxEnabled}
            title={sfxEnabled ? "Spatial SFX On" : "Spatial SFX Off"}
            className={`hidden h-8 w-8 items-center justify-center rounded-lg border transition lg:inline-flex ${
              sfxEnabled
                ? "border-[#E2C275]/45 bg-[#E2C275]/14 text-[#E2C275]"
                : "border-white/[0.12] bg-white/[0.04] text-[#94A3B8] hover:text-[#F8FAFC]"
            }`}
          >
            {sfxEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          {/* 3D / Eco spatial toggle */}
          <button
            type="button"
            onClick={toggleEcoMode}
            title={
              ecoMode
                ? "Eco mode active — click to enable 3D spatial optics"
                : "3D spatial mode active — click for Eco flat mode"
            }
            aria-label={ecoMode ? "Switch to 3D mode" : "Switch to Eco mode"}
            aria-pressed={is3DEnabled}
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E2C275] sm:px-2 ${
              !ecoMode && is3DEnabled
                ? "border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#7DD3FC] hover:bg-[#38BDF8]/20"
                : "border-white/[0.12] bg-white/[0.04] text-[#94A3B8] hover:bg-white/[0.08]"
            }`}
          >
            {!ecoMode && is3DEnabled ? (
              <Box className="h-3.5 w-3.5" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{ecoMode ? "Eco" : "3D"}</span>
          </button>

          <LanguageToggle variant="dark" />

          <InstallPwaButton />

          <button
            type="button"
            onClick={onOpenHistory}
            aria-label={t.header.history}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.04] px-2 py-1.5 text-xs font-medium text-[#E2E8F0] transition hover:border-white/25 hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E2C275] sm:gap-1.5 sm:px-3"
          >
            <History className="h-3.5 w-3.5 text-[#94A3B8]" />
            <span className="hidden sm:inline">{t.header.history}</span>
            {historyCount > 0 && (
              <span className="rounded-full bg-[#38BDF8]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#7DD3FC]">
                {historyCount}
              </span>
            )}
          </button>

          {onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              aria-label={userEmail ? t.header.synced : t.header.signIn}
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold shadow-xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E2C275] sm:gap-1.5 sm:px-3 ${
                userEmail
                  ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25"
                  : "border-[#E2C275]/50 bg-gradient-to-r from-[#F8FAFC] via-[#F1E8D0] to-[#E2C275] text-[#050814] hover:brightness-105"
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {userEmail ? t.header.synced : t.header.signIn}
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
