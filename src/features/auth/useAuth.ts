"use client";

import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export interface AuthActionResult {
  error: string | null;
  message: string | null;
}

export function useAuth() {
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(configured);

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;

    let mounted = true;
    void client.auth
      .getUser()
      .then(({ data }) => {
        if (mounted) {
          setUser(data.user ?? null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    const { data: subscription } = client.auth.onAuthStateChange(
      (_event, session) => {
        if (mounted) {
          setUser(session?.user ?? null);
          setLoading(false);
        }
      }
    );

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const client = getSupabaseBrowserClient();
      if (!client) {
        return { error: "Cloud sync is not configured right now.", message: null };
      }
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) return { error: error.message, message: null };
      return { error: null, message: "Signed in successfully." };
    },
    []
  );

  const signUpWithPassword = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const client = getSupabaseBrowserClient();
      if (!client) {
        return { error: "Cloud sync is not configured right now.", message: null };
      }
      const { data, error } = await client.auth.signUp({ email, password });
      if (error) return { error: error.message, message: null };
      if (data.session) {
        return { error: null, message: "Account created and signed in." };
      }
      return {
        error: null,
        message: "Check your email to confirm your account, then sign in.",
      };
    },
    []
  );

  const signInWithMagicLink = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      const client = getSupabaseBrowserClient();
      if (!client) {
        return { error: "Cloud sync is not configured right now.", message: null };
      }
      const redirectTo =
        typeof window !== "undefined" ? window.location.origin : undefined;
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: redirectTo },
      });
      if (error) return { error: error.message, message: null };
      return {
        error: null,
        message: "Magic link sent! Open your inbox to sign in.",
      };
    },
    []
  );

  const signOut = useCallback(async () => {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    await client.auth.signOut();
    setUser(null);
  }, []);

  return {
    configured,
    user,
    loading,
    signInWithPassword,
    signUpWithPassword,
    signInWithMagicLink,
    signOut,
  };
}
