"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Eye,
  HeartPulse,
  Pause,
  Play,
  RotateCcw,
  Timer,
} from "lucide-react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import { BlinkMonitor } from "@/features/coach/BlinkMonitor";
import { EnvironmentScanner } from "@/features/coach/EnvironmentScanner";
import { useLanguage } from "@/lib/i18n/LanguageProvider";

function playGentleChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.9);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.95);
  } catch {
    // Ignore autoplay errors
  }
}

type ResetPhase = {
  title: string;
  titleTe: string;
  desc: string;
  descTe: string;
  color: string;
};

const RESET_PHASES: readonly ResetPhase[] = [
  {
    title: "Far-Focus Gaze",
    titleTe: "దూరపు చూపు విశ్రాంతి",
    desc: "Softly look at an object 20 feet (6 m) away — relax your eye muscles.",
    descTe: "20 అడుగుల దూరంలో ఉన్న వస్తువు వైపు ప్రశాంతంగా చూడండి.",
    color: "#06b6d4",
  },
  {
    title: "Slow Conscious Blinks",
    titleTe: "నెమ్మదిగా పూర్తి రెప్పపాటు",
    desc: "Close gently for 1 second, reopen smoothly — refresh your natural tear film.",
    descTe: "1 సెకను నెమ్మదిగా కళ్ళు మూసి తెరవండి — సహజ తేమను పునరుద్ధరించండి.",
    color: "#10b981",
  },
  {
    title: "Palming Darkness",
    titleTe: "అరచేతుల వెచ్చని విశ్రాంతి",
    desc: "Warm your palms, cup lightly over closed eyes with zero pressure, breathe deeply.",
    descTe: "అరచేతులను వెచ్చగా చేసి, మూసిన కళ్ళపై ఒత్తిడి లేకుండా ఉంచి శ్వాస తీసుకోండి.",
    color: "#818cf8",
  },
] as const;

export default function EyeCoachPage() {
  const { lang } = useLanguage();

  // 20-20-20 Timer state
  const [presetMinutes, setPresetMinutes] = useState<20 | 10 | 1>(20);
  const [timerPhase, setTimerPhase] = useState<"work" | "break">("work");
  const [remainingSec, setRemainingSec] = useState(20 * 60);
  const [running, setRunning] = useState(false);
  const [notifEnabled, setNotifEnabled] = useState(false);
  const totalSec = timerPhase === "work" ? presetMinutes * 60 : 20;

  // 60-Second Guided Eye Reset state
  const [resetRunning, setResetRunning] = useState(false);
  const [resetSec, setResetSec] = useState(0); // 0..60
  const resetTimerRef = useRef<number | null>(null);

  const notifyBreak = useCallback(
    (isBreak: boolean) => {
      playGentleChime();
      if (
        notifEnabled &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        new Notification(
          isBreak ? "OptiAI — 20-Second Eye Break!" : "OptiAI — Break Complete",
          {
            body: isBreak
              ? "Look 20 feet away for 20 seconds and blink slowly."
              : "Eyes refreshed — ready to resume focus.",
          }
        );
      }
    },
    [notifEnabled]
  );

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          const nextIsBreak = timerPhase === "work";
          notifyBreak(nextIsBreak);
          setTimerPhase(nextIsBreak ? "break" : "work");
          return nextIsBreak ? 20 : presetMinutes * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, timerPhase, presetMinutes, notifyBreak]);

  useEffect(() => {
    if (!resetRunning) {
      if (resetTimerRef.current !== null) {
        window.clearInterval(resetTimerRef.current);
        resetTimerRef.current = null;
      }
      return;
    }
    resetTimerRef.current = window.setInterval(() => {
      setResetSec((prev) => {
        if (prev >= 59) {
          playGentleChime();
          setResetRunning(false);
          return 60;
        }
        return prev + 1;
      });
    }, 1000);
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearInterval(resetTimerRef.current);
        resetTimerRef.current = null;
      }
    };
  }, [resetRunning]);

  const handlePreset = (mins: 20 | 10 | 1) => {
    setRunning(false);
    setTimerPhase("work");
    setPresetMinutes(mins);
    setRemainingSec(mins * 60);
  };

  const handleToggleNotif = async () => {
    if (notifEnabled) {
      setNotifEnabled(false);
      return;
    }
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "granted") {
      setNotifEnabled(true);
      return;
    }
    const perm = await Notification.requestPermission().catch(() => "denied");
    if (perm === "granted") setNotifEnabled(true);
  };

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const ss = String(remainingSec % 60).padStart(2, "0");
  const progress = Math.max(0, Math.min(1, 1 - remainingSec / Math.max(1, totalSec)));
  const ringCircum = 2 * Math.PI * 52;

  const activeResetIdx = Math.min(2, Math.floor(resetSec / 20));
  const activeResetPhase = RESET_PHASES[activeResetIdx]!;

  return (
    <SpatialBackdrop variant="clinical" className="px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              prefetch={false}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {lang === "te" ? "OptiAI కు తిరిగి వెళ్లండి" : "Back to OptiAI"}
            </Link>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-cyan-600 text-white shadow-sm">
                <HeartPulse className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {lang === "te"
                    ? "OptiAI ఐ కోచ్ — రోజువారీ కంటి ఆరోగ్యం"
                    : "OptiAI Eye Coach"}
                </h1>
                <p className="text-xs text-slate-600">
                  {lang === "te"
                    ? "20-20-20 టైమర్ · లైవ్ రెప్ప వేగం చెక్ · 60-సెకన్ల కంటి విశ్రాంతి"
                    : "Daily digital eye-strain defense: 20-20-20 breaks, live blink-rate check, and guided reset."}
                </p>
              </div>
            </div>
          </div>

          <LanguageToggle variant="light" />
        </div>

        {/* Section 1: 20-20-20 Timer + 60s Guided Reset */}
        <div className="grid gap-5 lg:grid-cols-2">
          <SpatialCard className="p-6" maxTiltDeg={3.5}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Timer className="h-4 w-4 text-teal-700" />
                {lang === "te" ? "20-20-20 ఫోకస్ బ్రేక్ టైమర్" : "20-20-20 Focus Break Timer"}
              </div>
              <button
                type="button"
                onClick={() => void handleToggleNotif()}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  notifEnabled
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {notifEnabled ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
                {notifEnabled ? "Alerts ON" : "Alerts"}
              </button>
            </div>

            <div className="mt-5 flex flex-col items-center">
              <div className="relative flex h-36 w-36 items-center justify-center">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="52" fill="none" stroke="#e2e8f0" strokeWidth="8" />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke={timerPhase === "break" ? "#10b981" : "#0f766e"}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={ringCircum}
                    strokeDashoffset={ringCircum * (1 - progress)}
                    className="transition-all duration-700"
                  />
                </svg>
                <div className="absolute text-center">
                  <div className="font-mono text-2xl font-bold text-slate-900">
                    {mm}:{ss}
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-700">
                    {timerPhase === "break"
                      ? lang === "te"
                        ? "విశ్రాంతి సమయం"
                        : "Look 20 ft Away"
                      : lang === "te"
                        ? "ఫోకస్"
                        : "Focus"}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex gap-1.5 rounded-xl bg-slate-100 p-1">
                {([20, 10, 1] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handlePreset(m)}
                    className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition ${
                      presetMinutes === m
                        ? "bg-white text-teal-800 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {m === 1 ? "1m demo" : `${m}m`}
                  </button>
                ))}
              </div>

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRunning((r) => !r)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {running
                    ? lang === "te"
                      ? "ఆపండి"
                      : "Pause"
                    : lang === "te"
                      ? "ప్రారంభించు"
                      : "Start Timer"}
                </button>
                <button
                  type="button"
                  onClick={() => handlePreset(presetMinutes)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>
            </div>
          </SpatialCard>

          {/* 60-Second Guided Eye Reset */}
          <SpatialCard
            className="border-indigo-400/20 bg-gradient-to-br from-[#060b1e] via-[#0b1533] to-[#0f172a] p-6 text-white"
            variant="dark"
            maxTiltDeg={3.5}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Eye className="h-4 w-4 text-cyan-300" />
                {lang === "te" ? "60-సెకన్ల కంటి విశ్రాంతి వ్యాయామం" : "60-Second Guided Eye Reset"}
              </div>
              <span className="font-mono text-xs text-cyan-200">{resetSec} / 60s</span>
            </div>

            <div className="mt-5 flex flex-col items-center text-center">
              <div
                className={`flex h-32 w-32 items-center justify-center rounded-full border-2 transition-all duration-1000 ${
                  resetRunning ? "scale-105" : "scale-100"
                }`}
                style={{
                  borderColor: activeResetPhase.color,
                  boxShadow: `0 0 42px -10px ${activeResetPhase.color}`,
                }}
              >
                <span className="font-mono text-3xl font-bold text-white">
                  {Math.max(0, 60 - resetSec)}s
                </span>
              </div>

              <div className="mt-4 text-sm font-bold text-cyan-200">
                {lang === "te" ? activeResetPhase.titleTe : activeResetPhase.title}
              </div>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-300">
                {lang === "te" ? activeResetPhase.descTe : activeResetPhase.desc}
              </p>

              <div className="mt-4 flex gap-2">
                {RESET_PHASES.map((ph, i) => (
                  <span
                    key={ph.title}
                    className={`h-1.5 w-10 rounded-full transition-colors ${
                      activeResetIdx >= i && resetSec > 0 ? "bg-cyan-400" : "bg-white/20"
                    }`}
                  />
                ))}
              </div>

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (resetSec >= 60) setResetSec(0);
                    setResetRunning((r) => !r);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-5 py-2.5 text-xs font-semibold text-white hover:brightness-110"
                >
                  {resetRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {resetRunning
                    ? lang === "te"
                      ? "ఆపండి"
                      : "Pause"
                    : resetSec >= 60
                      ? lang === "te"
                        ? "మళ్లీ ప్రారంభించు"
                        : "Run Again"
                      : lang === "te"
                        ? "రిసెట్ ప్రారంభించు"
                        : "Start 60s Reset"}
                </button>
                {resetSec > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setResetRunning(false);
                      setResetSec(0);
                    }}
                    className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-medium text-white hover:bg-white/15"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </SpatialCard>
        </div>

        {/* Section 2: On-Device Webcam Blink-Rate Monitor */}
        <SpatialCard className="p-5 sm:p-6" disableTilt>
          <BlinkMonitor />
        </SpatialCard>

        {/* Section 3: Live Workspace Glare & Circadian Eye-Safety Scanner */}
        <SpatialCard className="p-5 sm:p-6" disableTilt>
          <EnvironmentScanner />
        </SpatialCard>
      </div>
    </SpatialBackdrop>
  );
}
