"use client";

import Link from "next/link";
import {
  Box,
  Building2,
  Cloud,
  Eye,
  Gamepad2,
  Glasses,
  HeartPulse,
  History,
  Lock,
  Sparkles,
  Zap,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { useSpatialMode } from "@/lib/three/SpatialProvider";
import { InstallPwaButton } from "./InstallPwaButton";
import { LanguageToggle } from "./LanguageToggle";

interface AppHeaderProps {
  historyCount: number;
  userEmail?: string | null;
  /** "dark" renders a cosmic obsidian glass floating pill over the 3D hero. */
  variant?: "light" | "dark";
  onGoHome: () => void;
  onOpenHistory: () => void;
  onOpenAuth?: () => void;
}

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
  const isDark = variant === "dark";

  return (
    <header
      className={`no-print sticky top-0 z-30 px-2 pt-2 sm:px-6 sm:pt-3 ${
        isDark ? "bg-transparent" : "bg-transparent"
      }`}
    >
      <div
        className={`mx-auto flex max-w-6xl items-center justify-between gap-1.5 rounded-2xl border px-2.5 py-2 backdrop-blur-xl transition-colors sm:gap-2 sm:px-4 sm:py-2.5 ${
          isDark
            ? "border-white/15 bg-[#060b1e]/75 text-white shadow-[0_14px_40px_-16px_rgba(6,182,212,0.35)]"
            : "border-slate-200/85 bg-white/85 text-slate-900 shadow-[0_10px_30px_-16px_rgba(15,23,42,0.16)]"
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
          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium 2xl:inline-flex ${
              isDark
                ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <Lock className="h-3 w-3" />
            <span>{t.header.onDeviceVideo}</span>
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
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold transition sm:px-2 ${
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

          <Link
            href="/tryon"
            prefetch={false}
            className={`hidden items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition xl:inline-flex ${
              isDark
                ? "border-white/15 bg-white/5 text-slate-200 hover:border-cyan-300/40 hover:bg-white/10"
                : "border-slate-200 bg-white text-slate-700 shadow-xs hover:border-teal-300 hover:bg-teal-50/50 hover:text-teal-900"
            }`}
          >
            <Glasses
              className={`h-3.5 w-3.5 ${isDark ? "text-cyan-300" : "text-teal-700"}`}
            />
            <span>AR Try-On</span>
          </Link>

          <Link
            href="/games"
            prefetch={false}
            className={`hidden items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition xl:inline-flex ${
              isDark
                ? "border-white/15 bg-white/5 text-slate-200 hover:border-cyan-300/40 hover:bg-white/10"
                : "border-slate-200 bg-white text-slate-700 shadow-xs hover:border-teal-300 hover:bg-teal-50/50 hover:text-teal-900"
            }`}
          >
            <Gamepad2
              className={`h-3.5 w-3.5 ${isDark ? "text-cyan-300" : "text-teal-700"}`}
            />
            <span>Gym</span>
          </Link>

          <Link
            href="/coach"
            prefetch={false}
            className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition md:inline-flex ${
              isDark
                ? "border-white/15 bg-white/5 text-slate-200 hover:border-cyan-300/40 hover:bg-white/10"
                : "border-slate-200 bg-white text-slate-700 shadow-xs hover:border-teal-300 hover:bg-teal-50/50 hover:text-teal-900"
            }`}
          >
            <HeartPulse
              className={`h-3.5 w-3.5 ${isDark ? "text-cyan-300" : "text-teal-700"}`}
            />
            <span>Eye Coach</span>
          </Link>

          <Link
            href="/calibration"
            prefetch={false}
            className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition md:inline-flex ${
              isDark
                ? "border-white/15 bg-white/5 text-slate-200 hover:border-cyan-300/40 hover:bg-white/10"
                : "border-slate-200 bg-white text-slate-700 shadow-xs hover:border-teal-300 hover:bg-teal-50/50 hover:text-teal-900"
            }`}
          >
            <Sparkles
              className={`h-3.5 w-3.5 ${isDark ? "text-cyan-300" : "text-teal-700"}`}
            />
            <span>{t.header.aiCalibration}</span>
          </Link>

          <Link
            href="/clinic"
            prefetch={false}
            className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition lg:inline-flex ${
              isDark
                ? "border-white/15 bg-white/5 text-slate-200 hover:border-cyan-300/40 hover:bg-white/10"
                : "border-slate-200 bg-white text-slate-700 shadow-xs hover:border-teal-300 hover:bg-teal-50/50 hover:text-teal-900"
            }`}
          >
            <Building2
              className={`h-3.5 w-3.5 ${isDark ? "text-cyan-300" : "text-teal-700"}`}
            />
            <span>Clinic Kiosk</span>
          </Link>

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
