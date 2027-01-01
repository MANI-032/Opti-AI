import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// Clean 5x7 uppercase bitmap glyphs for crisp dependency-free OG typography
const GLYPHS = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "01010", "01010", "00100"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "/": ["00001", "00001", "00010", "00100", "01000", "10000", "10000"],
  "·": ["00000", "00000", "00000", "00100", "00000", "00000", "00000"],
};

const W = 1200;
const H = 630;
const rgba = Buffer.alloc(W * H * 4);

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function blendPx(x, y, r, g, b, a) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= W || iy < 0 || iy >= H || a <= 0) return;
  const i = (iy * W + ix) * 4;
  const inv = 1 - a;
  rgba[i] = clamp(Math.round(r * a + rgba[i] * inv), 0, 255);
  rgba[i + 1] = clamp(Math.round(g * a + rgba[i + 1] * inv), 0, 255);
  rgba[i + 2] = clamp(Math.round(b * a + rgba[i + 2] * inv), 0, 255);
  rgba[i + 3] = 255;
}

function drawRect(x0, y0, w, h, r, g, b, a, radius = 0) {
  for (let y = Math.floor(y0); y < Math.ceil(y0 + h); y++) {
    for (let x = Math.floor(x0); x < Math.ceil(x0 + w); x++) {
      if (radius > 0) {
        const cx = clamp(x, x0 + radius, x0 + w - radius);
        const cy = clamp(y, y0 + radius, y0 + h - radius);
        const dist = Math.hypot(x - cx, y - cy);
        if (dist > radius) continue;
      }
      blendPx(x, y, r, g, b, a);
    }
  }
}

function drawText(text, startX, startY, scale, colorA, colorB = colorA, gap = 1) {
  const totalCols = text.length * (5 + gap);
  let cursorX = startX;
  for (let ci = 0; ci < text.length; ci++) {
    const ch = text[ci].toUpperCase();
    const g = GLYPHS[ch] || GLYPHS[" "];
    for (let ry = 0; ry < 7; ry++) {
      for (let rx = 0; rx < 5; rx++) {
        if (g[ry][rx] === "1") {
          const t = (ci * (5 + gap) + rx) / Math.max(1, totalCols);
          const cr = mix(colorA[0], colorB[0], t);
          const cg = mix(colorA[1], colorB[1], t);
          const cb = mix(colorA[2], colorB[2], t);
          drawRect(cursorX + rx * scale, startY + ry * scale, scale, scale, cr, cg, cb, 1, scale > 6 ? 1.5 : 0);
        }
      }
    }
    cursorX += (5 + gap) * scale;
  }
}

// 1. Deep cosmic background with cyan/indigo nebula gradients + coordinate grid
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const u = x / W;
    const v = y / H;
    let r = mix(4, 15, v * 0.8 + u * 0.2);
    let g = mix(7, 23, v * 0.65);
    let b = mix(20, 48, u * 0.55 + v * 0.3);

    // Cyan nebula near right 3D iris
    const dEye = Math.hypot((x - 905) / 360, (y - 315) / 320);
    const nEye = Math.max(0, 1 - dEye);
    r += nEye * nEye * 14;
    g += nEye * nEye * 92;
    b += nEye * nEye * 130;

    // Indigo glow top-left
    const dTop = Math.hypot((x - 160) / 420, (y - 90) / 320);
    const nTop = Math.max(0, 1 - dTop);
    r += nTop * nTop * 38;
    g += nTop * nTop * 26;
    b += nTop * nTop * 88;

    // Subtle coordinate grid lines
    if (x % 60 === 0 || y % 60 === 0) {
      r += 7;
      g += 12;
      b += 18;
    }

    const i = (y * W + x) * 4;
    rgba[i] = clamp(Math.round(r), 0, 255);
    rgba[i + 1] = clamp(Math.round(g), 0, 255);
    rgba[i + 2] = clamp(Math.round(b), 0, 255);
    rgba[i + 3] = 255;
  }
}

// Subtle holographic border frame
drawRect(22, 22, W - 44, 2, 56, 189, 248, 0.45);
drawRect(22, H - 24, W - 44, 2, 129, 140, 248, 0.45);
drawRect(22, 22, 2, H - 44, 56, 189, 248, 0.35);
drawRect(W - 24, 22, 2, H - 44, 129, 140, 248, 0.35);

// 2. Right-side Cosmic Glowing Iris & Optical Convergence Rays
const cx = 905;
const cy = 315;
for (let y = 80; y < 550; y++) {
  for (let x = 670; x < 1140; x++) {
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);

    // Outer orbital rings
    if (Math.abs(dist - 196) < 1.4 || Math.abs(dist - 168) < 1.1) {
      blendPx(x, y, 56, 189, 248, 0.38);
    }

    // Iris disc (radial fiber pattern)
    if (dist < 142 && dist > 48) {
      const t = (dist - 48) / 94;
      const fiber = 0.72 + 0.28 * Math.sin(angle * 34 + Math.sin(t * 9) * 1.4);
      const ir = mix(20, 14, t) * fiber + (t < 0.28 ? 85 : 0);
      const ig = mix(205, 62, t) * fiber + (t < 0.28 ? 60 : 0);
      const ib = mix(232, 168, t) * fiber;
      blendPx(x, y, ir, ig, ib, 0.92 * (1 - Math.max(0, (dist - 134) / 8)));
    }

    // Limbal glow ring
    if (Math.abs(dist - 142) < 3.2) {
      blendPx(x, y, 103, 232, 249, 0.85 * (1 - Math.abs(dist - 142) / 3.2));
    }

    // Deep obsidian pupil
    if (dist <= 48) {
      blendPx(x, y, 5, 10, 24, 0.98);
    }

    // Specular corneal glints
    const dGlint = Math.hypot(x - (cx - 28), y - (cy - 28));
    if (dGlint < 14) {
      blendPx(x, y, 224, 248, 255, 0.85 * (1 - dGlint / 14));
    }
    const dGlint2 = Math.hypot(x - (cx + 22), y - (cy + 18));
    if (dGlint2 < 7) {
      blendPx(x, y, 103, 232, 249, 0.6 * (1 - dGlint2 / 7));
    }
  }
}

// 3. Left-side Title, Subtitle & Feature Pill Badges
drawText("OPTIAI", 82, 162, 15, [240, 253, 255], [103, 232, 249], 1.4);
drawText("3D AI VISION SCREENING", 84, 300, 4.4, [56, 189, 248], [165, 180, 252], 1.2);
drawText("PRECISION OPTICS · ON-DEVICE PRIVACY", 84, 355, 2.7, [148, 163, 184], [203, 213, 225], 1.2);

// Accent pills
const pills = [
  { label: "BAYESIAN QUEST", x: 84, w: 232, c: [14, 165, 233] },
  { label: "3D LAB", x: 332, w: 122, c: [16, 185, 129] },
  { label: "EN / TE", x: 470, w: 128, c: [129, 140, 248] },
];
for (const p of pills) {
  drawRect(p.x, 424, p.w, 42, p.c[0], p.c[1], p.c[2], 0.22, 12);
  drawRect(p.x, 424, p.w, 2, p.c[0], p.c[1], p.c[2], 0.65);
  drawText(p.label, p.x + 18, 437, 2.3, [224, 242, 254], [255, 255, 255], 1);
}

// Bottom subtle tag
drawText("OPTI-AI-VISION", 84, 535, 2.4, [100, 116, 139], [148, 163, 184], 1.2);

const outPath = path.join(process.cwd(), "public", "og-optiai.png");
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, encodePng(W, H, rgba));
console.log(`Generated ${outPath} (${fs.statSync(outPath).size} bytes)`);
