"use client";

import { useEffect, useMemo, useState } from "react";
import { Palette, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { useVoiceGuide } from "@/lib/audio/useVoiceGuide";
import type { VisionTelemetryState } from "@/features/calibration/types";
import { GuardrailOverlay } from "@/features/test-session/GuardrailOverlay";
import { useStageGuardrail } from "@/features/test-session/useStageGuardrail";
import { useRemoteController } from "@/features/remote/useRemoteController";
import type { RemoteStageState } from "@/features/remote/types";
import {
  COLOR_VISION_PLATES,
  generatePlateDots,
  scoreColorVisionResponses,
  type ColorVisionResult,
} from "./plateGenerator";

const COLOR_TARGET_DISTANCE_CM = 60;
const COLOR_MIN_ALLOWED_CM = 48;
const COLOR_MAX_ALLOWED_CM = 72;

const colorTooCloseCue = (deltaCm: number) => `Move back ${deltaCm} cm`;
const colorTooFarCue = (deltaCm: number) => `Move closer ${deltaCm} cm`;

interface ColorVisionTestProps {
  remoteSessionId?: string | null;
  telemetry?: VisionTelemetryState | null;
  webcamEnabled?: boolean;
  onComplete: (result: ColorVisionResult) => void;
  onSkipStage: () => void;
}

export function ColorVisionTest({
  remoteSessionId = null,
  telemetry = null,
  webcamEnabled = false,
  onComplete,
  onSkipStage,
}: ColorVisionTestProps) {
  const { lang } = useLanguage();
  const voiceGuide = useVoiceGuide(lang);
  const [plateIdx, setPlateIdx] = useState(0);
  const [answers, setAnswers] = useState<Array<{ plateId: number; selected: string }>>([]);

  const guardrail = useStageGuardrail({
    enabled: webcamEnabled,
    telemetry,
    targetDistanceCm: COLOR_TARGET_DISTANCE_CM,
    minAllowedCm: COLOR_MIN_ALLOWED_CM,
    maxAllowedCm: COLOR_MAX_ALLOWED_CM,
    tooCloseCue: colorTooCloseCue,
    tooFarCue: colorTooFarCue,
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
      stage: "color",
      title: lang === "te" ? "రంగు చూపు పరీక్ష" : lang === "hi" ? "रंग दृष्टि जाँच" : "Color Vision Check",
      instruction:
        lang === "te"
          ? "ప్రధాన స్క్రీన్‌పై కనిపించే సంఖ్యను ఎంచుకోండి (~60 cm)."
          : lang === "hi"
            ? "मुख्य स्क्रीन पर दिखाई देने वाली संख्या चुनें (~60 cm)।"
            : "Pick the number shown on your main screen (~60 cm).",
      progress: `Plate ${plateIdx + 1} / ${COLOR_VISION_PLATES.length}`,
      lang,
      guardrailPaused: Boolean(guardrail.pauseReason),
      guardrailCue: guardrail.remoteCue,
    }),
    [plateIdx, lang, guardrail.pauseReason, guardrail.remoteCue]
  );

  useRemoteController({
    sessionId: remoteSessionId,
    stageState: remoteStageState,
  });

  const activePlate = COLOR_VISION_PLATES[plateIdx];
  const dots = useMemo(
    () => (activePlate ? generatePlateDots(activePlate) : []),
    [activePlate]
  );

  if (!activePlate) return null;

  const choose = (selected: string) => {
    if (guardrail.pauseReason !== null) return;
    const nextAnswers = [...answers, { plateId: activePlate.id, selected }];
    if (plateIdx + 1 >= COLOR_VISION_PLATES.length) {
      onComplete(scoreColorVisionResponses(nextAnswers));
    } else {
      setAnswers(nextAnswers);
      setPlateIdx((i) => i + 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white text-slate-900">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 sm:px-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white">
          <Palette className="h-3.5 w-3.5 text-teal-300" />
          {lang === "te"
            ? `రంగు చూపు పరీక్ష · ప్లేట్ ${plateIdx + 1} / ${COLOR_VISION_PLATES.length}`
            : `Color Vision · Plate ${plateIdx + 1} / ${COLOR_VISION_PLATES.length}`}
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

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-6 text-center">
        {guardrail.pauseReason ? (
          <GuardrailOverlay
            reason={guardrail.pauseReason}
            liveDistanceCm={guardrail.liveDistanceCm}
            targetDistanceCm={COLOR_TARGET_DISTANCE_CM}
            minAllowedCm={COLOR_MIN_ALLOWED_CM}
            maxAllowedCm={COLOR_MAX_ALLOWED_CM}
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
            ? "ప్రోటాన్ / డ్యూటాన్ / ట్రైటాన్ స్క్రీనింగ్ · 60 cm"
            : "Programmatic Ishihara-Style Screening · ~60 cm"}
        </p>
        <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
          {lang === "te"
            ? "చుక్కలలో ఏ సంఖ్య కనిపిస్తోంది?"
            : "What number do you see inside the circle?"}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          {lang === "te"
            ? "రెండు కళ్ళు తెరిచి సహజ వెలుతురులో ~60 cm దూరంలో చూడండి."
            : "Keep both eyes open at ~60 cm (48–72 cm) in even lighting."}
        </p>

        {/* Deterministic mathematical pseudoisochromatic SVG dot plate */}
        <div className="mt-5 aspect-square w-full max-w-[290px] rounded-full border border-slate-200 bg-white p-2 shadow-sm">
          <svg
            viewBox="0 0 200 200"
            role="img"
            aria-label={`Color vision dot plate ${activePlate.id}`}
            className="h-full w-full select-none"
          >
            {dots.map((d, idx) => (
              <circle
                key={idx}
                cx={d.cx}
                cy={d.cy}
                r={d.r}
                fill={d.fill}
              />
            ))}
          </svg>
        </div>

        <div className="mt-6 grid w-full max-w-xs grid-cols-2 gap-3">
          {activePlate.choices.map((choice) => (
            <button
              key={choice}
              type="button"
              onClick={() => choose(choice)}
              className="rounded-2xl border border-slate-200 bg-slate-50 py-3.5 font-mono text-base font-bold text-slate-900 shadow-2xs transition hover:border-teal-400 hover:bg-teal-50 active:scale-95"
            >
              {choice === "Nothing" && lang === "te" ? "ఏదీ కనిపించలేదు" : choice}
            </button>
          ))}
        </div>
        </>
        )}
      </main>
    </div>
  );
}
