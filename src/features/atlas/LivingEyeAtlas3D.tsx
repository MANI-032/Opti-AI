"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RotateCcw } from "lucide-react";
import { useSpatialMode } from "@/lib/three/SpatialProvider";
import type { AppLanguage } from "@/lib/i18n/translations";
import {
  ATLAS_LAYERS,
  type AtlasLayerId,
  type AtlasPathologyInfo,
} from "./atlasData";

interface LivingEyeAtlas3DProps {
  explodeFactor: number; // 0..1
  selectedLayer: AtlasLayerId;
  pathology: AtlasPathologyInfo;
  lang: AppLanguage;
  onSelectLayer: (id: AtlasLayerId) => void;
}

function makeIrisTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    const cx = 128;
    const cy = 128;
    const grad = ctx.createRadialGradient(cx, cy, 28, cx, cy, 120);
    grad.addColorStop(0, "rgba(12,16,32,0)");
    grad.addColorStop(0.28, "#818CF8");
    grad.addColorStop(0.7, "#38BDF8");
    grad.addColorStop(0.95, "#1E1B4B");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 120, 0, Math.PI * 2);
    ctx.fill();

    // Stromal radial fibers
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      ctx.strokeStyle =
        i % 3 === 0 ? "rgba(226,194,117,0.45)" : "rgba(248,250,252,0.22)";
      ctx.lineWidth = i % 3 === 0 ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 38, cy + Math.sin(a) * 38);
      ctx.lineTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112);
      ctx.stroke();
    }

    // Pupil aperture
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function LivingEyeAtlas3D({
  explodeFactor,
  selectedLayer,
  pathology,
  lang,
  onSelectLayer,
}: LivingEyeAtlas3DProps) {
  const { is3DEnabled } = useSpatialMode();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [webGLFailed, setWebGLFailed] = useState(false);

  const stateRef = useRef({
    explode: explodeFactor,
    selected: selectedLayer,
    pathology,
    yaw: 0.72,
    pitch: 0.14,
  });

  useEffect(() => {
    stateRef.current.explode = explodeFactor;
    stateRef.current.selected = selectedLayer;
    stateRef.current.pathology = pathology;
  }, [explodeFactor, selectedLayer, pathology]);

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
    const camera = new THREE.PerspectiveCamera(36, 1.5, 0.1, 80);
    camera.position.set(0, 0.5, 11.5);

    const root = new THREE.Group();
    scene.add(root);

    // Studio Lighting
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.7));
    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.8);
    keyLight.position.set(6, 7, 8);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.4);
    rimLight.position.set(-7, -3, -5);
    scene.add(rimLight);

    const disposables: Array<{ dispose: () => void }> = [];
    const layerGroups = new Map<AtlasLayerId, THREE.Group>();
    const layerMats = new Map<AtlasLayerId, THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial>();

    // 1. Cornea Dome
    const corneaGrp = new THREE.Group();
    const corneaGeo = new THREE.SphereGeometry(1.55, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.42);
    corneaGeo.rotateX(-Math.PI / 2);
    const corneaMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.36,
      roughness: 0.08,
      metalness: 0.05,
      transmission: 0.45,
      clearcoat: 1,
      side: THREE.DoubleSide,
    });
    const corneaMesh = new THREE.Mesh(corneaGeo, corneaMat);
    corneaGrp.add(corneaMesh);
    root.add(corneaGrp);
    layerGroups.set("cornea", corneaGrp);
    layerMats.set("cornea", corneaMat);
    disposables.push(corneaGeo, corneaMat);

    // 2. Iris & Pupil
    const irisGrp = new THREE.Group();
    const irisTex = makeIrisTexture();
    const irisGeo = new THREE.CircleGeometry(1.36, 48);
    const irisMat = new THREE.MeshStandardMaterial({
      map: irisTex,
      transparent: true,
      side: THREE.DoubleSide,
      roughness: 0.55,
      emissive: new THREE.Color(0x312e81),
      emissiveIntensity: 0.35,
    });
    const irisMesh = new THREE.Mesh(irisGeo, irisMat);
    irisGrp.add(irisMesh);
    root.add(irisGrp);
    layerGroups.set("iris", irisGrp);
    layerMats.set("iris", irisMat);
    disposables.push(irisTex, irisGeo, irisMat);

    // 3. Crystalline Lens (biconvex translucent, clouds in Cataract!)
    const lensGrp = new THREE.Group();
    const lensGeo = new THREE.SphereGeometry(0.96, 36, 24);
    lensGeo.scale(1, 1, 0.38);
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2c275,
      emissive: new THREE.Color(0x78350f),
      emissiveIntensity: 0.12,
      transparent: true,
      opacity: 0.32,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 0.9,
    });
    lensGrp.add(new THREE.Mesh(lensGeo, lensMat));
    root.add(lensGrp);
    layerGroups.set("lens", lensGrp);
    layerMats.set("lens", lensMat);
    disposables.push(lensGeo, lensMat);

    // 4. Vitreous Chamber Shell
    const vitGrp = new THREE.Group();
    const vitGeo = new THREE.SphereGeometry(2.05, 42, 32);
    const vitMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.11,
      roughness: 0.2,
      wireframe: false,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const vitWireGeo = new THREE.SphereGeometry(2.06, 18, 14);
    const vitWireMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      wireframe: true,
      transparent: true,
      opacity: 0.08,
    });
    vitGrp.add(new THREE.Mesh(vitGeo, vitMat));
    vitGrp.add(new THREE.Mesh(vitWireGeo, vitWireMat));
    root.add(vitGrp);
    layerGroups.set("vitreous", vitGrp);
    layerMats.set("vitreous", vitMat);
    disposables.push(vitGeo, vitMat, vitWireGeo, vitWireMat);

    // 5. Retina Hemisphere
    const retGrp = new THREE.Group();
    const retGeo = new THREE.SphereGeometry(1.92, 42, 28, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
    retGeo.rotateX(-Math.PI / 2);
    const retMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: new THREE.Color(0x9f1239),
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      roughness: 0.6,
    });
    retGrp.add(new THREE.Mesh(retGeo, retMat));
    root.add(retGrp);
    layerGroups.set("retina", retGrp);
    layerMats.set("retina", retMat);
    disposables.push(retGeo, retMat);

    // 6. Macula Golden Disc
    const macGrp = new THREE.Group();
    const macGeo = new THREE.CircleGeometry(0.46, 32);
    const macMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    macGrp.add(new THREE.Mesh(macGeo, macMat));
    root.add(macGrp);
    layerGroups.set("macula", macGrp);
    layerMats.set("macula", macMat);
    disposables.push(macGeo, macMat);

    // 7. Optic Nerve Bundle
    const nerveGrp = new THREE.Group();
    const nerveGeo = new THREE.CylinderGeometry(0.36, 0.5, 2.2, 24);
    nerveGeo.rotateX(Math.PI / 2);
    const nerveMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: new THREE.Color(0x065f46),
      emissiveIntensity: 0.45,
      roughness: 0.45,
    });
    const nerveMesh = new THREE.Mesh(nerveGeo, nerveMat);
    nerveMesh.position.y = -0.25;
    nerveGrp.add(nerveMesh);
    root.add(nerveGrp);
    layerGroups.set("optic-nerve", nerveGrp);
    layerMats.set("optic-nerve", nerveMat);
    disposables.push(nerveGeo, nerveMat);

    // Resize handling
    const handleResize = () => {
      const rect = wrapper.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      renderer.setSize(rect.width, rect.height, false);
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
    };
    handleResize();
    const ro = new ResizeObserver(handleResize);
    ro.observe(wrapper);

    // Pointer 360° orbit drag
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      stateRef.current.yaw += (e.clientX - lastX) * 0.008;
      stateRef.current.pitch = Math.max(
        -0.9,
        Math.min(0.9, stateRef.current.pitch + (e.clientY - lastY) * 0.006)
      );
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };
    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    let rafId = 0;
    let visible = true;
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(wrapper);

    let curExplode = stateRef.current.explode;
    const clock = new THREE.Clock();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!visible) return;
      const t = clock.getElapsedTime();
      const s = stateRef.current;
      curExplode += (s.explode - curExplode) * 0.1;

      for (const layer of ATLAS_LAYERS) {
        const g = layerGroups.get(layer.id);
        const m = layerMats.get(layer.id);
        if (!g || !m) continue;

        const targetZ = layer.baseZ + curExplode * layer.explodeZOffset;
        g.position.z = targetZ;

        // Highlight active layer gently
        const isSelected = layer.id === s.selected;
        const pulse = isSelected ? 1 + Math.sin(t * 4) * 0.035 : 1;

        if (layer.id === "vitreous") {
          g.scale.set(pulse, pulse, s.pathology.axialScaleZ * pulse);
        } else if (layer.id === "cornea") {
          g.scale.set(pulse, s.pathology.corneaToricScaleY * pulse, pulse);
        } else {
          g.scale.setScalar(pulse);
        }

        if (layer.id === "lens") {
          m.opacity = s.pathology.lensOpacity;
          if ("roughness" in m) {
            m.roughness = s.pathology.id === "cataract" ? 0.85 : 0.14;
          }
          if ("color" in m) {
            m.color.set(s.pathology.id === "cataract" ? 0xfef08a : 0xe2c275);
          }
        }

        if (layer.id === "macula" && "emissive" in m) {
          if (s.pathology.maculaPulseError > 0) {
            m.emissive.set(0xf43f5e);
            m.emissiveIntensity = 0.65 + Math.sin(t * 5) * 0.35;
          } else {
            m.emissive.set(0xd97706);
            m.emissiveIntensity = isSelected ? 1.1 : 0.65;
          }
        }

        if (layer.id === "optic-nerve" && "color" in m) {
          m.color.set(s.pathology.glaucomaTunnel > 0 ? 0xfb7185 : 0x34d399);
        }
      }

      // Gentle ambient precession when not dragging
      if (!dragging) {
        root.rotation.y += (s.yaw + Math.sin(t * 0.35) * 0.12 - root.rotation.y) * 0.06;
      } else {
        root.rotation.y += (s.yaw - root.rotation.y) * 0.16;
      }
      root.rotation.x += (s.pitch - root.rotation.x) * 0.1;

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
  }, [is3DEnabled]);

  const activeLayerInfo =
    ATLAS_LAYERS.find((l) => l.id === selectedLayer) ?? ATLAS_LAYERS[0]!;

  return (
    <div
      ref={wrapperRef}
      className="relative h-[400px] w-full overflow-hidden rounded-3xl border border-white/[0.11] bg-gradient-to-b from-[#040814] via-[#070E22] to-[#040814] shadow-2xl sm:h-[460px]"
    >
      {is3DEnabled && !webGLFailed ? (
        <canvas
          ref={canvasRef}
          className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
          aria-label="Interactive 7-layer 3D Exploded Eye Anatomy Model"
        />
      ) : (
        <div className="flex h-full items-center justify-center px-4">
          <div className="flex items-center gap-2 sm:gap-3">
            {ATLAS_LAYERS.map((layer) => (
              <button
                key={layer.id}
                type="button"
                onClick={() => onSelectLayer(layer.id)}
                className={`rounded-xl border px-2 py-6 text-[10px] font-semibold transition ${
                  layer.id === selectedLayer
                    ? "border-[#E2C275] bg-[#E2C275]/20 text-[#F8FAFC]"
                    : "border-white/15 bg-white/5 text-[#94A3B8]"
                }`}
              >
                {layer.label[lang]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Top Overlay Badges */}
      <div className="pointer-events-none absolute left-4 right-4 top-4 flex items-center justify-between gap-2 text-xs">
        <span className="rounded-full border border-[#E2C275]/40 bg-[#070C1B]/85 px-3 py-1 font-mono text-[11px] font-semibold text-[#F3D796] backdrop-blur-md">
          ● {pathology.label[lang]}
        </span>
        <span className="rounded-full border border-white/10 bg-[#070C1B]/80 px-2.5 py-1 text-[10px] text-[#94A3B8] backdrop-blur-md">
          Drag 360° · Explode {Math.round(explodeFactor * 100)}%
        </span>
      </div>

      {/* Bottom Selected Layer Floating Leader Card */}
      <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-md rounded-2xl border border-white/[0.12] bg-[#070C1B]/88 px-4 py-3 text-xs backdrop-blur-xl">
          <div className="flex items-center gap-2 font-semibold text-[#F8FAFC]">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: activeLayerInfo.colorHex }}
            />
            <span>{activeLayerInfo.label[lang]}</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#CBD5E1]">
            {activeLayerInfo.role[lang]}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            stateRef.current.yaw = 0.72;
            stateRef.current.pitch = 0.14;
          }}
          className="inline-flex items-center gap-1 rounded-xl border border-white/[0.14] bg-[#070C1B]/85 px-3 py-2 text-[11px] font-semibold text-[#E2E8F0] backdrop-blur-md hover:border-[#E2C275]/50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Angle
        </button>
      </div>
    </div>
  );
}
