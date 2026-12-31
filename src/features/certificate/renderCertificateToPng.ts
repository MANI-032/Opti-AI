/**
 * Pure HiDPI Canvas renderer for the collectible Space-Styled OptiAI Vision Certificate.
 * Renders directly to native 1080×1080 (Square Post) or 1080×1920 (Story Card) pixels
 * so the live preview and downloaded PNG share identical sharp graphics & typography.
 */

import type { CertificateFormat, CosmicTier } from "./cosmicTier";

export interface CertificateRenderData {
  userName?: string;
  dateLabel: string;
  calibrationBadge: string;
  tier: CosmicTier;
  odSph: string;
  odAcuity: string;
  odSubtitle: string;
  osSph: string;
  osAcuity: string;
  osSubtitle: string;
  reliabilityPct: number;
  contrastLabel?: string | null;
  astigmatismLabel?: string | null;
}

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrapBalancedCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const full = words.join(" ");
  if (ctx.measureText(full).width <= maxWidth || words.length === 1) {
    return [full];
  }

  // Try a balanced 2-line split first so short orphans like "focus." never sit alone
  let bestSplit: [string, string] | null = null;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const line1 = words.slice(0, i).join(" ");
    const line2 = words.slice(i).join(" ");
    const w1 = ctx.measureText(line1).width;
    const w2 = ctx.measureText(line2).width;
    if (w1 <= maxWidth && w2 <= maxWidth) {
      const diff = Math.abs(w1 - w2);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSplit = [line1, line2];
      }
    }
  }
  if (bestSplit) return bestSplit;

  // Fallback to greedy wrap if more than 2 lines are required
  const lines: string[] = [];
  let current = words[0] ?? "";
  for (let i = 1; i < words.length; i++) {
    const word = words[i] ?? "";
    const candidate = `${current} ${word}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawSparkleStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.24;
    const angle = (i * Math.PI) / 4;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCosmicEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  accent: string,
  secondary: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Outer aura
  const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 68);
  aura.addColorStop(0, "rgba(34, 211, 238, 0.35)");
  aura.addColorStop(0.55, "rgba(139, 92, 246, 0.18)");
  aura.addColorStop(1, "rgba(4, 7, 20, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 68, 0, Math.PI * 2);
  ctx.fill();

  // Tilted orbital ring
  ctx.save();
  ctx.rotate(-0.32);
  const ringGrad = ctx.createLinearGradient(-56, 0, 56, 0);
  ringGrad.addColorStop(0, accent);
  ringGrad.addColorStop(1, secondary);
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = 2.6;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.ellipse(0, 0, 56, 20, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Orbiting star node
  ctx.fillStyle = "#F8FAFC";
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(54, -4, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Geometric eye outline
  const eyeGrad = ctx.createLinearGradient(-34, -18, 34, 18);
  eyeGrad.addColorStop(0, "#E0F2FE");
  eyeGrad.addColorStop(0.5, accent);
  eyeGrad.addColorStop(1, secondary);
  ctx.strokeStyle = eyeGrad;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.quadraticCurveTo(0, -30, 36, 0);
  ctx.quadraticCurveTo(0, 30, -36, 0);
  ctx.closePath();
  ctx.stroke();

  // Glowing iris + core
  const irisGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, 14);
  irisGrad.addColorStop(0, "#FFFFFF");
  irisGrad.addColorStop(0.45, accent);
  irisGrad.addColorStop(1, "#312E81");
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#040714";
  ctx.beginPath();
  ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(-2.5, -2.5, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function renderCertificateToCanvas(
  canvas: HTMLCanvasElement,
  data: CertificateRenderData,
  format: CertificateFormat
): void {
  const width = 1080;
  const height = format === "story" ? 1920 : 1080;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const isStory = format === "story";
  const fontStack = '"Inter", "SF Pro Display", "Segoe UI", system-ui, -apple-system, sans-serif';
  const monoStack = '"JetBrains Mono", "SFMono-Regular", ui-monospace, Consolas, monospace';

  // 1. Deep Cosmic Space Background Gradient (#040714 -> #0B132B -> #1E1B4B)
  const bg = ctx.createLinearGradient(0, 0, width * 0.8, height);
  bg.addColorStop(0, "#040714");
  bg.addColorStop(0.48, "#0B132B");
  bg.addColorStop(1, "#1E1B4B");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Nebula Aura Blooms (cyan / violet / indigo)
  const blooms = [
    { x: width * 0.18, y: height * 0.16, r: 520, c: "rgba(34, 211, 238, 0.22)" },
    { x: width * 0.86, y: height * 0.24, r: 560, c: "rgba(139, 92, 246, 0.24)" },
    { x: width * 0.5, y: height * 0.78, r: 620, c: "rgba(79, 70, 229, 0.26)" },
    { x: width * 0.82, y: height * 0.86, r: 420, c: data.tier.glowRgba },
  ];
  for (const b of blooms) {
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    g.addColorStop(0, b.c);
    g.addColorStop(1, "rgba(4, 7, 20, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  // 3. Deterministic Multi-Depth Starfield
  const rng = createSeededRng(20261230 + (isStory ? 99 : 0));
  const starCount = isStory ? 260 : 170;
  for (let i = 0; i < starCount; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const r = 0.6 + Math.pow(rng(), 2.6) * 2.4;
    const alpha = 0.22 + rng() * 0.72;
    ctx.fillStyle =
      rng() > 0.82
        ? `rgba(186, 230, 253, ${alpha})`
        : rng() > 0.7
          ? `rgba(221, 214, 254, ${alpha})`
          : `rgba(255, 255, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle decorative 4-point sparkle stars
  const sparkles = [
    { x: 132, y: isStory ? 210 : 140, r: 10 },
    { x: 948, y: isStory ? 340 : 170, r: 12 },
    { x: 118, y: isStory ? 1640 : 880, r: 9 },
    { x: 960, y: isStory ? 1480 : 900, r: 11 },
  ];
  for (const s of sparkles) {
    drawSparkleStar(ctx, s.x, s.y, s.r, "rgba(224, 242, 254, 0.85)");
  }

  // 4. Concentric Glowing Orbital Rings Behind Card Content
  const orbitCx = width / 2;
  const orbitCy = isStory ? 600 : 300;
  for (const radius of [220, 340, 470]) {
    ctx.strokeStyle = "rgba(148, 163, 184, 0.11)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(orbitCx, orbitCy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 5. Holographic Iridescent Outer Card Frame
  const pad = isStory ? 56 : 44;
  const frameW = width - pad * 2;
  const frameH = height - pad * 2;

  ctx.save();
  drawRoundedRectPath(ctx, pad, pad, frameW, frameH, 42);
  ctx.fillStyle = "rgba(15, 23, 42, 0.38)";
  ctx.fill();

  const borderGrad = ctx.createLinearGradient(pad, pad, pad + frameW, pad + frameH);
  borderGrad.addColorStop(0, "rgba(34, 211, 238, 0.85)");
  borderGrad.addColorStop(0.38, "rgba(129, 140, 248, 0.7)");
  borderGrad.addColorStop(0.7, "rgba(192, 132, 252, 0.75)");
  borderGrad.addColorStop(1, "rgba(52, 211, 153, 0.75)");
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 3.5;
  ctx.shadowColor = "rgba(56, 189, 248, 0.4)";
  ctx.shadowBlur = 24;
  ctx.stroke();
  ctx.restore();

  // Inner hairline frame
  drawRoundedRectPath(ctx, pad + 14, pad + 14, frameW - 28, frameH - 28, 30);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 6. Top Header Row
  const headerY = isStory ? 136 : 110;
  ctx.textAlign = "center";
  ctx.font = `700 ${isStory ? 24 : 21}px ${fontStack}`;
  ctx.fillStyle = "rgba(186, 230, 253, 0.92)";
  ctx.fillText("OPTIAI  ·  COSMIC VISION CERTIFICATE", width / 2, headerY);

  ctx.font = `500 ${isStory ? 20 : 17}px ${monoStack}`;
  ctx.fillStyle = "rgba(148, 163, 184, 0.92)";
  ctx.fillText(`${data.dateLabel}  ·  ${data.calibrationBadge}`, width / 2, headerY + 34);

  // 7. Custom Geometric OptiAI Cosmic Emblem
  const emblemY = isStory ? 355 : 252;
  drawCosmicEmblem(
    ctx,
    width / 2,
    emblemY,
    isStory ? 1.55 : 1.15,
    data.tier.accentHex,
    data.tier.secondaryHex
  );

  // 8. Optional User Name / Handle
  let cursorY = isStory ? 535 : 378;
  const trimmedName = data.userName?.trim();
  if (trimmedName) {
    ctx.font = `700 ${isStory ? 52 : 40}px ${fontStack}`;
    ctx.fillStyle = "#F8FAFC";
    ctx.fillText(trimmedName.slice(0, 26), width / 2, cursorY);
    cursorY += isStory ? 58 : 42;
  } else {
    cursorY += isStory ? 14 : 6;
  }

  // 9. Glowing Cosmic Rank Pill
  const pillText = data.tier.title;
  ctx.font = `800 ${isStory ? 26 : 21}px ${fontStack}`;
  const pillMetrics = ctx.measureText(pillText);
  const pillW = Math.min(frameW - 90, pillMetrics.width + 76);
  const pillH = isStory ? 66 : 54;
  const pillX = (width - pillW) / 2;
  const pillY = cursorY - (isStory ? 10 : 8);

  ctx.save();
  drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY);
  pillGrad.addColorStop(0, "rgba(34, 211, 238, 0.2)");
  pillGrad.addColorStop(0.5, "rgba(139, 92, 246, 0.24)");
  pillGrad.addColorStop(1, "rgba(52, 211, 153, 0.2)");
  ctx.fillStyle = pillGrad;
  ctx.fill();
  ctx.strokeStyle = data.tier.accentHex;
  ctx.lineWidth = 2.2;
  ctx.shadowColor = data.tier.glowRgba;
  ctx.shadowBlur = 18;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "#F8FAFC";
  ctx.font = `800 ${isStory ? 25 : 21}px ${fontStack}`;
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, width / 2, pillY + pillH / 2);
  ctx.textBaseline = "alphabetic";

  // Tagline with generous horizontal padding (>= 88 px each side on 1080 px canvas)
  const taglineFontSize = isStory ? 25 : 20;
  const taglineLineHeight = isStory ? 36 : 28;
  const taglineSideInset = isStory ? 104 : 88;
  const taglineMaxW = width - taglineSideInset * 2;
  ctx.font = `500 ${taglineFontSize}px ${fontStack}`;
  ctx.fillStyle = "rgba(203, 213, 225, 0.9)";
  const taglineLines = wrapBalancedCanvasText(ctx, data.tier.tagline, taglineMaxW);
  const taglineStartY = pillY + pillH + (isStory ? 50 : 38);
  taglineLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, taglineStartY + idx * taglineLineHeight);
  });
  const taglineBottomY =
    taglineStartY + Math.max(0, taglineLines.length - 1) * taglineLineHeight;

  // 10. Glassmorphic Side-by-Side OD & OS Power Blocks
  const blockY = Math.max(
    isStory ? 790 : 510,
    taglineBottomY + (isStory ? 54 : 34)
  );
  const gap = 28;
  const sidePad = isStory ? 96 : 86;
  const blockW = (width - sidePad * 2 - gap) / 2;
  const blockH = isStory ? 390 : 285;

  const drawEyeBlock = (
    x: number,
    code: string,
    title: string,
    sph: string,
    acuity: string,
    subtitle: string,
    accent: string
  ) => {
    ctx.save();
    drawRoundedRectPath(ctx, x, blockY, blockW, blockH, 28);
    ctx.fillStyle = "rgba(15, 23, 42, 0.62)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    // Subtle top accent bar
    drawRoundedRectPath(ctx, x + 28, blockY + 24, 52, 6, 3);
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.textAlign = "left";
    ctx.font = `700 ${isStory ? 22 : 18}px ${monoStack}`;
    ctx.fillStyle = "rgba(148, 163, 184, 0.95)";
    ctx.fillText(code, x + 28, blockY + (isStory ? 74 : 62));

    ctx.font = `600 ${isStory ? 26 : 22}px ${fontStack}`;
    ctx.fillStyle = "#E2E8F0";
    ctx.fillText(title, x + 28, blockY + (isStory ? 110 : 92));

    ctx.font = `800 ${isStory ? 84 : 68}px ${monoStack}`;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(sph, x + 28, blockY + (isStory ? 222 : 178));

    ctx.font = `600 ${isStory ? 28 : 22}px ${monoStack}`;
    ctx.fillStyle = accent;
    ctx.fillText(acuity, x + 28, blockY + (isStory ? 280 : 220));

    ctx.font = `500 ${isStory ? 21 : 17}px ${fontStack}`;
    ctx.fillStyle = "rgba(203, 213, 225, 0.78)";
    ctx.fillText(subtitle, x + 28, blockY + (isStory ? 334 : 256));
  };

  drawEyeBlock(
    sidePad,
    "OD · EST. SPH",
    "Right Eye",
    data.odSph,
    data.odAcuity,
    data.odSubtitle,
    data.tier.accentHex
  );
  drawEyeBlock(
    sidePad + blockW + gap,
    "OS · EST. SPH",
    "Left Eye",
    data.osSph,
    data.osAcuity,
    data.osSubtitle,
    data.tier.secondaryHex
  );

  // 11. Compact Badges Row (Contrast / Astigmatism / Reliability)
  const badges: string[] = [`Reliability ${data.reliabilityPct}%`];
  if (data.contrastLabel) badges.push(`Contrast: ${data.contrastLabel}`);
  if (data.astigmatismLabel) badges.push(`Astigmatism: ${data.astigmatismLabel}`);

  const badgeY = blockY + blockH + (isStory ? 54 : 36);
  const badgeFont = `600 ${isStory ? 22 : 18}px ${fontStack}`;
  ctx.font = badgeFont;
  const badgeGap = 16;
  const badgeWidths = badges.map((b) => ctx.measureText(b).width + 44);
  const totalBadgesW =
    badgeWidths.reduce((s, w) => s + w, 0) + badgeGap * (badges.length - 1);
  let bx = (width - totalBadgesW) / 2;
  const badgeH = isStory ? 54 : 44;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  badges.forEach((label, idx) => {
    const bw = badgeWidths[idx] ?? 140;
    drawRoundedRectPath(ctx, bx, badgeY, bw, badgeH, badgeH / 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = "#E2E8F0";
    ctx.font = badgeFont;
    ctx.fillText(label, bx + bw / 2, badgeY + badgeH / 2);
    bx += bw + badgeGap;
  });
  ctx.textBaseline = "alphabetic";

  // Story-only extra constellation flourish block
  if (isStory) {
    const panelY = badgeY + badgeH + 88;
    const panelW = width - sidePad * 2;
    drawRoundedRectPath(ctx, sidePad, panelY, panelW, 180, 26);
    ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.font = `700 22px ${fontStack}`;
    ctx.fillStyle = "#CBD5E1";
    ctx.fillText("CHECK YOUR EYESIGHT IN 3 MINUTES", width / 2, panelY + 72);
    ctx.font = `500 20px ${fontStack}`;
    ctx.fillStyle = "#94A3B8";
    ctx.fillText(
      "Calibrated 5×5 optics · Bayesian AI · 100% private",
      width / 2,
      panelY + 118
    );
  }

  // 12. Clean Footer
  const footerY = height - (isStory ? 116 : 92);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(sidePad, footerY - 36);
  ctx.lineTo(width - sidePad, footerY - 36);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.font = `700 ${isStory ? 26 : 22}px ${monoStack}`;
  ctx.fillStyle = "#38BDF8";
  ctx.fillText("opti-ai-vision.netlify.app", width / 2, footerY);

  ctx.font = `500 ${isStory ? 19 : 16}px ${fontStack}`;
  ctx.fillStyle = "rgba(148, 163, 184, 0.78)";
  ctx.fillText(
    "AI Vision Screening Estimate · Not a medical prescription",
    width / 2,
    footerY + 32
  );
}

export async function exportCertificatePngBlob(
  data: CertificateRenderData,
  format: CertificateFormat
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  renderCertificateToCanvas(canvas, data, format);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not render certificate PNG."));
      },
      "image/png",
      1.0
    );
  });
}
