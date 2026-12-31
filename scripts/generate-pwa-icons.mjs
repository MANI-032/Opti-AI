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
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function blendOver(dst, r, g, b, a) {
  const inv = 1 - a;
  dst[0] = r * a + dst[0] * inv;
  dst[1] = g * a + dst[1] * inv;
  dst[2] = b * a + dst[2] * inv;
}

// Precompute smooth polyline for upper/lower quadratic Bezier almond eye
const EYE_HALF_W = 0.6;
const EYE_CTRL_Y = 0.62;
const EYE_SAMPLES = 48;
const EYE_POINTS = [];
for (let i = 0; i <= EYE_SAMPLES; i++) {
  const t = i / EYE_SAMPLES;
  const x = (1 - t) * (1 - t) * -EYE_HALF_W + 2 * (1 - t) * t * 0 + t * t * EYE_HALF_W;
  const y = 2 * (1 - t) * t * EYE_CTRL_Y;
  EYE_POINTS.push([x, y]);
}

function pointToSegDistSq(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy || 1;
  let t = (wx * vx + wy * vy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const dx = px - (ax + t * vx);
  const dy = py - (ay + t * vy);
  return dx * dx + dy * dy;
}

function distanceToEyeOutline(mx, my) {
  const ay = Math.abs(my);
  let minSq = Infinity;
  for (let i = 0; i < EYE_SAMPLES; i++) {
    const a = EYE_POINTS[i];
    const b = EYE_POINTS[i + 1];
    const dSq = pointToSegDistSq(mx, ay, a[0], a[1], b[0], b[1]);
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}

function sampleCosmicIcon(px, py, size, markScale, roundedBg) {
  // Normalize pixel center to [-1, 1]
  const x = ((px + 0.5) / size) * 2 - 1;
  const y = ((py + 0.5) / size) * 2 - 1;

  // Rounded-square alpha mask for non-maskable icons (kept opaque for iOS/maskable)
  let outAlpha = 1;
  if (roundedBg) {
    const r = 0.42;
    const bx = Math.abs(x) - (1 - r);
    const by = Math.abs(y) - (1 - r);
    const outside =
      Math.hypot(Math.max(bx, 0), Math.max(by, 0)) + Math.min(Math.max(bx, by), 0) - r;
    outAlpha = 1 - smoothstep(-0.008, 0.008, outside);
  }

  // Deep cosmic gradient (#040714 -> #0B132B -> #1E1B4B)
  const gt = clamp01(0.18 + x * 0.35 + y * 0.52);
  let r = gt < 0.5 ? mix(4, 11, gt * 2) : mix(11, 30, (gt - 0.5) * 2);
  let g = gt < 0.5 ? mix(7, 19, gt * 2) : mix(19, 27, (gt - 0.5) * 2);
  let b = gt < 0.5 ? mix(20, 43, gt * 2) : mix(43, 75, (gt - 0.5) * 2);
  const col = [r, g, b];

  // Nebula blooms (cyan top-left, violet right, indigo core)
  const dCyan = Math.hypot(x + 0.55, y + 0.55);
  blendOver(col, 34, 211, 238, Math.pow(clamp01(1 - dCyan / 1.35), 2.1) * 0.34);

  const dViolet = Math.hypot(x - 0.62, y - 0.45);
  blendOver(col, 139, 92, 246, Math.pow(clamp01(1 - dViolet / 1.4), 2.0) * 0.38);

  const dCore = Math.hypot(x, y);
  blendOver(col, 56, 189, 248, Math.pow(clamp01(1 - dCore / (0.85 * markScale)), 2.2) * 0.24);

  // Subtle decorative stars
  const stars = [
    [-0.68, -0.44, 0.022],
    [0.64, -0.56, 0.026],
    [0.72, 0.38, 0.018],
    [-0.62, 0.58, 0.02],
    [-0.22, -0.74, 0.016],
    [0.32, 0.72, 0.017],
  ];
  for (const [sx, sy, sr] of stars) {
    const sd = Math.hypot(x - sx, y - sy);
    const sa = 1 - smoothstep(sr * 0.3, sr * 1.4, sd);
    if (sa > 0) blendOver(col, 224, 242, 254, sa * 0.75);
  }

  // Transform into emblem coordinate space
  const mx = x / markScale;
  const my = y / markScale;

  // Inner subtle concentric guide circle
  const guideDist = Math.abs(Math.hypot(mx, my) - 0.78);
  const guideA = 1 - smoothstep(0.004, 0.014, guideDist);
  if (guideA > 0) blendOver(col, 148, 163, 184, guideA * 0.14);

  // Tilted orbital ring (-18 deg)
  const angle = -0.32;
  const ca = Math.cos(-angle);
  const sa = Math.sin(-angle);
  const rx = mx * ca - my * sa;
  const ry = mx * sa + my * ca;
  const ellA = 0.86;
  const ellB = 0.31;
  const ellNorm = Math.hypot(rx / ellA, ry / ellB);
  const ellGradLen = Math.hypot(rx / (ellA * ellA), ry / (ellB * ellB)) || 1;
  const ellDist = Math.abs(ellNorm - 1) / ellGradLen;
  const ringAlpha = 1 - smoothstep(0.018, 0.036, ellDist);
  if (ringAlpha > 0) {
    const rt = clamp01((rx + ellA) / (2 * ellA));
    blendOver(
      col,
      mix(34, 167, rt),
      mix(211, 139, rt),
      mix(238, 250, rt),
      ringAlpha * 0.88
    );
  }

  // Orbiting star node on ring
  const ox = 0.82 * Math.cos(angle) - -0.09 * Math.sin(angle);
  const oy = 0.82 * Math.sin(angle) + -0.09 * Math.cos(angle);
  const od = Math.hypot(mx - ox, my - oy);
  const orbGlow = Math.pow(clamp01(1 - od / 0.18), 2.0) * 0.55;
  if (orbGlow > 0) blendOver(col, 224, 242, 254, orbGlow);
  const orbCore = 1 - smoothstep(0.048, 0.068, od);
  if (orbCore > 0) blendOver(col, 248, 250, 252, orbCore);

  // Geometric Eye outline (exact quadratic Bezier polyline distance — silky corners)
  if (Math.abs(mx) <= 0.78 && Math.abs(my) <= 0.56) {
    const strokeDist = distanceToEyeOutline(mx, my);

    // Eye outer soft glow
    const glowA = Math.pow(clamp01(1 - strokeDist / 0.12), 2.2) * 0.35;
    if (glowA > 0) blendOver(col, 56, 189, 248, glowA);

    // Crisp gradient stroke
    const eyeStroke = 1 - smoothstep(0.032, 0.052, strokeDist);
    if (eyeStroke > 0) {
      const et = clamp01((mx + EYE_HALF_W) / (2 * EYE_HALF_W));
      const er = et < 0.5 ? mix(224, 34, et * 2) : mix(34, 192, (et - 0.5) * 2);
      const eg = et < 0.5 ? mix(242, 211, et * 2) : mix(211, 132, (et - 0.5) * 2);
      const eb = et < 0.5 ? mix(254, 238, et * 2) : mix(238, 252, (et - 0.5) * 2);
      blendOver(col, er, eg, eb, eyeStroke);
    }
  }

  // Iris disc with glowing cyan-to-indigo radial gradient
  const irisDist = Math.hypot(mx, my);
  const irisAlpha = 1 - smoothstep(0.215, 0.238, irisDist);
  if (irisAlpha > 0) {
    const it = clamp01(irisDist / 0.23);
    const ir = it < 0.5 ? mix(224, 34, it * 2) : mix(34, 49, (it - 0.5) * 2);
    const ig = it < 0.5 ? mix(242, 211, it * 2) : mix(211, 46, (it - 0.5) * 2);
    const ib = it < 0.5 ? mix(255, 238, it * 2) : mix(238, 129, (it - 0.5) * 2);
    blendOver(col, ir, ig, ib, irisAlpha);
  }

  // Pupil core
  const pupilAlpha = 1 - smoothstep(0.088, 0.106, irisDist);
  if (pupilAlpha > 0) blendOver(col, 4, 7, 20, pupilAlpha);

  // Specular highlight dot
  const specDist = Math.hypot(mx + 0.06, my + 0.06);
  const specAlpha = 1 - smoothstep(0.032, 0.048, specDist);
  if (specAlpha > 0) blendOver(col, 255, 255, 255, specAlpha * 0.96);

  // Subtle holographic inner border
  if (roundedBg) {
    const r = 0.39;
    const bx = Math.abs(x) - (0.96 - r);
    const by = Math.abs(y) - (0.96 - r);
    const borderD = Math.abs(
      Math.hypot(Math.max(bx, 0), Math.max(by, 0)) + Math.min(Math.max(bx, by), 0) - r
    );
    const ba = 1 - smoothstep(0.004, 0.014, borderD);
    if (ba > 0) {
      const bt = clamp01((x + y + 2) / 4);
      blendOver(
        col,
        mix(34, 192, bt),
        mix(211, 132, bt),
        mix(238, 252, bt),
        ba * 0.55
      );
    }
  }

  return [col[0], col[1], col[2], outAlpha * 255];
}

function renderIcon(outPath, size, markScale, roundedBg) {
  const ss = 2; // 2x supersample (4 samples per output pixel) for crisp smooth curves
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const [sr, sg, sb, sa] = sampleCosmicIcon(
            x + (sx + 0.5) / ss - 0.5,
            y + (sy + 0.5) / ss - 0.5,
            size,
            markScale,
            roundedBg
          );
          r += sr;
          g += sg;
          b += sb;
          a += sa;
        }
      }
      const n = ss * ss;
      const idx = (y * size + x) * 4;
      buf[idx] = Math.round(clamp01(r / n / 255) * 255);
      buf[idx + 1] = Math.round(clamp01(g / n / 255) * 255);
      buf[idx + 2] = Math.round(clamp01(b / n / 255) * 255);
      buf[idx + 3] = Math.round(clamp01(a / n / 255) * 255);
    }
  }
  fs.writeFileSync(outPath, encodePng(size, size, buf));
  console.log(`Generated ${outPath} (${size}x${size})`);
}

const outDir = path.join(process.cwd(), "public", "icons");
fs.mkdirSync(outDir, { recursive: true });
renderIcon(path.join(outDir, "icon-192.png"), 192, 0.86, true);
renderIcon(path.join(outDir, "icon-512.png"), 512, 0.86, true);
renderIcon(path.join(outDir, "icon-maskable-512.png"), 512, 0.66, false);
renderIcon(path.join(outDir, "apple-touch-icon.png"), 180, 0.82, false);
