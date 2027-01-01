"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Flame,
  Gamepad2,
  Play,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import { TumblingE } from "@/components/TumblingE";
import {
  EMPTY_GYM_SCORES,
  computeReactionAvgMs,
  evaluateGaborSample,
  loadGymScores,
  nextGaborContrast,
  saveGymScores,
  updateDailyStreak,
  type GymHighScores,
} from "@/features/games/gamesMath";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import type { Orientation } from "@/lib/psychophysics/quest";

type GameId = "menu" | "gabor" | "saccadic" | "reflex";
const ROUND_SEC = 45;
const ORIENTS: readonly Orientation[] = ["up", "down", "left", "right"];

const emptySubscribe = () => () => {};

function drawGaborToCanvas(canvas: HTMLCanvasElement, contrast: number, angleRad: number) {
  const size = 92;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const ny = (y / (size - 1)) * 2 - 1;
      const v = evaluateGaborSample(nx, ny, {
        contrast,
        cycles: 4.5,
        angleRad,
        sigma: 0.42,
      });
      const lum = Math.max(0, Math.min(255, Math.round(128 + v * 124)));
      const i = (y * size + x) * 4;
      img.data[i] = lum;
      img.data[i + 1] = lum;
      img.data[i + 2] = lum;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export default function VisionFocusGymPage() {
  const { lang } = useLanguage();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [scoresOverride, setScoresOverride] = useState<GymHighScores | null>(null);
  const scores = scoresOverride ?? (isClient ? loadGymScores() : EMPTY_GYM_SCORES);

  const [activeGame, setActiveGame] = useState<GameId>("menu");
  const [timeLeft, setTimeLeft] = useState(ROUND_SEC);
  const [roundScore, setRoundScore] = useState(0);
  const [streakCombo, setStreakCombo] = useState(0);
  const [reactions, setReactions] = useState<number[]>([]);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

  // Target position (percentage within arena)
  const [targetPos, setTargetPos] = useState({ x: 50, y: 50 });
  const [reflexDir, setReflexDir] = useState<Orientation>("right");
  const spawnedAtRef = useRef<number>(0);
  const gaborCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const finishRound = useCallback(
    (game: Exclude<GameId, "menu">, finalScore: number) => {
      const today = new Date().toISOString().slice(0, 10);
      const streak = updateDailyStreak(scores, today);
      const next: GymHighScores = {
        ...scores,
        ...streak,
        gaborBest: game === "gabor" ? Math.max(scores.gaborBest, finalScore) : scores.gaborBest,
        saccadicBest:
          game === "saccadic" ? Math.max(scores.saccadicBest, finalScore) : scores.saccadicBest,
        reflexBest:
          game === "reflex" ? Math.max(scores.reflexBest, finalScore) : scores.reflexBest,
      };
      setScoresOverride(next);
      saveGymScores(next);
      const avg = computeReactionAvgMs(reactions);
      setLastSummary(
        `Finished! Score: ${finalScore}${avg !== null ? ` · Avg Reaction: ${avg} ms` : ""}`
      );
      setActiveGame("menu");
    },
    [scores, reactions]
  );

  // Round countdown timer
  useEffect(() => {
    if (activeGame === "menu") return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          finishRound(activeGame, roundScore);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeGame, roundScore, finishRound]);

  // Draw Gabor sinusoidal patch whenever contrast or position updates
  useEffect(() => {
    if (activeGame !== "gabor" || !gaborCanvasRef.current) return;
    const contrast = nextGaborContrast(roundScore);
    const angle = (roundScore * 0.65) % Math.PI;
    drawGaborToCanvas(gaborCanvasRef.current, contrast, angle);
  }, [activeGame, roundScore, targetPos]);

  const randomizePos = () => {
    setTargetPos({
      x: 16 + Math.random() * 68,
      y: 20 + Math.random() * 60,
    });
    spawnedAtRef.current = performance.now();
  };

  const startGame = (id: Exclude<GameId, "menu">) => {
    setLastSummary(null);
    setRoundScore(0);
    setStreakCombo(0);
    setReactions([]);
    setTimeLeft(ROUND_SEC);
    spawnedAtRef.current = performance.now();
    if (id === "reflex") {
      setReflexDir(ORIENTS[Math.floor(Math.random() * 4)] ?? "right");
    } else {
      randomizePos();
    }
    setActiveGame(id);
  };

  const handleHitTarget = () => {
    const rt = performance.now() - spawnedAtRef.current;
    setReactions((r) => [...r, rt]);
    setRoundScore((s) => s + 1);
    setStreakCombo((c) => c + 1);
    randomizePos();
  };

  const handleReflexAnswer = useCallback(
    (dir: Orientation) => {
      if (activeGame !== "reflex") return;
      const rt = performance.now() - spawnedAtRef.current;
      if (dir === reflexDir) {
        setReactions((r) => [...r, rt]);
        setRoundScore((s) => s + 1);
        setStreakCombo((c) => c + 1);
      } else {
        setStreakCombo(0);
      }
      setReflexDir(ORIENTS[Math.floor(Math.random() * 4)] ?? "right");
      spawnedAtRef.current = performance.now();
    },
    [activeGame, reflexDir]
  );

  // Keyboard support for Rapid Orientation Reflex
  useEffect(() => {
    if (activeGame !== "reflex") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp" || e.key.toLowerCase() === "w") {
        e.preventDefault();
        handleReflexAnswer("up");
      } else if (e.key === "ArrowDown" || e.key.toLowerCase() === "m") {
        e.preventDefault();
        handleReflexAnswer("down");
      } else if (e.key === "ArrowLeft" || e.key === "3") {
        e.preventDefault();
        handleReflexAnswer("left");
      } else if (e.key === "ArrowRight" || e.key.toLowerCase() === "e") {
        e.preventDefault();
        handleReflexAnswer("right");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeGame, handleReflexAnswer]);

  const title =
    lang === "hi"
      ? "OptiAI विज़न फ़ोकस जिम"
      : lang === "te"
        ? "OptiAI విజన్ ఫోకస్ జిమ్"
        : "OptiAI Vision Focus Gym";

  return (
    <SpatialBackdrop variant="clinical" className="px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              prefetch={false}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {lang === "hi" ? "OptiAI पर वापस जाएँ" : lang === "te" ? "OptiAI కు తిరిగి వెళ్లండి" : "Back to OptiAI"}
            </Link>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-600 to-indigo-600 text-white shadow-sm">
                <Gamepad2 className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
                <p className="text-xs text-slate-600">
                  Visual Focus &amp; Reaction Wellness Exercises — Not Medical Therapy.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
              <Flame className="h-3.5 w-3.5 text-orange-500" />
              {scores.streakDays}d Streak
            </span>
            <LanguageToggle variant="light" />
          </div>
        </div>

        {lastSummary && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
            <Trophy className="h-4 w-4 text-emerald-600" />
            <span>{lastSummary}</span>
          </div>
        )}

        {activeGame === "menu" ? (
          <div className="grid gap-4 md:grid-cols-3">
            <SpatialCard className="flex flex-col justify-between p-5" maxTiltDeg={4}>
              <div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                  <Sparkles className="h-4 w-4" />
                </span>
                <h2 className="mt-3 text-base font-bold text-slate-900">
                  1. Gabor Contrast Hunter
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Spot sinusoidal Gabor patches fading down to 6% contrast on a neutral gray
                  canvas (45s).
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between">
                <span className="font-mono text-xs text-slate-500">
                  Best: <strong className="text-slate-900">{scores.gaborBest}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => startGame("gabor")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <Play className="h-3.5 w-3.5" />
                  Play
                </button>
              </div>
            </SpatialCard>

            <SpatialCard className="flex flex-col justify-between p-5" maxTiltDeg={4}>
              <div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                  <Target className="h-4 w-4" />
                </span>
                <h2 className="mt-3 text-base font-bold text-slate-900">
                  2. Saccadic Star-Tracker
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Track rapidly jumping cosmic orbs across peripheral zones to measure reaction
                  speed in ms (45s).
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between">
                <span className="font-mono text-xs text-slate-500">
                  Best: <strong className="text-slate-900">{scores.saccadicBest}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => startGame("saccadic")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Play className="h-3.5 w-3.5" />
                  Play
                </button>
              </div>
            </SpatialCard>

            <SpatialCard className="flex flex-col justify-between p-5" maxTiltDeg={4}>
              <div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-fuchsia-50 text-fuchsia-700">
                  <Zap className="h-4 w-4" />
                </span>
                <h2 className="mt-3 text-base font-bold text-slate-900">
                  3. Rapid Orientation Reflex
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Fast-paced W / M / E / 3 Tumbling E speed-run via tap or keyboard arrows
                  measuring streaks (45s).
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between">
                <span className="font-mono text-xs text-slate-500">
                  Best: <strong className="text-slate-900">{scores.reflexBest}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => startGame("reflex")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-fuchsia-600 px-4 py-2 text-xs font-semibold text-white hover:bg-fuchsia-700"
                >
                  <Play className="h-3.5 w-3.5" />
                  Play
                </button>
              </div>
            </SpatialCard>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold">
              <span className="font-mono text-slate-900">Time: {timeLeft}s</span>
              <span className="font-mono text-teal-800">
                Score: {roundScore} · Streak: {streakCombo}x
              </span>
              {activeGame === "gabor" && (
                <span className="font-mono text-slate-500">
                  Contrast: {Math.round(nextGaborContrast(roundScore) * 100)}%
                </span>
              )}
              <button
                type="button"
                onClick={() => finishRound(activeGame, roundScore)}
                className="rounded-lg border border-slate-200 px-3 py-1 text-slate-600 hover:bg-slate-50"
              >
                End Round
              </button>
            </div>

            {activeGame === "gabor" && (
              <div className="relative h-[380px] overflow-hidden rounded-3xl border border-slate-300 bg-[#808080] shadow-inner">
                <button
                  type="button"
                  onClick={handleHitTarget}
                  aria-label="Tap Gabor contrast patch"
                  style={{ left: `${targetPos.x}%`, top: `${targetPos.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full p-1 transition-transform active:scale-90"
                >
                  <canvas
                    ref={gaborCanvasRef}
                    className="h-20 w-20 rounded-full"
                  />
                </button>
              </div>
            )}

            {activeGame === "saccadic" && (
              <div className="relative h-[380px] overflow-hidden rounded-3xl border border-indigo-400/25 bg-[#050a1f]">
                <button
                  type="button"
                  onClick={handleHitTarget}
                  aria-label="Tap jumping star target"
                  style={{ left: `${targetPos.x}%`, top: `${targetPos.y}%` }}
                  className="absolute flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-gradient-to-br from-cyan-300 to-indigo-500 shadow-[0_0_28px_rgba(34,211,238,0.85)] transition-transform active:scale-90"
                >
                  <span className="h-3 w-3 rounded-full bg-white" />
                </button>
              </div>
            )}

            {activeGame === "reflex" && (
              <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-8">
                <TumblingE orientation={reflexDir} sizeCssPx={108} />
                <div className="mt-6 grid w-full max-w-xs grid-cols-3 gap-2">
                  <div />
                  <button
                    type="button"
                    onClick={() => handleReflexAnswer("up")}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-3 font-mono text-sm font-bold text-slate-900 hover:bg-teal-50 active:scale-95"
                  >
                    W ↑
                  </button>
                  <div />
                  <button
                    type="button"
                    onClick={() => handleReflexAnswer("left")}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-3 font-mono text-sm font-bold text-slate-900 hover:bg-teal-50 active:scale-95"
                  >
                    3 ←
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReflexAnswer("down")}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-3 font-mono text-sm font-bold text-slate-900 hover:bg-teal-50 active:scale-95"
                  >
                    M ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReflexAnswer("right")}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-3 font-mono text-sm font-bold text-slate-900 hover:bg-teal-50 active:scale-95"
                  >
                    E →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </SpatialBackdrop>
  );
}
