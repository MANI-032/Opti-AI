"use client";

import { useRef, useState } from "react";
import { useSpatialMode } from "@/lib/three/SpatialProvider";

interface SpatialCardProps {
  children: React.ReactNode;
  className?: string;
  /** Dark cosmic glass card vs. crisp light clinical elevated card. */
  variant?: "light" | "dark";
  /** Maximum tilt angle in degrees (default 5.5). */
  maxTiltDeg?: number;
  /** Disable tilt explicitly (e.g. for exact measurement surfaces). */
  disableTilt?: boolean;
}

/**
 * Interactive 3D perspective tilt card with cursor-tracking specular glass sheen
 * and luminous hairline border. Zero layout shift; flattens gracefully in Eco mode.
 */
export function SpatialCard({
  children,
  className = "",
  variant = "light",
  maxTiltDeg = 5.5,
  disableTilt = false,
}: SpatialCardProps) {
  const { is3DEnabled } = useSpatialMode();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState(
    "perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0px)"
  );
  const [glare, setGlare] = useState({ x: 50, y: 50, opacity: 0 });

  const activeTilt = is3DEnabled && !disableTilt;

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeTilt || e.pointerType === "touch") return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const rotY = (px - 0.5) * 2 * maxTiltDeg;
    const rotX = (0.5 - py) * 2 * maxTiltDeg;

    setTransform(
      `perspective(1100px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateZ(6px)`
    );
    setGlare({ x: px * 100, y: py * 100, opacity: 1 });
  };

  const handleLeave = () => {
    setTransform(
      "perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0px)"
    );
    setGlare((prev) => ({ ...prev, opacity: 0 }));
  };

  const surfaceClass =
    variant === "dark"
      ? "border-white/15 bg-white/[0.04] text-white backdrop-blur-xl shadow-[0_18px_50px_-20px_rgba(6,182,212,0.28)] hover:border-cyan-300/40"
      : "border-slate-200/90 bg-white/88 text-slate-900 backdrop-blur-lg shadow-[0_10px_32px_-18px_rgba(15,23,42,0.18)] hover:border-teal-300/70 hover:shadow-[0_18px_40px_-20px_rgba(15,118,110,0.22)]";

  return (
    <div
      ref={cardRef}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={{
        transform: activeTilt ? transform : undefined,
        transformStyle: activeTilt ? "preserve-3d" : undefined,
        transition:
          glare.opacity > 0
            ? "transform 80ms linear, border-color 200ms ease, box-shadow 200ms ease"
            : "transform 420ms cubic-bezier(0.22, 1, 0.36, 1), border-color 200ms ease, box-shadow 200ms ease",
      }}
      className={`relative overflow-hidden rounded-2xl border will-change-transform ${surfaceClass} ${className}`}
    >
      {/* Cursor-tracking specular glass sheen */}
      {activeTilt && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: glare.opacity,
            background:
              variant === "dark"
                ? `radial-gradient(380px circle at ${glare.x}% ${glare.y}%, rgba(56, 189, 248, 0.16), rgba(129, 140, 248, 0.06) 40%, transparent 70%)`
                : `radial-gradient(340px circle at ${glare.x}% ${glare.y}%, rgba(20, 184, 166, 0.11), rgba(255, 255, 255, 0.35) 35%, transparent 68%)`,
          }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
