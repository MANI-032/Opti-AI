"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Equal, Eye, X } from "lucide-react";
import type {
  DuochromeChoice,
  DuochromeResult,
} from "@/lib/clinical/diopterEstimator";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { useVoiceGuide } from "@/lib/audio/useVoiceGuide";
import {
  DISTANCE_TOLERANCE_RATIO,
  type VisionTelemetryState,
} from "@/features/calibration/types";
import { GuardrailOverlay } from "@/features/test-session/GuardrailOverlay";
import { useStageGuardrail } from "@/features/test-session/useStageGuardrail";
import { useRemoteController } from "@/features/remote/useRemoteController";
import type { RemoteStageState } from "@/features/remote/types";

interface DuochromeTestProps {
  remoteSessionId?: string | null;
  targetDistanceCm?: number;
  telemetry?: VisionTelemetryState | null;
  webcamEnabled?: boolean;
  onComplete: (result: DuochromeResult) => void;
  onSkipStage: () => void;
}

/** Crisp double-ring optotype target used clinically for Red-Green Duochrome checks. */
function DuochromeTarget() {
  return (
    <svg
      width="96"
      height="96"
      viewBox="0 0 100 100"
      aria-hidden="true"
      shapeRendering="geometricPrecision"
      className="select-none"
    >
      <circle cx="50" cy="50" r="38" fill="none" stroke="#000000" strokeWidth="9" />
      <circle cx="50" cy="50" r="18" fill="none" stroke="#000000" strokeWidth="8" />
      <circle cx="50" cy="50" r="4" fill="#000000" />
    </svg>
  );
}

export function DuochromeTest({
  remoteSessionId = null,
  targetDistanceCm = 160,
  telemetry = null,
  webcamEnabled = false,
  onComplete,
  onSkipStage,
}: DuochromeTestProps) {
  const { lang, t } = useLanguage();
  const voiceGuide = useVoiceGuide(lang);
  const [eye, setEye] = useState<"left" | "right">("left");
  const [leftChoice, setLeftChoice] = useState<DuochromeChoice | null>(null);

  const minAllowedCm = targetDistanceCm * (1 - DISTANCE_TOLERANCE_RATIO);
  const maxAllowedCm = targetDistanceCm * (1 + DISTANCE_TOLERANCE_RATIO);
  const guardrail = useStageGuardrail({
    enabled: webcamEnabled,
    telemetry,
    targetDistanceCm,
    minAllowedCm,
    maxAllowedCm,
  });

  useEffect(() => {
    if (!voiceGuide.enabled || !guardrail.pauseReason) return;
    if (guardrail.pauseReason === "too-close") voiceGuide.speakCue("distance-close", { isNudge: true });
    else if (guardrail.pauseReason === "too-far") voiceGuide.speakCue("distance-far", { isNudge: true });
    else if (guardrail.pauseReason === "squinting") voiceGuide.speakCue("squint", { isNudge: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guardrail.pauseReason, voiceGuide.enabled]);

  useEffect(() => {
    if (voiceGuide.enabled && eye === "left") {
      voiceGuide.speakCue("duochrome");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eye, voiceGuide.enabled]);

  const choose = useCallback(
    (choice: DuochromeChoice) => {
      if (guardrail.pauseReason !== null && choice !== "skipped") return;
      if (eye === "left") {
        setLeftChoice(choice);
        setEye("right");
      } else {
        onComplete({
          leftEye: leftChoice ?? "skipped",
          rightEye: choice,
          completedAt: new Date().toISOString(),
        });
      }
    },
    [eye, leftChoice, onComplete, guardrail.pauseReason]
  );

  const remoteStageState: RemoteStageState = useMemo(
    () => ({
      stage: "duochrome",
      title: `${t.duochrome.badgePrefix} · ${eye === "left" ? t.test.leftEye : t.test.rightEye}`,
      instruction: t.duochrome.title,
      progress: eye === "left" ? "Eye 1 / 2" : "Eye 2 / 2",
      lang,
      guardrailPaused: Boolean(guardrail.pauseReason),
      guardrailCue: guardrail.remoteCue,
    }),
    [eye, lang, t, guardrail.pauseReason, guardrail.remoteCue]
  );

  useRemoteController({
    sessionId: remoteSessionId,
    stageState: remoteStageState,
    onCommand: (cmd) => {
      if (cmd.type === "duochrome") {
        choose(cmd.value);
      } else if (cmd.type === "direction" && cmd.value === "skip") {
        choose("skipped");
      }
    },
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key.toLowerCase() === "r") {
        e.preventDefault();
        choose("red");
      } else if (e.key === "ArrowDown" || e.key === "=") {
        e.preventDefault();
        choose("equal");
      } else if (e.key === "ArrowRight" || e.key.toLowerCase() === "g") {
        e.preventDefault();
        choose("green");
      } else if (e.key === " ") {
        e.preventDefault();
        choose("skipped");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white text-slate-900">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 sm:px-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white">
          <Eye className="h-3.5 w-3.5 text-teal-300" />
          {t.duochrome.badgePrefix} · {eye === "left" ? t.test.leftEye : t.test.rightEye}
        </span>
        <button
          type="button"
          onClick={onSkipStage}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <X className="h-3.5 w-3.5" />
          {t.duochrome.skip}
        </button>
      </div>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-6 text-center">
        {guardrail.pauseReason ? (
          <GuardrailOverlay
            reason={guardrail.pauseReason}
            liveDistanceCm={guardrail.liveDistanceCm}
            targetDistanceCm={targetDistanceCm}
            minAllowedCm={minAllowedCm}
            maxAllowedCm={maxAllowedCm}
          />
        ) : (
        <>
        <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
          {t.duochrome.eyebrow}
        </p>
        <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
          {t.duochrome.title}
        </h2>
        <p className="mt-2 max-w-md text-sm text-slate-600">
          {t.duochrome.coverPrefix}
          <strong className="font-semibold text-slate-900">
            {eye === "left" ? t.test.rightEye : t.test.leftEye}
          </strong>
          {t.duochrome.coverSuffix}
        </p>

        {/* Split Red (~630 nm) and Green (~535 nm) Duochrome Panel */}
        <div className="mt-6 grid w-full max-w-xl grid-cols-2 overflow-hidden rounded-3xl border border-slate-300 shadow-md">
          <button
            type="button"
            onClick={() => choose("red")}
            className="flex h-52 flex-col items-center justify-center gap-3 transition hover:brightness-95 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-white sm:h-60"
            style={{ backgroundColor: "#E53935" }}
          >
            <DuochromeTarget />
            <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-semibold text-white">
              {t.duochrome.redSharper} (←)
            </span>
          </button>

          <button
            type="button"
            onClick={() => choose("green")}
            className="flex h-52 flex-col items-center justify-center gap-3 transition hover:brightness-95 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-white sm:h-60"
            style={{ backgroundColor: "#43A047" }}
          >
            <DuochromeTarget />
            <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-semibold text-white">
              {t.duochrome.greenSharper} (→)
            </span>
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => choose("equal")}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-900"
          >
            <Equal className="h-4 w-4 text-teal-700" />
            <span>{t.duochrome.bothEqual}</span>
          </button>

          <button
            type="button"
            onClick={() => choose("skipped")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <span>{t.duochrome.notSure}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        </>
        )}
      </main>
    </div>
  );
}
