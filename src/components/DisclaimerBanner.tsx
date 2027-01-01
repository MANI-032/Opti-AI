"use client";

import { ShieldAlert } from "lucide-react";

interface DisclaimerBannerProps {
  compact?: boolean;
}

export function DisclaimerBanner({ compact = false }: DisclaimerBannerProps) {
  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E2C275]/35 bg-[#E2C275]/10 px-3 py-1 text-xs font-medium text-[#F3D796]">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#E2C275]" />
        <span>AI Vision Screening Estimate — Not a medical prescription</span>
      </div>
    );
  }

  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-xl border border-[#E2C275]/35 bg-[#E2C275]/[0.09] px-4 py-3 text-xs leading-relaxed text-[#F3D796]"
    >
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#E2C275]" />
      <p>
        <strong className="font-semibold text-[#F8FAFC]">
          AI Vision Screening Estimate (Not a Medical Prescription).
        </strong>{" "}
        OptiAI uses calibrated physical optics and Bayesian adaptive psychophysics
        for informational screening only. It cannot diagnose eye disease, measure
        exact astigmatism, or replace a comprehensive exam with a licensed
        optometrist or ophthalmologist.
      </p>
    </div>
  );
}
