"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import {
  Activity,
  Camera,
  CheckCircle2,
  MousePointerClick,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
} from "lucide-react";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import { playCalibrationLock, playUiTick } from "@/lib/audio/spatialAudio";
import {
  CALIBRATION_TARGETS_5PT,
  analyzePursuitTrajectory,
  computePursuitTarget,
  fitAffineGazeModel,
  predictGazePoint,
  type AffineGazeModel,
  type GazeCalibrationSample,
  type PursuitMetrics,
  type PursuitSample,
} from "@/lib/eyetrack/gazeMath";

type LabPhase = "intro" | "calibrating" | "pursuit" | "results";
type TrackingMode = "webcam" | "demo";

const PURSUIT_DURATION_MS = 18000;
const CALIBRATION_PER_STAR_MS = 1500;
const FACE_MODEL_URL = "/mediapipe/models/face_landmarker.task";
const WASM_BASE_URL = "/mediapipe/wasm";

function getIrisRatio(landmarks: Array<{ x: number; y: number }>): {
  x: number;
  y: number;
} | null {
  // Average left & right eye normalized iris position within eye box
  const lIris = landmarks[468];
  const lOuter = landmarks[33];
  const lInner = landmarks[133];
  const lTop = landmarks[159];
  const lBot = landmarks[145];

  const rIris = landmarks[473];
  const rInner = landmarks[362];
  const rOuter = landmarks[263];
  const rTop = landmarks[386];
  const rBot = landmarks[374];

  if (
    !lIris ||
    !lOuter ||
    !lInner ||
    !lTop ||
    !lBot ||
    !rIris ||
    !rInner ||
    !rOuter ||
    !rTop ||
    !rBot
  ) {
    return null;
  }

  const lW = Math.max(0.001, Math.abs(lInner.x - lOuter.x));
  const lH = Math.max(0.001, Math.abs(lBot.y - lTop.y));
  const rW = Math.max(0.001, Math.abs(rOuter.x - rInner.x));
  const rH = Math.max(0.001, Math.abs(rBot.y - rTop.y));

  // Mirror X because webcam preview is horizontally flipped naturally
  const lRx = 1 - (lIris.x - Math.min(lOuter.x, lInner.x)) / lW;
  const rRx = 1 - (rIris.x - Math.min(rInner.x, rOuter.x)) / rW;
  const lRy = (lIris.y - Math.min(lTop.y, lBot.y)) / lH;
  const rRy = (rIris.y - Math.min(rTop.y, rBot.y)) / rH;

  return {
    x: (lRx + rRx) / 2,
    y: (lRy + rRy) / 2,
  };
}

export function EyeTrackLab() {
  const [phase, setPhase] = useState<LabPhase>("intro");
  const [mode, setMode] = useState<TrackingMode>("demo");
  const [camStatus, setCamStatus] = useState<string>("");
  const [calStarIdx, setCalStarIdx] = useState(0);
  const [pursuitProgress, setPursuitProgress] = useState(0);
  const [orbPos, setOrbPos] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const [liveGaze, setLiveGaze] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const [metrics, setMetrics] = useState<PursuitMetrics | null>(null);
  const [pursuitSamples, setPursuitSamples] = useState<PursuitSample[]>([]);
  const [calRmse, setCalRmse] = useState<number>(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const pointerNormRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const irisNormRef = useRef<{ x: number; y: number } | null>(null);
  const calSamplesRef = useRef<GazeCalibrationSample[]>([]);
  const modelRef = useRef<AffineGazeModel | null>(null);
  const recordedRef = useRef<PursuitSample[]>([]);
  const trajectoryCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const heatmapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (landmarkerRef.current) {
      try {
        landmarkerRef.current.close();
      } catch {
        // Ignore close errors
      }
      landmarkerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stopCamera();
    };
  }, [stopCamera]);

  const startWebcam = useCallback(async (): Promise<boolean> => {
    try {
      setCamStatus("Loading on-device MediaPipe iris tracker…");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      const vid = videoRef.current;
      if (vid) {
        vid.srcObject = stream;
        await vid.play();
      }

      const vision = await import("@mediapipe/tasks-vision");
      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_BASE_URL);
      const fl = await vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: "GPU" },
        runningMode: "VIDEO",
        numFaces: 1,
        outputFaceBlendshapes: false,
      });
      landmarkerRef.current = fl;
      setCamStatus("Camera active — 100% local processing");
      return true;
    } catch {
      stopCamera();
      setCamStatus("Camera unavailable — switched to Demo Pointer Mode.");
      return false;
    }
  }, [stopCamera]);

  const startLab = async (chosenMode: TrackingMode) => {
    playUiTick();
    calSamplesRef.current = [];
    recordedRef.current = [];
    setMetrics(null);
    setPursuitSamples([]);
    setCalStarIdx(0);
    setPursuitProgress(0);

    if (chosenMode === "webcam") {
      const ok = await startWebcam();
      setMode(ok ? "webcam" : "demo");
    } else {
      stopCamera();
      setMode("demo");
      setCamStatus("Interactive Pointer Simulation Mode");
    }
    setPhase("calibrating");
  };

  // Sample webcam iris continuously while calibrating or pursuing
  useEffect(() => {
    if (mode !== "webcam" || (phase !== "calibrating" && phase !== "pursuit")) return;
    let cancelled = false;
    let lastTs = -1;

    const tick = () => {
      if (cancelled) return;
      const vid = videoRef.current;
      const fl = landmarkerRef.current;
      if (vid && fl && vid.readyState >= 2) {
        const now = performance.now();
        if (now - lastTs > 35) {
          lastTs = now;
          try {
            const res = fl.detectForVideo(vid, now);
            const lm = res.faceLandmarks?.[0];
            if (lm) {
              const ratio = getIrisRatio(lm);
              if (ratio) irisNormRef.current = ratio;
            }
          } catch {
            // Skip single frame glitch
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [mode, phase]);

  // 5-Point Starlight Calibration sequencer
  useEffect(() => {
    if (phase !== "calibrating") return;
    let star = 0;
    const starStart = performance.now();

    const interval = window.setInterval(() => {
      const target = CALIBRATION_TARGETS_5PT[star];
      if (!target) return;
      const elapsed = performance.now() - starStart - star * CALIBRATION_PER_STAR_MS;

      // Capture steady middle/final window after user saccades onto star
      if (elapsed > 450) {
        const sampleInput =
          mode === "webcam" && irisNormRef.current
            ? irisNormRef.current
            : pointerNormRef.current;
        calSamplesRef.current.push({
          irisX: sampleInput.x,
          irisY: sampleInput.y,
          targetX: target.x,
          targetY: target.y,
        });
      }

      if (elapsed >= CALIBRATION_PER_STAR_MS) {
        star++;
        if (star >= CALIBRATION_TARGETS_5PT.length) {
          window.clearInterval(interval);
          const fitted = fitAffineGazeModel(calSamplesRef.current);
          modelRef.current = fitted;
          setCalRmse(fitted.rmse);
          playCalibrationLock();
          setPhase("pursuit");
        } else {
          playUiTick();
          setCalStarIdx(star);
        }
      }
    }, 60);

    return () => window.clearInterval(interval);
  }, [phase, mode]);

  // 18-second Smooth Pursuit Orbital Test
  useEffect(() => {
    if (phase !== "pursuit") return;
    const started = performance.now();
    recordedRef.current = [];

    const id = window.setInterval(() => {
      const elapsed = performance.now() - started;
      const prog = Math.min(1, elapsed / PURSUIT_DURATION_MS);
      const target = computePursuitTarget(prog);
      setOrbPos({ x: target.x, y: target.y });
      setPursuitProgress(prog);

      const rawInput =
        mode === "webcam" && irisNormRef.current
          ? irisNormRef.current
          : pointerNormRef.current;
      const predicted = modelRef.current
        ? predictGazePoint(modelRef.current, rawInput.x, rawInput.y)
        : rawInput;
      setLiveGaze(predicted);

      recordedRef.current.push({
        timestampMs: elapsed,
        targetX: target.x,
        targetY: target.y,
        gazeX: predicted.x,
        gazeY: predicted.y,
      });

      if (prog >= 1) {
        window.clearInterval(id);
        const finalSamples = [...recordedRef.current];
        const summary = analyzePursuitTrajectory(finalSamples);
        setPursuitSamples(finalSamples);
        setMetrics(summary);
        stopCamera();
        playCalibrationLock();
        setPhase("results");
      }
    }, 45);

    return () => window.clearInterval(id);
  }, [phase, mode, stopCamera]);

  // Render Trajectory Overlay & Fixation Heatmap Canvases in Results
  useEffect(() => {
    if (phase !== "results" || pursuitSamples.length < 2) return;

    const tc = trajectoryCanvasRef.current;
    if (tc) {
      const ctx = tc.getContext("2d");
      if (ctx) {
        const w = tc.width;
        const h = tc.height;
        ctx.fillStyle = "#040814";
        ctx.fillRect(0, 0, w, h);

        // Subtle grid
        ctx.strokeStyle = "rgba(255,255,255,0.06)";
        ctx.lineWidth = 1;
        for (let gx = 1; gx < 6; gx++) {
          ctx.beginPath();
          ctx.moveTo((gx * w) / 6, 0);
          ctx.lineTo((gx * w) / 6, h);
          ctx.stroke();
        }
        for (let gy = 1; gy < 4; gy++) {
          ctx.beginPath();
          ctx.moveTo(0, (gy * h) / 4);
          ctx.lineTo(w, (gy * h) / 4);
          ctx.stroke();
        }

        // Target path (Champagne Gold)
        ctx.strokeStyle = "#E2C275";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        pursuitSamples.forEach((s, idx) => {
          if (idx === 0) ctx.moveTo(s.targetX * w, s.targetY * h);
          else ctx.lineTo(s.targetX * w, s.targetY * h);
        });
        ctx.stroke();

        // Live Gaze path (Starlight Cyan)
        ctx.strokeStyle = "#38BDF8";
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        pursuitSamples.forEach((s, idx) => {
          if (idx === 0) ctx.moveTo(s.gazeX * w, s.gazeY * h);
          else ctx.lineTo(s.gazeX * w, s.gazeY * h);
        });
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    const hc = heatmapCanvasRef.current;
    if (hc) {
      const ctx = hc.getContext("2d");
      if (ctx) {
        const w = hc.width;
        const h = hc.height;
        ctx.fillStyle = "#040814";
        ctx.fillRect(0, 0, w, h);

        for (const s of pursuitSamples) {
          // Plot radial residual error heatmap centered in screen space
          const dx = (s.gazeX - s.targetX) * 2.4;
          const dy = (s.gazeY - s.targetY) * 2.4;
          const px = (0.5 + dx) * w;
          const py = (0.5 + dy) * h;
          const g = ctx.createRadialGradient(px, py, 1, px, py, 24);
          g.addColorStop(0, "rgba(56,189,248,0.22)");
          g.addColorStop(0.5, "rgba(226,194,117,0.08)");
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, 24, 0, Math.PI * 2);
          ctx.fill();
        }

        // Bulls-eye crosshair
        ctx.strokeStyle = "rgba(226,194,117,0.5)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 24, 0, Math.PI * 2);
        ctx.arc(w / 2, h / 2, 56, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }, [phase, pursuitSamples]);

  const handleStagePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerNormRef.current = {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const activeStar = CALIBRATION_TARGETS_5PT[calStarIdx] ?? CALIBRATION_TARGETS_5PT[0]!;

  return (
    <div className="space-y-6">
      <video ref={videoRef} playsInline muted className="hidden" />

      {phase === "intro" && (
        <SpatialCard className="p-6 sm:p-8" disableTilt>
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#7DD3FC]">
                <Target className="h-3.5 w-3.5" />
                5-Point Affine Calibration + 18s Lissajous Pursuit
              </div>
              <h2 className="font-display mt-3 text-2xl font-semibold text-[#F8FAFC]">
                Measure Smooth Pursuit &amp; Gaze Stability
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                Follow 5 golden calibration stars (~8s), then smoothly track an orbital
                starlight orb along a horizontal sweep and figure-8 Lissajous path (18s).
                All MediaPipe iris processing stays strictly inside your browser.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:min-w-[240px]">
              <button
                type="button"
                onClick={() => void startLab("webcam")}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2C275]/55 bg-gradient-to-r from-[#F8FAFC] via-[#F1E8D0] to-[#E2C275] px-5 py-3 text-sm font-semibold text-[#050814] shadow-lg transition hover:brightness-105"
              >
                <Camera className="h-4 w-4" />
                Start Webcam Gaze Lab
              </button>
              <button
                type="button"
                onClick={() => void startLab("demo")}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/[0.14] bg-white/[0.06] px-5 py-2.5 text-xs font-semibold text-[#E2E8F0] transition hover:bg-white/[0.11]"
              >
                <MousePointerClick className="h-4 w-4 text-[#38BDF8]" />
                Interactive Demo Mode (Mouse / Touch)
              </button>
            </div>
          </div>
          {camStatus && (
            <p className="mt-4 text-xs text-[#7DD3FC]">{camStatus}</p>
          )}
        </SpatialCard>
      )}

      {(phase === "calibrating" || phase === "pursuit") && (
        <div
          ref={stageRef}
          onPointerMove={handleStagePointer}
          className="relative h-[460px] w-full overflow-hidden rounded-3xl border border-white/[0.14] bg-gradient-to-b from-[#03050C] via-[#070C1B] to-[#03050C] shadow-2xl sm:h-[520px]"
        >
          {/* Top HUD */}
          <div className="pointer-events-none flex items-center justify-between px-5 py-3.5 text-xs">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E2C275]/35 bg-[#070C1B]/85 px-3 py-1 font-semibold text-[#F3D796]">
              <Sparkles className="h-3.5 w-3.5" />
              {phase === "calibrating"
                ? `Star Calibration ${calStarIdx + 1} / 5 — ${activeStar.label}`
                : `Smooth Pursuit · ${Math.round(pursuitProgress * 100)}%`}
            </span>
            <span className="rounded-full border border-white/10 bg-[#070C1B]/80 px-3 py-1 font-mono text-[11px] text-[#94A3B8]">
              {mode === "webcam" ? "Live Iris Tracking" : "Move cursor / finger over target"}
            </span>
          </div>

          {phase === "calibrating" && (
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
              style={{
                left: `${activeStar.x * 100}%`,
                top: `${activeStar.y * 100}%`,
              }}
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#E2C275]/60 bg-[#E2C275]/15 shadow-[0_0_40px_rgba(226,194,117,0.55)]">
                <div className="h-4 w-4 animate-ping rounded-full bg-[#E2C275]" />
                <div className="absolute h-3.5 w-3.5 rounded-full bg-[#F8FAFC] shadow-[0_0_16px_#E2C275]" />
              </div>
            </div>
          )}

          {phase === "pursuit" && (
            <>
              {/* Target Orb */}
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${orbPos.x * 100}%`,
                  top: `${orbPos.y * 100}%`,
                }}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#E2C275]/75 bg-[#E2C275]/20 shadow-[0_0_38px_rgba(226,194,117,0.6)]">
                  <div className="h-4 w-4 rounded-full bg-[#F8FAFC]" />
                </div>
              </div>

              {/* Subtle Live Predicted Gaze Cursor */}
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#38BDF8]/80 bg-[#38BDF8]/25 shadow-[0_0_16px_rgba(56,189,248,0.6)]"
                style={{
                  width: 18,
                  height: 18,
                  left: `${liveGaze.x * 100}%`,
                  top: `${liveGaze.y * 100}%`,
                }}
              />
            </>
          )}
        </div>
      )}

      {phase === "results" && metrics && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SpatialCard className="p-4" maxTiltDeg={3}>
              <div className="text-[11px] font-medium text-[#94A3B8]">
                Pursuit Accuracy
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#E2C275]">
                {metrics.accuracyPct}%
              </div>
              <div className="text-[11px] text-[#6EE7B7]">{metrics.band}</div>
            </SpatialCard>
            <SpatialCard className="p-4" maxTiltDeg={3}>
              <div className="text-[11px] font-medium text-[#94A3B8]">
                Mean Tracking Error
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#38BDF8]">
                {metrics.meanErrorDeg.toFixed(1)}°
              </div>
              <div className="text-[11px] text-[#94A3B8]">
                Cal RMSE {(calRmse * 100).toFixed(1)}%
              </div>
            </SpatialCard>
            <SpatialCard className="p-4" maxTiltDeg={3}>
              <div className="text-[11px] font-medium text-[#94A3B8]">
                Fixation Stability
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#F8FAFC]">
                {metrics.fixationStabilityScore}/100
              </div>
              <div className="text-[11px] text-[#94A3B8]">Radial dispersion</div>
            </SpatialCard>
            <SpatialCard className="p-4" maxTiltDeg={3}>
              <div className="text-[11px] font-medium text-[#94A3B8]">
                Saccadic Intrusions
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#C4B5FD]">
                {metrics.saccadicIntrusionCount}
              </div>
              <div className="text-[11px] text-[#94A3B8]">
                {metrics.sampleCount} samples ({mode})
              </div>
            </SpatialCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <SpatialCard className="p-5" disableTilt>
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                  <Activity className="h-4 w-4 text-[#38BDF8]" />
                  Gaze vs. Target Trajectory Overlay
                </h3>
                <span className="flex items-center gap-3 text-[10px] text-[#94A3B8]">
                  <span className="text-[#E2C275]">● Target</span>
                  <span className="text-[#38BDF8]">● Gaze</span>
                </span>
              </div>
              <canvas
                ref={trajectoryCanvasRef}
                width={640}
                height={360}
                className="mt-3 w-full rounded-xl border border-white/[0.09]"
              />
            </SpatialCard>

            <SpatialCard className="p-5" disableTilt>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <CheckCircle2 className="h-4 w-4 text-[#E2C275]" />
                Fixation Stability Heatmap
              </h3>
              <canvas
                ref={heatmapCanvasRef}
                width={640}
                height={360}
                className="mt-3 w-full rounded-xl border border-white/[0.09]"
              />
            </SpatialCard>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-start gap-2 rounded-xl border border-[#E2C275]/35 bg-[#E2C275]/[0.08] px-4 py-2.5 text-xs text-[#F3D796]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#E2C275]" />
              <span>
                <strong>Ocular Motor &amp; Visual Tracking Wellness Lab</strong> — Not a
                Neurological or Medical Diagnosis.
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPhase("intro")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.06] px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:bg-white/[0.11]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Run Another Session
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
