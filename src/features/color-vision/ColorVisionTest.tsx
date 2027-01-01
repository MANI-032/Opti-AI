"use client";

import { useMemo, useState } from "react";
import { Palette, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import {
  COLOR_VISION_PLATES,
  generatePlateDots,
  scoreColorVisionResponses,
  type ColorVisionResult,
} from "./plateGenerator";

interface ColorVisionTestProps {
  onComplete: (result: ColorVisionResult) => void;
  onSkipStage: () => void;
}

export function ColorVisionTest({
  onComplete,
  onSkipStage,
}: ColorVisionTestProps) {
  const { lang } = useLanguage();
  const [plateIdx, setPlateIdx] = useState(0);
  const [answers, setAnswers] = useState<Array<{ plateId: number; selected: string }>>([]);

  const activePlate = COLOR_VISION_PLATES[plateIdx];
  const dots = useMemo(
    () => (activePlate ? generatePlateDots(activePlate) : []),
    [activePlate]
  );

  if (!activePlate) return null;

  const choose = (selected: string) => {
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
        <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
          {lang === "te"
            ? "ప్రోటాన్ / డ్యూటాన్ / ట్రైటాన్ స్క్రీనింగ్"
            : "Programmatic Ishihara-Style Screening"}
        </p>
        <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
          {lang === "te"
            ? "చుక్కలలో ఏ సంఖ్య కనిపిస్తోంది?"
            : "What number do you see inside the circle?"}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          {lang === "te"
            ? "రెండు కళ్ళు తెరిచి సహజ వెలుతురులో చూడండి."
            : "Keep both eyes open at comfortable viewing distance."}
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
      </main>
    </div>
  );
}
