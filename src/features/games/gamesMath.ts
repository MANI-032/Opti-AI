/**
 * Pure math & persistence helpers for OptiAI Vision Focus Gym (`/games`).
 * Zero DOM or React dependencies for scoring/Gabor functions.
 */

export interface GaborParams {
  /** Contrast ratio in [0.04, 1.0]. */
  contrast: number;
  /** Sinusoidal spatial frequency (cycles per patch width). */
  cycles: number;
  /** Orientation angle in radians. */
  angleRad: number;
  /** Gaussian envelope sigma as fraction of patch radius. */
  sigma: number;
}

export interface GymHighScores {
  gaborBest: number;
  saccadicBest: number;
  reflexBest: number;
  streakDays: number;
  lastPlayedDate: string | null; // YYYY-MM-DD
}

export const GYM_STORAGE_KEY = "optiai_focus_gym_v1";

export const EMPTY_GYM_SCORES: GymHighScores = {
  gaborBest: 0,
  saccadicBest: 0,
  reflexBest: 0,
  streakDays: 0,
  lastPlayedDate: null,
};

/**
 * Computes normalized intensity in [-1, 1] for a sinusoidal Gabor patch at
 * normalized coordinates (nx, ny) in [-1, 1].
 */
export function evaluateGaborSample(
  nx: number,
  ny: number,
  params: GaborParams
): number {
  const cosA = Math.cos(params.angleRad);
  const sinA = Math.sin(params.angleRad);
  const xr = nx * cosA + ny * sinA;
  const r2 = nx * nx + ny * ny;
  const gauss = Math.exp(-r2 / (2 * params.sigma * params.sigma));
  const wave = Math.cos(2 * Math.PI * params.cycles * xr);
  return Math.max(-1, Math.min(1, params.contrast * gauss * wave));
}

/**
 * Decreases Gabor patch contrast smoothly as player scores hits.
 */
export function nextGaborContrast(roundHits: number): number {
  const c = 0.88 * Math.pow(0.82, Math.max(0, roundHits));
  return Number(Math.max(0.06, Math.min(0.95, c)).toFixed(3));
}

/**
 * Updates daily focus streak given today's YYYY-MM-DD date string.
 */
export function updateDailyStreak(
  prev: GymHighScores,
  todayIso: string
): { streakDays: number; lastPlayedDate: string } {
  const today = todayIso.slice(0, 10);
  if (prev.lastPlayedDate === today) {
    return { streakDays: Math.max(1, prev.streakDays), lastPlayedDate: today };
  }
  if (!prev.lastPlayedDate) {
    return { streakDays: 1, lastPlayedDate: today };
  }
  const prevMs = Date.parse(`${prev.lastPlayedDate}T00:00:00Z`);
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const diffDays = Math.round((todayMs - prevMs) / 86_400_000);
  if (diffDays === 1) {
    return { streakDays: prev.streakDays + 1, lastPlayedDate: today };
  }
  return { streakDays: 1, lastPlayedDate: today };
}

export function computeReactionAvgMs(samples: readonly number[]): number | null {
  const valid = samples.filter((n) => Number.isFinite(n) && n > 0 && n < 10_000);
  if (valid.length === 0) return null;
  const sum = valid.reduce((a, b) => a + b, 0);
  return Math.round(sum / valid.length);
}

export function loadGymScores(): GymHighScores {
  if (typeof window === "undefined") return EMPTY_GYM_SCORES;
  try {
    const raw = window.localStorage.getItem(GYM_STORAGE_KEY);
    if (!raw) return EMPTY_GYM_SCORES;
    const p = JSON.parse(raw) as Partial<GymHighScores>;
    return {
      gaborBest: typeof p.gaborBest === "number" ? p.gaborBest : 0,
      saccadicBest: typeof p.saccadicBest === "number" ? p.saccadicBest : 0,
      reflexBest: typeof p.reflexBest === "number" ? p.reflexBest : 0,
      streakDays: typeof p.streakDays === "number" ? p.streakDays : 0,
      lastPlayedDate: typeof p.lastPlayedDate === "string" ? p.lastPlayedDate : null,
    };
  } catch {
    return EMPTY_GYM_SCORES;
  }
}

export function saveGymScores(scores: GymHighScores): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GYM_STORAGE_KEY, JSON.stringify(scores));
  } catch {
    // Ignore storage error
  }
}
