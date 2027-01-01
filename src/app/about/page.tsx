"use client";

import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Building2,
  Eye,
  GraduationCap,
  Lock,
  Mail,
  Microscope,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialCard } from "@/components/spatial/SpatialCard";

const SCIENCE_PILLARS = [
  {
    icon: Eye,
    title: "5-Arcminute LogMAR & Nyquist Floor",
    desc: "Every Tumbling E and Landolt C scales mathematically from calibrated CSS px/mm and live distance, enforcing >=1.5 physical device pixels per stroke so letters never collapse into dots.",
  },
  {
    icon: Activity,
    title: "4-AFC Weibull Bayesian QUEST",
    desc: "Exact discrete posterior inference over -0.30 to +1.30 LogMAR selects each next stimulus to minimize Shannon entropy (20× Monte Carlo MAE < 0.06 LogMAR).",
  },
  {
    icon: ShieldCheck,
    title: "ISO 8596 Crowding & Safety Triage",
    desc: "Calibrated flanking crowding bars eliminate single-optotype overestimation, paired with a SaMD-aligned pre-screening red-flag referral triage banner.",
  },
  {
    icon: Microscope,
    title: "Blendowske Defocus + Duochrome",
    desc: "Uncorrected acuity maps via published optometric defocus curves into 0.25 D steps, resolved into Myopia (−) vs. Hyperopia (+) via Red-Green Duochrome & 40 cm Near Vision checks.",
  },
  {
    icon: Sparkles,
    title: "Bland-Altman & ICC Validation",
    desc: "Live AI calibration flywheel computes Mean Bias, 95% Limits of Agreement, ICC, Pearson r, and exports anonymized research CSVs for peer-reviewed studies.",
  },
  {
    icon: Lock,
    title: "100% On-Device MediaPipe Privacy",
    desc: "Self-hosted FaceLandmarker WASM tracks iris distance, PD, ambient luma, squint guardrails, blink cadence, and AR frames strictly locally — zero video frames uploaded.",
  },
];

export default function AboutSciencePage() {
  return (
    <SpatialBackdrop variant="clinical" className="min-h-screen">
      {/* Astra Obsidian Science Hero */}
      <div className="border-b border-white/[0.08] px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              prefetch={false}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E2C275] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to OptiAI
            </Link>
            <LanguageToggle variant="dark" />
          </div>

          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E2C275]/35 bg-[#E2C275]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-[#F3D796]">
              Clinical Science · Privacy · B2B Partners
            </div>
            <h1 className="font-display mt-4 text-3xl font-bold tracking-tight text-[#F8FAFC] sm:text-5xl">
              Built on real ophthalmic physics,{" "}
              <span className="bg-gradient-to-r from-[#F8FAFC] via-[#E2C275] to-[#38BDF8] bg-clip-text text-transparent">
                zero toy shortcuts.
              </span>
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#94A3B8] sm:text-base">
              OptiAI unites clinical psychophysics, client-side computer vision, and
              interactive 3D WebGL optics to make rigorous eye screening accessible across
              homes, optical stores, schools, and tele-optometry clinics — in English,
              Telugu, and Hindi.
            </p>
          </div>

          {/* Live Platform Stats Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["123", "Automated Optical Tests"],
              ["15", "Live Production Routes"],
              ["3", "Languages (EN · TE · HI)"],
              ["0", "Server Video Uploads"],
            ].map(([num, label]) => (
              <div
                key={label}
                className="rounded-2xl border border-white/[0.11] bg-[rgba(11,17,36,0.62)] p-4 backdrop-blur-xl"
              >
                <div className="font-mono text-2xl font-bold text-[#E2C275] sm:text-3xl">
                  {num}
                </div>
                <div className="mt-0.5 text-xs text-[#94A3B8]">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-6xl space-y-12 px-4 py-12 sm:px-6">
        {/* 6 Engineering Pillars */}
        <section>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Engineering &amp; Clinical Rigor Pillars
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Every formula, threshold, and privacy boundary is open, deterministic, and unit-tested.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {SCIENCE_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <SpatialCard key={pillar.title} className="p-5" maxTiltDeg={4}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-200/70">
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <h3 className="mt-3 text-sm font-bold text-slate-900">
                    {pillar.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {pillar.desc}
                  </p>
                </SpatialCard>
              );
            })}
          </div>
        </section>

        {/* B2B Partner Hub */}
        <section className="space-y-5">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Partner With OptiAI
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Deploy branded walk-in screening, cohort vision camps, and tele-optometry
              review workflows in minutes — zero extra hardware required.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <SpatialCard className="flex flex-col justify-between p-6" maxTiltDeg={4}>
              <div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                  <Building2 className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-bold text-slate-900">
                  Optical Stores &amp; Retailers
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  White-label walk-in kiosk with ISO 8596 screening, PD measurement,
                  automated traffic-light triage, A4 PDF printouts, and 3D AR frame try-on.
                </p>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link
                  href="/clinic"
                  prefetch={false}
                  className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Open Clinic Kiosk <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/tryon"
                  prefetch={false}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  3D Try-On
                </Link>
              </div>
            </SpatialCard>

            <SpatialCard className="flex flex-col justify-between p-6" maxTiltDeg={4}>
              <div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <GraduationCap className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-bold text-slate-900">
                  Schools, Colleges &amp; NGOs
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Run rapid student vision camps rolling straight into anonymized cohort
                  dashboards, myopia prevalence reports, executive PDFs, and CSV exports.
                </p>
              </div>
              <div className="mt-5">
                <Link
                  href="/campaigns"
                  prefetch={false}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  Launch Campaigns <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </SpatialCard>

            <SpatialCard className="flex flex-col justify-between p-6" maxTiltDeg={4}>
              <div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                  <Stethoscope className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-bold text-slate-900">
                  Eye Clinics &amp; Optometrists
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Scan patient QR summaries directly into the tele-optometry review portal,
                  record manifest refraction deltas, co-sign A4 PDFs, and audit Bland-Altman stats.
                </p>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link
                  href="/doctor"
                  prefetch={false}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Doctor Portal <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/calibration"
                  prefetch={false}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Validation
                </Link>
              </div>
            </SpatialCard>
          </div>

          {/* Partner CTA Banner */}
          <SpatialCard
            className="flex flex-wrap items-center justify-between gap-4 border-indigo-200 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 text-white"
            variant="dark"
            disableTilt
          >
            <div>
              <h3 className="text-lg font-bold">Ready to pilot OptiAI at your institution?</h3>
              <p className="mt-1 text-xs text-slate-300">
                Request a custom-branded school camp, optical store kiosk, or clinical
                research validation dataset.
              </p>
            </div>
            <a
              href="mailto:partners@optiai-vision.org?subject=OptiAI%20Pilot%20%26%20Partner%20Inquiry&body=Hello%20OptiAI%20Team%2C%0A%0AWe%20are%20interested%20in%20piloting%20OptiAI%20for%20(Optical%20Store%20%2F%20School%20Camp%20%2F%20Eye%20Clinic).%0A"
              className="inline-flex items-center gap-2 rounded-xl border border-[#E2C275]/55 bg-gradient-to-r from-[#F8FAFC] via-[#F1E8D0] to-[#E2C275] px-5 py-3 text-xs font-semibold text-[#050814] shadow-lg hover:brightness-105"
            >
              <Mail className="h-4 w-4" />
              Request Pilot / Partner Inquiry
            </a>
          </SpatialCard>
        </section>

        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-xs text-amber-950">
          <strong>Clinical Screening Notice:</strong> All OptiAI estimates are screening tools
          grounded in optical modeling and are <strong>not medical prescriptions</strong>.
          Confirm final lens power with a licensed optometrist or ophthalmologist.
        </p>
      </main>
    </SpatialBackdrop>
  );
}
