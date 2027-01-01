"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import { Camera, CameraOff, Download, Loader2, RotateCcw } from "lucide-react";
import {
  FRAME_STYLE_LABELS,
  classifyFaceShape,
  type FaceShapeAnalysis,
  type FrameStyleId,
} from "@/lib/tryon/faceFitMath";
import { useSpatialMode } from "@/lib/three/SpatialProvider";
import {
  buildProceduralGlasses,
  type FrameColorId,
  type LensCoatingId,
} from "./frameModels3d";

const MODEL_URL = "/mediapipe/models/face_landmarker.task";
const WASM_URL = "/mediapipe/wasm";

interface ArTryOnStageProps {
  styleId: FrameStyleId;
  colorId: FrameColorId;
  coatingId: LensCoatingId;
  frameNotation: string;
  pdMm: number;
  onFaceShapeDetected: (analysis: FaceShapeAnalysis) => void;
}

export function ArTryOnStage({
  styleId,
  colorId,
  coatingId,
  frameNotation,
  pdMm,
  onFaceShapeDetected,
}: ArTryOnStageProps) {
  const { is3DEnabled } = useSpatialMode();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [arActive, setArActive] = useState(false);
  const [arLoading, setArLoading] = useState(false);
  const [arError, setArError] = useState<string | null>(null);
  const [snapNote, setSnapNote] = useState<string | null>(null);

  const poseRef = useRef({
    tx: 0,
    ty: 0,
    tz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    scale: 1.0,
    detected: false,
  });
  const arActiveRef = useRef(false);
  const onShapeRef = useRef(onFaceShapeDetected);

  useEffect(() => {
    arActiveRef.current = arActive;
  }, [arActive]);
  useEffect(() => {
    onShapeRef.current = onFaceShapeDetected;
  }, [onFaceShapeDetected]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setArActive(false);
    setArLoading(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // Three.js WebGL stage (renders either studio pedestal turntable OR AR camera overlay)
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true, // enables crisp Snap AR Try-On PNG export
      });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1.5, 0.1, 60);
    camera.position.set(0, 0.25, 4.4);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xe2e8f0, 0.95));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(4, 5, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.25);
    rim.position.set(-5, -2, -4);
    scene.add(rim);

    // Subtle studio pedestal ring shown when webcam AR is off
    const ringGeo = new THREE.TorusGeometry(1.55, 0.016, 12, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.35,
    });
    const pedestalRing = new THREE.Mesh(ringGeo, ringMat);
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = -0.82;
    scene.add(pedestalRing);

    const glassesHolder = new THREE.Group();
    scene.add(glassesHolder);

    const built = buildProceduralGlasses(styleId, colorId, coatingId);
    glassesHolder.add(built.group);

    const updateSize = () => {
      const w = Math.max(260, wrapper.clientWidth);
      const h = Math.max(220, wrapper.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(wrapper);

    // Orbit dragging in Studio Showcase mode
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let yaw = 0.28;
    let pitch = 0.08;
    const onDown = (e: PointerEvent) => {
      if (arActiveRef.current) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging || arActiveRef.current) return;
      yaw += (e.clientX - lastX) * 0.01;
      pitch = Math.max(-0.55, Math.min(0.55, pitch + (e.clientY - lastY) * 0.008));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };
    wrapper.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    let rafId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      if (arActiveRef.current && poseRef.current.detected) {
        pedestalRing.visible = false;
        const p = poseRef.current;
        glassesHolder.position.x += (p.tx - glassesHolder.position.x) * 0.28;
        glassesHolder.position.y += (p.ty - glassesHolder.position.y) * 0.28;
        glassesHolder.position.z = 0;
        glassesHolder.rotation.x += (p.rx - glassesHolder.rotation.x) * 0.25;
        glassesHolder.rotation.y += (p.ry - glassesHolder.rotation.y) * 0.25;
        glassesHolder.rotation.z += (p.rz - glassesHolder.rotation.z) * 0.25;
        const s = glassesHolder.scale.x + (p.scale - glassesHolder.scale.x) * 0.25;
        glassesHolder.scale.set(s, s, s);
      } else {
        pedestalRing.visible = !arActiveRef.current;
        pedestalRing.rotation.z = t * 0.22;
        if (!dragging && is3DEnabled) yaw += 0.0055;
        glassesHolder.position.lerp(new THREE.Vector3(0, 0.08 + Math.sin(t * 1.4) * 0.04, 0), 0.12);
        glassesHolder.rotation.x += (pitch - glassesHolder.rotation.x) * 0.1;
        glassesHolder.rotation.y += (yaw - glassesHolder.rotation.y) * 0.1;
        glassesHolder.rotation.z *= 0.88;
        glassesHolder.scale.lerp(new THREE.Vector3(1.12, 1.12, 1.12), 0.1);
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      wrapper.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      built.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
    };
  }, [styleId, colorId, coatingId, is3DEnabled]);

  // MediaPipe FaceLandmarker AR tracking loop
  useEffect(() => {
    if (!arActive) return;
    let cancelled = false;
    let landmarker: FaceLandmarker | null = null;
    let rafId = 0;
    let lastMs = 0;
    let shapeReported = false;

    const boot = async () => {
      try {
        const vision = await import("@mediapipe/tasks-vision");
        const resolver = await vision.FilesetResolver.forVisionTasks(WASM_URL);
        landmarker = await vision.FaceLandmarker.createFromOptions(resolver, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
          runningMode: "VIDEO",
          numFaces: 1,
        });
      } catch {
        if (!cancelled) {
          stopCamera();
          setArError("Could not start local AR tracker — enjoy the 3D Showcase turntable.");
        }
        return;
      }

      const loop = (now: number) => {
        if (cancelled) return;
        if (now - lastMs >= 33 && videoRef.current && videoRef.current.readyState >= 2) {
          lastMs = now;
          try {
            const res = landmarker?.detectForVideo(videoRef.current, now);
            const lm = res?.faceLandmarks?.[0];
            if (lm && lm[168] && lm[33] && lm[263] && lm[10] && lm[152]) {
              // Mirror X because video is mirrored scale-x-[-1]
              const bridge = lm[168];
              const leftOuter = lm[33];
              const rightOuter = lm[263];

              const dxEye = rightOuter.x - leftOuter.x;
              const dyEye = rightOuter.y - leftOuter.y;
              const eyeSpan = Math.hypot(dxEye, dyEye);

              poseRef.current = {
                tx: (0.5 - bridge.x) * 3.8,
                ty: (0.5 - bridge.y) * 2.55,
                tz: 0,
                rx: 0.05,
                ry: lm[1] ? ((0.5 - (lm[1].x - bridge.x) * 6) - 0.5) * 0.9 : 0,
                rz: -Math.atan2(dyEye, dxEye),
                scale: Math.max(0.45, Math.min(2.2, eyeSpan * 3.55)),
                detected: true,
              };

              // Auto-classify face shape once after stable face capture
              if (!shapeReported && lm[127] && lm[356] && lm[172] && lm[397] && lm[54] && lm[284]) {
                shapeReported = true;
                const analysis = classifyFaceShape({
                  foreheadWidth: Math.hypot(lm[284].x - lm[54].x, lm[284].y - lm[54].y),
                  cheekboneWidth: Math.hypot(lm[356].x - lm[127].x, lm[356].y - lm[127].y),
                  jawlineWidth: Math.hypot(lm[397].x - lm[172].x, lm[397].y - lm[172].y),
                  faceHeight: Math.hypot(lm[152].x - lm[10].x, lm[152].y - lm[10].y),
                });
                onShapeRef.current(analysis);
              }
            } else {
              poseRef.current.detected = false;
            }
          } catch {
            // Skip occasional decode frame
          }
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
  }, [arActive]);

  const handleToggleAr = async () => {
    setArError(null);
    if (arActive) {
      stopCamera();
      return;
    }
    setArLoading(true);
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
      setArLoading(false);
      setArActive(true);
    } catch {
      setArLoading(false);
      setArError("Camera blocked or unavailable — showing interactive 3D turntable.");
    }
  };

  const handleSnapCard = () => {
    const out = document.createElement("canvas");
    out.width = 1080;
    out.height = 720;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 720);
    grad.addColorStop(0, "#040714");
    grad.addColorStop(1, "#1e1b4b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 720);

    // Draw mirrored webcam video if live
    if (arActive && videoRef.current && videoRef.current.readyState >= 2) {
      ctx.save();
      ctx.translate(1080, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(videoRef.current, 0, 0, 1080, 720);
      ctx.restore();
    }
    // Composite WebGL 3D glasses canvas
    if (canvasRef.current) {
      ctx.drawImage(canvasRef.current, 0, 0, 1080, 720);
    }

    // Branding footer bar
    ctx.fillStyle = "rgba(4, 7, 20, 0.82)";
    ctx.fillRect(0, 628, 1080, 92);
    ctx.fillStyle = "#67e8f9";
    ctx.font = "bold 28px Inter, Segoe UI, sans-serif";
    ctx.fillText(`OptiAI AR Try-On · ${FRAME_STYLE_LABELS[styleId]}`, 38, 672);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 20px monospace";
    ctx.fillText(`Recommended Size: ${frameNotation}  |  PD: ${pdMm.toFixed(1)} mm`, 38, 702);

    const a = document.createElement("a");
    a.href = out.toDataURL("image/png");
    a.download = `OptiAI-TryOn-${styleId}.png`;
    a.click();
    setSnapNote(`Saved OptiAI-TryOn-${styleId}.png`);
    window.setTimeout(() => setSnapNote(null), 2600);
  };

  return (
    <div className="space-y-3">
      <div
        ref={wrapperRef}
        className="relative aspect-[3/2] max-h-[460px] w-full cursor-grab overflow-hidden rounded-3xl border border-indigo-400/25 bg-gradient-to-b from-[#071029] via-[#060b1d] to-[#040714] shadow-[0_24px_70px_-24px_rgba(34,211,238,0.4)] active:cursor-grabbing"
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 h-full w-full scale-x-[-1] object-cover transition-opacity duration-300 ${
            arActive ? "opacity-100" : "opacity-0"
          }`}
        />
        <canvas
          ref={canvasRef}
          aria-label={`3D eyewear try-on preview: ${FRAME_STYLE_LABELS[styleId]}`}
          className="relative z-10 block h-full w-full"
        />

        {/* Subtle status chip */}
        <div className="pointer-events-none absolute left-3.5 top-3.5 z-20 inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-950/75 px-3 py-1 text-[11px] font-semibold text-cyan-200 backdrop-blur">
          <span>{FRAME_STYLE_LABELS[styleId]}</span>
          <span className="text-white/30">·</span>
          <span className="font-mono text-white">{frameNotation}</span>
        </div>

        {arLoading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/75 text-white">
            <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
            <p className="mt-2 text-xs text-slate-300">Loading on-device AR tracker…</p>
          </div>
        )}

        <div className="pointer-events-none absolute bottom-3 left-3.5 z-20 rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1 text-[10px] text-slate-300 backdrop-blur">
          {arActive
            ? "Live AR Tracking (100% On-Device)"
            : "3D Showcase Mode — Drag to rotate frames"}
        </div>
      </div>

      {/* Controls row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleAr()}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
              arActive
                ? "border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100"
                : "bg-teal-700 text-white shadow-sm hover:bg-teal-800"
            }`}
          >
            {arActive ? (
              <>
                <CameraOff className="h-3.5 w-3.5" />
                Exit AR Camera
              </>
            ) : (
              <>
                <Camera className="h-3.5 w-3.5" />
                Enable AR Camera
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSnapCard}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
          >
            <Download className="h-3.5 w-3.5" />
            Snap AR Try-On Card
          </button>

          {!arActive && (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
              <RotateCcw className="h-3 w-3" />
              Drag to inspect
            </span>
          )}
        </div>

        {(snapNote || arError) && (
          <span className={`text-xs font-medium ${arError ? "text-amber-700" : "text-teal-700"}`}>
            {arError ?? snapNote}
          </span>
        )}
      </div>
    </div>
  );
}
