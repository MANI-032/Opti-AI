"use client";

import { useEffect, useRef } from "react";
import {
  ORIENTATION_DEGREES,
  type Orientation,
} from "@/lib/psychophysics/quest";

interface TumblingEProps {
  /** Exact rendered height and width in CSS pixels derived from optical math. */
  sizeCssPx: number;
  /** Direction the three E bars point: right (0°), down (90°), left (180°), up (270°). */
  orientation: Orientation;
  /** Foreground fill color (default #000000; varied for contrast sensitivity testing). */
  color?: string;
  /** Optional subtle opacity fade for zero-blank trial transitions. */
  dimmed?: boolean;
  className?: string;
}

const MIN_RENDER_CSS_PX = 6;
const CANVAS_FALLBACK_THRESHOLD_PX = 22;

/**
 * Exact 5x5 clinical Tumbling E optotype.
 * - Enforces a strict >= 6 CSS px positive finite floor so shapes never vanish or become dots.
 * - Uses geometricPrecision SVG at larger sizes (>= 22 CSS px).
 * - Uses HiDPI pixel-snapped <canvas> at small sizes (< 22 CSS px) so all 3 bars and
 *   both white gaps always remain unmistakably separated on 1x and 2x displays.
 */
export function TumblingE({
  sizeCssPx,
  orientation,
  color = "#000000",
  dimmed = false,
  className = "",
}: TumblingEProps) {
  const safeSize =
    Number.isFinite(sizeCssPx) && sizeCssPx >= MIN_RENDER_CSS_PX
      ? sizeCssPx
      : MIN_RENDER_CSS_PX;

  const useCanvas = safeSize < CANVAS_FALLBACK_THRESHOLD_PX;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!useCanvas) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    // Guarantee every stroke and gap occupies >= 1 full physical pixel so the 3 bars never merge
    const physicalTarget = Math.max(8, Math.round(safeSize * dpr));
    const unitPx = Math.max(1.5, physicalTarget / 5);
    // Compute discrete bar & gap widths summing symmetrically to the snapped grid
    const totalPx = Math.max(8, Math.round(unitPx * 5));

    const b0 = 0;
    const b1 = Math.max(1, Math.round(totalPx * 0.2));
    const b2 = Math.max(b1 + 1, Math.round(totalPx * 0.4));
    const b3 = Math.max(b2 + 1, Math.round(totalPx * 0.6));
    const b4 = Math.max(b3 + 1, Math.round(totalPx * 0.8));
    const b5 = Math.max(b4 + 1, totalPx);

    canvas.width = b5;
    canvas.height = b5;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, b5, b5);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, b5, b5);

    ctx.save();
    ctx.translate(b5 / 2, b5 / 2);
    ctx.rotate((ORIENTATION_DEGREES[orientation] * Math.PI) / 180);
    ctx.translate(-b5 / 2, -b5 / 2);

    ctx.fillStyle = color;
    // Vertical spine (left bar)
    ctx.fillRect(b0, b0, b1 - b0, b5 - b0);
    // Three parallel horizontal bars separated by guaranteed white gaps
    ctx.fillRect(b0, b0, b5 - b0, b1 - b0);
    ctx.fillRect(b0, b2, b5 - b0, b3 - b2);
    ctx.fillRect(b0, b4, b5 - b0, b5 - b4);
    ctx.restore();
  }, [useCanvas, safeSize, orientation, color]);

  const opacityStyle = {
    opacity: dimmed ? 0.22 : 1,
    transition: "opacity 120ms ease-out",
  };

  if (useCanvas) {
    return (
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Tumbling E vision test optotype"
        className={`select-none ${className}`}
        style={{
          display: "block",
          width: `${safeSize}px`,
          height: `${safeSize}px`,
          flexShrink: 0,
          ...opacityStyle,
        }}
      />
    );
  }

  const degrees = ORIENTATION_DEGREES[orientation];

  return (
    <svg
      width={safeSize}
      height={safeSize}
      viewBox="0 0 5 5"
      shapeRendering="geometricPrecision"
      role="img"
      aria-label="Tumbling E vision test optotype"
      className={`select-none ${className}`}
      style={{
        display: "block",
        width: `${safeSize}px`,
        height: `${safeSize}px`,
        flexShrink: 0,
        ...opacityStyle,
      }}
    >
      <g transform={`rotate(${degrees} 2.5 2.5)`}>
        <path
          d="M0 0 H5 V1 H1 V2 H5 V3 H1 V4 H5 V5 H0 Z"
          fill={color}
        />
      </g>
    </svg>
  );
}
