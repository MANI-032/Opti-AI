/**
 * Procedural Three.js 3D luxury eyewear frame generator.
 * Builds 6 distinct silhouettes with realistic metallic/acetate materials
 * and optical lens coatings (zero external .glb downloads).
 */

import * as THREE from "three";
import type { FrameStyleId } from "@/lib/tryon/faceFitMath";

export type FrameColorId = "obsidian" | "gold" | "tortoise" | "titanium" | "indigo";
export type LensCoatingId = "clear" | "blue-light" | "sun-tint";

export interface FrameColorSpec {
  id: FrameColorId;
  label: string;
  hex: string;
  metalness: number;
  roughness: number;
}

export const FRAME_COLORS: readonly FrameColorSpec[] = [
  { id: "obsidian", label: "Obsidian Black", hex: "#141821", metalness: 0.25, roughness: 0.3 },
  { id: "gold", label: "Brushed Gold", hex: "#D4AF37", metalness: 0.88, roughness: 0.24 },
  { id: "tortoise", label: "Tortoise Amber", hex: "#6B3E26", metalness: 0.14, roughness: 0.38 },
  { id: "titanium", label: "Titanium Silver", hex: "#B0B8C4", metalness: 0.92, roughness: 0.2 },
  { id: "indigo", label: "Cosmic Indigo", hex: "#3730A3", metalness: 0.55, roughness: 0.26 },
] as const;

export const LENS_COATINGS: ReadonlyArray<{
  id: LensCoatingId;
  label: string;
  color: string;
  opacity: number;
  emissive: string;
}> = [
  { id: "clear", label: "Clear Anti-Glare", color: "#e0f2fe", opacity: 0.2, emissive: "#0284c7" },
  { id: "blue-light", label: "Blue-Light Cut", color: "#fef3c7", opacity: 0.26, emissive: "#38bdf8" },
  { id: "sun-tint", label: "Photochromic Sun", color: "#0f172a", opacity: 0.72, emissive: "#020617" },
] as const;

function makeRoundedLensShape(
  rx: number,
  ry: number,
  topFlat = 0.0,
  catLift = 0.0
): THREE.Shape {
  const s = new THREE.Shape();
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    let x = Math.cos(a) * rx;
    let y = Math.sin(a) * ry;
    if (y > 0 && topFlat > 0) {
      y *= 1 - topFlat * 0.28;
    }
    if (y > 0 && catLift > 0) {
      // Lift outer upper corner slightly for cat-eye flair
      const outerFactor = Math.max(0, x / rx);
      y += outerFactor * catLift;
      x += outerFactor * catLift * 0.35;
    }
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  return s;
}

function makeRimFromShape(
  shape: THREE.Shape,
  tubeRadius: number,
  mat: THREE.Material
): THREE.Mesh {
  const pts2 = shape.getPoints(48);
  const pts3 = pts2.map((p) => new THREE.Vector3(p.x, p.y, 0));
  const curve = new THREE.CatmullRomCurve3(pts3, true);
  const geo = new THREE.TubeGeometry(curve, 64, tubeRadius, 12, true);
  return new THREE.Mesh(geo, mat);
}

function addTemples(
  group: THREE.Group,
  hingeX: number,
  hingeY: number,
  templeMat: THREE.Material,
  thickness = 0.036
): void {
  for (const side of [-1, 1] as const) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * hingeX, hingeY, 0),
      new THREE.Vector3(side * (hingeX + 0.05), hingeY, -0.58),
      new THREE.Vector3(side * (hingeX + 0.04), hingeY - 0.04, -1.28),
      new THREE.Vector3(side * (hingeX + 0.02), hingeY - 0.28, -1.56),
    ]);
    const geo = new THREE.TubeGeometry(curve, 24, thickness, 8, false);
    group.add(new THREE.Mesh(geo, templeMat));
  }
}

export interface BuiltGlassesHandle {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Builds a centered 3D eyewear frame whose local origin sits cleanly at the
 * nose-bridge midpoint (+Z forward, -Z toward ears, width ~2.3 scene units).
 */
export function buildProceduralGlasses(
  style: FrameStyleId,
  colorId: FrameColorId,
  coatingId: LensCoatingId
): BuiltGlassesHandle {
  const group = new THREE.Group();
  const colorSpec = FRAME_COLORS.find((c) => c.id === colorId) ?? FRAME_COLORS[0]!;
  const coatSpec = LENS_COATINGS.find((c) => c.id === coatingId) ?? LENS_COATINGS[0]!;

  const frameMat = new THREE.MeshStandardMaterial({
    color: colorSpec.hex,
    metalness: colorSpec.metalness,
    roughness: colorSpec.roughness,
  });

  const lensMat = new THREE.MeshPhysicalMaterial({
    color: coatSpec.color,
    emissive: coatSpec.emissive,
    emissiveIntensity: coatingId === "blue-light" ? 0.28 : 0.06,
    transparent: true,
    opacity: coatSpec.opacity,
    roughness: 0.06,
    metalness: coatingId === "sun-tint" ? 0.35 : 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const offset = 0.62;

  if (style === "cosmic-shield") {
    // Wraparound futuristic visor frame
    const visorShape = new THREE.Shape();
    visorShape.moveTo(-1.14, 0.28);
    visorShape.quadraticCurveTo(0, 0.39, 1.14, 0.28);
    visorShape.quadraticCurveTo(1.22, -0.08, 0.98, -0.32);
    visorShape.quadraticCurveTo(0.28, -0.39, 0, -0.18);
    visorShape.quadraticCurveTo(-0.28, -0.39, -0.98, -0.32);
    visorShape.quadraticCurveTo(-1.22, -0.08, -1.14, 0.28);

    const visorGeo = new THREE.ShapeGeometry(visorShape, 24);
    const visorMesh = new THREE.Mesh(visorGeo, lensMat);
    visorMesh.position.z = 0.04;
    group.add(visorMesh);

    const rim = makeRimFromShape(visorShape, 0.036, frameMat);
    rim.position.z = 0.04;
    group.add(rim);

    // Top luminous browbar accent
    const browGeo = new THREE.BoxGeometry(2.26, 0.075, 0.07);
    const brow = new THREE.Mesh(browGeo, frameMat);
    brow.position.set(0, 0.32, 0.04);
    group.add(brow);
    addTemples(group, 1.16, 0.18, frameMat, 0.042);
  } else {
    const isRound = style === "round";
    const isAviator = style === "aviator";
    const isCatEye = style === "cat-eye";
    const isRimless = style === "rimless";

    const rx = isRound ? 0.44 : isAviator ? 0.5 : 0.48;
    const ry = isRound ? 0.42 : isAviator ? 0.42 : isCatEye ? 0.33 : 0.35;
    const tubeR = isRimless ? 0.012 : isAviator ? 0.022 : 0.048;

    const leftShape = makeRoundedLensShape(
      rx,
      ry,
      style === "wayfarer" ? 0.55 : isAviator ? 0.4 : 0,
      isCatEye ? 0.14 : 0
    );
    const rightShape = makeRoundedLensShape(
      rx,
      ry,
      style === "wayfarer" ? 0.55 : isAviator ? 0.4 : 0,
      isCatEye ? 0.14 : 0
    );

    const leftLens = new THREE.Mesh(new THREE.ShapeGeometry(leftShape, 24), lensMat);
    leftLens.position.set(-offset, 0, 0);
    group.add(leftLens);

    const rightLens = new THREE.Mesh(new THREE.ShapeGeometry(rightShape, 24), lensMat);
    rightLens.scale.x = -1; // mirror cat-eye symmetry
    rightLens.position.set(offset, 0, 0);
    group.add(rightLens);

    if (!isRimless) {
      const lRim = makeRimFromShape(leftShape, tubeR, frameMat);
      lRim.position.set(-offset, 0, 0);
      group.add(lRim);

      const rRim = makeRimFromShape(rightShape, tubeR, frameMat);
      rRim.scale.x = -1;
      rRim.position.set(offset, 0, 0);
      group.add(rRim);
    }

    // Center nose bridge
    const bridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.18, 0.08, 0.01),
      new THREE.Vector3(0, 0.16, 0.04),
      new THREE.Vector3(0.18, 0.08, 0.01),
    ]);
    group.add(
      new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 12, isRimless ? 0.018 : 0.032, 8, false), frameMat)
    );

    // Classic Aviator double brow bar
    if (isAviator) {
      const barGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.62, 10);
      barGeo.rotateZ(Math.PI / 2);
      const bar = new THREE.Mesh(barGeo, frameMat);
      bar.position.set(0, 0.34, 0.02);
      group.add(bar);
    }

    addTemples(group, offset + rx, isCatEye ? 0.18 : 0.1, frameMat, isRimless ? 0.02 : 0.036);
  }

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
    frameMat.dispose();
    lensMat.dispose();
  };

  return { group, dispose };
}
