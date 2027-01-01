"use client";

import { Eye, MoveHorizontal, UserX } from "lucide-react";
import type { PauseReason } from "./types";

interface GuardrailOverlayProps {
  reason: PauseReason;
  liveDistanceCm: number | null;
  targetDistanceCm: number;
  minAllowedCm: number;
  maxAllowedCm: number;
  customTitle?: string;
}

export function GuardrailOverlay({
  reason,
  liveDistanceCm,
  targetDistanceCm,
  minAllowedCm,
  maxAllowedCm,
  customTitle,
}: GuardrailOverlayProps) {
  if (!reason) return null;

  const deltaCm =
    liveDistanceCm !== null ? Math.round(targetDistanceCm - liveDistanceCm) : 0;

  let icon = <MoveHorizontal className="h-7 w-7 text-amber-600" />;
  let title = "Trial Paused";
  let instruction = "Restore calibration alignment to resume automatically.";
  let accentClass = "border-amber-200 bg-amber-50/95 text-amber-950";

  if (reason === "too-close") {
    icon = <MoveHorizontal className="h-7 w-7 text-amber-600" />;
    title = customTitle ?? `Step back ${Math.max(1, deltaCm)} cm`;
    instruction = `Live distance is ${liveDistanceCm !== null ? Math.round(liveDistanceCm) : "--"} cm. Stay between ${Math.round(minAllowedCm)}–${Math.round(maxAllowedCm)} cm so optotype angular size stays exact.`;
  } else if (reason === "too-far") {
    icon = <MoveHorizontal className="h-7 w-7 text-amber-600" />;
    title = customTitle ?? `Move closer ${Math.max(1, Math.abs(deltaCm))} cm`;
    instruction = `Live distance is ${liveDistanceCm !== null ? Math.round(liveDistanceCm) : "--"} cm. Stay between ${Math.round(minAllowedCm)}–${Math.round(maxAllowedCm)} cm so optotype angular size stays exact.`;
  } else if (reason === "squinting") {
    icon = <Eye className="h-7 w-7 text-rose-600" />;
    title = "Relax your eyes — avoid squinting";
    instruction =
      "Squinting creates a pinhole effect that artificially sharpens acuity. Open your testing eye naturally to resume automatically.";
    accentClass = "border-rose-200 bg-rose-50/95 text-rose-950";
  } else if (reason === "no-face") {
    icon = <UserX className="h-7 w-7 text-slate-600" />;
    title = "Center your face in the webcam";
    instruction =
      "Live distance tracking lost your face landmarks. Look directly at the optotype in good lighting to resume.";
    accentClass = "border-slate-300 bg-white/95 text-slate-900";
  }

  const gaugePct =
    liveDistanceCm === null
      ? 50
      : Math.max(
          0,
          Math.min(100, ((liveDistanceCm - (targetDistanceCm * 0.6)) / (targetDistanceCm * 0.8)) * 100)
        );

  return (
    <div
      role="alert"
      className="mx-auto flex max-w-md flex-col items-center justify-center text-center"
    >
      <div className={`rounded-2xl border px-8 py-8 shadow-sm ${accentClass}`}>
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white shadow-xs">
          {icon}
        </div>
        <h3 className="mt-4 text-lg font-semibold tracking-tight">{title}</h3>
        <p className="mt-2 text-xs leading-relaxed opacity-85">{instruction}</p>

        {(reason === "too-close" || reason === "too-far") &&
          liveDistanceCm !== null && (
            <div className="mt-5">
              <div className="relative h-2.5 w-full rounded-full bg-amber-200/70">
                {/* Valid ±12% green zone centered at 50% (35%..65%) */}
                <div className="absolute inset-y-0 left-[35%] right-[35%] rounded-full bg-emerald-400/70" />
                <div
                  className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-amber-700 shadow"
                  style={{ left: `${gaugePct}%` }}
                />
              </div>
              <div className="mt-1.5 flex justify-between font-mono text-[10px] opacity-75">
                <span>{Math.round(targetDistanceCm * 0.6)} cm</span>
                <span className="font-semibold text-emerald-800">
                  Target {targetDistanceCm} cm
                </span>
                <span>{Math.round(targetDistanceCm * 1.4)} cm</span>
              </div>
            </div>
          )}

        <p className="mt-5 text-[11px] font-medium uppercase tracking-wider opacity-65">
          Resumes automatically once corrected
        </p>
      </div>
    </div>
  );
}
