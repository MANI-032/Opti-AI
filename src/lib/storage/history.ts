/**
 * Typed localStorage persistence for screen/webcam calibration and longitudinal
 * screening history. Strictly client-side — zero server uploads.
 */

import type { CalibrationData, FocalCalibration, ScreenCalibration } from "@/features/calibration/types";
import type { StoredSession } from "@/features/report/types";

const SCREEN_CAL_KEY = "optiai_screen_calibration_v1";
const FOCAL_CAL_KEY = "optiai_focal_calibration_v1";
const SESSIONS_KEY = "optiai_sessions_v1";
const LAST_SETTINGS_KEY = "optiai_settings_v1";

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
    // Quota or private-browsing denial — fail silently without crashing clinical flow
  }
}

export function loadScreenCalibration(): ScreenCalibration | null {
  const data = safeReadJson<ScreenCalibration>(SCREEN_CAL_KEY);
  if (
    !data ||
    typeof data.pixelsPerMm !== "number" ||
    !Number.isFinite(data.pixelsPerMm) ||
    data.pixelsPerMm <= 0
  ) {
    return null;
  }
  return data;
}

export function saveScreenCalibration(calibration: ScreenCalibration): void {
  safeWriteJson(SCREEN_CAL_KEY, calibration);
}

export function loadFocalCalibration(): FocalCalibration | null {
  const data = safeReadJson<FocalCalibration>(FOCAL_CAL_KEY);
  if (
    !data ||
    typeof data.focalLengthPx !== "number" ||
    !Number.isFinite(data.focalLengthPx) ||
    data.focalLengthPx <= 50
  ) {
    return null;
  }
  return data;
}

export function saveFocalCalibration(focal: FocalCalibration): void {
  safeWriteJson(FOCAL_CAL_KEY, focal);
}

export interface SavedSessionPreferences {
  targetDistanceCm: number;
  manualDistanceCm: number;
}

export function loadPreferences(): SavedSessionPreferences | null {
  return safeReadJson<SavedSessionPreferences>(LAST_SETTINGS_KEY);
}

export function savePreferences(prefs: SavedSessionPreferences): void {
  safeWriteJson(LAST_SETTINGS_KEY, prefs);
}

export function saveCalibrationBundle(data: CalibrationData): void {
  saveScreenCalibration(data.screen);
  if (data.focal.referenceLocked) {
    saveFocalCalibration(data.focal);
  }
  savePreferences({
    targetDistanceCm: data.targetDistanceCm,
    manualDistanceCm: data.manualDistanceCm,
  });
}

export function loadSessions(): StoredSession[] {
  const list = safeReadJson<StoredSession[]>(SESSIONS_KEY);
  if (!Array.isArray(list)) return [];
  return list.filter(
    (s): s is StoredSession =>
      Boolean(s && typeof s.id === "string" && s.leftEye && s.rightEye)
  );
}

export function saveSession(session: StoredSession): StoredSession[] {
  const existing = loadSessions();
  const next = [session, ...existing.filter((s) => s.id !== session.id)].slice(0, 100);
  safeWriteJson(SESSIONS_KEY, next);
  return next;
}

export function deleteSession(sessionId: string): StoredSession[] {
  const next = loadSessions().filter((s) => s.id !== sessionId);
  safeWriteJson(SESSIONS_KEY, next);
  return next;
}

export function clearAllSessions(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSIONS_KEY);
  } catch {
    // ignore
  }
}
