"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Equal, Eye, X } from "lucide-react";
import type {
  DuochromeChoice,
  DuochromeResult,
} from "@/lib/clinical/diopterEstimator";
import { useRemoteController } from "@/features/remote/useRemoteController";
import type { RemoteStageState } from "@/features/remote/types";

interface DuochromeTestProps {
  remoteSessionId?: string | null;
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
  onComplete,
  onSkipStage,
}: DuochromeTestProps) {
  const [eye, setEye] = useState<"left" | "right">("left");
  const [leftChoice, setLeftChoice] = useState<DuochromeChoice | null>(null);

  const choose = useCallback(
    (choice: DuochromeChoice) => {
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
    [eye, leftChoice, onComplete]
  );

  const remoteStageState: RemoteStageState = useMemo(
    () => ({
      stage: "duochrome",
      title:
        eye === "left"
          ? "Red–Green Check · Left Eye (1/2)"
          : "Red–Green Check · Right Eye (2/2)",
      instruction:
        eye === "left"
          ? "Cover your Right Eye — which side looks sharper?"
          : "Cover your Left Eye — which side looks sharper?",
      progress: eye === "left" ? "Eye 1 / 2" : "Eye 2 / 2",
    }),
    [eye]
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
          Red–Green Balance Check · {eye === "left" ? "Left Eye (1/2)" : "Right Eye (2/2)"}
        </span>
        <button
          type="button"
          onClick={onSkipStage}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <X className="h-3.5 w-3.5" />
          Skip
        </button>
      </div>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
          Helps distinguish minus (−) vs plus (+) power · ~15 seconds
        </p>
        <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
          Which side looks sharper and darker?
        </h2>
        <p className="mt-2 max-w-md text-sm text-slate-600">
          Gently cover your{" "}
          <strong className="font-semibold text-slate-900">
            {eye === "left" ? "RIGHT" : "LEFT"} eye
          </strong>
          . Look at the black rings on each color and pick the clearer side — don&apos;t
          overthink it.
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
              Red is sharper (←)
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
              Green is sharper (→)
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
            <span>Both look equally sharp</span>
          </button>

          <button
            type="button"
            onClick={() => choose("skipped")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <span>Not sure</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </main>
    </div>
  );
}
