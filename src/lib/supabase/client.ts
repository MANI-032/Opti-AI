"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicEnv } from "./env";

let cachedClient: SupabaseClient | null = null;
let cachedKey = "";

/**
 * Returns a singleton browser Supabase client, or null cleanly when Supabase
 * env vars are unconfigured (Guest Mode fallback).
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  const env = getSupabasePublicEnv();
  if (!env) return null;

  const signature = `${env.url}::${env.publishableKey}`;
  if (cachedClient && cachedKey === signature) {
    return cachedClient;
  }

  cachedClient = createBrowserClient(env.url, env.publishableKey, {
    realtime: {
      params: {
        eventsPerSecond: 15,
      },
    },
  });
  cachedKey = signature;
  return cachedClient;
}
