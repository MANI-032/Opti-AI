"use client";

import { useLanguage } from "@/lib/i18n/LanguageProvider";
import type { AppLanguage } from "@/lib/i18n/translations";

interface LanguageToggleProps {
  variant?: "light" | "dark";
  onChangeLang?: (next: AppLanguage) => void;
}

export function LanguageToggle({
  variant = "light",
  onChangeLang,
}: LanguageToggleProps) {
  const { lang, setLang } = useLanguage();

  const select = (next: AppLanguage) => {
    setLang(next);
    onChangeLang?.(next);
  };

  const containerClass =
    variant === "dark"
      ? "inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px] font-semibold"
      : "inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold";

  const activeClass =
    variant === "dark"
      ? "rounded-md bg-teal-600 px-2 py-1 text-white shadow-2xs"
      : "rounded-md bg-white px-2 py-1 text-teal-800 shadow-2xs";

  const inactiveClass =
    variant === "dark"
      ? "rounded-md px-2 py-1 text-slate-400 hover:text-slate-200"
      : "rounded-md px-2 py-1 text-slate-500 hover:text-slate-800";

  return (
    <div
      role="group"
      aria-label="Language switch"
      className={containerClass}
    >
      <button
        type="button"
        onClick={() => select("en")}
        aria-pressed={lang === "en"}
        className={lang === "en" ? activeClass : inactiveClass}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => select("te")}
        aria-pressed={lang === "te"}
        className={lang === "te" ? activeClass : inactiveClass}
      >
        తెలుగు
      </button>
      <button
        type="button"
        onClick={() => select("hi")}
        aria-pressed={lang === "hi"}
        className={lang === "hi" ? activeClass : inactiveClass}
      >
        हिंदी
      </button>
    </div>
  );
}
