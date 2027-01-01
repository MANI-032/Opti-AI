"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Glasses, RotateCcw, Sparkles } from "lucide-react";
import { playFoveaLock } from "@/lib/audio/spatialAudio";
import { formatDiopter } from "@/lib/clinical/diopterEstimator";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import {
  EYE_OPTICS_Z,
  computeFocalPoint,
  computeLensCurvature,
  computeRayPathPoints,
} from "@/lib/three/optics3dMath";
import { useSpatialMode } from "@/lib/three/SpatialProvider";

interface EyeOptics3DLabProps {
  leftSphD: number;
  rightSphD: number;
  astigmatismAxisDeg?: number | null;
  hasAstigmatism?: boolean;
}

export function EyeOptics3DLab({
  leftSphD,
  rightSphD,
  astigmatismAxisDeg = null,
  hasAstigmatism = false,
}: EyeOptics3DLabProps) {
  const { lang } = useLanguage();
  const { is3DEnabled } = useSpatialMode();
  const [selectedEye, setSelectedEye] = useState<"od" | "os">("od");
  const [applyLens, setApplyLens] = useState(false);
  const [webGLFailed, setWebGLFailed] = useState(false);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    sph: rightSphD,
    cyl: hasAstigmatism ? -1.0 : 0,
    axis: astigmatismAxisDeg ?? 90,
    applyLens: false,
    resetTrigger: 0,
  });

  const activeSph = selectedEye === "od" ? rightSphD : leftSphD;
  const activeCyl = hasAstigmatism ? -1.0 : 0;
  const lensNeeded = Math.abs(activeSph) >= 0.25;
  const correctivePower = applyLens ? activeSph : 0;

  const focal = computeFocalPoint({
    sphDiopter: activeSph,
    cylDiopter: activeCyl,
    axisDeg: astigmatismAxisDeg ?? 90,
    correctiveLensD: correctivePower,
  });
  const lensProfile = computeLensCurvature(activeSph);

  useEffect(() => {
    stateRef.current.sph = activeSph;
    stateRef.current.cyl = activeCyl;
    stateRef.current.axis = astigmatismAxisDeg ?? 90;
    stateRef.current.applyLens = applyLens;
  }, [activeSph, activeCyl, astigmatismAxisDeg, applyLens]);

  useEffect(() => {
    if (!is3DEnabled) return;
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      queueMicrotask(() => setWebGLFailed(true));
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1.8, 0.1, 80);
    camera.position.set(13.2, 2.1, -2.0);
    camera.lookAt(-0.4, 0, -0.8);

    const root = new THREE.Group();
    scene.add(root);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(x: T): T => {
      disposables.push(x);
      return x;
    };

    scene.add(new THREE.AmbientLight(0xcbd5e1, 0.8));
    const key = new THREE.DirectionalLight(0x67e8f9, 1.4);
    key.position.set(7, 8, -8);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x818cf8, 0.9);
    fill.position.set(-6, -3, 7);
    scene.add(fill);

    // Translucent anatomical cross-section hemisphere (cutaway on +X facing viewer)
    const scleraGeo = track(
      new THREE.SphereGeometry(3.45, 42, 28, Math.PI * 0.55, Math.PI * 1.15)
    );
    const scleraMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x334155,
        roughness: 0.35,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    root.add(new THREE.Mesh(scleraGeo, scleraMat));

    // Optic nerve stem behind retina (+Z)
    const nerveGeo = track(new THREE.CylinderGeometry(0.42, 0.56, 2.1, 20));
    nerveGeo.rotateX(Math.PI / 2);
    const nerveMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xb45309,
        emissiveIntensity: 0.18,
        transparent: true,
        opacity: 0.45,
      })
    );
    const nerve = new THREE.Mesh(nerveGeo, nerveMat);
    nerve.position.set(0, -0.35, EYE_OPTICS_Z.retina + 1.0);
    root.add(nerve);

    // Glowing Retina Arc at +Z
    const retinaGeo = track(
      new THREE.SphereGeometry(3.32, 42, 24, 0, Math.PI * 2, 0, 1.08)
    );
    retinaGeo.rotateX(Math.PI / 2);
    const retinaMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const retinaMesh = new THREE.Mesh(retinaGeo, retinaMat);
    root.add(retinaMesh);

    // Fovea target ring
    const foveaGeo = track(new THREE.RingGeometry(0.16, 0.32, 40));
    const foveaMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    const foveaRing = new THREE.Mesh(foveaGeo, foveaMat);
    foveaRing.position.z = EYE_OPTICS_Z.retina - 0.03;
    root.add(foveaRing);

    // Cornea dome at -Z
    const corneaGeo = track(
      new THREE.SphereGeometry(2.05, 36, 22, 0, Math.PI * 2, 0, Math.PI * 0.5)
    );
    corneaGeo.rotateX(-Math.PI / 2);
    const corneaMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x67e8f9,
        emissive: 0x0e7490,
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const corneaMesh = new THREE.Mesh(corneaGeo, corneaMat);
    corneaMesh.position.z = -1.75;
    corneaMesh.scale.set(1, 1, 0.85);
    root.add(corneaMesh);

    // Iris ring
    const irisGeo = track(new THREE.RingGeometry(0.85, 1.82, 48));
    const irisMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x0891b2,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    const irisMesh = new THREE.Mesh(irisGeo, irisMat);
    irisMesh.position.z = EYE_OPTICS_Z.iris;
    root.add(irisMesh);

    // Crystalline Lens
    const crysGeo = track(new THREE.SphereGeometry(1.15, 28, 20));
    crysGeo.scale(1, 1, 0.42);
    const crysMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
      })
    );
    const crysMesh = new THREE.Mesh(crysGeo, crysMat);
    crysMesh.position.z = EYE_OPTICS_Z.crystallineLens;
    root.add(crysMesh);

    // Optical axis guide line
    const axisGeo = track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, -8.5),
        new THREE.Vector3(0, 0, 5.8),
      ])
    );
    const axisMat = track(
      new THREE.LineDashedMaterial({
        color: 0x94a3b8,
        dashSize: 0.16,
        gapSize: 0.14,
        transparent: true,
        opacity: 0.45,
      })
    );
    const axisLine = new THREE.Line(axisGeo, axisMat);
    axisLine.computeLineDistances();
    root.add(axisLine);

    // Virtual Corrective 3D Glass Lens (biconcave / biconvex profile)
    const buildVirtualLensGeo = (diopter: number): THREE.LatheGeometry => {
      const prof = computeLensCurvature(diopter);
      const R = 1.65;
      const pts: THREE.Vector2[] = [];
      const halfCenter = prof.centerThickness / 2;
      const steps = 10;
      // Front face (top rim down to center? Lathe revolves around Y, rotateX to Z axis)
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps; // 0 = center, 1 = edge
        const r = Math.max(0.01, frac * R);
        const z = halfCenter + frac * frac * (prof.edgeThickness / 2 - halfCenter);
        pts.push(new THREE.Vector2(r, z));
      }
      for (let i = steps; i >= 0; i--) {
        const frac = i / steps;
        const r = Math.max(0.01, frac * R);
        const z = -(halfCenter + frac * frac * (prof.edgeThickness / 2 - halfCenter));
        pts.push(new THREE.Vector2(r, z));
      }
      const geo = new THREE.LatheGeometry(pts, 40);
      geo.rotateX(Math.PI / 2); // Align optical axis with Z
      return geo;
    };

    const virtualLensMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.32,
        transparent: true,
        opacity: 0.52,
        roughness: 0.08,
        metalness: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const virtualLensMesh = new THREE.Mesh(
      buildVirtualLensGeo(stateRef.current.sph),
      virtualLensMat
    );
    virtualLensMesh.position.set(0, 3.6, EYE_OPTICS_Z.glassesLens);
    root.add(virtualLensMesh);

    const frameRingGeo = track(new THREE.TorusGeometry(1.68, 0.045, 14, 60));
    const frameRingMat = track(
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 })
    );
    const frameRing = new THREE.Mesh(frameRingGeo, frameRingMat);
    virtualLensMesh.add(frameRing);

    // Focal indicator sphere
    const focusDotGeo = track(new THREE.SphereGeometry(0.18, 20, 16));
    const focusDotMat = track(new THREE.MeshBasicMaterial({ color: 0x34d399 }));
    const focusDot = new THREE.Mesh(focusDotGeo, focusDotMat);
    root.add(focusDot);

    // Light ray bundles (6 crisp beams)
    const rayMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const rayMeshes: Array<{ mesh: THREE.Mesh; angle: number }> = [];
    const buildRayGeo = (angle: number, targetZ: number, withLens: boolean) => {
      const pts = computeRayPathPoints({
        radialOffset: 1.0,
        angleRad: angle,
        focalZ: targetZ,
        withLens,
        startZ: -8.2,
      }).map((p) => new THREE.Vector3(p.x, p.y, p.z));
      const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.02);
      return new THREE.TubeGeometry(curve, 32, 0.026, 6, false);
    };

    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const mesh = new THREE.Mesh(
        buildRayGeo(angle, EYE_OPTICS_Z.retina, false),
        rayMat
      );
      root.add(mesh);
      rayMeshes.push({ mesh, angle });
    }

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

    // Orbit dragging
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let yaw = 0;
    let pitch = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      yaw += (e.clientX - lastX) * 0.009;
      pitch = Math.max(-0.6, Math.min(0.6, pitch + (e.clientY - lastY) * 0.007));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };
    wrapper.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(wrapper);

    let curFocalZ = EYE_OPTICS_Z.retina;
    let lastRebuiltZ = -999;
    let lastWithLens = false;
    let lastLensPower = stateRef.current.sph;
    let lastReset = 0;
    const curColor = new THREE.Color("#34d399");
    const tgtColor = new THREE.Color("#34d399");

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!isVisible) return;

      const s = stateRef.current;
      if (s.resetTrigger !== lastReset) {
        yaw = 0;
        pitch = 0;
        lastReset = s.resetTrigger;
      }

      const f = computeFocalPoint({
        sphDiopter: s.sph,
        cylDiopter: s.cyl,
        axisDeg: s.axis,
        correctiveLensD: s.applyLens ? s.sph : 0,
      });

      curFocalZ += (f.focalZ - curFocalZ) * 0.1;
      const lensYTarget = s.applyLens && Math.abs(s.sph) >= 0.25 ? 0 : 4.2;
      virtualLensMesh.position.y += (lensYTarget - virtualLensMesh.position.y) * 0.1;
      virtualLensMesh.visible = virtualLensMesh.position.y < 3.9;

      if (Math.abs(s.sph - lastLensPower) > 0.05) {
        const old = virtualLensMesh.geometry;
        virtualLensMesh.geometry = buildVirtualLensGeo(s.sph);
        old.dispose();
        lastLensPower = s.sph;
      }

      const colorStr =
        f.focusStatus === "emmetropia"
          ? "#34d399"
          : f.focusStatus === "myopia"
            ? "#38bdf8"
            : f.focusStatus === "hyperopia"
              ? "#a78bfa"
              : "#fbbf24";
      tgtColor.set(colorStr);
      curColor.lerp(tgtColor, 0.1);
      rayMat.color.copy(curColor);
      focusDotMat.color.copy(curColor);
      retinaMat.color.copy(curColor);
      foveaMat.color.copy(
        Math.abs(curFocalZ - EYE_OPTICS_Z.retina) < 0.18
          ? new THREE.Color("#34d399")
          : curColor
      );
      focusDot.position.z = curFocalZ;

      if (
        Math.abs(curFocalZ - lastRebuiltZ) > 0.025 ||
        s.applyLens !== lastWithLens
      ) {
        for (const r of rayMeshes) {
          const old = r.mesh.geometry;
          r.mesh.geometry = buildRayGeo(r.angle, curFocalZ, s.applyLens);
          old.dispose();
        }
        lastRebuiltZ = curFocalZ;
        lastWithLens = s.applyLens;
      }

      root.rotation.y += (yaw - root.rotation.y) * 0.08;
      root.rotation.x += (pitch - root.rotation.x) * 0.08;

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      wrapper.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      virtualLensMesh.geometry.dispose();
      for (const r of rayMeshes) r.mesh.geometry.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
  }, [is3DEnabled]);

  const statusText = (() => {
    if (lang === "te") {
      if (applyLens && lensNeeded) {
        return `వర్చువల్ ${formatDiopter(activeSph)} లెన్స్ కాంతి కిరణాలను నేరుగా రెటీనాపై స్పష్టంగా కేంద్రీకరిస్తుంది.`;
      }
      if (focal.focusStatus === "myopia") {
        return `కాంతి కిరణాలు రెటీనా ముందు (${Math.abs(focal.focalShiftMm).toFixed(2)} mm) కేంద్రీకృతమవుతున్నాయి — దూరపు వస్తువులు మసకబారవచ్చు.`;
      }
      if (focal.focusStatus === "hyperopia") {
        return `కాంతి కిరణాలు రెటీనా వెనుక (${Math.abs(focal.focalShiftMm).toFixed(2)} mm) కేంద్రీకృతమవుతున్నాయి — దగ్గరి చూపులో శ్రమ రావచ్చు.`;
      }
      return "కాంతి కిరణాలు రెటీనాపై సరిగ్గా కేంద్రీకృతమవుతున్నాయి — స్పష్టమైన దృష్టి.";
    }
    if (applyLens && lensNeeded) {
      return `A ${lensProfile.type} ${formatDiopter(activeSph)} lens bends incoming rays back onto the fovea for crisp focus.`;
    }
    if (focal.focusStatus === "myopia") {
      return `Rays focus ${Math.abs(focal.focalShiftMm).toFixed(2)} mm in front of your retina (Myopia).`;
    }
    if (focal.focusStatus === "hyperopia") {
      return `Rays converge ${Math.abs(focal.focalShiftMm).toFixed(2)} mm behind your retina (Hyperopia / Presbyopia).`;
    }
    return "Incoming light rays converge right onto your fovea (Sharp Focus).";
  })();

  const showSvgFallback = !is3DEnabled || webGLFailed;
  const mapZ = (z: number) => 220 + (z / 5.2) * 115;
  const svgFocusX = Math.max(150, Math.min(370, mapZ(focal.focalZ)));
  const svgRetX = mapZ(EYE_OPTICS_Z.retina);

  return (
    <div className="no-print overflow-hidden rounded-3xl border border-indigo-400/20 bg-gradient-to-br from-[#060b1e] via-[#0a1330] to-[#0f172a] p-5 text-white shadow-[0_20px_60px_-24px_rgba(14,165,233,0.45)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-cyan-200">
            <Sparkles className="h-3 w-3" />
            {lang === "te" ? "3D కంటి కాంతి విశ్లేషణ" : "Interactive 3D Optics Lab"}
          </div>
          <h3 className="mt-2 text-lg font-bold tracking-tight text-white">
            {lang === "te"
              ? "మీ కంటిలో కాంతి కిరణాల ప్రయాణం"
              : "Your Eyesight Explained in 3D"}
          </h3>
          <p className="mt-1 text-xs text-slate-300">{statusText}</p>
        </div>

        {/* OD / OS Switcher */}
        <div className="inline-flex rounded-xl border border-white/15 bg-white/5 p-1">
          <button
            type="button"
            onClick={() => setSelectedEye("od")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              selectedEye === "od"
                ? "bg-cyan-500/30 text-white ring-1 ring-cyan-400/50"
                : "text-slate-400 hover:text-white"
            }`}
          >
            OD · {formatDiopter(rightSphD)}
          </button>
          <button
            type="button"
            onClick={() => setSelectedEye("os")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              selectedEye === "os"
                ? "bg-cyan-500/30 text-white ring-1 ring-cyan-400/50"
                : "text-slate-400 hover:text-white"
            }`}
          >
            OS · {formatDiopter(leftSphD)}
          </button>
        </div>
      </div>

      {/* 3D Cross-Section Viewport */}
      <div
        ref={wrapperRef}
        className="relative mt-4 aspect-[16/9] max-h-[340px] w-full cursor-grab overflow-hidden rounded-2xl border border-white/10 bg-[#040714]/85 active:cursor-grabbing"
      >
        {showSvgFallback ? (
          <svg viewBox="0 0 420 220" className="h-full w-full p-4">
            <path d={`M ${svgRetX - 24} 38 A 78 78 0 0 1 ${svgRetX - 24} 182`} fill="none" stroke="#34d399" strokeWidth="3" />
            <path d="M 148 70 Q 124 110 148 150" fill="none" stroke="#67e8f9" strokeWidth="2.5" />
            {applyLens && lensNeeded && (
              <rect x="92" y="62" width="12" height="96" rx="5" fill="#38bdf8" fillOpacity="0.45" stroke="#7dd3fc" strokeWidth="1.5" />
            )}
            {[74, 92, 110, 128, 146].map((y, idx) => (
              <g key={idx}>
                <line x1="20" y1={y} x2="148" y2={y} stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.7" />
                <line x1="148" y1={y} x2={svgFocusX} y2="110" stroke={applyLens ? "#34d399" : "#38bdf8"} strokeWidth="1.8" />
              </g>
            ))}
            <circle cx={svgFocusX} cy="110" r="6" fill={applyLens ? "#34d399" : "#38bdf8"} />
          </svg>
        ) : (
          <canvas
            ref={canvasRef}
            aria-label="Interactive 3D anatomical eye cross-section showing light ray convergence"
            className="block h-full w-full"
          />
        )}

        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2 text-[10px]">
          <span className="rounded-full border border-white/15 bg-slate-950/75 px-2.5 py-1 font-mono font-semibold text-cyan-200 backdrop-blur">
            {applyLens && lensNeeded
              ? `Residual Error: 0.00 D (Fovea Lock)`
              : `Axial Shift: ${focal.focalShiftMm >= 0 ? "+" : ""}${focal.focalShiftMm.toFixed(2)} mm`}
          </span>
        </div>

        {!showSvgFallback && (
          <button
            type="button"
            onClick={() => {
              stateRef.current.resetTrigger += 1;
            }}
            className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-950/70 px-2.5 py-1 text-[10px] font-medium text-slate-300 backdrop-blur transition hover:bg-white/15 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Reset View
          </button>
        )}
      </div>

      {/* Virtual Corrective Lens Control */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() =>
            setApplyLens((v) => {
              const next = !v;
              if (next) playFoveaLock();
              return next;
            })
          }
          disabled={!lensNeeded}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition disabled:opacity-45 ${
            applyLens && lensNeeded
              ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-100 shadow-[0_0_24px_-8px_rgba(52,211,153,0.65)]"
              : "border-cyan-400/40 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25"
          }`}
        >
          <Glasses className="h-4 w-4" />
          <span>
            {lensNeeded
              ? applyLens
                ? lang === "te"
                  ? `${formatDiopter(activeSph)} లెన్స్ తీసివేయండి`
                  : `Remove Virtual Lens (${formatDiopter(activeSph)})`
                : lang === "te"
                  ? `వర్చువల్ ${formatDiopter(activeSph)} అద్దాలు పెట్టండి`
                  : `Slide Virtual Corrective Lens (${formatDiopter(activeSph)})`
              : lang === "te"
                ? "అద్దాలు అవసరం లేదు (0.00 D)"
                : "No Corrective Lens Needed (0.00 D)"}
          </span>
        </button>

        <span className="font-mono text-[11px] text-slate-400">
          {lensNeeded
            ? `Profile: ${lensProfile.type} · ${lensProfile.type === "biconcave" ? "Diverges rays" : "Converges rays"}`
            : "Emmetropic baseline (24.0 mm axial model)"}
        </span>
      </div>
    </div>
  );
}
