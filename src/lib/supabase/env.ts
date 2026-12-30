/**
 * Safe public Supabase environment resolution.
 * Supports modern NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and falls back to
 * legacy NEXT_PUBLIC_SUPABASE_ANON_KEY. Never reads any secret/service_role key.
 */

export interface SupabasePublicEnv {
  url: string;
  publishableKey: string;
}

export function getSupabasePublicEnv(): SupabasePublicEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !publishableKey) {
    return null;
  }

  // Basic sanity check against placeholder strings
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    return null;
  }

  return { url, publishableKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicEnv() !== null;
}
