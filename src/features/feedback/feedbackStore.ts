import type { AppLanguage } from "@/lib/i18n/translations";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export const FEEDBACK_STORAGE_KEY = "optiai_user_feedback_v1";
export const MAX_FEEDBACK_MESSAGE_LEN = 1000;

export type FeedbackCategory =
  | "general"
  | "accuracy"
  | "ux"
  | "voice"
  | "bug"
  | "feature";

export interface FeedbackSubmissionInput {
  rating: number;
  category?: FeedbackCategory;
  message?: string;
  route?: string;
  lang?: AppLanguage;
  userId?: string | null;
}

export interface StoredFeedbackEntry {
  id: string;
  createdAt: string;
  rating: number;
  category: FeedbackCategory;
  message: string;
  route: string;
  lang: AppLanguage;
  syncedToCloud: boolean;
}

export interface FeedbackSubmitResult {
  ok: boolean;
  entry?: StoredFeedbackEntry;
  storage: "supabase" | "local";
  error?: string;
}

const VALID_CATEGORIES = new Set<FeedbackCategory>([
  "general",
  "accuracy",
  "ux",
  "voice",
  "bug",
  "feature",
]);

/**
 * Pure validation helper for user feedback submissions.
 */
export function validateFeedbackInput(input: FeedbackSubmissionInput): {
  valid: boolean;
  rating: number;
  category: FeedbackCategory;
  message: string;
  route: string;
  lang: AppLanguage;
  error?: string;
} {
  const rounded = Math.round(input.rating);
  if (!Number.isFinite(input.rating) || rounded < 1 || rounded > 5) {
    return {
      valid: false,
      rating: 0,
      category: "general",
      message: "",
      route: "/",
      lang: "en",
      error: "Please select a rating between 1 and 5 stars.",
    };
  }

  const category: FeedbackCategory =
    input.category && VALID_CATEGORIES.has(input.category)
      ? input.category
      : "general";

  const trimmed = (input.message ?? "").trim();
  if (trimmed.length > MAX_FEEDBACK_MESSAGE_LEN) {
    return {
      valid: false,
      rating: rounded,
      category,
      message: trimmed.slice(0, MAX_FEEDBACK_MESSAGE_LEN),
      route: input.route?.slice(0, 120) || "/",
      lang: input.lang === "te" || input.lang === "hi" ? input.lang : "en",
      error: `Feedback must be ${MAX_FEEDBACK_MESSAGE_LEN} characters or fewer.`,
    };
  }

  return {
    valid: true,
    rating: rounded,
    category,
    message: trimmed,
    route: input.route?.slice(0, 120) || "/",
    lang: input.lang === "te" || input.lang === "hi" ? input.lang : "en",
  };
}

export function loadLocalFeedback(): StoredFeedbackEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredFeedbackEntry[]) : [];
  } catch {
    return [];
  }
}

function appendLocalFeedback(entry: StoredFeedbackEntry): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadLocalFeedback();
    window.localStorage.setItem(
      FEEDBACK_STORAGE_KEY,
      JSON.stringify([entry, ...existing].slice(0, 50))
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Submits user feedback to Supabase `user_feedback` when configured & migrated,
 * falling back seamlessly to `localStorage` with zero errors if offline or unmigrated.
 */
export async function submitUserFeedback(
  input: FeedbackSubmissionInput
): Promise<FeedbackSubmitResult> {
  const checked = validateFeedbackInput(input);
  if (!checked.valid) {
    return {
      ok: false,
      storage: "local",
      error: checked.error ?? "Invalid feedback submission.",
    };
  }

  const baseEntry: StoredFeedbackEntry = {
    id: `fb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    rating: checked.rating,
    category: checked.category,
    message: checked.message,
    route: checked.route,
    lang: checked.lang,
    syncedToCloud: false,
  };

  const client = getSupabaseBrowserClient();
  if (client) {
    try {
      const { error } = await client.from("user_feedback").insert({
        rating: checked.rating,
        category: checked.category,
        message: checked.message,
        route: checked.route,
        lang: checked.lang,
        user_id: input.userId ?? null,
      });
      if (!error) {
        const synced: StoredFeedbackEntry = { ...baseEntry, syncedToCloud: true };
        appendLocalFeedback(synced);
        return { ok: true, entry: synced, storage: "supabase" };
      }
    } catch {
      // Fall back cleanly to localStorage below when unmigrated or offline
    }
  }

  appendLocalFeedback(baseEntry);
  return { ok: true, entry: baseEntry, storage: "local" };
}
