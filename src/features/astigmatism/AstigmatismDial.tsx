"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Compass, X } from "lucide-react";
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
import {
  ASTIGMATISM_MERIDIANS_DEG,
  evaluateAstigmatismResponse,
  meridianLineEndpoints,
  type AstigmatismResult,
} from "./astigmatismMath";

interface AstigmatismDialProps {
  remoteSessionId?: string | null;
  targetDistanceCm?: number;
  telemetry?: VisionTelemetryState | null;
  webcamEnabled?: boolean;
  onComplete: (result: AstigmatismResult) => void;
  onSkipStage: () => void;
}

export function AstigmatismDial({
  remoteSessionId = null,
  targetDistanceCm = 160,
  telemetry = null,
  webcamEnabled = false,
  onComplete,
  onSkipStage,
}: AstigmatismDialProps) {
  const { lang, t } = useLanguage();
  const voiceGuide = useVoiceGuide(lang);
  const [selected, setSelected] = useState<number[]>([]);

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
    if (voiceGuide.enabled) {
      voiceGuide.speakCue("astigmatism");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceGuide.enabled]);

  const toggleMeridian = useCallback(
    (deg: number) => {
      if (guardrail.pauseReason !== null) return;
      setSelected((prev) =>
        prev.includes(deg) ? prev.filter((m) => m !== deg) : [...prev, deg]
      );
    },
    [guardrail.pauseReason]
  );

  const handleAllEqual = useCallback(() => {
    if (guardrail.pauseReason !== null) return;
    onComplete(evaluateAstigmatismResponse(true, []));
  }, [onComplete, guardrail.pauseReason]);

  const handleSubmitSelected = useCallback(() => {
    if (guardrail.pauseReason !== null) return;
    onComplete(evaluateAstigmatismResponse(false, selected));
  }, [onComplete, selected, guardrail.pauseReason]);

  const remoteStageState: RemoteStageState = useMemo(
    () => ({
      stage: "astigmatism",
      title: t.astigmatism.badge,
      instruction: t.astigmatism.remoteInstruction,
      astigmatismSelected: selected,
      lang,
      guardrailPaused: Boolean(guardrail.pauseReason),
      guardrailCue: guardrail.remoteCue,
    }),
    [selected, lang, t, guardrail.pauseReason, guardrail.remoteCue]
  );

  useRemoteController({
    sessionId: remoteSessionId,
    stageState: remoteStageState,
    onCommand: (cmd) => {
      if (cmd.type === "astigmatism_equal") {
        handleAllEqual();
      } else if (cmd.type === "astigmatism_toggle") {
        toggleMeridian(cmd.angle);
      } else if (cmd.type === "astigmatism_submit") {
        handleSubmitSelected();
      } else if (cmd.type === "direction" && cmd.value === "skip") {
        onSkipStage();
      }
    },
  });

  const cx = 200;
  const cy = 200;
  const innerRadius = 38;
  const outerRadius = 148;
  const labelRadius = 172;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white text-slate-900">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 sm:px-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white">
          <Compass className="h-3.5 w-3.5 text-teal-300" />
          {t.astigmatism.badge}
        </span>
        <button
          type="button"
          onClick={onSkipStage}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <X className="h-3.5 w-3.5" />
          {t.astigmatism.skipToReport}
        </button>
      </div>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-6 text-center">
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
          {t.astigmatism.eyebrow}
        </p>
        <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
          {t.astigmatism.title}
        </h2>
        <p className="mt-2 max-w-md text-sm text-slate-600">
          {t.astigmatism.desc}
        </p>

        {/* Crisp high-contrast radial clock-dial SVG */}
        <div className="mt-5 w-full max-w-[360px]">
          <svg
            viewBox="0 0 400 400"
            role="group"
            aria-label="Astigmatism meridian clock dial"
            className="h-auto w-full select-none"
          >
            {/* Outer subtle reference ring */}
            <circle
              cx={cx}
              cy={cy}
              r={outerRadius + 4}
              fill="#ffffff"
              stroke="#e2e8f0"
              strokeWidth={1.5}
            />

            {ASTIGMATISM_MERIDIANS_DEG.map((deg) => {
              const pts = meridianLineEndpoints(
                deg,
                cx,
                cy,
                innerRadius,
                outerRadius
              );
              const labelPts = meridianLineEndpoints(
                deg,
                cx,
                cy,
                labelRadius,
                labelRadius
              );
              const isSelected = selected.includes(deg);
              const strokeColor = isSelected ? "#0f766e" : "#0f172a";
              const strokeWidth = isSelected ? 6.5 : 3.2;

              return (
                <g
                  key={deg}
                  onClick={() => toggleMeridian(deg)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`Select ${deg} degree line`}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleMeridian(deg);
                    }
                  }}
                >
                  {/* Generous invisible hit area for easy touch/mouse selection */}
                  <line
                    x1={pts.x1}
                    y1={pts.y1}
                    x2={pts.x2}
                    y2={pts.y2}
                    stroke="transparent"
                    strokeWidth={18}
                  />
                  <line
                    x1={pts.x1b}
                    y1={pts.y1b}
                    x2={pts.x2b}
                    y2={pts.y2b}
                    stroke="transparent"
                    strokeWidth={18}
                  />

                  {/* Triple-bar classic clinical astigmatism fan lines (simplified crisp single solid spoke) */}
                  <line
                    x1={pts.x1}
                    y1={pts.y1}
                    x2={pts.x2}
                    y2={pts.y2}
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                  />
                  <line
                    x1={pts.x1b}
                    y1={pts.y1b}
                    x2={pts.x2b}
                    y2={pts.y2b}
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                  />

                  {/* Meridian angle pill */}
                  <text
                    x={labelPts.x1}
                    y={labelPts.y1}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={11}
                    fontWeight={isSelected ? 700 : 500}
                    fill={isSelected ? "#0f766e" : "#64748b"}
                  >
                    {deg}°
                  </text>
                  {deg === 0 && (
                    <text
                      x={labelPts.x1b}
                      y={labelPts.y1b}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={11}
                      fontWeight={isSelected ? 700 : 500}
                      fill={isSelected ? "#0f766e" : "#64748b"}
                    >
                      180°
                    </text>
                  )}
                </g>
              );
            })}

            {/* Center fixation target (pointer-events-none so spoke clicks stay unobstructed) */}
            <g pointerEvents="none">
              <circle cx={cx} cy={cy} r={10} fill="#ffffff" stroke="#cbd5e1" strokeWidth={1.5} />
              <circle cx={cx} cy={cy} r={4} fill="#0f766e" />
            </g>
          </svg>
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleAllEqual}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm font-semibold text-emerald-900 shadow-xs transition hover:bg-emerald-100"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{t.astigmatism.allEqual}</span>
          </button>

          {selected.length > 0 && (
            <button
              type="button"
              onClick={handleSubmitSelected}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
            >
              <span>
                {t.astigmatism.submitPrefix} ({selected.length})
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
        </>
        )}
      </main>
    </div>
  );
}
