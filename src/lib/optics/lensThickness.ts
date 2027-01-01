/**
 * Real optical sagitta lens thickness physics engine & trilingual Rx decoder.
 * Formula: s = (r^2 * |P|) / (2000 * (n - 1))
 *   r = half lens diameter (frameWidthMm / 2) in mm
 *   P = effective power along the thickest meridian (SPH + CYL for minus/plus magnitude)
 *   n = refractive index of optical material
 * Zero DOM, React, or Three.js dependencies.
 */

import type { AppLanguage } from "@/lib/i18n/translations";

export type RefractiveIndexValue = 1.5 | 1.59 | 1.67 | 1.74;

export interface LensMaterialSpec {
  index: RefractiveIndexValue;
  label: string;
  shortLabel: string;
  densityGPerCm3: number;
  abbeNumber: number;
}

export const LENS_MATERIALS: readonly LensMaterialSpec[] = [
  { index: 1.5, label: "1.50 Standard CR-39", shortLabel: "1.50 CR-39", densityGPerCm3: 1.32, abbeNumber: 58 },
  { index: 1.59, label: "1.59 Polycarbonate", shortLabel: "1.59 Poly", densityGPerCm3: 1.2, abbeNumber: 30 },
  { index: 1.67, label: "1.67 High-Index", shortLabel: "1.67 High", densityGPerCm3: 1.35, abbeNumber: 32 },
  { index: 1.74, label: "1.74 Ultra-Thin", shortLabel: "1.74 Ultra", densityGPerCm3: 1.47, abbeNumber: 33 },
] as const;

export interface LensThicknessInput {
  sphDiopter: number;
  cylDiopter?: number;
  frameWidthMm: number; // typical optical lens width 44..60 mm
  refractiveIndex: RefractiveIndexValue;
}

export interface LensThicknessResult {
  refractiveIndex: RefractiveIndexValue;
  effectivePowerD: number;
  lensType: "minus" | "plus" | "plano";
  sagittaMm: number;
  centerThicknessMm: number;
  edgeThicknessMm: number;
  maxThicknessMm: number;
  /** Approximate relative mass reduction % vs 1.50 Standard CR-39. */
  weightReductionPct: number;
  /** Percentage edge/center thickness saved vs 1.50 Standard CR-39. */
  thicknessReductionPct: number;
}

export interface LensIndexRecommendation {
  recommended: readonly RefractiveIndexValue[];
  headline: string;
  detail: string;
  tier: "standard" | "mid-high" | "ultra";
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function computeRawThickness(
  effectivePowerD: number,
  frameWidthMm: number,
  n: number
): { sagMm: number; centerMm: number; edgeMm: number; lensType: "minus" | "plus" | "plano" } {
  const r = clamp(frameWidthMm, 40, 66) / 2;
  const absP = Math.abs(effectivePowerD);
  const sagMm = (r * r * absP) / (2000 * (n - 1));

  if (absP < 0.125) {
    return { sagMm: 0, centerMm: 1.8, edgeMm: 1.8, lensType: "plano" };
  }

  if (effectivePowerD < 0) {
    // Minus (myopic) lens: thin center (1.8 mm safety floor), thicker outer edge
    const centerMm = 1.8;
    return { sagMm, centerMm, edgeMm: centerMm + sagMm, lensType: "minus" };
  }

  // Plus (hyperopic) lens: thin edge (1.2 mm safety floor), thicker center
  const edgeMm = 1.2;
  return { sagMm, centerMm: edgeMm + sagMm, edgeMm, lensType: "plus" };
}

/**
 * Computes effective meridian power incorporating SPH + CYL magnitude so the
 * thickest edge/center meridian is accurately represented.
 */
export function getEffectiveMeridianPower(sph: number, cyl = 0): number {
  const s = clamp(sph, -14, 12);
  const c = clamp(cyl, -6, 6);
  const p1 = s;
  const p2 = s + c;
  return Math.abs(p2) >= Math.abs(p1) ? p2 : p1;
}

export function computeLensThickness(input: LensThicknessInput): LensThicknessResult {
  const effectivePowerD = getEffectiveMeridianPower(input.sphDiopter, input.cylDiopter ?? 0);
  const base = computeRawThickness(effectivePowerD, input.frameWidthMm, 1.5);
  const cur = computeRawThickness(effectivePowerD, input.frameWidthMm, input.refractiveIndex);
  const spec =
    LENS_MATERIALS.find((m) => m.index === input.refractiveIndex) ?? LENS_MATERIALS[0]!;

  const baseMax = Math.max(base.centerMm, base.edgeMm);
  const curMax = Math.max(cur.centerMm, cur.edgeMm);

  const thicknessReductionPct =
    baseMax > 0 ? Math.max(0, Math.round(((baseMax - curMax) / baseMax) * 100)) : 0;

  // Approximate volume proportional to average thickness, scaled by material density ratio
  const baseAvg = (base.centerMm + base.edgeMm) / 2;
  const curAvg = (cur.centerMm + cur.edgeMm) / 2;
  const baseMassProxy = baseAvg * 1.32;
  const curMassProxy = curAvg * spec.densityGPerCm3;
  const weightReductionPct =
    input.refractiveIndex === 1.5
      ? 0
      : Math.max(-10, Math.round(((baseMassProxy - curMassProxy) / baseMassProxy) * 100));

  return {
    refractiveIndex: input.refractiveIndex,
    effectivePowerD: Number(effectivePowerD.toFixed(2)),
    lensType: cur.lensType,
    sagittaMm: Number(cur.sagMm.toFixed(2)),
    centerThicknessMm: Number(cur.centerMm.toFixed(2)),
    edgeThicknessMm: Number(cur.edgeMm.toFixed(2)),
    maxThicknessMm: Number(curMax.toFixed(2)),
    weightReductionPct,
    thicknessReductionPct,
  };
}

/**
 * Honest anti-upsell lens index recommendation based on peak meridian power.
 */
export function getLensIndexRecommendation(
  sphDiopter: number,
  cylDiopter = 0
): LensIndexRecommendation {
  const absP = Math.abs(getEffectiveMeridianPower(sphDiopter, cylDiopter));

  if (absP <= 2.0) {
    return {
      recommended: [1.5],
      headline: "Standard 1.50 is plenty — skip expensive upgrades",
      detail: `At ${absP.toFixed(2)} D max meridian power, 1.50 CR-39 delivers top optical clarity (Abbe 58) with slim aesthetics.`,
      tier: "standard",
    };
  }
  if (absP < 5.0) {
    return {
      recommended: [1.59, 1.67],
      headline: "1.59 Polycarbonate / 1.67 High-Index Recommended",
      detail: `At ${absP.toFixed(2)} D, upgrading to 1.59 or 1.67 visibly trims edge/center thickness for sleeker, lighter glasses.`,
      tier: "mid-high",
    };
  }
  return {
    recommended: [1.67, 1.74],
    headline: "1.67 / 1.74 Ultra-Thin Recommended",
    detail: `At ${absP.toFixed(2)} D, high-index materials substantially reduce lens bulk and frame distortion.`,
    tier: "ultra",
  };
}

function fmtSigned(n: number): string {
  if (Math.abs(n) < 0.01) return "0.00";
  return `${n > 0 ? "+" : "−"}${Math.abs(n).toFixed(2)}`;
}

/**
 * Plain-language optical prescription decoder in English, Telugu, and Hindi.
 */
export function decodePrescriptionPlainLanguage(params: {
  sph: number;
  cyl?: number;
  axis?: number;
  add?: number;
  lang: AppLanguage;
}): { headline: string; bullets: string[] } {
  const sph = Number.isFinite(params.sph) ? params.sph : 0;
  const cyl = Number.isFinite(params.cyl ?? 0) ? (params.cyl ?? 0) : 0;
  const axis = (((Math.round(params.axis ?? 90)) % 180) + 180) % 180;
  const add = Math.max(0, Number.isFinite(params.add ?? 0) ? (params.add ?? 0) : 0);

  if (params.lang === "hi") {
    const sphLine =
      sph <= -0.25
        ? `SPH ${fmtSigned(sph)} D → निकट दृष्टि दोष (मायोपिया): दूर के साइनबोर्ड या बोर्ड धुंधले दिखते हैं, माइनस लेंस किरणों को रेटिना पर वापस लाता है।`
        : sph >= 0.25
          ? `SPH ${fmtSigned(sph)} D → दूर दृष्टि दोष (हाइपरोपिया): पास के कार्य में आँखों पर तनाव, प्लस लेंस किरणों को पहले मोड़कर फ़ोकस करता है।`
          : "SPH 0.00 D → कोई प्रमुख गोलाकार (spherical) पावर नहीं (संतुलित)।";
    const bullets = [sphLine];
    if (Math.abs(cyl) >= 0.25) {
      bullets.push(
        `CYL ${fmtSigned(cyl)} D × AXIS ${axis}° → एस्टिगमैटिज़्म सुधार: कॉर्निया की हल्की असमान वक्रता को ${axis}° कोण पर संतुलित करता है।`
      );
    }
    if (add >= 0.5) {
      bullets.push(
        `ADD +${add.toFixed(2)} D → रीडिंग / प्रेसबायोपिया सहायता: मोबाइल और किताब पढ़ने के लिए अतिरिक्त मैग्निफ़ाइंग पावर।`
      );
    }
    return {
      headline: "आपकी पावर का सरल हिंदी अर्थ",
      bullets,
    };
  }

  if (params.lang === "te") {
    const sphLine =
      sph <= -0.25
        ? `SPH ${fmtSigned(sph)} D → సమీప దృష్టి లోపం (మయోపియా): దూరపు బోర్డులు/అక్షరాలు మసకగా ఉంటాయి; మైనస్ లెన్స్ కిరణాలను రెటీనాపై స్పష్టంగా కేంద్రీకరిస్తుంది.`
        : sph >= 0.25
          ? `SPH ${fmtSigned(sph)} D → హైపరోపియా: దగ్గరి పనులకు కంటి శ్రమ కలుగుతుంది; ప్లస్ లెన్స్ ఫోకస్‌ను సరిచేస్తుంది.`
          : "SPH 0.00 D → సాధారణ సమతుల్య దృష్టి.";
    const bullets = [sphLine];
    if (Math.abs(cyl) >= 0.25) {
      bullets.push(
        `CYL ${fmtSigned(cyl)} D × AXIS ${axis}° → ఆస్టిగ్మాటిజం సవరణ: ${axis}° కోణంలో కంటి ఉపరితల అసమానతను సరిచేస్తుంది.`
      );
    }
    if (add >= 0.5) {
      bullets.push(
        `ADD +${add.toFixed(2)} D → రీడింగ్ / ప్రెస్బయోపియా సహాయం: దగ్గర చదవడానికి అదనపు పవర్.`
      );
    }
    return {
      headline: "మీ కంటి పవర్ యొక్క సులభమైన అర్థం",
      bullets,
    };
  }

  const sphLine =
    sph <= -0.25
      ? `SPH ${fmtSigned(sph)} D → Myopia (nearsightedness): distant signs look soft. A concave (−) lens shifts focus backward onto the retina.`
      : sph >= 0.25
        ? `SPH ${fmtSigned(sph)} D → Hyperopia (farsightedness): near tasks strain focus. A convex (+) lens shifts focus forward onto the retina.`
        : "SPH 0.00 D → Plano spherical power (balanced baseline distance refraction).";
  const bullets = [sphLine];
  if (Math.abs(cyl) >= 0.25) {
    bullets.push(
      `CYL ${fmtSigned(cyl)} D × AXIS ${axis}° → Astigmatism correction: cancels subtle oval corneal curvature along the ${axis}° meridian.`
    );
  }
  if (add >= 0.5) {
    bullets.push(
      `ADD +${add.toFixed(2)} D → Near reading boost (presbyopia support) for comfortable close-up books and phones.`
    );
  }
  return {
    headline: "Plain-Language Prescription Breakdown",
    bullets,
  };
}
