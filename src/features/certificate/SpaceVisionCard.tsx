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
      className={`mx-auto overflow-hidden rounded-[18px] transition-all duration-300 ${
        format === "story"
          ? "aspect-[9/16] max-h-[56vh] w-auto"
          : "aspect-square w-full max-w-[420px]"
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
