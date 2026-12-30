"use client";

import { useEffect, useRef } from "react";
import type { CertificateFormat } from "./cosmicTier";
import {
  renderCertificateToCanvas,
  type CertificateRenderData,
} from "./renderCertificateToPng";

interface SpaceVisionCardProps {
  data: CertificateRenderData;
  format: CertificateFormat;
}

/**
 * Live pixel-accurate preview of the collectible Space-Styled Vision Certificate,
 * rendered via the exact same HiDPI Canvas pipeline used for PNG export.
 */
export function SpaceVisionCard({ data, format }: SpaceVisionCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    renderCertificateToCanvas(canvasRef.current, data, format);
  }, [data, format]);

  return (
    <div
      className={`mx-auto overflow-hidden rounded-2xl shadow-[0_20px_60px_-12px_rgba(34,211,238,0.35)] ring-1 ring-white/15 transition-all duration-300 ${
        format === "story"
          ? "aspect-[9/16] max-h-[58vh] w-auto"
          : "aspect-square w-full max-w-[440px]"
      }`}
    >
      <canvas
        ref={canvasRef}
        aria-label="OptiAI Cosmic Vision Certificate preview"
        className="block h-full w-full"
      />
    </div>
  );
}
