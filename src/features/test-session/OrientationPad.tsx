"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, EyeOff } from "lucide-react";
import type { Orientation } from "@/lib/psychophysics/quest";

interface OrientationPadProps {
  disabled: boolean;
  onRespond: (orientation: Orientation) => void;
  onSkip: () => void;
}

export function OrientationPad({
  disabled,
  onRespond,
  onSkip,
}: OrientationPadProps) {
  const buttonBase =
    "flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-xs transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-900 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:h-14 sm:w-14";

  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-xs font-medium text-slate-500">
        Point to the open side of the <strong className="font-semibold text-slate-700">E</strong>{" "}
        (Arrow Keys or Buttons)
      </p>

      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onRespond("up")}
          aria-label="Open side facing Up"
          className={buttonBase}
        >
          <ArrowUp className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRespond("left")}
            aria-label="Open side facing Left"
            className={buttonBase}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onRespond("down")}
            aria-label="Open side facing Down"
            className={buttonBase}
          >
            <ArrowDown className="h-5 w-5" />
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onRespond("right")}
            aria-label="Open side facing Right"
            className={buttonBase}
          >
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={onSkip}
        className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <EyeOff className="h-3.5 w-3.5" />
        <span>Can&apos;t See / Skip (Space)</span>
      </button>
    </div>
  );
}
