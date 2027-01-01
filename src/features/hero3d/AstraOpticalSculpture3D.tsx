"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  EYE_OPTICS_Z,
  computeFocalPoint,
  computeRayPathPoints,
} from "@/lib/three/optics3dMath";
import { useSpatialMode } from "@/lib/three/SpatialProvider";
import {
  ASTRA_BEAM_FRAGMENT_SHADER,
  ASTRA_BEAM_VERTEX_SHADER,
  ASTRA_CRYSTAL_FRAGMENT_SHADER,
  ASTRA_CRYSTAL_VERTEX_SHADER,
} from "./astraShaders";
import type { HeroOpticalMode } from "./OpticalEyeHero3D";

export interface AstraModeSpec {
  id: HeroOpticalMode;
  label: string;
  diopterTag: string;
  sph: number;
  cyl: number;
  axisDeg: number;
  caption: string;
  colorHex: string;
}

export const ASTRA_OPTICAL_MODES: readonly AstraModeSpec[] = [
  {
    id: "emmetropia",
    label: "Sharp",
    diopterTag: "0.00 D",
    sph: 0,
    cyl: 0,
    axisDeg: 90,
    caption: "Starlight rays lock sharply onto the foveal plane.",
    colorHex: "#E2C275", // Champagne Titanium Gold
  },
  {
    id: "myopia",
    label: "Myopia",
    diopterTag: "−2.50 D",
    sph: -2.5,
    cyl: 0,
    axisDeg: 90,
    caption: "Rays converge in front of the retina — distance softens.",
    colorHex: "#38BDF8", // Starlight Cyan
  },
  {
    id: "hyperopia",
    label: "Hyperopia",
    diopterTag: "+2.00 D",
    sph: 2.0,
    cyl: 0,
    axisDeg: 90,
    caption: "Focal plane projects behind the retina — near strain rises.",
    colorHex: "#818CF8", // Nebula Indigo
  },
  {
    id: "astigmatism",
    label: "Astigmatism",
    diopterTag: "Axis 90°",
    sph: -0.5,
    cyl: -1.75,
    axisDeg: 90,
    caption: "Sturm's conoid splits light across dual orthogonal planes.",
    colorHex: "#F59E0B",
  },
] as const;

interface AstraOpticalSculpture3DProps {
  mode: HeroOpticalMode;
  onChangeMode: (next: HeroOpticalMode) => void;
}

function makeRadialGlowTexture(rgbaCenter: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, rgbaCenter);
    g.addColorStop(0.32, rgbaCenter.replace(/[\d.]+\)$/, "0.32)"));
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an etched degree-tick astrolabe ring (luxury phoropter aesthetic).
 */
function buildAstrolabeTickRing(
  radius: number,
  tickCount: number,
  tickColor: number,
  opacity: number
): { group: THREE.Group; disposables: Array<{ dispose: () => void }> } {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const positions: number[] = [];

  for (let i = 0; i < tickCount; i++) {
    const angle = (i / tickCount) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const innerR = radius - (isMajor ? 0.2 : 0.09);
    const outerR = radius + (isMajor ? 0.06 : 0.02);
    positions.push(
      Math.cos(angle) * innerR,
      Math.sin(angle) * innerR,
      0,
      Math.cos(angle) * outerR,
      Math.sin(angle) * outerR,
      0
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: tickColor,
    transparent: true,
    opacity,
  });
  group.add(new THREE.LineSegments(geo, mat));
  disposables.push(geo, mat);
  return { group, disposables };
}

function SculptureEcoFallback({ spec }: { spec: AstraModeSpec }) {
  const focal = computeFocalPoint({
    sphDiopter: spec.sph,
    cylDiopter: spec.cyl,
    axisDeg: spec.axisDeg,
  });
  const mapZ = (z: number) => 220 + (z / 4.8) * 110;
  const fX = Math.max(150, Math.min(365, mapZ(focal.focalZ)));
  const rX = mapZ(EYE_OPTICS_Z.retina);

  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <svg viewBox="0 0 440 280" className="h-full w-full max-w-md" role="img" aria-label={`Optical astrolabe diagram showing ${spec.label}`}>
        <circle cx="220" cy="140" r="108" fill="none" stroke="rgba(226,194,117,0.35)" strokeWidth="1" strokeDasharray="3 6" />
        <circle cx="220" cy="140" r="88" fill="none" stroke="rgba(56,189,248,0.35)" strokeWidth="1.2" />
        <ellipse cx="220" cy="140" rx="64" ry="88" fill="rgba(56,189,248,0.06)" stroke="rgba(248,250,252,0.22)" strokeWidth="1" />
        <path d={`M ${rX - 22} 66 A 84 84 0 0 1 ${rX - 22} 214`} fill="none" stroke={spec.colorHex} strokeWidth="2.5" />
        {[92, 116, 140, 164, 188].map((y, idx) => (
          <g key={idx}>
            <line x1="26" y1={y} x2="178" y2={y} stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.2" />
            <line x1="178" y1={y} x2={fX} y2="140" stroke={spec.colorHex} strokeOpacity="0.88" strokeWidth="1.6" />
          </g>
        ))}
        <circle cx={fX} cy="140" r="6" fill={spec.colorHex} />
      </svg>
    </div>
  );
}

export function AstraOpticalSculpture3D({
  mode,
  onChangeMode,
}: AstraOpticalSculpture3DProps) {
  const { is3DEnabled } = useSpatialMode();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef<HeroOpticalMode>(mode);
  const [webGLFailed, setWebGLFailed] = useState(false);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const activeSpec =
    ASTRA_OPTICAL_MODES.find((m) => m.id === mode) ?? ASTRA_OPTICAL_MODES[0]!;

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
    renderer.toneMappingExposure = 1.2;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1.38, 0.1, 90);
    camera.position.set(11.4, 2.2, -7.8);
    camera.lookAt(0, 0, -0.25);

    const root = new THREE.Group();
    scene.add(root);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Restrained luxury metallic studio lighting
    scene.add(new THREE.AmbientLight(0x94a3b8, 0.55));
    const keyLight = new THREE.DirectionalLight(0xf8fafc, 2.2);
    keyLight.position.set(7, 8, -7);
    scene.add(keyLight);
    const goldRim = new THREE.DirectionalLight(0xe2c275, 1.6);
    goldRim.position.set(-7, 2, -4);
    scene.add(goldRim);
    const cyanBack = new THREE.DirectionalLight(0x38bdf8, 1.5);
    cyanBack.position.set(-4, -5, 8);
    scene.add(cyanBack);

    // 1. Refractive Crystal-Glass Ocular Core (GLSL dispersion + caustics)
    const crystalGeo = track(new THREE.SphereGeometry(2.18, 64, 48));
    const crystalMat = track(
      new THREE.ShaderMaterial({
        vertexShader: ASTRA_CRYSTAL_VERTEX_SHADER,
        fragmentShader: ASTRA_CRYSTAL_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        uniforms: {
          uTime: { value: 0 },
          uPrimaryColor: { value: new THREE.Color("#38bdf8") },
          uSecondaryColor: { value: new THREE.Color("#818cf8") },
          uGoldColor: { value: new THREE.Color("#e2c275") },
          uDispersion: { value: 0.72 },
        },
      })
    );
    const crystalSphere = new THREE.Mesh(crystalGeo, crystalMat);
    crystalSphere.position.z = -1.25;
    root.add(crystalSphere);

    // Inner gleaming crystalline lens disc
    const lensGeo = track(new THREE.SphereGeometry(1.18, 40, 28));
    lensGeo.scale(1, 1, 0.36);
    const lensMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.35,
        roughness: 0.05,
        metalness: 0.12,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    const innerLens = new THREE.Mesh(lensGeo, lensMat);
    innerLens.position.z = EYE_OPTICS_Z.crystallineLens;
    root.add(innerLens);

    // 2. Three Counter-Rotating Brushed-Titanium & Obsidian Orbital Astrolabe Rings
    const ringTitaniumMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe2c275, // Champagne Titanium Gold
        metalness: 0.92,
        roughness: 0.22,
      })
    );
    const ringObsidianMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.85,
        roughness: 0.28,
      })
    );
    const ringSilverMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        metalness: 0.9,
        roughness: 0.2,
      })
    );

    const astrolabe1 = new THREE.Group();
    const torus1Geo = track(new THREE.TorusGeometry(3.82, 0.028, 16, 128));
    astrolabe1.add(new THREE.Mesh(torus1Geo, ringTitaniumMat));
    const ticks1 = buildAstrolabeTickRing(3.82, 72, 0xe2c275, 0.48);
    astrolabe1.add(ticks1.group);
    disposables.push(...ticks1.disposables);
    astrolabe1.rotation.set(Math.PI / 2.25, 0.22, 0);
    root.add(astrolabe1);

    const astrolabe2 = new THREE.Group();
    const torus2Geo = track(new THREE.TorusGeometry(3.38, 0.022, 16, 128));
    astrolabe2.add(new THREE.Mesh(torus2Geo, ringSilverMat));
    const ticks2 = buildAstrolabeTickRing(3.38, 48, 0x38bdf8, 0.42);
    astrolabe2.add(ticks2.group);
    disposables.push(...ticks2.disposables);
    astrolabe2.rotation.set(0.38, Math.PI / 2.6, 0.14);
    root.add(astrolabe2);

    const astrolabe3 = new THREE.Group();
    const torus3Geo = track(new THREE.TorusGeometry(4.28, 0.018, 12, 128));
    astrolabe3.add(new THREE.Mesh(torus3Geo, ringObsidianMat));
    astrolabe3.rotation.set(-0.42, 0.25, Math.PI / 4);
    root.add(astrolabe3);

    // 3. Minimalist Retinal Hemisphere Arc (posterior focus target at +Z)
    const retinaCupGeo = track(
      new THREE.SphereGeometry(3.34, 48, 28, 0, Math.PI * 2, 0, 0.96)
    );
    retinaCupGeo.rotateX(Math.PI / 2);
    const retinaCupMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xe2c275,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const retinaCup = new THREE.Mesh(retinaCupGeo, retinaCupMat);
    root.add(retinaCup);

    const foveaGeo = track(new THREE.RingGeometry(0.14, 0.28, 48));
    const foveaMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xe2c275,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    const foveaRing = new THREE.Mesh(foveaGeo, foveaMat);
    foveaRing.position.z = EYE_OPTICS_Z.retina - 0.03;
    root.add(foveaRing);

    // 4. Focal Plasma Sprites (primary + astigmatism secondary)
    const glowTex = track(makeRadialGlowTexture("rgba(248, 250, 252, 1.0)"));
    const primaryFocusMat = track(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xe2c275,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.95,
      })
    );
    const primaryFocus = new THREE.Sprite(primaryFocusMat);
    primaryFocus.scale.set(1.15, 1.15, 1);
    root.add(primaryFocus);

    const secondaryFocusMat = track(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x38bdf8,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0,
      })
    );
    const secondaryFocus = new THREE.Sprite(secondaryFocusMat);
    secondaryFocus.scale.set(0.95, 0.95, 1);
    root.add(secondaryFocus);

    // Optical axis hairline
    const axisGeo = track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, -8.2),
        new THREE.Vector3(0, 0, 5.4),
      ])
    );
    const axisMat = track(
      new THREE.LineDashedMaterial({
        color: 0x94a3b8,
        dashSize: 0.16,
        gapSize: 0.16,
        transparent: true,
        opacity: 0.25,
      })
    );
    const axisLine = new THREE.Line(axisGeo, axisMat);
    axisLine.computeLineDistances();
    root.add(axisLine);

    // 5. Starlight Focus Beams (8 refined thin rays)
    const beamMatA = track(
      new THREE.ShaderMaterial({
        vertexShader: ASTRA_BEAM_VERTEX_SHADER,
        fragmentShader: ASTRA_BEAM_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color("#e2c275") },
          uOpacity: { value: 0.56 },
        },
      })
    );
    const beamMatB = track(
      new THREE.ShaderMaterial({
        vertexShader: ASTRA_BEAM_VERTEX_SHADER,
        fragmentShader: ASTRA_BEAM_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color("#38bdf8") },
          uOpacity: { value: 0.56 },
        },
      })
    );

    const buildBeamGeo = (angle: number, targetZ: number) => {
      const pts = computeRayPathPoints({
        radialOffset: 1.0,
        angleRad: angle,
        focalZ: targetZ,
        withLens: false,
        startZ: -7.8,
      }).map((p) => new THREE.Vector3(p.x, p.y, p.z));
      return new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.04),
        34,
        0.017,
        6,
        false
      );
    };

    const beamMeshes: Array<{ mesh: THREE.Mesh; angle: number; isTangential: boolean }> = [];
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const isTangential = i % 2 === 0;
      const mesh = new THREE.Mesh(
        buildBeamGeo(angle, EYE_OPTICS_Z.retina),
        isTangential ? beamMatA : beamMatB
      );
      root.add(mesh);
      beamMeshes.push({ mesh, angle, isTangential });
    }

    // 6. Subtle Micro-Dust Starfield Particles around sculpture
    const DUST = 140;
    const dustPos = new Float32Array(DUST * 3);
    const dustSpeeds = new Float32Array(DUST);
    for (let i = 0; i < DUST; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.6 + Math.random() * 4.8;
      dustPos[i * 3] = Math.cos(a) * r;
      dustPos[i * 3 + 1] = Math.sin(a) * r;
      dustPos[i * 3 + 2] = -7.8 + Math.random() * 12.2;
      dustSpeeds[i] = 0.008 + Math.random() * 0.016;
    }
    const dustGeo = track(new THREE.BufferGeometry());
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dustMat = track(
      new THREE.PointsMaterial({
        color: 0xe2e8f0,
        size: 0.045,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    root.add(new THREE.Points(dustGeo, dustMat));

    const updateSize = () => {
      const w = Math.max(260, wrapper.clientWidth);
      const h = Math.max(240, wrapper.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(wrapper);

    // Smooth pointer parallax + 360 drag-to-orbit
    let pointerX = 0;
    let pointerY = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let orbitYaw = 0;
    let orbitPitch = 0;

    const onMove = (e: PointerEvent) => {
      const rect = wrapper.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      if (dragging) {
        orbitYaw += (e.clientX - lastX) * 0.009;
        orbitPitch = Math.max(-0.75, Math.min(0.75, orbitPitch + (e.clientY - lastY) * 0.007));
        lastX = e.clientX;
        lastY = e.clientY;
      }
    };
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };
    wrapper.addEventListener("pointermove", onMove);
    wrapper.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);

    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(wrapper);

    let curT = EYE_OPTICS_Z.retina;
    let curS = EYE_OPTICS_Z.retina;
    let lastT = -999;
    let lastS = -999;
    const colA = new THREE.Color("#e2c275");
    const colB = new THREE.Color("#38bdf8");
    const tgtA = new THREE.Color("#e2c275");
    const tgtB = new THREE.Color("#38bdf8");

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!isVisible) return;

      const t = clock.getElapsedTime();
      const spec =
        ASTRA_OPTICAL_MODES.find((m) => m.id === modeRef.current) ??
        ASTRA_OPTICAL_MODES[0]!;
      const focal = computeFocalPoint({
        sphDiopter: spec.sph,
        cylDiopter: spec.cyl,
        axisDeg: spec.axisDeg,
      });

      const isAstig = spec.id === "astigmatism";
      const goalT = isAstig ? focal.tangentialZ : focal.focalZ;
      const goalS = isAstig ? focal.sagittalZ : focal.focalZ;
      curT += (goalT - curT) * 0.08;
      curS += (goalS - curS) * 0.08;

      tgtA.set(spec.colorHex);
      tgtB.set(isAstig ? "#38bdf8" : spec.colorHex);
      colA.lerp(tgtA, 0.09);
      colB.lerp(tgtB, 0.09);

      crystalMat.uniforms.uTime!.value = t;
      beamMatA.uniforms.uTime!.value = t;
      beamMatB.uniforms.uTime!.value = t;
      (beamMatA.uniforms.uColor!.value as THREE.Color).copy(colA);
      (beamMatB.uniforms.uColor!.value as THREE.Color).copy(colB);

      if (Math.abs(curT - lastT) > 0.025 || Math.abs(curS - lastS) > 0.025) {
        for (const r of beamMeshes) {
          const old = r.mesh.geometry;
          r.mesh.geometry = buildBeamGeo(r.angle, r.isTangential ? curT : curS);
          old.dispose();
        }
        lastT = curT;
        lastS = curS;
      }

      primaryFocusMat.color.copy(colA);
      primaryFocus.position.z = curT;
      const pulse = 1 + Math.sin(t * 2.8) * 0.1;
      primaryFocus.scale.set(1.12 * pulse, 1.12 * pulse, 1);

      secondaryFocusMat.color.copy(colB);
      secondaryFocus.position.z = curS;
      secondaryFocusMat.opacity = isAstig ? 0.85 : 0;

      retinaCupMat.color.copy(colA);
      foveaMat.color.copy(colA);

      // Slow celestial precession of the 3 astrolabe rings
      astrolabe1.rotation.z = t * 0.11;
      astrolabe2.rotation.z = -t * 0.14;
      astrolabe3.rotation.y = 0.25 + t * 0.06;

      const posAttr = dustGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < DUST; i++) {
        let pz = posAttr.getZ(i) + (dustSpeeds[i] ?? 0.01);
        if (pz > 4.4) pz = -7.8;
        posAttr.setZ(i, pz);
      }
      posAttr.needsUpdate = true;

      const tgtRotY = -0.08 + orbitYaw + pointerX * 0.14;
      const tgtRotX = 0.06 + orbitPitch + pointerY * 0.09;
      root.rotation.y += (tgtRotY - root.rotation.y) * 0.055;
      root.rotation.x += (tgtRotX - root.rotation.x) * 0.055;

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      wrapper.removeEventListener("pointermove", onMove);
      wrapper.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      for (const r of beamMeshes) r.mesh.geometry.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
  }, [is3DEnabled]);

  const showFallback = !is3DEnabled || webGLFailed;

  return (
    <div className="space-y-3">
      <div
        ref={wrapperRef}
        className="relative aspect-[16/11] w-full cursor-grab overflow-hidden rounded-[28px] border border-white/10 bg-[radial-gradient(circle_at_50%_40%,rgba(19,29,62,0.72),rgba(5,9,22,0.92)_68%,rgba(3,5,12,0.98))] shadow-[0_32px_90px_-30px_rgba(56,189,248,0.28),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-2xl active:cursor-grabbing"
      >
        {showFallback ? (
          <SculptureEcoFallback spec={activeSpec} />
        ) : (
          <canvas
            ref={canvasRef}
            aria-label={`Astra 3D Optical Astrolabe Sculpture showing ${activeSpec.label}`}
            className="block h-full w-full"
          />
        )}

        {/* Restrained luxury status chip */}
        <div className="pointer-events-none absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#050814]/70 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-200 backdrop-blur-xl">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: activeSpec.colorHex,
              boxShadow: `0 0 10px ${activeSpec.colorHex}`,
            }}
          />
          <span>
            {activeSpec.label} · {activeSpec.diopterTag}
          </span>
        </div>

        <div className="pointer-events-none absolute inset-x-4 bottom-3.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="rounded-lg border border-white/10 bg-[#050814]/70 px-3 py-1 text-slate-300 backdrop-blur-xl">
            {activeSpec.caption}
          </span>
          {!showFallback && (
            <span className="hidden rounded-lg border border-white/10 bg-[#050814]/60 px-2.5 py-1 text-[10px] tracking-wide text-slate-400 backdrop-blur-xl sm:inline">
              Drag 360°
            </span>
          )}
        </div>
      </div>

      {/* Minimalist Smoked-Glass Optical Mode Pills */}
      <div
        role="tablist"
        aria-label="Optical refraction mode selector"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {ASTRA_OPTICAL_MODES.map((m) => {
          const isActive = m.id === mode;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChangeMode(m.id)}
              className={`rounded-xl border px-3 py-2 text-left backdrop-blur-xl transition ${
                isActive
                  ? "border-[#E2C275]/55 bg-white/[0.08] text-[#F8FAFC] shadow-[0_0_24px_-10px_rgba(226,194,117,0.45)]"
                  : "border-white/[0.08] bg-[#090f22]/65 text-slate-400 hover:border-white/20 hover:bg-white/[0.06] hover:text-slate-100"
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: m.colorHex }}
                />
                <span>{m.label}</span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                {m.diopterTag}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
