"use client";

import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  CheckCircle2,
  Cloud,
  CloudUpload,
  Loader2,
  LogOut,
  Mail,
  ShieldCheck,
  X,
} from "lucide-react";
import { migrateLocalSessionsToCloud } from "@/lib/storage/sessionRepository";
import type { AuthActionResult } from "./useAuth";

interface AuthModalProps {
  configured: boolean;
  user: User | null;
  localSessionCount: number;
  onClose: () => void;
  onSignInPassword: (email: string, password: string) => Promise<AuthActionResult>;
  onSignUpPassword: (email: string, password: string) => Promise<AuthActionResult>;
  onSignInMagicLink: (email: string) => Promise<AuthActionResult>;
  onSignOut: () => Promise<void>;
  onMigrated: () => void;
}

export function AuthModal({
  configured,
  user,
  localSessionCount,
  onClose,
  onSignInPassword,
  onSignUpPassword,
  onSignInMagicLink,
  onSignOut,
  onMigrated,
}: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup" | "magic">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);
  const [migrating, setMigrating] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setFeedback(null);

    try {
      let res: AuthActionResult;
      if (mode === "magic") {
        res = await onSignInMagicLink(email.trim());
      } else if (mode === "signup") {
        res = await onSignUpPassword(email.trim(), password);
      } else {
        res = await onSignInPassword(email.trim(), password);
      }

      if (res.error) {
        setFeedback({ kind: "error", text: res.error });
      } else if (res.message) {
        setFeedback({ kind: "ok", text: res.message });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleMigrate = async () => {
    if (!user) return;
    setMigrating(true);
    setFeedback(null);
    const res = await migrateLocalSessionsToCloud(user.id);
    setMigrating(false);
    if (res.error) {
      setFeedback({
        kind: "error",
        text: `Sync note: ${res.error}. Make sure migration 001_phase3_optiai.sql has been run in Supabase.`,
      });
    } else {
      setFeedback({
        kind: "ok",
        text: `Synced ${res.uploadedCount} local check${res.uploadedCount === 1 ? "" : "s"} to your cloud account.`,
      });
      onMigrated();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in and cloud sync"
      className="astra-shell fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 ring-1 ring-teal-100">
              <Cloud className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {user ? "Cloud Sync Active" : "Save Your Vision History"}
              </h3>
              <p className="text-xs text-slate-500">
                {user
                  ? user.email
                  : "Optional — guest screening always works without signing in."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!configured ? (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
            Cloud sync is currently offline because Supabase environment variables
            are not set. Your screening history continues to save locally in your
            browser without interruption.
          </div>
        ) : user ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Signed in with Row-Level Security — only you can access your checks
                and prescriptions.
              </span>
            </div>

            {localSessionCount > 0 && (
              <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4">
                <p className="text-xs font-semibold text-teal-950">
                  {localSessionCount} local check{localSessionCount === 1 ? "" : "s"} found in this browser
                </p>
                <p className="mt-1 text-[11px] text-teal-800/90">
                  Upload your guest history into your cloud account (deduplicated
                  automatically so nothing is duplicated or lost).
                </p>
                <button
                  type="button"
                  disabled={migrating}
                  onClick={() => void handleMigrate()}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {migrating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CloudUpload className="h-3.5 w-3.5" />
                  )}
                  Sync Local History to Cloud
                </button>
              </div>
            )}

            {feedback && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs ${
                  feedback.kind === "ok"
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border border-rose-200 bg-rose-50 text-rose-900"
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                void onSignOut();
                onClose();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              {(
                [
                  ["signin", "Sign In"],
                  ["signup", "Create"],
                  ["magic", "Magic Link"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMode(id);
                    setFeedback(null);
                  }}
                  className={`rounded-lg py-1.5 transition ${
                    mode === id
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Email address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              {mode !== "magic" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>
              )}
            </div>

            {feedback && (
              <div
                className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs ${
                  feedback.kind === "ok"
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border border-rose-200 bg-rose-50 text-rose-900"
                }`}
              >
                {feedback.kind === "ok" && (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : mode === "magic" ? (
                <Mail className="h-4 w-4" />
              ) : null}
              <span>
                {mode === "magic"
                  ? "Send Magic Link"
                  : mode === "signup"
                    ? "Create Free Account"
                    : "Sign In"}
              </span>
            </button>

            <p className="text-center text-[11px] text-slate-400">
              No video frames or camera images ever touch Supabase — only numeric
              screening metrics.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
