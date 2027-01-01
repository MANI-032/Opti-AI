"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RotateCcw } from "lucide-react";
import type { LensThicknessResult } from "@/lib/optics/lensThickness";
import { useSpatialMode } from "@/lib/three/SpatialProvider";

interface LensThickness3DProps {
  standard: LensThicknessResult;
  compare: LensThicknessResult;
  compareLabel: string;
}

function buildOpticalLensSlabGeometry(res: LensThicknessResult): THREE.LatheGeometry {
  const radius = 1.48;
  // Exaggerate thickness smoothly so millimeter differences read unmistakably in 3D
  const scaleMm = 0.16;
  const halfCenter = (res.centerThicknessMm * scaleMm) / 2;
  const halfEdge = (res.edgeThicknessMm * scaleMm) / 2;

  const pts: THREE.Vector2[] = [];
  const steps = 14;
  // Front surface (axis to outer edge)
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const r = Math.max(0.01, f * radius);
    const y = halfCenter + f * f * (halfEdge - halfCenter);
    pts.push(new THREE.Vector2(r, y));
  }
  // Back surface (outer edge back to axis)
  for (let i = steps; i >= 0; i--) {
    const f = i / steps;
    const r = Math.max(0.01, f * radius);
    const y = -(halfCenter + f * f * (halfEdge - halfCenter));
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 56);
  // Rotate so optical face faces viewer side-angled clearly showing edge profile
  geo.rotateZ(Math.PI / 2);
  return geo;
}

export function LensThickness3D({
  standard,
  compare,
  compareLabel,
}: LensThickness3DProps) {
  const { is3DEnabled } = useSpatialMode();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webGLFailed, setWebGLFailed] = useState(false);
  const resetRef = useRef(0);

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
    renderer.toneMappingExposure = 1.25;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1.85, 0.1, 60);
    camera.position.set(0.4, 1.15, 7.6);
    camera.lookAt(0, 0, 0);

    const root = new THREE.Group();
    scene.add(root);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const key = new THREE.DirectionalLight(0x67e8f9, 2.2);
    key.position.set(5, 6, 7);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x818cf8, 1.6);
    rim.position.set(-6, -3, -5);
    scene.add(rim);

    // Subtle floor reference grid
    const grid = new THREE.GridHelper(12, 16, 0x38bdf8, 0x1e293b);
    grid.position.y = -1.9;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.25;
    root.add(grid);

    const stdGeo = buildOpticalLensSlabGeometry(standard);
    const stdMat = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      emissive: 0x334155,
      emissiveIntensity: 0.2,
      transparent: true,
      opacity: 0.64,
      roughness: 0.08,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const stdMesh = new THREE.Mesh(stdGeo, stdMat);
    stdMesh.position.set(-1.95, 0, 0);
    stdMesh.rotation.y = 0.35;
    root.add(stdMesh);

    const cmpGeo = buildOpticalLensSlabGeometry(compare);
    const cmpMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.72,
      roughness: 0.06,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });
    const cmpMesh = new THREE.Mesh(cmpGeo, cmpMat);
    cmpMesh.position.set(1.95, 0, 0);
    cmpMesh.rotation.y = -0.35;
    root.add(cmpMesh);

    // Crisp rim outline rings highlighting thickness profile
    const stdEdge = new THREE.EdgesGeometry(stdGeo, 18);
    const stdLines = new THREE.LineSegments(
      stdEdge,
      new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.3 })
    );
    stdMesh.add(stdLines);

    const cmpEdge = new THREE.EdgesGeometry(cmpGeo, 18);
    const cmpLines = new THREE.LineSegments(
      cmpEdge,
      new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.45 })
    );
    cmpMesh.add(cmpLines);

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

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let yaw = 0;
    let pitch = 0.08;
    let lastReset = resetRef.current;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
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
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (resetRef.current !== lastReset) {
        yaw = 0;
        pitch = 0.08;
        lastReset = resetRef.current;
      }
      if (!dragging) yaw += 0.0028;
      root.rotation.y += (yaw - root.rotation.y) * 0.08;
      root.rotation.x += (pitch - root.rotation.x) * 0.08;
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      wrapper.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      stdGeo.dispose();
      stdMat.dispose();
      stdEdge.dispose();
      (stdLines.material as THREE.Material).dispose();
      cmpGeo.dispose();
      cmpMat.dispose();
      cmpEdge.dispose();
      (cmpLines.material as THREE.Material).dispose();
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
      renderer.dispose();
    };
  }, [is3DEnabled, standard, compare]);

  const showFallback = !is3DEnabled || webGLFailed;
  const maxPx = 110;
  const scaleMmToPx = maxPx / Math.max(10, standard.maxThicknessMm, compare.maxThicknessMm);

  const svgProfile = (res: LensThicknessResult, xCenter: number, fill: string, stroke: string) => {
    const c = Math.max(8, res.centerThicknessMm * scaleMmToPx);
    const e = Math.max(8, res.edgeThicknessMm * scaleMmToPx);
    const yMid = 115;
    const h = 76;
    const d = `M ${xCenter - c / 2} ${yMid} Q ${xCenter - e / 2} ${yMid - h / 2} ${xCenter - e / 2} ${yMid - h} L ${xCenter + e / 2} ${yMid - h} Q ${xCenter + e / 2} ${yMid - h / 2} ${xCenter + c / 2} ${yMid} Q ${xCenter + e / 2} ${yMid + h / 2} ${xCenter + e / 2} ${yMid + h} L ${xCenter - e / 2} ${yMid + h} Q ${xCenter - e / 2} ${yMid + h / 2} ${xCenter - c / 2} ${yMid} Z`;
    return <path d={d} fill={fill} fillOpacity="0.65" stroke={stroke} strokeWidth="2.5" />;
  };

  return (
    <div className="relative overflow-hidden rounded-3xl border border-indigo-400/25 bg-gradient-to-b from-[#071029] via-[#060b1d] to-[#040714] shadow-[0_24px_70px_-24px_rgba(34,211,238,0.45)]">
      <div
        ref={wrapperRef}
        className="relative aspect-[16/9] max-h-[380px] w-full cursor-grab active:cursor-grabbing"
      >
        {showFallback ? (
          <svg viewBox="0 0 560 230" className="h-full w-full p-4">
            {svgProfile(standard, 165, "#94a3b8", "#e2e8f0")}
            {svgProfile(compare, 395, "#38bdf8", "#7dd3fc")}
            <text x="165" y="216" fill="#cbd5e1" fontSize="11" textAnchor="middle">
              1.50 CR-39 ({standard.maxThicknessMm.toFixed(2)} mm)
            </text>
            <text x="395" y="216" fill="#67e8f9" fontSize="11" textAnchor="middle">
              {compareLabel} ({compare.maxThicknessMm.toFixed(2)} mm)
            </text>
          </svg>
        ) : (
          <canvas
            ref={canvasRef}
            aria-label="Interactive 3D comparison of standard 1.50 lens versus selected high-index lens thickness"
            className="block h-full w-full"
          />
        )}

        {/* Caliper labels */}
        <div className="pointer-events-none absolute inset-x-4 top-3.5 flex items-center justify-between text-[11px]">
          <span className="rounded-full border border-white/15 bg-slate-950/75 px-3 py-1 font-mono font-semibold text-slate-200 backdrop-blur">
            1.50 Standard · {standard.maxThicknessMm.toFixed(2)} mm max
          </span>
          <span className="rounded-full border border-cyan-400/35 bg-cyan-950/80 px-3 py-1 font-mono font-semibold text-cyan-200 backdrop-blur">
            {compareLabel} · {compare.maxThicknessMm.toFixed(2)} mm max
            {compare.thicknessReductionPct > 0
              ? ` (−${compare.thicknessReductionPct}%)`
              : ""}
          </span>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-4 flex flex-wrap gap-2 text-[10px] font-mono text-slate-300">
          <span className="rounded-lg border border-white/10 bg-slate-950/75 px-2.5 py-1 backdrop-blur">
            Center: {standard.centerThicknessMm.toFixed(2)} vs {compare.centerThicknessMm.toFixed(2)} mm
          </span>
          <span className="rounded-lg border border-white/10 bg-slate-950/75 px-2.5 py-1 backdrop-blur">
            Edge: {standard.edgeThicknessMm.toFixed(2)} vs {compare.edgeThicknessMm.toFixed(2)} mm
          </span>
        </div>

        {!showFallback && (
          <button
            type="button"
            onClick={() => {
              resetRef.current += 1;
            }}
            className="absolute bottom-3 right-4 inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-950/75 px-2.5 py-1 text-[10px] font-medium text-slate-200 backdrop-blur hover:bg-white/15"
          >
            <RotateCcw className="h-3 w-3" />
            Reset View
          </button>
        )}
      </div>
    </div>
  );
}
