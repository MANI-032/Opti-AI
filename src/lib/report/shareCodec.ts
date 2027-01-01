/**
 * Zero-backend compact base64url encoder/decoder for shareable optometrist QR summaries.
 * Encodes strictly non-PII clinical metrics with strict schema validation on decode.
 * Zero DOM dependencies (works cleanly in Node Vitest and browser).
 */

import type { StoredSession } from "@/features/report/types";
import { logMarToSnellen } from "@/lib/optics";
import type { EyeDiopterEstimate } from "@/lib/clinical/diopterEstimator";

export interface ShareableSummaryPayload {
  v: 1;
  d: string; // YYYY-MM-DD
  mv: string; // model version
  rel: number; // reliability 0..100
  od: {
    sph: number;
    lm: number;
    ac: string; // e.g. "6/6 (20/20)"
    add?: number | null;
  };
  os: {
    sph: number;
    lm: number;
    ac: string;
    add?: number | null;
  };
  ast?: {
    flag: boolean;
    axis: number | null;
  };
  pd?: number | null;
  ams?: "ok" | "flag" | null;
  col?: string | null; // e.g. "5/6"
  dist?: number;
  cn?: string | null; // optional partner clinic name (non-PII)
}

const MAX_ENCODED_LEN = 1200;

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  const b64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64u: string): string {
  const padded = b64u.replace(/-/g, "+").replace(/_/g, "/");
  const rem = padded.length % 4;
  const full = rem === 0 ? padded : padded + "=".repeat(4 - rem);
  let binary = "";
  if (typeof atob === "function") {
    binary = atob(full);
  } else {
    binary = Buffer.from(full, "base64").toString("binary");
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function cleanShort(val: string | null | undefined, max = 36): string | null {
  if (!val || typeof val !== "string") return null;
  const s = val.replace(/[<>"'`\\]/g, "").trim().slice(0, max);
  return s || null;
}

export function buildSummaryPayloadFromSession(
  session: StoredSession,
  estLeft: EyeDiopterEstimate,
  estRight: EyeDiopterEstimate,
  options?: { modelVersion?: string; clinicName?: string | null }
): ShareableSummaryPayload {
  const odSn = logMarToSnellen(session.rightEye.estimate.mean);
  const osSn = logMarToSnellen(session.leftEye.estimate.mean);

  return {
    v: 1,
    d: /^\d{4}-\d{2}-\d{2}/.test(session.createdAt)
      ? session.createdAt.slice(0, 10)
      : new Date().toISOString().slice(0, 10),
    mv: cleanShort(options?.modelVersion ?? "v1.0-baseline", 24) ?? "v1.0-baseline",
    rel: Math.max(0, Math.min(100, Math.round(session.reliability.overallScore))),
    od: {
      sph: Number(estRight.sphDiopter.toFixed(2)),
      lm: Number(session.rightEye.estimate.mean.toFixed(2)),
      ac: `${odSn.metric} (${odSn.imperial})`,
      add: estRight.nearAddDiopter ?? null,
    },
    os: {
      sph: Number(estLeft.sphDiopter.toFixed(2)),
      lm: Number(session.leftEye.estimate.mean.toFixed(2)),
      ac: `${osSn.metric} (${osSn.imperial})`,
      add: estLeft.nearAddDiopter ?? null,
    },
    ast: session.astigmatismResult
      ? {
          flag: Boolean(session.astigmatismResult.hasFlag),
          axis: session.astigmatismResult.estimatedAxisDeg ?? null,
        }
      : undefined,
    pd: session.pdResult ? Number(session.pdResult.binocularPdMm.toFixed(1)) : null,
    ams: session.amslerResult
      ? session.amslerResult.status === "distortion_flagged"
        ? "flag"
        : "ok"
      : null,
    col: session.colorVisionResult
      ? `${session.colorVisionResult.score}/${session.colorVisionResult.totalPlates}`
      : null,
    dist: Math.round(session.targetDistanceCm),
    cn: cleanShort(options?.clinicName ?? session.clinicName, 36),
  };
}

export function encodeSummaryPayload(payload: ShareableSummaryPayload): string {
  return toBase64Url(JSON.stringify(payload));
}

function isValidEyeBlock(obj: unknown): obj is ShareableSummaryPayload["od"] {
  if (!obj || typeof obj !== "object") return false;
  const e = obj as Record<string, unknown>;
  return (
    typeof e.sph === "number" &&
    Number.isFinite(e.sph) &&
    e.sph >= -12 &&
    e.sph <= 12 &&
    typeof e.lm === "number" &&
    Number.isFinite(e.lm) &&
    e.lm >= -0.4 &&
    e.lm <= 2.0 &&
    typeof e.ac === "string" &&
    e.ac.length <= 24
  );
}

/**
 * Strictly validates decoded base64url payloads; returns null on any malformed,
 * oversized, out-of-range, or tampered input.
 */
export function decodeSummaryPayload(encoded: string | null | undefined): ShareableSummaryPayload | null {
  if (!encoded || typeof encoded !== "string") return null;
  if (encoded.length < 16 || encoded.length > MAX_ENCODED_LEN) return null;
  if (!/^[A-Za-z0-9\-_]+$/.test(encoded)) return null;

  try {
    const raw = JSON.parse(fromBase64Url(encoded)) as unknown;
    if (!raw || typeof raw !== "object") return null;
    const obj = raw as Record<string, unknown>;
    if (obj.v !== 1) return null;
    if (typeof obj.d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(obj.d)) return null;
    if (typeof obj.rel !== "number" || !Number.isFinite(obj.rel) || obj.rel < 0 || obj.rel > 100) {
      return null;
    }
    if (!isValidEyeBlock(obj.od) || !isValidEyeBlock(obj.os)) return null;

    const astRaw = obj.ast as Record<string, unknown> | undefined;
    const ast =
      astRaw && typeof astRaw === "object" && typeof astRaw.flag === "boolean"
        ? {
            flag: astRaw.flag,
            axis:
              typeof astRaw.axis === "number" &&
              astRaw.axis >= 0 &&
              astRaw.axis <= 180
                ? Math.round(astRaw.axis)
                : null,
          }
        : undefined;

    const pd =
      typeof obj.pd === "number" && obj.pd >= 45 && obj.pd <= 80
        ? Number(obj.pd.toFixed(1))
        : null;
    const ams = obj.ams === "ok" || obj.ams === "flag" ? obj.ams : null;
    const col =
      typeof obj.col === "string" && /^\d{1,2}\/\d{1,2}$/.test(obj.col)
        ? obj.col
        : null;
    const dist =
      typeof obj.dist === "number" && obj.dist >= 30 && obj.dist <= 500
        ? Math.round(obj.dist)
        : undefined;

    return {
      v: 1,
      d: obj.d,
      mv: cleanShort(typeof obj.mv === "string" ? obj.mv : "v1.0-baseline", 24) ?? "v1.0-baseline",
      rel: Math.round(obj.rel),
      od: {
        sph: Number(obj.od.sph.toFixed(2)),
        lm: Number(obj.od.lm.toFixed(2)),
        ac: cleanShort(obj.od.ac, 24) ?? "",
        add:
          typeof obj.od.add === "number" && obj.od.add >= 0 && obj.od.add <= 4
            ? Number(obj.od.add.toFixed(2))
            : null,
      },
      os: {
        sph: Number(obj.os.sph.toFixed(2)),
        lm: Number(obj.os.lm.toFixed(2)),
        ac: cleanShort(obj.os.ac, 24) ?? "",
        add:
          typeof obj.os.add === "number" && obj.os.add >= 0 && obj.os.add <= 4
            ? Number(obj.os.add.toFixed(2))
            : null,
      },
      ast,
      pd,
      ams,
      col,
      dist,
      cn: cleanShort(typeof obj.cn === "string" ? obj.cn : null, 36),
    };
  } catch {
    return null;
  }
}

export function buildSummaryShareUrl(
  payload: ShareableSummaryPayload,
  origin = "https://opti-ai-vision.netlify.app"
): string {
  const base = origin.replace(/\/+$/, "");
  return `${base}/summary?d=${encodeSummaryPayload(payload)}`;
}
