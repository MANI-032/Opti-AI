/**
 * Zero-Asset Procedural Web Audio Spatial Soundscape Synthesizer.
 * Gracefully no-ops in SSR, Node/Vitest, or when muted.
 */

export const SPATIAL_SFX_STORAGE_KEY = "optiai_spatial_sfx_enabled_v1";
export const SPATIAL_SFX_EVENT = "optiai-spatial-sfx-changed";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const Ctor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    if (!sharedCtx || sharedCtx.state === "closed") {
      sharedCtx = new Ctor();
    }
    if (sharedCtx.state === "suspended") {
      void sharedCtx.resume();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function loadSpatialSfxEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SPATIAL_SFX_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveSpatialSfxEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SPATIAL_SFX_STORAGE_KEY, enabled ? "1" : "0");
    window.dispatchEvent(new Event(SPATIAL_SFX_EVENT));
  } catch {
    // Ignore storage errors
  }
}

function playTone(
  freqHz: number,
  durationSec: number,
  gainPeak: number,
  delaySec = 0,
  type: OscillatorType = "sine"
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqHz, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore browser autoplay restrictions gracefully
  }
}

/** Warm crystalline glass harmonic when screen scale calibration locks. */
export function playCalibrationLock(force = false): boolean {
  if (!force && !loadSpatialSfxEnabled()) return false;
  if (typeof window === "undefined") return false;
  playTone(587.33, 0.28, 0.06, 0, "sine"); // D5
  playTone(880.0, 0.36, 0.05, 0.055, "triangle"); // A5
  return true;
}

/** Subtle resonant lock chord when virtual corrective lens snaps rays onto the fovea. */
export function playFoveaLock(force = false): boolean {
  if (!force && !loadSpatialSfxEnabled()) return false;
  if (typeof window === "undefined") return false;
  playTone(440.0, 0.34, 0.05, 0, "sine"); // A4
  playTone(659.25, 0.42, 0.04, 0.04, "sine"); // E5
  playTone(880.0, 0.48, 0.035, 0.09, "triangle"); // A5
  return true;
}

/** Refined Astra cosmic shimmer chord when VisionCertificateModal reveals. */
export function playCertificateReveal(force = false): boolean {
  if (!force && !loadSpatialSfxEnabled()) return false;
  if (typeof window === "undefined") return false;
  playTone(523.25, 0.52, 0.055, 0, "sine"); // C5
  playTone(659.25, 0.55, 0.045, 0.06, "sine"); // E5
  playTone(783.99, 0.62, 0.04, 0.12, "triangle"); // G5
  playTone(1046.5, 0.72, 0.03, 0.19, "sine"); // C6
  return true;
}

/** Ultra-subtle tactile UI tick. */
export function playUiTick(force = false): boolean {
  if (!force && !loadSpatialSfxEnabled()) return false;
  if (typeof window === "undefined") return false;
  playTone(960, 0.045, 0.025, 0, "sine");
  return true;
}
