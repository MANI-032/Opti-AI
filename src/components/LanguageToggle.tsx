"use client";

import { useLanguage } from "@/lib/i18n/LanguageProvider";
import type { AppLanguage } from "@/lib/i18n/translations";

interface LanguageToggleProps {
  variant?: "light" | "dark";
  onChangeLang?: (next: AppLanguage) => void;
}

export function LanguageToggle({
  onChangeLang,
}: LanguageToggleProps) {
  const { lang, setLang } = useLanguage();

  const select = (next: AppLanguage) => {
    setLang(next);
    onChangeLang?.(next);
  };

  const containerClass =
    "inline-flex shrink-0 items-center rounded-lg border border-white/[0.12] bg-[#060B18]/85 p-0.5 text-[10px] font-semibold sm:text-[11px]";

  const activeClass =
    "rounded-md border border-[#E2C275]/45 bg-[#E2C275]/16 px-1.5 py-1 text-[#F8FAFC] shadow-2xs sm:px-2";

  const inactiveClass =
    "rounded-md px-1.5 py-1 text-[#94A3B8] transition hover:text-[#F8FAFC] sm:px-2";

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
