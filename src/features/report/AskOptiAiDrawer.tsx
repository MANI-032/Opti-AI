"use client";

import { useState } from "react";
import { MessageSquareHeart, Send, Sparkles, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import {
  EXPLAINER_CHIPS,
  answerExplainerQuestion,
  matchExplainerTopic,
  type ExplainerContext,
} from "./explainerEngine";

interface AskOptiAiDrawerProps {
  context: ExplainerContext;
}

interface QaItem {
  q: string;
  a: string;
}

export function AskOptiAiDrawer({ context }: AskOptiAiDrawerProps) {
  const { lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [items, setItems] = useState<QaItem[]>([]);

  const ask = (questionText: string) => {
    const clean = questionText.trim();
    if (!clean) return;
    const topic = matchExplainerTopic(clean);
    const answer = answerExplainerQuestion(topic, context, lang);
    setItems((prev) => [{ q: clean, a: answer }, ...prev.slice(0, 5)]);
    setInput("");
  };

  return (
    <div className="no-print">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex w-full items-center justify-between gap-3 rounded-2xl border border-[#818CF8]/35 bg-gradient-to-r from-[#818CF8]/14 via-[#0B1124]/80 to-[#38BDF8]/12 px-5 py-3.5 text-left text-xs font-semibold text-[#F8FAFC] shadow-2xs backdrop-blur-xl transition hover:border-[#E2C275]/45"
      >
        <span className="inline-flex items-center gap-2">
          <MessageSquareHeart className="h-4 w-4 text-[#818CF8]" />
          {lang === "hi"
            ? "OptiAI से पूछें — अपने परिणाम को सरल भाषा में समझें"
            : lang === "te"
              ? "OptiAI ని అడగండి — మీ ఫలితాన్ని సులభంగా అర్థం చేసుకోండి"
              : "Ask OptiAI — Explain My Results in Plain Language (EN / తెలుగు / हिंदी)"}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold text-indigo-800">
          <Sparkles className="h-3 w-3" />
          {open ? "Hide" : "On-Device"}
        </span>
      </button>

      {open && (
        <div className="mt-2 space-y-3 rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
              Grounded in Your Screening Numbers · Zero API Uploads
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Ask OptiAI drawer"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {EXPLAINER_CHIPS.map((chip) => (
              <button
                key={chip.topic}
                type="button"
                onClick={() => ask(chip.label[lang])}
                className="rounded-full border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-[11px] font-medium text-indigo-900 transition hover:bg-indigo-100"
              >
                {chip.label[lang]}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                lang === "hi"
                  ? "कोई प्रश्न लिखें (जैसे लेंस, अंतर, डॉक्टर)…"
                  : lang === "te"
                    ? "ప్రశ్న టైప్ చేయండి (ఉదా. లెన్స్, తేడా, వైద్యుడు)…"
                    : "Ask anything (e.g. lenses, difference, doctor)…"
              }
              aria-label="Ask OptiAI about your vision results"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            />
            <button
              type="submit"
              aria-label="Send question"
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>

          {items.length > 0 && (
            <div className="space-y-2.5 border-t border-slate-100 pt-3">
              {items.map((item, idx) => (
                <div key={idx} className="rounded-xl bg-slate-50 p-3 text-xs">
                  <div className="font-semibold text-slate-900">{item.q}</div>
                  <p className="mt-1 leading-relaxed text-slate-700">{item.a}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
