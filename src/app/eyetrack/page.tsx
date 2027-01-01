"use client";

import Link from "next/link";
import { ArrowLeft, Target } from "lucide-react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { EyeTrackLab } from "@/features/eyetrack/EyeTrackLab";

export default function EyeTrackPage() {
  return (
    <SpatialBackdrop variant="clinical" className="px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              prefetch={false}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E2C275] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to OptiAI
            </Link>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]">
                <Target className="h-5 w-5" />
              </span>
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
                  Ocular Motor &amp; Gaze-Tracking Lab
                </h1>
                <p className="text-xs text-[#94A3B8]">
                  On-device 5-point affine iris calibration, smooth-pursuit Lissajous orb, and fixation stability heatmap.
                </p>
              </div>
            </div>
          </div>
          <LanguageToggle variant="dark" />
        </div>

        <EyeTrackLab />
      </div>
    </SpatialBackdrop>
  );
}
