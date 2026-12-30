/**
 * Unified OptiAI session & ground-truth repository.
 * - Guest Mode: reads/writes strictly to localStorage with zero errors.
 * - Signed-in Mode: writes locally first (instant, offline-safe) and syncs
 *   idempotently to Supabase Postgres (gracefully falling back on network/table errors).
 */

import type { StoredSession } from "@/features/report/types";
import {
  DEFAULT_CALIBRATION_WEIGHTS,
  computePersonalOffset,
  type CalibrationWeights,
} from "@/lib/clinical/calibrationModel";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  clearAllSessions,
  deleteSession,
  loadSessions,
  saveSession,
} from "./history";

const GROUND_TRUTH_KEY = "optiai_rx_ground_truth_v1";

export interface PrescriptionGroundTruthRecord {
  id: string;
  sessionId: string | null;
  createdAt: string;
  examDate: string | null;
  odSph: number;
  odCyl: number | null;
  odAxis: number | null;
  osSph: number;
  osCyl: number | null;
  osAxis: number | null;
  predictedOdSph: number | null;
  predictedOsSph: number | null;
  odDistanceLogMar: number | null;
  osDistanceLogMar: number | null;
  optInAnonymizedTraining: boolean;
}

function safeReadJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota or private-mode denial — safe no-op
  }
}

export function loadGroundTruthLocal(): PrescriptionGroundTruthRecord[] {
  const list = safeReadJson<PrescriptionGroundTruthRecord[]>(GROUND_TRUTH_KEY);
  if (!Array.isArray(list)) return [];
  return list.filter(
    (r): r is PrescriptionGroundTruthRecord =>
      Boolean(r && typeof r.id === "string" && Number.isFinite(r.odSph) && Number.isFinite(r.osSph))
  );
}

export function saveGroundTruthLocal(
  record: PrescriptionGroundTruthRecord
): PrescriptionGroundTruthRecord[] {
  const existing = loadGroundTruthLocal();
  const next = [record, ...existing.filter((r) => r.id !== record.id)].slice(0, 100);
  safeWriteJson(GROUND_TRUTH_KEY, next);
  return next;
}

function toDbSessionRow(session: StoredSession, userId: string) {
  return {
    id: session.id,
    user_id: userId,
    created_at: session.createdAt,
    telemetry_mode: session.telemetryMode,
    target_distance_cm: Math.round(session.targetDistanceCm),
    pixels_per_mm: Number(session.pixelsPerMm.toFixed(4)),
    calibrated_dpr: Number(session.calibratedDpr.toFixed(2)),
    reference_focal_locked: session.referenceFocalLocked,
    model_version: DEFAULT_CALIBRATION_WEIGHTS.version,
    reliability_score: Math.round(session.reliability.overallScore),
    od_logmar: Number(session.rightEye.estimate.mean.toFixed(3)),
    od_ci_low: Number(session.rightEye.estimate.ciLow.toFixed(3)),
    od_ci_high: Number(session.rightEye.estimate.ciHigh.toFixed(3)),
    od_sph_d: session.diopterRight?.sphDiopter ?? null,
    od_cyl_note: session.diopterRight?.cylinderNote ?? null,
    od_axis_deg: session.diopterRight?.axisDeg ?? null,
    od_add_d: session.diopterRight?.nearAddDiopter ?? null,
    os_logmar: Number(session.leftEye.estimate.mean.toFixed(3)),
    os_ci_low: Number(session.leftEye.estimate.ciLow.toFixed(3)),
    os_ci_high: Number(session.leftEye.estimate.ciHigh.toFixed(3)),
    os_sph_d: session.diopterLeft?.sphDiopter ?? null,
    os_cyl_note: session.diopterLeft?.cylinderNote ?? null,
    os_axis_deg: session.diopterLeft?.axisDeg ?? null,
    os_add_d: session.diopterLeft?.nearAddDiopter ?? null,
    contrast_threshold_pct: session.contrastResult?.thresholdPercent ?? null,
    contrast_log_cs: session.contrastResult?.logCs ?? null,
    session_payload: session,
  };
}

export async function fetchActiveCalibrationWeights(): Promise<CalibrationWeights> {
  const client = getSupabaseBrowserClient();
  if (!client) return DEFAULT_CALIBRATION_WEIGHTS;

  try {
    const { data, error } = await client
      .from("calibration_weights")
      .select(
        "version, is_active, blendowske_k, bias_offset_d, sample_count, mae_diopters, within_050d_pct, created_at"
      )
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      return DEFAULT_CALIBRATION_WEIGHTS;
    }

    return {
      version: String(data.version),
      isActive: Boolean(data.is_active),
      blendowskeK: Number(data.blendowske_k ?? DEFAULT_CALIBRATION_WEIGHTS.blendowskeK),
      biasOffsetD: Number(data.bias_offset_d ?? 0),
      sampleCount: Number(data.sample_count ?? 0),
      maeDiopters: data.mae_diopters !== null ? Number(data.mae_diopters) : null,
      within050dPct:
        data.within_050d_pct !== null ? Number(data.within_050d_pct) : null,
      createdAt: String(data.created_at ?? DEFAULT_CALIBRATION_WEIGHTS.createdAt),
    };
  } catch {
    return DEFAULT_CALIBRATION_WEIGHTS;
  }
}

export async function loadSessionsMerged(
  userId: string | null
): Promise<StoredSession[]> {
  const local = loadSessions();
  if (!userId) return local;

  const client = getSupabaseBrowserClient();
  if (!client) return local;

  try {
    const { data, error } = await client
      .from("screening_sessions")
      .select("id, session_payload")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error || !Array.isArray(data)) return local;

    const merged = new Map<string, StoredSession>();
    for (const row of data) {
      const payload = row.session_payload as StoredSession | null;
      if (payload && typeof payload.id === "string" && payload.leftEye && payload.rightEye) {
        merged.set(payload.id, payload);
      }
    }
    for (const localItem of local) {
      if (!merged.has(localItem.id)) {
        merged.set(localItem.id, localItem);
      }
    }

    return Array.from(merged.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch {
    return local;
  }
}

export async function saveSessionSynced(
  session: StoredSession,
  userId: string | null
): Promise<{ sessions: StoredSession[]; syncedToCloud: boolean }> {
  const localUpdated = saveSession(session);
  if (!userId) {
    return { sessions: localUpdated, syncedToCloud: false };
  }

  const client = getSupabaseBrowserClient();
  if (!client) {
    return { sessions: localUpdated, syncedToCloud: false };
  }

  try {
    const { error } = await client
      .from("screening_sessions")
      .upsert(toDbSessionRow(session, userId), { onConflict: "id" });

    return { sessions: localUpdated, syncedToCloud: !error };
  } catch {
    return { sessions: localUpdated, syncedToCloud: false };
  }
}

export async function deleteSessionSynced(
  sessionId: string,
  userId: string | null
): Promise<StoredSession[]> {
  const localUpdated = deleteSession(sessionId);
  if (!userId) return localUpdated;

  const client = getSupabaseBrowserClient();
  if (!client) return localUpdated;

  try {
    await client
      .from("screening_sessions")
      .delete()
      .eq("id", sessionId)
      .eq("user_id", userId);
  } catch {
    // Offline fallback — local copy already deleted
  }
  return localUpdated;
}

export async function clearSessionsSynced(userId: string | null): Promise<void> {
  clearAllSessions();
  if (!userId) return;

  const client = getSupabaseBrowserClient();
  if (!client) return;

  try {
    await client.from("screening_sessions").delete().eq("user_id", userId);
  } catch {
    // ignore offline error
  }
}

export async function migrateLocalSessionsToCloud(
  userId: string
): Promise<{ uploadedCount: number; error: string | null }> {
  const client = getSupabaseBrowserClient();
  if (!client) {
    return { uploadedCount: 0, error: "Supabase is not configured." };
  }

  const localSessions = loadSessions();
  if (localSessions.length === 0) {
    return { uploadedCount: 0, error: null };
  }

  try {
    const rows = localSessions.map((s) => toDbSessionRow(s, userId));
    const { error } = await client
      .from("screening_sessions")
      .upsert(rows, { onConflict: "id" });

    if (error) {
      return { uploadedCount: 0, error: error.message };
    }

    // Also upload any local ground-truth Rx records gracefully
    const localRx = loadGroundTruthLocal();
    if (localRx.length > 0) {
      const rxRows = localRx.map((r) => ({
        user_id: userId,
        session_id: r.sessionId,
        created_at: r.createdAt,
        exam_date: r.examDate,
        od_sph: r.odSph,
        od_cyl: r.odCyl,
        od_axis: r.odAxis,
        os_sph: r.osSph,
        os_cyl: r.osCyl,
        os_axis: r.osAxis,
        predicted_od_sph: r.predictedOdSph,
        predicted_os_sph: r.predictedOsSph,
        od_distance_logmar: r.odDistanceLogMar,
        os_distance_logmar: r.osDistanceLogMar,
        opt_in_anonymized_training: r.optInAnonymizedTraining,
      }));
      await client.from("prescription_ground_truth").insert(rxRows);
    }

    return { uploadedCount: localSessions.length, error: null };
  } catch (err) {
    return {
      uploadedCount: 0,
      error: err instanceof Error ? err.message : "Cloud sync failed.",
    };
  }
}

export function computeOffsetsFromRecords(
  records: readonly PrescriptionGroundTruthRecord[]
): { odOffsetD: number; osOffsetD: number } {
  const odPairs = records
    .filter((r) => r.predictedOdSph !== null)
    .map((r) => ({
      estimatedSph: r.predictedOdSph as number,
      actualSph: r.odSph,
      createdAt: r.createdAt,
    }));
  const osPairs = records
    .filter((r) => r.predictedOsSph !== null)
    .map((r) => ({
      estimatedSph: r.predictedOsSph as number,
      actualSph: r.osSph,
      createdAt: r.createdAt,
    }));

  return {
    odOffsetD: computePersonalOffset(odPairs),
    osOffsetD: computePersonalOffset(osPairs),
  };
}

export async function savePrescriptionGroundTruth(
  record: PrescriptionGroundTruthRecord,
  userId: string | null
): Promise<{ records: PrescriptionGroundTruthRecord[]; syncedToCloud: boolean }> {
  const localUpdated = saveGroundTruthLocal(record);
  if (!userId) {
    return { records: localUpdated, syncedToCloud: false };
  }

  const client = getSupabaseBrowserClient();
  if (!client) {
    return { records: localUpdated, syncedToCloud: false };
  }

  try {
    const { error } = await client.from("prescription_ground_truth").insert({
      user_id: userId,
      session_id: record.sessionId,
      created_at: record.createdAt,
      exam_date: record.examDate,
      od_sph: record.odSph,
      od_cyl: record.odCyl,
      od_axis: record.odAxis,
      os_sph: record.osSph,
      os_cyl: record.osCyl,
      os_axis: record.osAxis,
      predicted_od_sph: record.predictedOdSph,
      predicted_os_sph: record.predictedOsSph,
      od_distance_logmar: record.odDistanceLogMar,
      os_distance_logmar: record.osDistanceLogMar,
      opt_in_anonymized_training: record.optInAnonymizedTraining,
    });

    const { odOffsetD, osOffsetD } = computeOffsetsFromRecords(localUpdated);
    await client.from("profiles").upsert(
      {
        id: userId,
        personal_offset_od_d: odOffsetD,
        personal_offset_os_d: osOffsetD,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    return { records: localUpdated, syncedToCloud: !error };
  } catch {
    return { records: localUpdated, syncedToCloud: false };
  }
}

export async function loadGroundTruthMerged(
  userId: string | null
): Promise<PrescriptionGroundTruthRecord[]> {
  const local = loadGroundTruthLocal();
  if (!userId) return local;

  const client = getSupabaseBrowserClient();
  if (!client) return local;

  try {
    const { data, error } = await client
      .from("prescription_ground_truth")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error || !Array.isArray(data)) return local;

    const merged = new Map<string, PrescriptionGroundTruthRecord>();
    for (const row of data) {
      const rec: PrescriptionGroundTruthRecord = {
        id: String(row.id),
        sessionId: row.session_id ? String(row.session_id) : null,
        createdAt: String(row.created_at),
        examDate: row.exam_date ? String(row.exam_date) : null,
        odSph: Number(row.od_sph),
        odCyl: row.od_cyl !== null ? Number(row.od_cyl) : null,
        odAxis: row.od_axis !== null ? Number(row.od_axis) : null,
        osSph: Number(row.os_sph),
        osCyl: row.os_cyl !== null ? Number(row.os_cyl) : null,
        osAxis: row.os_axis !== null ? Number(row.os_axis) : null,
        predictedOdSph:
          row.predicted_od_sph !== null ? Number(row.predicted_od_sph) : null,
        predictedOsSph:
          row.predicted_os_sph !== null ? Number(row.predicted_os_sph) : null,
        odDistanceLogMar:
          row.od_distance_logmar !== null ? Number(row.od_distance_logmar) : null,
        osDistanceLogMar:
          row.os_distance_logmar !== null ? Number(row.os_distance_logmar) : null,
        optInAnonymizedTraining: Boolean(row.opt_in_anonymized_training),
      };
      merged.set(rec.id, rec);
    }

    for (const l of local) {
      if (!merged.has(l.id)) {
        merged.set(l.id, l);
      }
    }

    return Array.from(merged.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch {
    return local;
  }
}
