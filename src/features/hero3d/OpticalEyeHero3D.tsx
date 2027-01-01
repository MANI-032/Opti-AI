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
  CORNEA_FRAGMENT_SHADER,
  CORNEA_VERTEX_SHADER,
  IRIS_FRAGMENT_SHADER,
  IRIS_VERTEX_SHADER,
  RAY_BEAM_FRAGMENT_SHADER,
  RAY_BEAM_VERTEX_SHADER,
} from "./eyeShaders";

export type HeroOpticalMode =
  | "emmetropia"
  | "myopia"
  | "hyperopia"
  | "astigmatism";

interface ModeSpec {
  id: HeroOpticalMode;
  label: string;
  diopterTag: string;
  sph: number;
  cyl: number;
  axisDeg: number;
  caption: string;
  colorHex: string;
}

export const HERO_OPTICAL_MODES: readonly ModeSpec[] = [
  {
    id: "emmetropia",
    label: "Normal 6/6",
    diopterTag: "0.00 D",
    sph: 0,
    cyl: 0,
    axisDeg: 90,
    caption: "Parallel rays converge sharply right onto the fovea.",
    colorHex: "#34d399",
  },
  {
    id: "myopia",
    label: "Myopia",
    diopterTag: "−2.50 D",
    sph: -2.5,
    cyl: 0,
    axisDeg: 90,
    caption: "Rays converge in front of the retina — distance blurs.",
    colorHex: "#38bdf8",
  },
  {
    id: "hyperopia",
    label: "Hyperopia",
    diopterTag: "+2.00 D",
    sph: 2.0,
    cyl: 0,
    axisDeg: 90,
    caption: "Focal point falls behind the retina — near strain rises.",
    colorHex: "#a78bfa",
  },
  {
    id: "astigmatism",
    label: "Astigmatism",
    diopterTag: "Axis 90°",
    sph: -0.5,
    cyl: -1.75,
    axisDeg: 90,
    caption: "Sturm's conoid splits rays across two distinct focal planes.",
    colorHex: "#fbbf24",
  },
] as const;

interface OpticalEyeHero3DProps {
  mode: HeroOpticalMode;
  onChangeMode: (next: HeroOpticalMode) => void;
}

function makeGlowTexture(innerRgba: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.35, innerRgba.replace(/[\d.]+\)$/, "0.35)"));
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function HeroFallbackGraphic({ spec }: { spec: ModeSpec }) {
  const focal = computeFocalPoint({
    sphDiopter: spec.sph,
    cylDiopter: spec.cyl,
    axisDeg: spec.axisDeg,
  });
  // Map scene Z to SVG X coordinate cleanly
  const mapZ = (z: number) => 200 + (z / 4.8) * 120;
  const fX = Math.max(150, Math.min(350, mapZ(focal.focalZ)));
  const rX = mapZ(EYE_OPTICS_Z.retina);

  return (
    <div className="relative flex aspect-[16/11] w-full items-center justify-center rounded-3xl border border-white/10 bg-[#060d24]/80 p-6 backdrop-blur-xl">
      <svg viewBox="0 0 400 260" className="h-full w-full max-w-md" role="img" aria-label={`Optical ray diagram for ${spec.label}`}>
        <defs>
          <radialGradient id="ecoIris" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0f172a" />
            <stop offset="40%" stopColor="#06b6d4" />
            <stop offset="100%" stopColor="#312e81" />
          </radialGradient>
        </defs>
        {/* Eye hemisphere */}
        <circle cx="215" cy="130" r="88" fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="1.5" strokeDasharray="4 4" />
        {/* Retina arc */}
        <path d={`M ${rX - 24} 58 A 88 88 0 0 1 ${rX - 24} 202`} fill="none" stroke={spec.colorHex} strokeWidth="3" />
        {/* Cornea arc */}
        <path d="M 140 82 Q 112 130 140 178" fill="none" stroke="#67e8f9" strokeWidth="2.5" />
        {/* Incoming rays */}
        {[85, 108, 130, 152, 175].map((y, idx) => (
          <g key={idx}>
            <line x1="20" y1={y} x2="148" y2={y} stroke="#38bdf8" strokeWidth="1.6" strokeOpacity="0.65" />
            <line x1="148" y1={y} x2={fX} y2="130" stroke={spec.colorHex} strokeWidth="1.8" strokeOpacity="0.9" />
          </g>
        ))}
        {/* Iris disc */}
        <ellipse cx="148" cy="130" rx="8" ry="38" fill="url(#ecoIris)" stroke="#67e8f9" strokeWidth="1" />
        {/* Focal dot */}
        <circle cx={fX} cy="130" r="6" fill={spec.colorHex} />
        <text x={rX - 18} y="48" fill="#cbd5e1" fontSize="10" textAnchor="middle">Retina</text>
      </svg>
    </div>
  );
}

export function OpticalEyeHero3D({
  mode,
  onChangeMode,
}: OpticalEyeHero3DProps) {
  const { is3DEnabled } = useSpatialMode();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef<HeroOpticalMode>(mode);
  const [webGLFailed, setWebGLFailed] = useState(false);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const activeSpec =
    HERO_OPTICAL_MODES.find((m) => m.id === mode) ?? HERO_OPTICAL_MODES[0]!;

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

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1.4, 0.1, 80);
    // Hero oblique camera framing both the cornea/iris AND the focal convergence rays
    camera.position.set(11.6, 2.35, -7.8);
    camera.lookAt(0, 0, -0.35);

    const root = new THREE.Group();
    root.rotation.set(0.06, -0.05, 0);
    scene.add(root);

    // Track disposable resources cleanly
    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Subtle ambient/key lighting for crystalline lens & orbital frames
    scene.add(new THREE.AmbientLight(0x88b4ff, 0.45));
    const keyLight = new THREE.DirectionalLight(0x67e8f9, 1.6);
    keyLight.position.set(6, 7, -8);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x818cf8, 1.3);
    rimLight.position.set(-7, -4, 6);
    scene.add(rimLight);

    // 1. Retinal Hemisphere Wireframe Shell (open toward front cornea)
    const globeGeo = track(
      new THREE.SphereGeometry(3.42, 40, 28, 0, Math.PI * 2, 0.34, Math.PI - 0.34)
    );
    globeGeo.rotateX(Math.PI / 2); // Open toward -Z
    const globeWireMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.085,
      })
    );
    const globeMesh = new THREE.Mesh(globeGeo, globeWireMat);
    root.add(globeMesh);

    // Glowing inner retinal cup arc
    const retinaCupGeo = track(
      new THREE.SphereGeometry(3.34, 48, 28, 0, Math.PI * 2, 0, 1.18)
    );
    retinaCupGeo.rotateX(Math.PI / 2); // Cup at +Z pole (retina)
    const retinaCupMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const retinaCup = new THREE.Mesh(retinaCupGeo, retinaCupMat);
    root.add(retinaCup);

    // Precision orbital gimbal rings around the eye
    const outerRingGeo = track(new THREE.TorusGeometry(4.05, 0.014, 12, 128));
    const outerRingMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
      })
    );
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.set(Math.PI / 2.2, 0.35, 0);
    root.add(outerRing);

    const innerRingGeo = track(new THREE.TorusGeometry(3.72, 0.01, 12, 100));
    const innerRingMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x818cf8,
        transparent: true,
        opacity: 0.2,
      })
    );
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.set(0.5, Math.PI / 3.4, 0.2);
    root.add(innerRing);

    // 2. Procedural GLSL Iris Plane (facing -Z)
    const irisGeo = track(new THREE.CircleGeometry(1.78, 72));
    irisGeo.rotateY(Math.PI);
    const irisMat = track(
      new THREE.ShaderMaterial({
        vertexShader: IRIS_VERTEX_SHADER,
        fragmentShader: IRIS_FRAGMENT_SHADER,
        transparent: true,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uPupilRadius: { value: 0.34 },
          uOuterColor: { value: new THREE.Color("#0f2b6d") },
          uInnerColor: { value: new THREE.Color("#06b6d4") },
          uAccentColor: { value: new THREE.Color("#fbbf24") },
        },
      })
    );
    const irisMesh = new THREE.Mesh(irisGeo, irisMat);
    irisMesh.position.z = EYE_OPTICS_Z.iris;
    root.add(irisMesh);

    // Glowing limbal collar ring
    const limbalGeo = track(new THREE.TorusGeometry(1.8, 0.032, 16, 80));
    const limbalMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.48,
      })
    );
    const limbalMesh = new THREE.Mesh(limbalGeo, limbalMat);
    limbalMesh.position.z = EYE_OPTICS_Z.iris;
    root.add(limbalMesh);

    // 3. Cornea Dome with Fresnel GLSL Shader
    const corneaGeo = track(
      new THREE.SphereGeometry(2.12, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.52)
    );
    corneaGeo.rotateX(-Math.PI / 2); // Dome protrudes toward -Z
    const corneaMat = track(
      new THREE.ShaderMaterial({
        vertexShader: CORNEA_VERTEX_SHADER,
        fragmentShader: CORNEA_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uRimColor: { value: new THREE.Color("#22d3ee") },
          uSecondaryRim: { value: new THREE.Color("#818cf8") },
        },
      })
    );
    const corneaMesh = new THREE.Mesh(corneaGeo, corneaMat);
    corneaMesh.position.z = -1.62;
    corneaMesh.scale.set(1, 1, 0.92);
    root.add(corneaMesh);

    // 4. Translucent Crystalline Lens
    const crysGeo = track(new THREE.SphereGeometry(1.22, 32, 24));
    crysGeo.scale(1, 1, 0.42);
    const crysMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xa5f3fc,
        emissive: 0x0e7490,
        emissiveIntensity: 0.28,
        roughness: 0.08,
        metalness: 0.05,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    const crysMesh = new THREE.Mesh(crysGeo, crysMat);
    crysMesh.position.z = EYE_OPTICS_Z.crystallineLens;
    root.add(crysMesh);

    // 5. Optical Axis Reference Line
    const axisGeo = track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, -8.5),
        new THREE.Vector3(0, 0, 5.8),
      ])
    );
    const axisMat = track(
      new THREE.LineDashedMaterial({
        color: 0x94a3b8,
        dashSize: 0.18,
        gapSize: 0.14,
        transparent: true,
        opacity: 0.35,
      })
    );
    const axisLine = new THREE.Line(axisGeo, axisMat);
    axisLine.computeLineDistances();
    root.add(axisLine);

    // 6. Focal Point Plasma Halo Sprites (primary + astigmatic split ring)
    const glowTex = track(makeGlowTexture("rgba(52, 211, 153, 1.0)"));
    const primaryFocusMat = track(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x34d399,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.95,
      })
    );
    const primaryFocusSprite = new THREE.Sprite(primaryFocusMat);
    primaryFocusSprite.scale.set(1.25, 1.25, 1);
    primaryFocusSprite.position.set(0, 0, EYE_OPTICS_Z.retina);
    root.add(primaryFocusSprite);

    const secondaryFocusMat = track(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xfbbf24,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0,
      })
    );
    const secondaryFocusSprite = new THREE.Sprite(secondaryFocusMat);
    secondaryFocusSprite.scale.set(1.0, 1.0, 1);
    secondaryFocusSprite.position.set(0, 0, EYE_OPTICS_Z.retina);
    root.add(secondaryFocusSprite);

    // Retinal blur disc indicator on the fovea plane
    const blurDiscGeo = track(new THREE.RingGeometry(0.06, 0.24, 48));
    const blurDiscMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const blurDiscMesh = new THREE.Mesh(blurDiscGeo, blurDiscMat);
    blurDiscMesh.position.z = EYE_OPTICS_Z.retina - 0.04;
    root.add(blurDiscMesh);

    // 7. Animated Volumetric Light Rays (8 radial rays — split tangential/sagittal colors for Astigmatism)
    const RAY_COUNT = 8;
    const beamMatA = track(
      new THREE.ShaderMaterial({
        vertexShader: RAY_BEAM_VERTEX_SHADER,
        fragmentShader: RAY_BEAM_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color("#34d399") },
          uOpacity: { value: 0.62 },
          uSpeed: { value: 4.2 },
        },
      })
    );
    const beamMatB = track(
      new THREE.ShaderMaterial({
        vertexShader: RAY_BEAM_VERTEX_SHADER,
        fragmentShader: RAY_BEAM_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color("#34d399") },
          uOpacity: { value: 0.62 },
          uSpeed: { value: 4.6 },
        },
      })
    );

    const rayMeshes: Array<{ mesh: THREE.Mesh; angle: number; isTangential: boolean }> = [];
    const buildRayGeometry = (angle: number, targetZ: number): THREE.TubeGeometry => {
      const pts = computeRayPathPoints({
        radialOffset: 1.05,
        angleRad: angle,
        focalZ: targetZ,
        withLens: false,
        startZ: -7.9,
      }).map((p) => new THREE.Vector3(p.x, p.y, p.z));
      const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.04);
      return new THREE.TubeGeometry(curve, 36, 0.022, 6, false);
    };

    for (let i = 0; i < RAY_COUNT; i++) {
      const angle = (i / RAY_COUNT) * Math.PI * 2;
      const isTangential = i % 2 === 0;
      const geo = buildRayGeometry(angle, EYE_OPTICS_Z.retina);
      const mesh = new THREE.Mesh(geo, isTangential ? beamMatA : beamMatB);
      root.add(mesh);
      rayMeshes.push({ mesh, angle, isTangential });
    }

    // 8. Floating Micro-Photon Particles along the optical axis
    const PARTICLE_COUNT = 160;
    const pPositions = new Float32Array(PARTICLE_COUNT * 3);
    const pSpeeds = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const rad = 0.25 + Math.random() * 4.4;
      pPositions[i * 3] = Math.cos(angle) * rad;
      pPositions[i * 3 + 1] = Math.sin(angle) * rad;
      pPositions[i * 3 + 2] = -8.2 + Math.random() * 12.6;
      pSpeeds[i] = 0.012 + Math.random() * 0.026;
    }
    const pGeo = track(new THREE.BufferGeometry());
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    const pMat = track(
      new THREE.PointsMaterial({
        color: 0x7dd3fc,
        size: 0.065,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const particles = new THREE.Points(pGeo, pMat);
    root.add(particles);

    // ResizeObserver for crisp responsive viewport matching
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

    // Pointer tracking + drag-to-orbit interaction
    let pointerX = 0;
    let pointerY = 0;
    let isDragging = false;
    let lastDragX = 0;
    let lastDragY = 0;
    let orbitYaw = 0;
    let orbitPitch = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = wrapper.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      if (isDragging) {
        orbitYaw += (e.clientX - lastDragX) * 0.008;
        orbitPitch = Math.max(
          -0.65,
          Math.min(0.65, orbitPitch + (e.clientY - lastDragY) * 0.006)
        );
        lastDragX = e.clientX;
        lastDragY = e.clientY;
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    wrapper.addEventListener("pointermove", onPointerMove);
    wrapper.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);

    // Off-screen pause via IntersectionObserver
    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(wrapper);

    // Smooth lerped optical state
    let curTangentialZ = EYE_OPTICS_Z.retina;
    let curSagittalZ = EYE_OPTICS_Z.retina;
    let lastRebuiltT = -999;
    let lastRebuiltS = -999;
    const curColorA = new THREE.Color("#34d399");
    const curColorB = new THREE.Color("#34d399");
    const targetColorA = new THREE.Color("#34d399");
    const targetColorB = new THREE.Color("#34d399");

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!isVisible) return;

      const t = clock.getElapsedTime();
      const spec =
        HERO_OPTICAL_MODES.find((m) => m.id === modeRef.current) ??
        HERO_OPTICAL_MODES[0]!;
      const focal = computeFocalPoint({
        sphDiopter: spec.sph,
        cylDiopter: spec.cyl,
        axisDeg: spec.axisDeg,
      });

      const isAstig = spec.id === "astigmatism";
      const goalT = isAstig ? focal.tangentialZ : focal.focalZ;
      const goalS = isAstig ? focal.sagittalZ : focal.focalZ;

      curTangentialZ += (goalT - curTangentialZ) * 0.09;
      curSagittalZ += (goalS - curSagittalZ) * 0.09;

      targetColorA.set(spec.colorHex);
      targetColorB.set(isAstig ? "#38bdf8" : spec.colorHex);
      curColorA.lerp(targetColorA, 0.1);
      curColorB.lerp(targetColorB, 0.1);

      // Update shaders
      irisMat.uniforms.uTime!.value = t;
      const distFromCenter = Math.hypot(pointerX, pointerY);
      const targetPupil = 0.29 + Math.min(0.11, distFromCenter * 0.06) + Math.sin(t * 1.4) * 0.015;
      irisMat.uniforms.uPupilRadius!.value +=
        (targetPupil - (irisMat.uniforms.uPupilRadius!.value as number)) * 0.08;
      corneaMat.uniforms.uTime!.value = t;
      beamMatA.uniforms.uTime!.value = t;
      beamMatB.uniforms.uTime!.value = t;
      (beamMatA.uniforms.uColor!.value as THREE.Color).copy(curColorA);
      (beamMatB.uniforms.uColor!.value as THREE.Color).copy(curColorB);

      // Rebuild ray tubes only while focal point is actively transitioning
      if (
        Math.abs(curTangentialZ - lastRebuiltT) > 0.025 ||
        Math.abs(curSagittalZ - lastRebuiltS) > 0.025
      ) {
        for (const r of rayMeshes) {
          const oldGeo = r.mesh.geometry;
          r.mesh.geometry = buildRayGeometry(
            r.angle,
            r.isTangential ? curTangentialZ : curSagittalZ
          );
          oldGeo.dispose();
        }
        lastRebuiltT = curTangentialZ;
        lastRebuiltS = curSagittalZ;
      }

      // Focus glow sprites + retina blur disc
      primaryFocusMat.color.copy(curColorA);
      primaryFocusSprite.position.z = curTangentialZ;
      const pulse = 1 + Math.sin(t * 3.8) * 0.12;
      primaryFocusSprite.scale.set(1.18 * pulse, 1.18 * pulse, 1);

      secondaryFocusMat.color.copy(curColorB);
      secondaryFocusSprite.position.z = curSagittalZ;
      secondaryFocusMat.opacity = isAstig ? 0.85 : 0;

      retinaCupMat.color.copy(curColorA);
      blurDiscMat.color.copy(curColorA);
      const blurScale = 1 + focal.retinalBlurRadius * 3.8;
      blurDiscMesh.scale.set(blurScale, blurScale, 1);
      blurDiscMat.opacity = isAstig ? 0.48 : focal.retinalBlurRadius < 0.08 ? 0.7 : 0.42;

      // Ambient orbital gimbal rotation
      outerRing.rotation.z = t * 0.14;
      innerRing.rotation.y = Math.PI / 3.4 - t * 0.18;

      // Drifting micro-photons
      const posAttr = pGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        let pz = posAttr.getZ(i) + (pSpeeds[i] ?? 0.02);
        if (pz > 4.4) pz = -8.2;
        posAttr.setZ(i, pz);
      }
      posAttr.needsUpdate = true;

      // Spring-damped lifelike eye tracking + user drag orbit
      const targetRotY = -0.05 + orbitYaw + pointerX * 0.14;
      const targetRotX = 0.06 + orbitPitch + pointerY * 0.09;
      root.rotation.y += (targetRotY - root.rotation.y) * 0.06;
      root.rotation.x += (targetRotX - root.rotation.x) * 0.06;

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      wrapper.removeEventListener("pointermove", onPointerMove);
      wrapper.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      for (const r of rayMeshes) {
        r.mesh.geometry.dispose();
      }
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
    };
  }, [is3DEnabled]);

  const showFallback = !is3DEnabled || webGLFailed;

  return (
    <div className="space-y-3">
      <div
        ref={wrapperRef}
        className="relative aspect-[16/11] w-full cursor-grab overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-b from-[#071029]/90 via-[#060b1d]/95 to-[#040714] shadow-[0_30px_90px_-30px_rgba(34,211,238,0.45)] active:cursor-grabbing"
      >
        {showFallback ? (
          <HeroFallbackGraphic spec={activeSpec} />
        ) : (
          <canvas
            ref={canvasRef}
            aria-label={`Interactive 3D eye optics model demonstrating ${activeSpec.label}`}
            className="block h-full w-full"
          />
        )}

        {/* Top subtle telemetry badge */}
        <div className="pointer-events-none absolute left-3.5 top-3.5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#050b1f]/75 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-cyan-200 backdrop-blur-md">
          <span
            className="h-2 w-2 rounded-full"
            style={{
              backgroundColor: activeSpec.colorHex,
              boxShadow: `0 0 10px ${activeSpec.colorHex}`,
            }}
          />
          <span>
            {activeSpec.label} · {activeSpec.diopterTag}
          </span>
        </div>

        {/* Bottom optical hint overlay */}
        <div className="pointer-events-none absolute inset-x-3.5 bottom-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="rounded-lg border border-white/10 bg-[#050b1f]/75 px-2.5 py-1 text-slate-200 backdrop-blur-md">
            {activeSpec.caption}
          </span>
          {!showFallback && (
            <span className="hidden rounded-lg border border-white/10 bg-[#050b1f]/65 px-2 py-1 text-[10px] text-slate-400 backdrop-blur-md sm:inline">
              Drag to orbit 3D
            </span>
          )}
        </div>
      </div>

      {/* Interactive 3D Mode Pills */}
      <div
        role="tablist"
        aria-label="Optical refraction mode selector"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {HERO_OPTICAL_MODES.map((m) => {
          const isActive = m.id === mode;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChangeMode(m.id)}
              className={`rounded-xl border px-3 py-2 text-left transition ${
                isActive
                  ? "border-cyan-400/60 bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 text-white shadow-[0_0_24px_-8px_rgba(34,211,238,0.55)]"
                  : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: m.colorHex }}
                />
                <span className="truncate">{m.label}</span>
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
