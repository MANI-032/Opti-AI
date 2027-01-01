"use client";

import { useEffect, useRef, useState } from "react";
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
  Sparkles,
  Stethoscope,
  TrendingDown,
  Users,
  Zap,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { useSpatialMode } from "@/lib/three/SpatialProvider";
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
      { href: "/coach", label: "Eye Coach", desc: "20-20-20 & blink rate", icon: HeartPulse },
      { href: "/lens-lab", label: "Lens & Rx Decoder", desc: "3D sagitta thickness lab", icon: Layers },
      { href: "/myopia-risk", label: "Myopia Forecaster", desc: "5-yr habit risk model", icon: TrendingDown },
    ],
  },
  {
    heading: "3D & Interactive",
    items: [
      { href: "/tryon", label: "3D AR Try-On", desc: "6 procedural frames", icon: Glasses },
      { href: "/games", label: "Vision Focus Gym", desc: "Gabor, saccadic & reflex", icon: Gamepad2 },
      { href: "/calibration", label: "AI Calibration", desc: "Bland-Altman & flywheel", icon: Sparkles },
    ],
  },
  {
    heading: "Clinics & Partners",
    items: [
      { href: "/clinic", label: "Clinic Kiosk", desc: "Walk-in triage queue", icon: Building2 },
      { href: "/campaigns", label: "Vision Campaigns", desc: "School & corp cohorts", icon: Users },
      { href: "/doctor", label: "Doctor Portal", desc: "Tele-optometry co-sign", icon: Stethoscope },
      { href: "/about", label: "Science & Partners", desc: "Physics, privacy & B2B", icon: Info },
    ],
  },
] as const;

export function AppHeader({
  historyCount,
  userEmail = null,
  variant = "light",
  onGoHome,
  onOpenHistory,
  onOpenAuth,
}: AppHeaderProps) {
  const { t } = useLanguage();
  const { is3DEnabled, ecoMode, toggleEcoMode } = useSpatialMode();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isDark = variant === "dark";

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

  return (
    <header className="no-print sticky top-0 z-40 px-2 pt-2 sm:px-6 sm:pt-3">
      <div
        className={`mx-auto flex max-w-6xl items-center justify-between gap-1.5 rounded-2xl border px-2.5 py-2 backdrop-blur-xl transition-colors sm:gap-2 sm:px-4 sm:py-2.5 ${
          isDark
            ? "border-white/15 bg-[#060b1e]/80 text-white shadow-[0_14px_40px_-16px_rgba(6,182,212,0.35)]"
            : "border-slate-200/85 bg-white/88 text-slate-900 shadow-[0_10px_30px_-16px_rgba(15,23,42,0.16)]"
        }`}
      >
        <button
          type="button"
          onClick={onGoHome}
          className="group flex shrink-0 items-center gap-1.5 rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 sm:gap-2.5"
        >
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm transition sm:h-9 sm:w-9 ${
              isDark
                ? "bg-gradient-to-br from-cyan-500 to-indigo-600 shadow-cyan-500/30 group-hover:brightness-110"
                : "bg-gradient-to-br from-teal-600 to-teal-800 group-hover:brightness-110"
            }`}
          >
            <Eye className="h-4 w-4 sm:h-5 sm:w-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`text-sm font-semibold tracking-tight sm:text-base ${
                  isDark ? "text-white" : "text-slate-900"
                }`}
              >
                OptiAI
              </span>
              <span
                className={`hidden rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider sm:inline-flex ${
                  isDark
                    ? "border border-cyan-400/30 bg-cyan-500/15 text-cyan-200"
                    : "bg-teal-50 text-teal-800"
                }`}
              >
                {t.header.liveBadge}
              </span>
            </div>
            <p
              className={`hidden text-[11px] sm:block ${
                isDark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              {t.header.brandSubtitle}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Desktop Glassmorphic "Studios ▾" Mega-Menu */}
          <div ref={menuRef} className="relative hidden md:block">
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                isDark
                  ? menuOpen
                    ? "border-cyan-400/50 bg-cyan-500/20 text-white"
                    : "border-white/15 bg-white/8 text-slate-100 hover:border-cyan-300/40 hover:bg-white/14"
                  : menuOpen
                    ? "border-teal-500 bg-teal-50 text-teal-950"
                    : "border-slate-200 bg-white text-slate-800 hover:border-teal-300 hover:bg-teal-50/50"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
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
                className={`absolute right-0 top-[calc(100%+10px)] z-50 grid w-[620px] grid-cols-3 gap-4 rounded-2xl border p-5 shadow-2xl backdrop-blur-2xl ${
                  isDark
                    ? "border-cyan-400/25 bg-[#060d24]/95 text-white shadow-cyan-950/60"
                    : "border-slate-200 bg-white/96 text-slate-900 shadow-slate-900/15"
                }`}
              >
                {STUDIO_GROUPS.map((group) => (
                  <div key={group.heading} className="space-y-1.5">
                    <div
                      className={`px-2 text-[10px] font-bold uppercase tracking-widest ${
                        isDark ? "text-cyan-300/80" : "text-teal-700"
                      }`}
                    >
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
                          className={`flex items-start gap-2.5 rounded-xl px-2 py-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                            isDark
                              ? "hover:bg-white/10"
                              : "hover:bg-teal-50/70"
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                              isDark
                                ? "bg-cyan-500/15 text-cyan-300"
                                : "bg-teal-50 text-teal-700"
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <div>
                            <div className="text-xs font-semibold">{item.label}</div>
                            <div
                              className={`text-[10px] leading-tight ${
                                isDark ? "text-slate-400" : "text-slate-500"
                              }`}
                            >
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
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 sm:px-2 ${
              isDark
                ? !ecoMode && is3DEnabled
                  ? "border-cyan-400/45 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30"
                  : "border-white/15 bg-white/5 text-slate-300 hover:bg-white/10"
                : !ecoMode && is3DEnabled
                  ? "border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {!ecoMode && is3DEnabled ? (
              <Box className="h-3.5 w-3.5" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{ecoMode ? "Eco" : "3D"}</span>
          </button>

          <LanguageToggle variant={isDark ? "dark" : "light"} />

          <InstallPwaButton />

          <button
            type="button"
            onClick={onOpenHistory}
            aria-label={t.header.history}
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 sm:gap-1.5 sm:px-3 ${
              isDark
                ? "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
                : "border-slate-200 bg-white text-slate-700 shadow-xs hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <History
              className={`h-3.5 w-3.5 ${isDark ? "text-slate-300" : "text-slate-500"}`}
            />
            <span className="hidden sm:inline">{t.header.history}</span>
            {historyCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                  isDark
                    ? "bg-cyan-500/25 text-cyan-100"
                    : "bg-teal-50 text-teal-800"
                }`}
              >
                {historyCount}
              </span>
            )}
          </button>

          {onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              aria-label={userEmail ? t.header.synced : t.header.signIn}
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold shadow-xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 sm:gap-1.5 sm:px-3 ${
                userEmail
                  ? isDark
                    ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25"
                    : "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                  : isDark
                    ? "border-cyan-400/40 bg-gradient-to-r from-cyan-500 to-indigo-500 text-white hover:brightness-110"
                    : "border-teal-700 bg-teal-700 text-white hover:bg-teal-800"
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
