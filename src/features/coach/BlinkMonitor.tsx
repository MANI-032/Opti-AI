"use client";

import { useEffect, useRef, useState } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import {
  Camera,
  CameraOff,
  Eye,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  Square,
  Timer,
} from "lucide-react";
import {
  computeEyeAspectRatio,
  getBlendshapeScore,
} from "@/features/calibration/visionMath";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import {
  computeBlinkMetrics,
  createBlinkDetectorState,
  processBlinkSample,
  type BlinkMetrics,
} from "./blinkMath";

const MODEL_URL = "/mediapipe/models/face_landmarker.task";
const WASM_URL = "/mediapipe/wasm";
const SESSION_SECONDS = 60;

type MonitorMode = "idle" | "webcam-loading" | "webcam-running" | "timer-only" | "done" | "error";

export function BlinkMonitor() {
  const { lang } = useLanguage();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef(createBlinkDetectorState());
  const startTimeRef = useRef<number>(0);

  const [mode, setMode] = useState<MonitorMode>("idle");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [blinkFlash, setBlinkFlash] = useState(false);
  const [metrics, setMetrics] = useState<BlinkMetrics>(() =>
    computeBlinkMetrics([], 0)
  );

  const stopStreamAndTimer = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopStreamAndTimer();
    };
  }, []);

  // Main webcam + MediaPipe inference loop when webcam-running
  useEffect(() => {
    if (mode !== "webcam-running") return;
    let cancelled = false;
    let landmarker: FaceLandmarker | null = null;
    let rafId = 0;
    let lastFrameMs = 0;

    const boot = async () => {
      try {
        const vision = await import("@mediapipe/tasks-vision");
        const resolver = await vision.FilesetResolver.forVisionTasks(WASM_URL);
        landmarker = await vision.FaceLandmarker.createFromOptions(resolver, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
        });
      } catch {
        // CPU fallback if GPU delegate unsupported
        try {
          const vision = await import("@mediapipe/tasks-vision");
          const resolver = await vision.FilesetResolver.forVisionTasks(WASM_URL);
          landmarker = await vision.FaceLandmarker.createFromOptions(resolver, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
            runningMode: "VIDEO",
            numFaces: 1,
            outputFaceBlendshapes: true,
          });
        } catch {
          if (!cancelled) {
            stopStreamAndTimer();
            setErrorText(
              lang === "te"
                ? "కెమెరా AI మోడల్ లోడ్ కాలేదు — టైమర్ మోడ్ ఉపయోగించండి."
                : "Could not initialize local face tracker — use Timer-Only mode below."
            );
            setMode("error");
          }
          return;
        }
      }

      if (cancelled) {
        landmarker?.close();
        return;
      }

      startTimeRef.current = performance.now();
      detectorRef.current = createBlinkDetectorState();

      const loop = (now: number) => {
        if (cancelled) return;
        const elapsedMs = now - startTimeRef.current;

        if (elapsedMs >= SESSION_SECONDS * 1000) {
          setMetrics(
            computeBlinkMetrics(detectorRef.current.blinkTimestampsMs, SESSION_SECONDS * 1000)
          );
          stopStreamAndTimer();
          setMode("done");
          return;
        }

        if (now - lastFrameMs >= 42 && videoRef.current && videoRef.current.readyState >= 2) {
          lastFrameMs = now;
          try {
            const res = landmarker?.detectForVideo(videoRef.current, now);
            const blendshapes = res?.faceBlendshapes?.[0]?.categories;
            const landmarks = res?.faceLandmarks?.[0];
            if (blendshapes || landmarks) {
              const bL = blendshapes ? getBlendshapeScore(blendshapes, "eyeBlinkLeft") : null;
              const bR = blendshapes ? getBlendshapeScore(blendshapes, "eyeBlinkRight") : null;
              const vw = videoRef.current.videoWidth || 640;
              const vh = videoRef.current.videoHeight || 480;
              const earL = landmarks ? computeEyeAspectRatio(landmarks, "left", vw, vh) : null;
              const earR = landmarks ? computeEyeAspectRatio(landmarks, "right", vw, vh) : null;
              const earMean =
                earL !== null && earR !== null ? (earL + earR) / 2 : earL ?? earR;

              const out = processBlinkSample(detectorRef.current, {
                timestampMs: now,
                blinkLeft: bL,
                blinkRight: bR,
                earMean,
              });
              detectorRef.current = out.state;
              if (out.blinkDetected) {
                setBlinkFlash(true);
                window.setTimeout(() => setBlinkFlash(false), 180);
              }
            }
          } catch {
            // Skip occasional transient frame decode error
          }
          setMetrics(computeBlinkMetrics(detectorRef.current.blinkTimestampsMs, elapsedMs));
        }

        rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
    };

    void boot();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      landmarker?.close();
    };
  }, [mode, lang]);

  // Timer-Only mode fallback
  useEffect(() => {
    if (mode !== "timer-only") return;
    startTimeRef.current = performance.now();
    detectorRef.current = createBlinkDetectorState();

    const id = window.setInterval(() => {
      const elapsedMs = performance.now() - startTimeRef.current;
      if (elapsedMs >= SESSION_SECONDS * 1000) {
        setMetrics(
          computeBlinkMetrics(detectorRef.current.blinkTimestampsMs, SESSION_SECONDS * 1000)
        );
        setMode("done");
        window.clearInterval(id);
        return;
      }
      setMetrics(computeBlinkMetrics(detectorRef.current.blinkTimestampsMs, elapsedMs));
    }, 500);

    return () => window.clearInterval(id);
  }, [mode]);

  const handleStartWebcam = async () => {
    setErrorText(null);
    setMetrics(computeBlinkMetrics([], 0));
    setMode("webcam-loading");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setMode("webcam-running");
    } catch {
      setErrorText(
        lang === "te"
          ? "కెమెరా అనుమతి నిరాకరించబడింది — టైమర్ మోడ్ ఉపయోగించవచ్చు."
          : "Camera permission denied or unavailable — try Timer-Only mode below."
      );
      setMode("error");
    }
  };

  const handleManualBlinkTap = () => {
    if (mode !== "timer-only") return;
    const now = performance.now();
    detectorRef.current = {
      ...detectorRef.current,
      blinkTimestampsMs: [...detectorRef.current.blinkTimestampsMs, now],
    };
    setBlinkFlash(true);
    window.setTimeout(() => setBlinkFlash(false), 180);
    setMetrics(
      computeBlinkMetrics(
        detectorRef.current.blinkTimestampsMs,
        now - startTimeRef.current
      )
    );
  };

  const handleStop = () => {
    stopStreamAndTimer();
    if (metrics.elapsedSec >= 5) {
      setMode("done");
    } else {
      setMode("idle");
      setMetrics(computeBlinkMetrics([], 0));
    }
  };

  const toneStyles =
    metrics.strain.tone === "emerald"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : metrics.strain.tone === "amber"
        ? "border-amber-200 bg-amber-50 text-amber-900"
        : metrics.strain.tone === "rose"
          ? "border-rose-200 bg-rose-50 text-rose-900"
          : "border-slate-200 bg-slate-50 text-slate-700";

  const remainingSec = Math.max(0, SESSION_SECONDS - metrics.elapsedSec);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {lang === "te"
              ? "60-సెకన్ల లైవ్ రెప్ప వేగం & కంటి అలసట చెక్"
              : "60-Second Live Blink-Rate & Dry-Eye Check"}
          </h3>
          <p className="text-xs text-slate-500">
            {lang === "te"
              ? "వీడియో మొత్తం మీ డివైస్‌లోనే ప్రాసెస్ అవుతుంది — ఎక్కడికీ పంపబడదు."
              : "100% on-device MediaPipe blendshape tracking — zero video frames uploaded."}
          </p>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
          <Lock className="h-3 w-3" />
          Private
        </span>
      </div>

      {/* Live Video / Placeholder Stage */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 lg:col-span-7">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full scale-x-[-1] object-cover ${
              mode === "webcam-running" || mode === "webcam-loading" ? "opacity-100" : "opacity-0"
            }`}
          />

          {blinkFlash && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 border-4 border-emerald-400 bg-emerald-400/15"
            />
          )}

          {mode !== "webcam-running" && mode !== "webcam-loading" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white">
              {mode === "timer-only" ? (
                <>
                  <Timer className="h-10 w-10 text-cyan-300" />
                  <p className="mt-2 font-mono text-4xl font-bold">{remainingSec}s</p>
                  <p className="mt-1 text-xs text-slate-300">
                    {lang === "te"
                      ? "ప్రతిసారి రెప్ప వేసినప్పుడు కింది బటన్ నొక్కండి"
                      : "Timer-Only Mode — tap below each time you blink naturally"}
                  </p>
                  <button
                    type="button"
                    onClick={handleManualBlinkTap}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition active:scale-95"
                  >
                    <Eye className="h-4 w-4" />
                    {lang === "te" ? "రెప్ప వేశాను (+1)" : "Count Blink (+1)"}
                  </button>
                </>
              ) : mode === "error" ? (
                <>
                  <CameraOff className="h-9 w-9 text-amber-400" />
                  <p className="mt-2 max-w-xs text-xs text-slate-300">{errorText}</p>
                </>
              ) : (
                <>
                  <Eye className="h-10 w-10 text-cyan-400" />
                  <p className="mt-2 text-sm font-semibold">
                    {mode === "done"
                      ? lang === "te"
                        ? "చెక్ పూర్తయింది!"
                        : "60-Second Check Complete"
                      : lang === "te"
                        ? "మీ సహజ రెప్ప వేగాన్ని తెలుసుకోండి"
                        : "Measure Your Natural Blink Rate"}
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-slate-400">
                    {lang === "te"
                      ? "ఆరోగ్యకరమైన స్థాయి: నిమిషానికి 15–22 రెప్పలు"
                      : "Healthy screen cadence: 15–22 blinks per minute (BPM)."}
                  </p>
                </>
              )}
            </div>
          )}

          {mode === "webcam-loading" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 text-white">
              <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
              <p className="mt-2 text-xs text-slate-300">Starting local MediaPipe tracker…</p>
            </div>
          )}

          {mode === "webcam-running" && (
            <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between text-xs font-semibold">
              <span className="rounded-full bg-slate-950/75 px-3 py-1 font-mono text-white backdrop-blur">
                {remainingSec}s left
              </span>
              <span
                className={`rounded-full px-3 py-1 backdrop-blur ${
                  blinkFlash
                    ? "bg-emerald-500 text-white"
                    : "bg-slate-950/75 text-cyan-200"
                }`}
              >
                {metrics.blinkCount} {lang === "te" ? "రెప్పలు" : "blinks"}
              </span>
            </div>
          )}
        </div>

        {/* Metrics Readout */}
        <div className="flex flex-col justify-between gap-3 lg:col-span-5">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">
                {lang === "te" ? "రెప్పలు / నిమిషానికి" : "Blinks / Min (BPM)"}
              </div>
              <div className="mt-1 font-mono text-3xl font-bold text-slate-900">
                {metrics.elapsedSec >= 3 ? metrics.bpm : "—"}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">
                {lang === "te" ? "సగటు విరామం" : "Avg Interval"}
              </div>
              <div className="mt-1 font-mono text-3xl font-bold text-slate-900">
                {metrics.avgIntervalSec !== null ? `${metrics.avgIntervalSec}s` : "—"}
              </div>
            </div>
          </div>

          <div className={`rounded-2xl border p-4 ${toneStyles}`}>
            <div className="text-xs font-bold">
              {lang === "te" ? metrics.strain.labelTe : metrics.strain.label}
            </div>
            <p className="mt-1 text-xs leading-relaxed opacity-90">
              {lang === "te" ? metrics.strain.guidanceTe : metrics.strain.guidance}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {mode === "webcam-running" || mode === "timer-only" ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
              >
                <Square className="h-3.5 w-3.5" />
                {lang === "te" ? "ఆపండి" : "Stop & Score"}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleStartWebcam()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  {mode === "done" ? (
                    <RotateCcw className="h-3.5 w-3.5" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  {lang === "te" ? "కెమెరాతో ప్రారంభించు" : "Start Webcam Check"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorText(null);
                    setMetrics(computeBlinkMetrics([], 0));
                    setMode("timer-only");
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {lang === "te" ? "టైమర్ మోడ్" : "Timer-Only"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
