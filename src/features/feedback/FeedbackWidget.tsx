"use client";

import { useState } from "react";
import { CheckCircle2, MessageSquarePlus, Send, Star, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import {
  MAX_FEEDBACK_MESSAGE_LEN,
  submitUserFeedback,
  type FeedbackCategory,
} from "./feedbackStore";

const CATEGORIES: ReadonlyArray<{ id: FeedbackCategory; label: string }> = [
  { id: "accuracy", label: "Accuracy" },
  { id: "ux", label: "UX / Design" },
  { id: "voice", label: "Voice / Remote" },
  { id: "feature", label: "Feature Idea" },
  { id: "bug", label: "Bug" },
];

interface FeedbackWidgetProps {
  route?: string;
  userId?: string | null;
}

/**
 * Compact smoked-obsidian Feedback trigger button + modal for the app footer.
 */
export function FeedbackWidget({
  route = "/",
  userId = null,
}: FeedbackWidgetProps) {
  const { lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [category, setCategory] = useState<FeedbackCategory>("general");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [doneText, setDoneText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1) {
      setErrorText("Tap 1–5 stars first.");
      return;
    }
    setBusy(true);
    setErrorText(null);
    const res = await submitUserFeedback({
      rating,
      category,
      message,
      route,
      lang,
      userId,
    });
    setBusy(false);

    if (!res.ok) {
      setErrorText(res.error ?? "Could not save feedback.");
      return;
    }

    setDoneText(
      res.storage === "supabase"
        ? "Thank you — feedback saved to OptiAI cloud!"
        : "Thank you — feedback saved locally!"
    );
    setRating(0);
    setMessage("");
    window.setTimeout(() => {
      setDoneText(null);
      setOpen(false);
    }, 1500);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setDoneText(null);
          setErrorText(null);
        }}
        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2C275]/35 bg-[#E2C275]/[0.08] px-3 py-2 text-xs font-semibold text-[#F3D796] transition hover:border-[#E2C275]/60 hover:bg-[#E2C275]/[0.14]"
      >
        <MessageSquarePlus className="h-3.5 w-3.5 text-[#E2C275]" />
        <span>Feedback</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Send OptiAI Feedback"
          className="astra-shell fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
        >
          <div className="w-full max-w-md rounded-3xl border border-white/[0.14] bg-[#070C1B]/95 p-6 text-[#F8FAFC] shadow-[0_28px_80px_-18px_rgba(0,0,0,0.9)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
                  Share OptiAI Feedback
                </h3>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Help sharpen screening accuracy, voice guidance, and UX.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close feedback modal"
                className="rounded-xl p-1.5 text-[#94A3B8] hover:bg-white/10 hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {doneText ? (
              <div className="mt-6 flex items-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-4 text-sm font-semibold text-emerald-200">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                <span>{doneText}</span>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <span className="text-xs font-semibold text-[#CBD5E1]">
                    How smooth &amp; accurate did OptiAI feel?
                  </span>
                  <div className="mt-2 flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-label={`Rate ${n} out of 5 stars`}
                        onClick={() => {
                          setRating(n);
                          setErrorText(null);
                        }}
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                          n <= rating
                            ? "border-[#E2C275]/65 bg-[#E2C275]/20 text-[#E2C275]"
                            : "border-white/[0.12] bg-white/[0.04] text-[#64748B] hover:border-white/25"
                        }`}
                      >
                        <Star
                          className="h-5 w-5"
                          fill={n <= rating ? "currentColor" : "none"}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-xs font-semibold text-[#CBD5E1]">
                    Topic
                  </span>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                          category === c.id
                            ? "border-[#38BDF8]/55 bg-[#38BDF8]/18 text-[#7DD3FC]"
                            : "border-white/[0.12] bg-white/[0.04] text-[#94A3B8] hover:text-[#F8FAFC]"
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                    <label htmlFor="optiai-feedback-msg">Notes (optional)</label>
                    <span className="font-mono text-[10px]">
                      {message.length}/{MAX_FEEDBACK_MESSAGE_LEN}
                    </span>
                  </div>
                  <textarea
                    id="optiai-feedback-msg"
                    rows={3}
                    maxLength={MAX_FEEDBACK_MESSAGE_LEN}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="What worked well or what should we improve?"
                    className="mt-1.5 w-full rounded-xl border border-white/[0.14] bg-[#040814] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#E2C275]/60 focus:outline-none"
                  />
                </div>

                {errorText && (
                  <p className="text-xs font-medium text-rose-300">{errorText}</p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#E2C275]/55 bg-gradient-to-r from-[#F8FAFC] via-[#F1E8D0] to-[#E2C275] px-4 py-2.5 text-xs font-semibold text-[#050814] shadow-sm transition hover:brightness-105 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{busy ? "Sending…" : "Submit Feedback"}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Compact 1-tap post-test NPS mini-card embedded at the bottom of ScreeningReport.
 */
export function InlineFeedbackCard({ userId = null }: { userId?: string | null }) {
  const { lang } = useLanguage();
  const [rating, setRating] = useState(0);
  const [sent, setSent] = useState(false);
  const [storageMode, setStorageMode] = useState<"supabase" | "local">("local");

  const handleRate = async (stars: number) => {
    setRating(stars);
    const res = await submitUserFeedback({
      rating: stars,
      category: "accuracy",
      route: "/report",
      lang,
      userId,
    });
    if (res.ok) {
      setStorageMode(res.storage);
      setSent(true);
    }
  };

  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.11] bg-[rgba(11,17,36,0.62)] px-5 py-4 text-xs backdrop-blur-xl">
      <div>
        <div className="font-semibold text-[#F8FAFC]">
          How accurate &amp; smooth did OptiAI feel?
        </div>
        <div className="mt-0.5 text-[11px] text-[#94A3B8]">
          {sent
            ? storageMode === "supabase"
              ? `Thanks for rating ${rating}/5 ★ — synced cleanly.`
              : `Thanks for rating ${rating}/5 ★ — saved on this device.`
            : "One-tap rating helps refine our optical screening flow."}
        </div>
      </div>

      {sent ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 font-semibold text-emerald-200">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          Rated {rating}/5
        </span>
      ) : (
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`Rate OptiAI ${n} out of 5`}
              onClick={() => void handleRate(n)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-[#94A3B8] transition hover:border-[#E2C275]/60 hover:bg-[#E2C275]/15 hover:text-[#E2C275]"
            >
              <Star className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
