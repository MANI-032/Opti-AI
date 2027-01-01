"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, EyeOff, Mic } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import type { Orientation } from "@/lib/psychophysics/quest";
import { ORIENTATION_META } from "./voiceParser";
import type { HeardFeedback } from "./useVoiceControl";

interface OrientationPadProps {
  disabled: boolean;
  onRespond: (orientation: Orientation) => void;
  onSkip: () => void;
  highlightedAction?: Orientation | "skip" | null;
  heardBadge?: HeardFeedback | null;
}

export function OrientationPad({
  disabled,
  onRespond,
  onSkip,
  highlightedAction = null,
  heardBadge = null,
}: OrientationPadProps) {
  const { t } = useLanguage();
  const getDirBtnClass = (dir: Orientation) => {
    const isActive = highlightedAction === dir;
    return [
      "flex h-14 w-16 flex-col items-center justify-center rounded-xl border shadow-xs transition duration-150 sm:h-16 sm:w-20",
      isActive
        ? "scale-95 border-emerald-500 bg-emerald-100 text-emerald-950 ring-4 ring-emerald-400/60"
        : "border-slate-200 bg-white text-slate-800 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-900 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40",
    ].join(" ");
  };

  const renderDirContent = (dir: Orientation) => {
    const meta = ORIENTATION_META[dir];
    const Icon =
      dir === "up"
        ? ArrowUp
        : dir === "down"
          ? ArrowDown
          : dir === "left"
            ? ArrowLeft
            : ArrowRight;

    return (
      <span className="flex items-center gap-1 font-bold tracking-tight">
        <span className="text-base sm:text-lg">{meta.shape}</span>
        <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
      </span>
    );
  };

  const isSkipHighlighted = highlightedAction === "skip";

  return (
    <div className="flex flex-col items-center gap-2.5">
      {heardBadge ? (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900 shadow-2xs"
        >
          <Mic className="h-3.5 w-3.5 text-emerald-600" />
          <span>
            {t.test.heardPrefix} &ldquo;{heardBadge.raw}&rdquo; → {t.test.clickingPrefix}{" "}
            <strong className="font-bold">{heardBadge.targetLabel}</strong>
          </span>
        </div>
      ) : (
        <p className="text-center text-xs font-medium text-slate-500">
          {t.test.padHint}
        </p>
      )}

      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          disabled={disabled && highlightedAction !== "up"}
          onClick={() => onRespond("up")}
          aria-label="W — Open side facing Up"
          className={getDirBtnClass("up")}
        >
          {renderDirContent("up")}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={disabled && highlightedAction !== "left"}
            onClick={() => onRespond("left")}
            aria-label="3 — Open side facing Left"
            className={getDirBtnClass("left")}
          >
            {renderDirContent("left")}
          </button>

          <button
            type="button"
            disabled={disabled && highlightedAction !== "down"}
            onClick={() => onRespond("down")}
            aria-label="M — Open side facing Down"
            className={getDirBtnClass("down")}
          >
            {renderDirContent("down")}
          </button>

          <button
            type="button"
            disabled={disabled && highlightedAction !== "right"}
            onClick={() => onRespond("right")}
            aria-label="E — Open side facing Right"
            className={getDirBtnClass("right")}
          >
            {renderDirContent("right")}
          </button>
        </div>
      </div>

      <button
        type="button"
        disabled={disabled && !isSkipHighlighted}
        onClick={onSkip}
        className={`mt-1 inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-medium transition duration-150 ${
          isSkipHighlighted
            ? "scale-95 border-amber-500 bg-amber-100 text-amber-950 ring-4 ring-amber-400/60"
            : "border-slate-200 bg-slate-50 text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 disabled:cursor-not-allowed disabled:opacity-40"
        }`}
      >
        <EyeOff className="h-3.5 w-3.5" />
        <span>{t.test.skipBtn}</span>
      </button>
    </div>
  );
}
