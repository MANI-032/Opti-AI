"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Camera, CameraOff, Moon, ShieldCheck, Sun } from "lucide-react";
import {
  evaluateWorkspaceEnvironment,
  sampleFrameLighting,
} from "@/lib/optics/environmentScore";

const emptySubscribe = () => () => {};

/**
 * Live Ambient Workspace Glare & Circadian Blue-Light Eye-Safety Scanner.
 * 100% client-side BT.709 analysis with instant manual-slider fallback when camera is off.
 */
export function EnvironmentScanner() {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [camActive, setCamActive] = useState(false);
  const [camNote, setCamNote] = useState<string | null>(null);
  const [meanLuma, setMeanLuma] = useState(128);
  const [glareRatio, setGlareRatio] = useState(0.02);
  const [hourOverride, setHourOverride] = useState<number | null>(null);
  const hourOfDay = hourOverride ?? (isClient ? new Date().getHours() : 14);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
        streamRef.current = null;
      }
    };
  }, []);

  const toggleCam = async () => {
    if (camActive) {
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
        streamRef.current = null;
      }
      setCamActive(false);
      setCamNote("Camera stopped — using manual sliders.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false,
      });
      streamRef.current = stream;
      const vid = videoRef.current;
      if (vid) {
        vid.srcObject = stream;
        await vid.play();
      }
      setCamActive(true);
      setCamNote("Live BT.709 ambient glare scan active (0 uploads).");
    } catch {
      setCamActive(false);
      setCamNote("Camera blocked — adjust lighting sliders manually below.");
    }
  };

  useEffect(() => {
    if (!camActive) return;
    const id = window.setInterval(() => {
      const vid = videoRef.current;
      const c = canvasRef.current;
      if (!vid || !c || vid.readyState < 2) return;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(vid, 0, 0, c.width, c.height);
      const frame = ctx.getImageData(0, 0, c.width, c.height);
      const stats = sampleFrameLighting(frame.data);
      setMeanLuma(Math.round(stats.meanLuma));
      setGlareRatio(stats.glareClippedRatio);
    }, 550);
    return () => window.clearInterval(id);
  }, [camActive]);

  const result = useMemo(
    () =>
      evaluateWorkspaceEnvironment({
        meanLuma,
        glareClippedRatio: glareRatio,
        hourOfDay,
      }),
    [meanLuma, glareRatio, hourOfDay]
  );

  const scoreTone =
    result.band === "Optimal"
      ? "text-[#6EE7B7] border-emerald-400/35 bg-emerald-500/12"
      : result.band === "Caution"
        ? "text-[#F3D796] border-[#E2C275]/35 bg-[#E2C275]/12"
        : "text-[#FDA4AF] border-rose-400/35 bg-rose-500/12";

  return (
    <div className="space-y-4">
      <video ref={videoRef} playsInline muted className="hidden" />
      <canvas ref={canvasRef} width={96} height={72} className="hidden" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#F8FAFC]">
            <Sun className="h-4 w-4 text-[#E2C275]" />
            Workspace Glare &amp; Circadian Eye-Safety Scanner
          </h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            BT.709 ambient luminance, highlight clipping glare %, and circadian blue-light check.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void toggleCam()}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
            camActive
              ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
              : "border-white/[0.14] bg-white/[0.06] text-[#F8FAFC] hover:border-[#E2C275]/45"
          }`}
        >
          {camActive ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
          {camActive ? "Stop Live Scan" : "Scan Room Lighting"}
        </button>
      </div>

      {camNote && <p className="text-[11px] text-[#7DD3FC]">{camNote}</p>}

      <div className="grid gap-4 md:grid-cols-12">
        {/* Safety Score Summary */}
        <div className="space-y-3 md:col-span-5">
          <div className={`rounded-2xl border p-4 ${scoreTone}`}>
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-85">
              Workspace Eye-Safety Score
            </div>
            <div className="mt-1 font-mono text-3xl font-bold">
              {result.score}/100
            </div>
            <div className="mt-0.5 text-xs font-semibold">{result.band}</div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-white/[0.1] bg-white/[0.04] p-3">
              <div className="text-[10px] text-[#94A3B8]">Glare Clipping</div>
              <div className="mt-0.5 font-mono text-base font-bold text-[#F8FAFC]">
                {result.glarePercent}%
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.1] bg-white/[0.04] p-3">
              <div className="flex items-center gap-1 text-[10px] text-[#94A3B8]">
                <Moon className="h-3 w-3" /> Circadian
              </div>
              <div className="mt-0.5 text-xs font-semibold text-[#F3D796]">
                {result.circadianRisk}
              </div>
            </div>
          </div>
        </div>

        {/* Sliders & Actionable Fixes */}
        <div className="space-y-3.5 md:col-span-7">
          <div>
            <div className="flex justify-between text-xs text-[#CBD5E1]">
              <span>Ambient Luminance (BT.709)</span>
              <span className="font-mono text-[#E2C275]">{meanLuma} / 255</span>
            </div>
            <input
              type="range"
              min={0}
              max={255}
              value={meanLuma}
              onChange={(e) => setMeanLuma(Number(e.target.value))}
              aria-label="Ambient room luminance"
              className="cal-slider mt-1.5 w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-[#CBD5E1]">
              <span>Highlight Glare (%)</span>
              <span className="font-mono text-[#38BDF8]">{(glareRatio * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              value={Math.round(glareRatio * 100)}
              onChange={(e) => setGlareRatio(Number(e.target.value) / 100)}
              aria-label="Highlight glare clipping percentage"
              className="cal-slider mt-1.5 w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-[#CBD5E1]">
              <span>Local Hour of Day</span>
              <span className="font-mono text-[#C4B5FD]">
                {String(hourOfDay).padStart(2, "0")}:00
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={23}
              value={hourOfDay}
              onChange={(e) => setHourOverride(Number(e.target.value))}
              aria-label="Local hour of day for circadian blue-light check"
              className="cal-slider mt-1.5 w-full"
            />
          </div>

          <ul className="space-y-1.5 rounded-xl border border-white/[0.09] bg-white/[0.03] p-3 text-xs text-[#CBD5E1]">
            {result.tips.map((tip) => (
              <li key={tip} className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
