"use client";

import { useEffect, useRef } from "react";
import { computeLandoltCGeometry } from "@/lib/optics/crowding";
import {
  ORIENTATION_DEGREES,
  type Orientation,
} from "@/lib/psychophysics/quest";

interface LandoltCProps {
  /** Exact rendered outer diameter in CSS pixels derived from optical math. */
  sizeCssPx: number;
  /** Direction the C gap faces: right (0°), down (90°), left (180°), up (270°). */
  orientation: Orientation;
  color?: string;
  dimmed?: boolean;
  className?: string;
}

const MIN_RENDER_CSS_PX = 6;
const CANVAS_FALLBACK_THRESHOLD_PX = 22;

/**
 * Exact ISO 8596 Landolt C ring optotype (5:3:1 diameter/inner/gap ratio).
 * Uses crisp geometricPrecision SVG at >= 22 CSS px and HiDPI <canvas> at small sizes.
 */
export function LandoltC({
  sizeCssPx,
  orientation,
  color = "#000000",
  dimmed = false,
  className = "",
}: LandoltCProps) {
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
    const px = Math.max(10, Math.round(safeSize * dpr));
    const geom = computeLandoltCGeometry(px);
    const halfGapRad = Math.asin(
      Math.min(0.95, geom.gapWidth / (2 * geom.midRadius))
    );

    canvas.width = px;
    canvas.height = px;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, px, px);

    ctx.save();
    ctx.translate(px / 2, px / 2);
    ctx.rotate((ORIENTATION_DEGREES[orientation] * Math.PI) / 180);
    ctx.strokeStyle = color;
    ctx.lineWidth = geom.strokeWidth;
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.arc(0, 0, geom.midRadius, halfGapRad, Math.PI * 2 - halfGapRad);
    ctx.stroke();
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
        aria-label="Landolt C vision test optotype"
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

  // Exact SVG path in 5x5 viewBox: center (2.5, 2.5), outer R=2.5, inner R=1.5, stroke=1
  // Opening gap centered on +X axis (0°), vertical height 1 unit (y: 2.0 .. 3.0)
  const deg = ORIENTATION_DEGREES[orientation];
  const rMid = 2.0;
  const sinHalf = 0.5 / rMid;
  const cosHalf = Math.sqrt(1 - sinHalf * sinHalf);
  const xStart = 2.5 + rMid * cosHalf;
  const yStart = 2.5 + rMid * sinHalf;
  const yEnd = 2.5 - rMid * sinHalf;

  return (
    <svg
      width={safeSize}
      height={safeSize}
      viewBox="0 0 5 5"
      shapeRendering="geometricPrecision"
      role="img"
      aria-label="Landolt C vision test optotype"
      className={`select-none ${className}`}
      style={{
        display: "block",
        width: `${safeSize}px`,
        height: `${safeSize}px`,
        flexShrink: 0,
        ...opacityStyle,
      }}
    >
      <g transform={`rotate(${deg} 2.5 2.5)`}>
        <path
          d={`M ${xStart.toFixed(4)} ${yStart.toFixed(4)} A ${rMid} ${rMid} 0 1 1 ${xStart.toFixed(
            4
          )} ${yEnd.toFixed(4)}`}
          fill="none"
          stroke={color}
          strokeWidth={1}
          strokeLinecap="butt"
        />
      </g>
    </svg>
  );
}
