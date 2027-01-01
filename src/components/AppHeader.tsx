"use client";

import Link from "next/link";
import { Building2, Cloud, Eye, History, Lock, Sparkles } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { InstallPwaButton } from "./InstallPwaButton";
import { LanguageToggle } from "./LanguageToggle";

interface AppHeaderProps {
  historyCount: number;
  userEmail?: string | null;
  onGoHome: () => void;
  onOpenHistory: () => void;
  onOpenAuth?: () => void;
}

export function AppHeader({
  historyCount,
  userEmail = null,
  onGoHome,
  onOpenHistory,
  onOpenAuth,
}: AppHeaderProps) {
  const { t } = useLanguage();

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={onGoHome}
          className="group flex items-center gap-2.5 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm transition group-hover:bg-teal-800">
            <Eye className="h-5 w-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-slate-900">
                OptiAI
              </span>
              <span className="hidden rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-teal-800 sm:inline-flex">
                {t.header.liveBadge}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              {t.header.brandSubtitle}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 xl:inline-flex">
            <Lock className="h-3 w-3" />
            <span>{t.header.onDeviceVideo}</span>
          </div>

          <LanguageToggle variant="light" />

          <Link
            href="/calibration"
            prefetch={false}
            className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:border-teal-300 hover:bg-teal-50/50 hover:text-teal-900 md:inline-flex"
          >
            <Sparkles className="h-3.5 w-3.5 text-teal-700" />
            <span>{t.header.aiCalibration}</span>
          </Link>

          <Link
            href="/clinic"
            prefetch={false}
            className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:border-teal-300 hover:bg-teal-50/50 hover:text-teal-900 lg:inline-flex"
          >
            <Building2 className="h-3.5 w-3.5 text-teal-700" />
            <span>Clinic Kiosk</span>
          </Link>

          <InstallPwaButton />

          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:px-3"
          >
            <History className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden sm:inline">{t.header.history}</span>
            {historyCount > 0 && (
              <span className="rounded-full bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                {historyCount}
              </span>
            )}
          </button>

          {onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold shadow-xs transition sm:px-3 ${
                userEmail
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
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
