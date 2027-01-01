"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Box,
  Building2,
  Eye,
  Gamepad2,
  Glasses,
  Globe,
  HeartPulse,
  Info,
  Layers,
  Search,
  Sparkles,
  Stethoscope,
  Target,
  TrendingDown,
  Users,
  Volume2,
  X,
} from "lucide-react";
import {
  loadSpatialSfxEnabled,
  playUiTick,
  saveSpatialSfxEnabled,
} from "@/lib/audio/spatialAudio";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { useSpatialMode } from "@/lib/three/SpatialProvider";

export const COMMAND_PALETTE_EVENT = "optiai-open-command-palette";

interface PaletteItem {
  id: string;
  label: string;
  desc: string;
  group: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

export function openCommandPalette(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(COMMAND_PALETTE_EVENT));
  }
}

export function CommandPalette() {
  const router = useRouter();
  const { setLang } = useLanguage();
  const { toggleEcoMode } = useSpatialMode();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo<PaletteItem[]>(() => {
    const go = (href: string) => {
      playUiTick();
      setOpen(false);
      router.push(href);
    };

    return [
      {
        id: "start-test",
        label: "Start Vision Test",
        desc: "Calibrated acuity, diopter & screening flow",
        group: "Studios",
        keywords: "home acuity test snellen logmar quest",
        icon: Eye,
        action: () => go("/"),
      },
      {
        id: "atlas",
        label: "3D Eye Atlas",
        desc: "7-layer exploded eye & 7 pathology modes",
        group: "Studios",
        keywords: "anatomy exploded cataract glaucoma macular myopia retina",
        icon: Layers,
        action: () => go("/atlas"),
      },
      {
        id: "eyetrack",
        label: "Gaze & Pursuit Lab",
        desc: "5-point webcam gaze tracking & Lissajous orb",
        group: "Studios",
        keywords: "eye tracking saccade smooth pursuit heatmap",
        icon: Target,
        action: () => go("/eyetrack"),
      },
      {
        id: "tryon",
        label: "3D AR Try-On",
        desc: "6 procedural luxury frames & PD fit",
        group: "Studios",
        keywords: "glasses eyewear frames ar camera",
        icon: Glasses,
        action: () => go("/tryon"),
      },
      {
        id: "lens-lab",
        label: "3D Lens Thickness Lab",
        desc: "Sagitta 1.50 vs 1.67 / 1.74 comparator & Rx decoder",
        group: "Studios",
        keywords: "prescription lens index polycarbonate high index",
        icon: Layers,
        action: () => go("/lens-lab"),
      },
      {
        id: "myopia-risk",
        label: "Myopia Forecaster",
        desc: "5-year student & adult progression risk model",
        group: "Studios",
        keywords: "progression outdoor daylight risk kids",
        icon: TrendingDown,
        action: () => go("/myopia-risk"),
      },
      {
        id: "coach",
        label: "Eye Coach & Glare Scanner",
        desc: "20-20-20 timer, blink monitor & lighting scanner",
        group: "Studios",
        keywords: "blink dry eye circadian blue light glare",
        icon: HeartPulse,
        action: () => go("/coach"),
      },
      {
        id: "games",
        label: "Vision Focus Gym",
        desc: "Gabor, saccadic & visual reflex mini-games",
        group: "Studios",
        keywords: "focus trainer games contrast exercise",
        icon: Gamepad2,
        action: () => go("/games"),
      },
      {
        id: "clinic",
        label: "Clinic Kiosk",
        desc: "Walk-in triage queue & A4 PDF printouts",
        group: "Enterprise",
        keywords: "b2b optical store queue kiosk",
        icon: Building2,
        action: () => go("/clinic"),
      },
      {
        id: "campaigns",
        label: "Vision Campaigns",
        desc: "School & corporate cohort screening analytics",
        group: "Enterprise",
        keywords: "school camp cohort csv pdf",
        icon: Users,
        action: () => go("/campaigns"),
      },
      {
        id: "doctor",
        label: "Doctor Portal",
        desc: "Tele-optometry review & clinician co-sign",
        group: "Enterprise",
        keywords: "optometrist clinician review sign off",
        icon: Stethoscope,
        action: () => go("/doctor"),
      },
      {
        id: "calibration",
        label: "AI Calibration",
        desc: "Bland-Altman agreement & defocus flywheel",
        group: "Enterprise",
        keywords: "icc pearson validation model refit",
        icon: Sparkles,
        action: () => go("/calibration"),
      },
      {
        id: "about",
        label: "Science & Partners",
        desc: "Physics rigor, privacy & pilot inquiries",
        group: "Enterprise",
        keywords: "privacy media pipe iso 8596 b2b",
        icon: Info,
        action: () => go("/about"),
      },
      {
        id: "lang-en",
        label: "Switch to English",
        desc: "Set interface and voice guide to English",
        group: "Actions",
        keywords: "language english en",
        icon: Globe,
        action: () => {
          playUiTick();
          setLang("en");
          setOpen(false);
        },
      },
      {
        id: "lang-te",
        label: "Switch to తెలుగు (Telugu)",
        desc: "Set interface and voice guide to Telugu",
        group: "Actions",
        keywords: "language telugu te తెలుగు",
        icon: Globe,
        action: () => {
          playUiTick();
          setLang("te");
          setOpen(false);
        },
      },
      {
        id: "lang-hi",
        label: "Switch to हिंदी (Hindi)",
        desc: "Set interface and voice guide to Hindi",
        group: "Actions",
        keywords: "language hindi hi हिंदी",
        icon: Globe,
        action: () => {
          playUiTick();
          setLang("hi");
          setOpen(false);
        },
      },
      {
        id: "toggle-3d",
        label: "Toggle 3D / Eco Mode",
        desc: "Switch between WebGL 3D shaders and flat Eco mode",
        group: "Actions",
        keywords: "eco performance webgl spatial motion",
        icon: Box,
        action: () => {
          playUiTick();
          toggleEcoMode();
          setOpen(false);
        },
      },
      {
        id: "toggle-sfx",
        label: "Toggle Sound FX",
        desc: "Enable or mute procedural Web Audio harmonics",
        group: "Actions",
        keywords: "audio sound mute chimes sfx",
        icon: Volume2,
        action: () => {
          const next = !loadSpatialSfxEnabled();
          saveSpatialSfxEnabled(next);
          if (next) playUiTick(true);
          setOpen(false);
        },
      },
    ];
  }, [router, setLang, toggleEcoMode]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
        setQuery("");
        setActiveIndex(0);
      } else if (open && e.key === "Escape") {
        setOpen(false);
      }
    };
    const onCustomOpen = () => {
      setOpen(true);
      setQuery("");
      setActiveIndex(0);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(COMMAND_PALETTE_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(COMMAND_PALETTE_EVENT, onCustomOpen);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const handleKeyInput = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      filtered[activeIndex]?.action();
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="OptiAI Command Palette"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-[100] flex items-start justify-center bg-slate-950/75 px-4 pt-[12vh] backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-3xl border border-white/[0.15] bg-[#060B1A]/96 text-[#F8FAFC] shadow-[0_32px_90px_-20px_rgba(0,0,0,0.95)]"
      >
        <div className="flex items-center gap-3 border-b border-white/[0.09] px-5 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[#E2C275]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyInput}
            placeholder="Search studios, 3D Eye Atlas, Gaze Lab, Telugu, Sound FX…"
            aria-label="Search OptiAI commands and studios"
            className="flex-1 bg-transparent text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close command palette"
            className="rounded-lg p-1 text-[#94A3B8] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="astra-scrollbar max-h-[55vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#94A3B8]">
              No matching studios or actions for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.action}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition ${
                    isSelected
                      ? "border border-[#E2C275]/45 bg-[#E2C275]/14 text-[#F8FAFC]"
                      : "border border-transparent text-[#CBD5E1] hover:bg-white/[0.05]"
                  }`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/[0.09] bg-[#38BDF8]/10 text-[#38BDF8]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-[#F8FAFC]">
                      {item.label}
                    </div>
                    <div className="truncate text-[11px] text-[#94A3B8]">
                      {item.desc}
                    </div>
                  </div>
                  <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-[#94A3B8]">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.08] px-5 py-2 text-[10px] text-[#64748B]">
          <span>↑↓ Navigate · ↵ Select · Esc Close</span>
          <span className="font-mono text-[#E2C275]">OptiAI OMEGA</span>
        </div>
      </div>
    </div>
  );
}
