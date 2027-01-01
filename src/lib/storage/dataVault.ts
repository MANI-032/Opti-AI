/**
 * DPDP / GDPR-ready Local Privacy & Data Control Vault.
 * Exports, validates, restores, and securely erases OptiAI's localStorage keys.
 * Zero DOM dependencies inside pure validator functions.
 */

export const VAULT_STORAGE_KEYS = [
  "optiai_history_v1",
  "optiai_screen_cal_v1",
  "optiai_family_profiles_v1",
  "optiai_active_profile_v1",
  "optiai_clinic_queue_v1",
  "optiai_clinic_brand_v1",
  "optiai_focus_gym_v1",
  "optiai_ground_truth_v1",
  "optiai_lang",
  "optiai_spatial_mode",
] as const;

export interface OptiAiBackupBundle {
  app: "OptiAI";
  schemaVersion: 1;
  exportedAt: string;
  entries: Record<string, string>;
}

const ALLOWED_KEY_SET = new Set<string>(VAULT_STORAGE_KEYS);

export function buildBackupBundle(storage: Record<string, string>): OptiAiBackupBundle {
  const entries: Record<string, string> = {};
  for (const key of VAULT_STORAGE_KEYS) {
    const val = storage[key];
    if (typeof val === "string") {
      entries[key] = val;
    }
  }
  return {
    app: "OptiAI",
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    entries,
  };
}

/**
 * Strictly validates an imported JSON backup payload before allowing restore.
 * Rejects unknown keys, oversized strings, or non-OptiAI bundles.
 */
export function validateBackupBundle(raw: unknown): OptiAiBackupBundle | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (obj.app !== "OptiAI" || obj.schemaVersion !== 1) return null;
  if (typeof obj.exportedAt !== "string") return null;
  if (!obj.entries || typeof obj.entries !== "object" || Array.isArray(obj.entries)) {
    return null;
  }

  const sanitized: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj.entries as Record<string, unknown>)) {
    if (!ALLOWED_KEY_SET.has(k)) continue;
    if (typeof v !== "string" || v.length > 2_000_000) return null;
    sanitized[k] = v;
  }

  return {
    app: "OptiAI",
    schemaVersion: 1,
    exportedAt: obj.exportedAt,
    entries: sanitized,
  };
}

export function exportLocalVaultJson(): string {
  if (typeof window === "undefined") {
    return JSON.stringify(buildBackupBundle({}), null, 2);
  }
  const map: Record<string, string> = {};
  for (const key of VAULT_STORAGE_KEYS) {
    const val = window.localStorage.getItem(key);
    if (val !== null) map[key] = val;
  }
  return JSON.stringify(buildBackupBundle(map), null, 2);
}

export function restoreLocalVaultJson(jsonText: string): {
  ok: boolean;
  restoredKeys: number;
  error?: string;
} {
  if (typeof window === "undefined") {
    return { ok: false, restoredKeys: 0, error: "Browser storage unavailable." };
  }
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    const bundle = validateBackupBundle(parsed);
    if (!bundle) {
      return { ok: false, restoredKeys: 0, error: "Invalid OptiAI backup file format." };
    }
    const keys = Object.keys(bundle.entries);
    for (const k of keys) {
      const val = bundle.entries[k];
      if (val !== undefined) window.localStorage.setItem(k, val);
    }
    return { ok: true, restoredKeys: keys.length };
  } catch {
    return { ok: false, restoredKeys: 0, error: "File is not valid JSON." };
  }
}

export function eraseAllLocalVaultData(): number {
  if (typeof window === "undefined") return 0;
  let removed = 0;
  for (const key of VAULT_STORAGE_KEYS) {
    if (window.localStorage.getItem(key) !== null) {
      window.localStorage.removeItem(key);
      removed += 1;
    }
  }
  return removed;
}
