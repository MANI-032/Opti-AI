"use client";

import { useEffect, useRef, useState } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import { ArrowRight, Camera, CheckCircle2, Loader2, Ruler, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import {
  MAX_PD_HEAD_YAW_DEG,
  aggregatePdSamples,
  computeSingleFramePd,
  estimateHeadYawDeg,
  type PdMeasurementResult,
} from "@/lib/optics/pdMath";

const TARGET_SAMPLES = 25;

interface PdMeasurementProps {
  onComplete: (result: PdMeasurementResult) => void;
  onSkipStage: () => void;
}

export function PdMeasurement({ onComplete, onSkipStage }: PdMeasurementProps) {
  const { lang } = useLanguage();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<"loading" | "measuring" | "done" | "error">("loading");
  const [progressCount, setProgressCount] = useState(0);
  const [yawDeg, setYawDeg] = useState<number | null>(null);
  const [hint, setHint] = useState(
    lang === "te" ? "కెమెరా మొదలవుతోంది..." : "Starting camera…"
  );
  const [result, setResult] = useState<PdMeasurementResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let rafId: number | null = null;
    let stream: MediaStream | null = null;
    let landmarker: FaceLandmarker | null = null;
    let lastVideoTime = -1;
    const samples: Array<{
      binocularPdMm: number;
      monocularOdMm: number;
      monocularOsMm: number;
    }> = [];

    async function run() {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setStatus("error");
          setErrorMsg(
            lang === "te"
              ? "ఈ బ్రౌజర్‌లో కెమెరా అందుబాటులో లేదు."
              : "Camera unavailable in this browser."
          );
        }
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const vision = await import("@mediapipe/tasks-vision");
        const fileset = await vision.FilesetResolver.forVisionTasks("/mediapipe/wasm");
        landmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: "/mediapipe/models/face_landmarker.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
        }).catch(() =>
          vision.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: "/mediapipe/models/face_landmarker.task",
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numFaces: 1,
          })
        );

        if (cancelled) {
          landmarker.close();
          return;
        }
        setStatus("measuring");

        const loop = (now: number) => {
          if (cancelled || !video || !landmarker) return;
          if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            const res = landmarker.detectForVideo(video, now);
            const lm = res.faceLandmarks?.[0];
            if (lm && lm.length >= 478) {
              const vw = video.videoWidth || 640;
              const vh = video.videoHeight || 480;

              const p = (idx: number) => ({
                x: (lm[idx]?.x ?? 0) * vw,
                y: (lm[idx]?.y ?? 0) * vh,
              });

              const noseTip = p(1);
              const leftCheek = p(234);
              const rightCheek = p(454);
              const yaw = estimateHeadYawDeg(
                Math.abs(noseTip.x - leftCheek.x),
                Math.abs(rightCheek.x - noseTip.x)
              );
              setYawDeg(yaw);

              if (yaw >= MAX_PD_HEAD_YAW_DEG) {
                setHint(
                  lang === "te"
                    ? "ముఖాన్ని నేరుగా కెమెరా వైపు ఉంచండి"
                    : "Look straight at the camera"
                );
              } else {
                const lCenter = p(468);
                const rCenter = p(473);
                const ipdPx = Math.hypot(rCenter.x - lCenter.x, rCenter.y - lCenter.y);

                // Horizontal iris diameter left (469 <-> 471) and right (474 <-> 476)
                const lDiam = Math.hypot(p(469).x - p(471).x, p(469).y - p(471).y);
                const rDiam = Math.hypot(p(474).x - p(476).x, p(474).y - p(476).y);
                const avgIrisPx = (lDiam + rDiam) / 2;

                // Bridge midline x using landmark 168 (nasion/bridge)
                const bridge = p(168);
                const leftToNosePx = Math.abs(lCenter.x - bridge.x);
                const rightToNosePx = Math.abs(rCenter.x - bridge.x);

                const framePd = computeSingleFramePd({
                  interPupillaryPx: ipdPx,
                  irisDiameterPx: avgIrisPx,
                  leftToNosePx,
                  rightToNosePx,
                  headYawDeg: yaw,
                });

                if (framePd) {
                  samples.push(framePd);
                  setProgressCount(samples.length);
                  setHint(
                    lang === "te"
                      ? `సరిగ్గా ఉంది — కదలకుండా ఉండండి (${samples.length}/${TARGET_SAMPLES})`
                      : `Hold steady (${samples.length}/${TARGET_SAMPLES} stable frames)`
                  );
                  if (samples.length >= TARGET_SAMPLES) {
                    const agg = aggregatePdSamples(samples);
                    if (agg) {
                      setResult(agg);
                      setStatus("done");
                      stream?.getTracks().forEach((t) => t.stop());
                      landmarker?.close();
                      return;
                    }
                  }
                }
              }
            } else {
              setHint(
                lang === "te" ? "ముఖాన్ని మధ్యలో ఉంచండి" : "Center your face in the ring"
              );
            }
          }
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
      } catch {
        if (!cancelled) {
          setStatus("error");
          setErrorMsg(
            lang === "te"
              ? "కెమెరా అనుమతి నిరాకరించబడింది లేదా కెమెరా పనిచేయలేదు."
              : "Camera permission denied or initialization failed."
          );
        }
      }
    }

    void run();

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
      landmarker?.close();
    };
  }, [lang]);

  const pct = Math.min(100, Math.round((progressCount / TARGET_SAMPLES) * 100));

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white text-slate-900">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 sm:px-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white">
          <Ruler className="h-3.5 w-3.5 text-teal-300" />
          {lang === "te" ? "ప్యూపిల్లరీ డిస్టెన్స్ (PD) కొలత" : "Pupillary Distance (PD)"}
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
        {status !== "done" ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
              {lang === "te"
                ? "100% బ్రౌజర్‌లోనే · 25 స్థిరమైన ఫ్రేమ్‌లు"
                : "100% On-Device · Head Yaw < 6° Gated"}
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              {lang === "te"
                ? "కళ్ళ మధ్య దూరం (PD) కొలుస్తున్నాము"
                : "Measure Your Pupillary Distance"}
            </h2>
            <p className="mt-1.5 text-xs text-slate-600">
              {lang === "te"
                ? "కళ్ళద్దాలు ఉంటే తీసి నేరుగా కెమెరా వైపు చూడండి."
                : "Remove glasses if possible and look straight into the camera lens."}
            </p>

            <div className="relative mt-5 h-64 w-full max-w-sm overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 shadow-md">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full scale-x-[-1] object-cover"
              />
              <div
                className={`pointer-events-none absolute left-1/2 top-1/2 h-44 w-36 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition ${
                  yawDeg !== null && yawDeg < MAX_PD_HEAD_YAW_DEG
                    ? "border-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.45)]"
                    : "border-amber-400/90"
                }`}
              />
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-950/80 px-3 py-1 text-[11px] font-semibold text-white">
                {status === "loading" && (
                  <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />
                )}
                {errorMsg ?? hint}
              </div>
            </div>

            <div className="mt-4 h-2 w-full max-w-sm overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-teal-600 transition-all duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>

            {status === "error" && (
              <div className="mt-4 flex flex-col items-center gap-2 text-xs text-rose-700">
                <div className="inline-flex items-center gap-1.5">
                  <Camera className="h-4 w-4" />
                  <span>{errorMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={onSkipStage}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {lang === "te" ? "తదుపరి దశకు వెళ్లండి" : "Continue Without PD"}
                </button>
              </div>
            )}
          </>
        ) : (
          result && (
            <div className="w-full space-y-5 rounded-3xl border border-emerald-200 bg-emerald-50/60 p-6">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
                  {lang === "te" ? "PD కొలత పూర్తయింది" : "PD Captured"}
                </p>
                <div className="mt-2 font-mono text-4xl font-bold text-slate-900">
                  {result.binocularPdMm.toFixed(1)} mm
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  OD {result.monocularOdMm.toFixed(1)} mm · OS{" "}
                  {result.monocularOsMm.toFixed(1)} mm · ±{result.uncertaintyMm.toFixed(1)} mm
                </p>
              </div>

              <button
                type="button"
                onClick={() => onComplete(result)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <span>
                  {lang === "te" ? "సేవ్ చేసి ముందుకు వెళ్లండి" : "Save PD & Continue"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )
        )}
      </main>
    </div>
  );
}
