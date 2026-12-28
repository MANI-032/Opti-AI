"use client";

import { Eye, History, Lock } from "lucide-react";

interface AppHeaderProps {
  historyCount: number;
  onGoHome: () => void;
  onOpenHistory: () => void;
}

export function AppHeader({
  historyCount,
  onGoHome,
  onOpenHistory,
}: AppHeaderProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={onGoHome}
          className="group flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 rounded-lg"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm transition group-hover:bg-teal-800">
            <Eye className="h-5 w-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-slate-900">
                OptiAI
              </span>
              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-teal-800">
                Phase 2.5
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Private AI Vision Screening
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 sm:inline-flex">
            <Lock className="h-3 w-3" />
            <span>100% On-Device · No Video Uploaded</span>
          </div>

          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            <History className="h-3.5 w-3.5 text-slate-500" />
            <span>History</span>
            {historyCount > 0 && (
              <span className="rounded-full bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                {historyCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
