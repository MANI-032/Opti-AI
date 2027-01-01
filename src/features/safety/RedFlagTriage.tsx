"use client";

import { AlertTriangle, ChevronDown, ChevronUp, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";

export interface RedFlagSymptoms {
  suddenVisionLoss: boolean;
  flashesOrFloaters: boolean;
  severePainOrRedness: boolean;
  suddenDoubleVision: boolean;
}

export const EMPTY_RED_FLAGS: RedFlagSymptoms = {
  suddenVisionLoss: false,
  flashesOrFloaters: false,
  severePainOrRedness: false,
  suddenDoubleVision: false,
};

export function hasAnyRedFlag(flags: RedFlagSymptoms): boolean {
  return (
    flags.suddenVisionLoss ||
    flags.flashesOrFloaters ||
    flags.severePainOrRedness ||
    flags.suddenDoubleVision
  );
}

export function listActiveRedFlagLabels(
  flags: RedFlagSymptoms,
  lang: "en" | "te" | "hi" = "en"
): string[] {
  const out: string[] = [];
  if (flags.suddenVisionLoss) {
    out.push(
      lang === "hi"
        ? "अचानक दृष्टि हानि"
        : lang === "te"
          ? "ఆకస్మిక చూపు కోల్పోవడం"
          : "Sudden vision loss"
    );
  }
  if (flags.flashesOrFloaters) {
    out.push(
      lang === "hi"
        ? "नई चमक या काले धब्बे (फ़्लोटर्स)"
        : lang === "te"
          ? "కొత్త మెరుపులు / నల్ల చుక్కలు"
          : "New flashes or floaters"
    );
  }
  if (flags.severePainOrRedness) {
    out.push(
      lang === "hi"
        ? "गंभीर नेत्र दर्द / लालिमा"
        : lang === "te"
          ? "తీవ్రమైన కంటి నొప్పి / ఎరుపు"
          : "Severe eye pain or redness"
    );
  }
  if (flags.suddenDoubleVision) {
    out.push(
      lang === "hi"
        ? "अचानक दोहरा दिखाई देना"
        : lang === "te"
          ? "ఆకస్మికంగా రెండుగా కనిపించడం"
          : "Sudden double vision"
    );
  }
  return out;
}

interface RedFlagTriageProps {
  flags: RedFlagSymptoms;
  onChange: (next: RedFlagSymptoms) => void;
  defaultExpanded?: boolean;
}

export function RedFlagTriage({
  flags,
  onChange,
  defaultExpanded = false,
}: RedFlagTriageProps) {
  const { lang } = useLanguage();
  const [expanded, setExpanded] = useState(defaultExpanded || hasAnyRedFlag(flags));
  const flagged = hasAnyRedFlag(flags);

  const items: Array<{ key: keyof RedFlagSymptoms; en: string; te: string; hi: string }> = [
    {
      key: "suddenVisionLoss",
      en: "Sudden vision loss in one or both eyes",
      te: "ఒక కన్ను లేదా రెండు కళ్ళలో ఆకస్మికంగా చూపు తగ్గడం",
      hi: "एक या दोनों आँखों में अचानक दिखाई देना बंद या कम होना",
    },
    {
      key: "flashesOrFloaters",
      en: "New flashes of light or sudden floaters",
      te: "కొత్త మెరుపులు లేదా నల్ల చుక్కలు తేలుతున్నట్లు కనిపించడం",
      hi: "रोशनी की नई चमक या अचानक काले धब्बे (फ़्लोटर्स) दिखना",
    },
    {
      key: "severePainOrRedness",
      en: "Severe eye pain, injury, or deep redness",
      te: "తీవ్రమైన కంటి నొప్పి, గాయం లేదా ఎక్కువ ఎరుపు",
      hi: "आँख में गंभीर दर्द, चोट या गहरी लालिमा",
    },
    {
      key: "suddenDoubleVision",
      en: "Sudden double vision (diplopia)",
      te: "వస్తువులు ఆకస్మికంగా రెండుగా కనిపించడం",
      hi: "अचानक हर वस्तु दोहरी दिखाई देना (डिप्लोपिया)",
    },
  ];

  const toggle = (key: keyof RedFlagSymptoms) => {
    onChange({ ...flags, [key]: !flags[key] });
  };

  return (
    <div
      className={`rounded-2xl border transition ${
        flagged
          ? "border-rose-300 bg-rose-50"
          : "border-slate-200 bg-white"
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2.5">
          {flagged ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
          ) : (
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
          )}
          <div>
            <div
              className={`text-xs font-semibold ${
                flagged ? "text-rose-900" : "text-slate-800"
              }`}
            >
              {lang === "hi"
                ? "10-सेकंड नेत्र सुरक्षा जाँच (क्लिनिकल रेड-फ़्लैग ट्राइएज)"
                : lang === "te"
                  ? "10-సెకన్ల కంటి భద్రతా తనిఖీ (SaMD Red-Flag Triage)"
                  : "10-Second Eye Safety Check (Clinical Red-Flag Triage)"}
            </div>
            <div className="text-[11px] text-slate-500">
              {flagged
                ? lang === "hi"
                  ? "तत्काल लक्षण चिह्नित — नीचे दिया निर्देश देखें"
                  : lang === "te"
                    ? "అత్యవసర లక్షణాలు గుర్తించబడ్డాయి — కింద సూచన చూడండి"
                    : "Urgent symptom flagged — review referral guidance below"
                : lang === "hi"
                  ? "केवल अचानक गंभीर लक्षण होने पर ही चुनें"
                  : lang === "te"
                    ? "ఆకస్మిక సమస్యలు ఏవైనా ఉంటే ఎంచుకోండి (లేకపోతే ముందుకు వెళ్లండి)"
                    : "Check only if you have any sudden urgent symptoms"}
            </div>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        )}
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-slate-200/70 px-4 py-3">
          <div className="grid gap-2 sm:grid-cols-2">
            {items.map((item) => {
              const checked = flags[item.key];
              return (
                <label
                  key={item.key}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition ${
                    checked
                      ? "border-rose-300 bg-white font-semibold text-rose-900"
                      : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(item.key)}
                    className="h-4 w-4 shrink-0 rounded accent-rose-600"
                  />
                  <span>{lang === "hi" ? item.hi : lang === "te" ? item.te : item.en}</span>
                </label>
              );
            })}
          </div>

          {flagged && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-100/80 px-3.5 py-2.5 text-xs leading-relaxed text-rose-950"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              <p>
                <strong className="font-bold">
                  {lang === "hi"
                    ? "तत्काल नेत्र चिकित्सक रेफरल: "
                    : lang === "te"
                      ? "అత్యవసర కంటి వైద్యుని సలహా (Urgent Referral): "
                      : "Urgent Eye Care Referral: "}
                </strong>
                {lang === "hi"
                  ? "ऑनलाइन स्क्रीनिंग अचानक या दर्दनाक लक्षणों का मूल्यांकन नहीं कर सकती। कृपया तुरंत किसी नेत्र विशेषज्ञ (Ophthalmologist) से जाँच कराएँ।"
                  : lang === "te"
                    ? "ఈ లక్షణాలకు ఆన్‌లైన్ స్క్రీనింగ్ సరిపోదు. దయచేసి వెంటనే సమీపంలోని కంటి వైద్యుని (Ophthalmologist) లేదా ఆసుపత్రిలో తనిఖీ చేయించుకోండి."
                    : "An online vision screening cannot evaluate sudden or painful eye symptoms. Please seek immediate in-person care from an ophthalmologist or emergency eye clinic."}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
