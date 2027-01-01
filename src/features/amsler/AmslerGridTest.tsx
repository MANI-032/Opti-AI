"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Grid3x3, RotateCcw, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { useVoiceGuide } from "@/lib/audio/useVoiceGuide";
import type { VisionTelemetryState } from "@/features/calibration/types";
import { GuardrailOverlay } from "@/features/test-session/GuardrailOverlay";
import { useStageGuardrail } from "@/features/test-session/useStageGuardrail";
import { useRemoteController } from "@/features/remote/useRemoteController";
import type { RemoteStageState } from "@/features/remote/types";
import {
  AMSLER_GRID_SIZE,
  analyzeAmslerEye,
  buildAmslerResult,
  type AmslerCell,
  type AmslerEyeResult,
  type AmslerResult,
} from "./amslerTypes";

const AMSLER_TARGET_DISTANCE_CM = 35;
const AMSLER_MIN_ALLOWED_CM = 28;
const AMSLER_MAX_ALLOWED_CM = 45;

const amslerTooCloseCue = () => "Move back slightly to 35 cm";
const amslerTooFarCue = () => "Move closer to 35 cm";

interface AmslerGridTestProps {
  remoteSessionId?: string | null;
  telemetry?: VisionTelemetryState | null;
  webcamEnabled?: boolean;
  onComplete: (result: AmslerResult) => void;
  onSkipStage: () => void;
}

export function AmslerGridTest({
  remoteSessionId = null,
  telemetry = null,
  webcamEnabled = false,
  onComplete,
  onSkipStage,
}: AmslerGridTestProps) {
  const { lang } = useLanguage();
  const voiceGuide = useVoiceGuide(lang);
  const [eye, setEye] = useState<"left" | "right">("left");
  const [leftResult, setLeftResult] = useState<AmslerEyeResult | null>(null);
  const [markedKeys, setMarkedKeys] = useState<Set<string>>(() => new Set());

  const guardrail = useStageGuardrail({
    enabled: webcamEnabled,
    telemetry,
    targetDistanceCm: AMSLER_TARGET_DISTANCE_CM,
    minAllowedCm: AMSLER_MIN_ALLOWED_CM,
    maxAllowedCm: AMSLER_MAX_ALLOWED_CM,
    tooCloseCue: amslerTooCloseCue,
    tooFarCue: amslerTooFarCue,
  });

  useEffect(() => {
    if (!voiceGuide.enabled || !guardrail.pauseReason) return;
    if (guardrail.pauseReason === "too-close") voiceGuide.speakCue("distance-close", { isNudge: true });
    else if (guardrail.pauseReason === "too-far") voiceGuide.speakCue("distance-far", { isNudge: true });
    else if (guardrail.pauseReason === "squinting") voiceGuide.speakCue("squint", { isNudge: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guardrail.pauseReason, voiceGuide.enabled]);

  const remoteStageState: RemoteStageState = useMemo(
    () => ({
      stage: "amsler",
      title:
        lang === "te"
          ? `ఆమ్స్‌లర్ గ్రిడ్ · ${eye === "left" ? "ఎడమ కన్ను (1/2)" : "కుడి కన్ను (2/2)"}`
          : lang === "hi"
            ? `ऐम्सलर ग्रिड · ${eye === "left" ? "बाईं आँख (1/2)" : "दाईं आँख (2/2)"}`
            : `Amsler Grid · ${eye === "left" ? "Left Eye (1/2)" : "Right Eye (2/2)"}`,
      instruction:
        lang === "te"
          ? "ప్రధాన స్క్రీన్‌పై ~35 cm దూరంలో పూర్తి చేయండి."
          : lang === "hi"
            ? "मुख्य स्क्रीन पर ~35 cm दूरी से पूरा करें।"
            : "Complete the grid check on your main screen (~35 cm).",
      progress: eye === "left" ? "Eye 1 / 2" : "Eye 2 / 2",
      lang,
      guardrailPaused: Boolean(guardrail.pauseReason),
      guardrailCue: guardrail.remoteCue,
    }),
    [eye, lang, guardrail.pauseReason, guardrail.remoteCue]
  );

  useRemoteController({
    sessionId: remoteSessionId,
    stageState: remoteStageState,
  });

  const toggleCell = (row: number, col: number) => {
    if (guardrail.pauseReason !== null) return;
    const key = `${row},${col}`;
    setMarkedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const commitEye = (allStraight: boolean) => {
    if (guardrail.pauseReason !== null) return;
    const cells: AmslerCell[] = allStraight
      ? []
      : Array.from(markedKeys).map((k) => {
          const [r, c] = k.split(",").map(Number);
          return { row: r ?? 0, col: c ?? 0 };
        });
    const eyeRes = analyzeAmslerEye(allStraight, cells);

    if (eye === "left") {
      setLeftResult(eyeRes);
      setMarkedKeys(new Set());
      setEye("right");
    } else {
      const finalLeft = leftResult ?? analyzeAmslerEye(true, []);
      onComplete(buildAmslerResult(finalLeft, eyeRes));
    }
  };

  const cellsList: Array<{ row: number; col: number }> = [];
  for (let r = 0; r < AMSLER_GRID_SIZE; r++) {
    for (let c = 0; c < AMSLER_GRID_SIZE; c++) {
      cellsList.push({ row: r, col: c });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white text-slate-900">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 sm:px-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white">
          <Grid3x3 className="h-3.5 w-3.5 text-teal-300" />
          {lang === "te"
            ? `ఆమ్స్‌లర్ గ్రిడ్ (మ్యాకులర్ చెక్) · ${eye === "left" ? "ఎడమ కన్ను (1/2)" : "కుడి కన్ను (2/2)"}`
            : `Amsler Grid · ${eye === "left" ? "Left Eye (1/2)" : "Right Eye (2/2)"}`}
        </span>
        <button
          type="button"
          onClick={onSkipStage}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <X className="h-3.5 w-3.5" />
          {lang === "te" ? "స్కిప్" : "Skip"}
        </button>
      </div>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-5 text-center">
        {guardrail.pauseReason ? (
          <GuardrailOverlay
            reason={guardrail.pauseReason}
            liveDistanceCm={guardrail.liveDistanceCm}
            targetDistanceCm={AMSLER_TARGET_DISTANCE_CM}
            minAllowedCm={AMSLER_MIN_ALLOWED_CM}
            maxAllowedCm={AMSLER_MAX_ALLOWED_CM}
            customTitle={
              guardrail.pauseReason === "too-close" || guardrail.pauseReason === "too-far"
                ? guardrail.remoteCue
                : undefined
            }
          />
        ) : (
        <>
        <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
          {lang === "te"
            ? "రెటీనా / మ్యాకులర్ వక్రీభవన తనిఖీ · ~35 cm దూరం (28–45 cm)"
            : "Macular & Distortion Screening · Hold ~35 cm away (28–45 cm)"}
        </p>
        <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          {lang === "te"
            ? `${eye === "left" ? "కుడి" : "ఎడమ"} కన్ను మూసి మధ్య చుక్కవైపు చూడండి`
            : `Cover your ${eye === "left" ? "RIGHT" : "LEFT"} eye & stare at the center dot`}
        </h2>
        <p className="mt-1.5 max-w-md text-xs text-slate-600 sm:text-sm">
          {lang === "te"
            ? "గీతలు వంకరగా, మసకగా లేదా ఖాళీగా కనిపించే గడులపై నొక్కండి — లేకపోతే కింద ఉన్న ఆకుపచ్చ బటన్ నొక్కండి."
            : "Tap any grid squares that look wavy, bent, dark, or missing — otherwise tap the straight & clear button below."}
        </p>

        {/* High-contrast 20x20 clinical Amsler grid */}
        <div
          role="grid"
          aria-label="20 by 20 Amsler macular grid"
          className="relative mt-4 aspect-square w-full max-w-[340px] border-2 border-slate-900 bg-white shadow-sm select-none"
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${AMSLER_GRID_SIZE}, 1fr)`,
            gridTemplateRows: `repeat(${AMSLER_GRID_SIZE}, 1fr)`,
          }}
        >
          {cellsList.map(({ row, col }) => {
            const key = `${row},${col}`;
            const marked = markedKeys.has(key);
            return (
              <button
                key={key}
                type="button"
                aria-label={`Row ${row + 1} Col ${col + 1}${marked ? " marked distorted" : ""}`}
                onClick={() => toggleCell(row, col)}
                className={`border-[0.5px] border-slate-800/80 transition-colors ${
                  marked ? "bg-rose-500/75" : "bg-transparent hover:bg-amber-200/40"
                }`}
              />
            );
          })}

          {/* Central black fixation dot */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-950 ring-2 ring-white"
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => commitEye(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>
              {lang === "te"
                ? "గీతలు నిటారుగా & స్పష్టంగా ఉన్నాయి"
                : "Grid Looks Straight & Clear"}
            </span>
          </button>

          {markedKeys.size > 0 && (
            <>
              <button
                type="button"
                onClick={() => setMarkedKeys(new Set())}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {lang === "te" ? "క్లియర్" : "Clear"}
              </button>
              <button
                type="button"
                onClick={() => commitEye(false)}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
              >
                <span>
                  {lang === "te"
                    ? `వక్రీభవనం నమోదు చేయండి (${markedKeys.size})`
                    : `Flag Distortion (${markedKeys.size} ${markedKeys.size === 1 ? "cell" : "cells"})`}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
        </>
        )}
      </main>
    </div>
  );
}
