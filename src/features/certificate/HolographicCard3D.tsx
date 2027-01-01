"use client";

import { useEffect, useRef, useState } from "react";
import { useSpatialMode } from "@/lib/three/SpatialProvider";

interface HolographicCard3DProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Interactive 3D holographic tilt wrapper for OptiAI's Cosmic Vision Certificate.
 * - Smooth desktop pointer tilt (rotateX/rotateY + specular rainbow foil sweep)
 * - Optional mobile gyroscope tilt via DeviceOrientationEvent (safe permission handling)
 * - Zero impact on underlying offscreen Canvas PNG export resolution
 */
export function HolographicCard3D({
  children,
  className = "",
}: HolographicCard3DProps) {
  const { is3DEnabled } = useSpatialMode();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  useEffect(() => {
    if (!is3DEnabled || typeof window === "undefined") return;
    if (typeof DeviceOrientationEvent === "undefined") return;
    // Only auto-listen when permission isn't gated behind explicit requestPermission (e.g. Android)
    const ctor = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<string>;
    };
    if (typeof ctor.requestPermission === "function") return;

    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return;
      const ry = Math.max(-12, Math.min(12, e.gamma * 0.35));
      const rx = Math.max(-10, Math.min(10, (e.beta - 45) * -0.25));
      setTilt({
        rx,
        ry,
        gx: 50 + (ry / 12) * 40,
        gy: 50 - (rx / 10) * 40,
        active: true,
      });
    };
    window.addEventListener("deviceorientation", onOrient);
    return () => window.removeEventListener("deviceorientation", onOrient);
  }, [is3DEnabled]);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!is3DEnabled || e.pointerType === "touch") return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    setTilt({
      rx: (0.5 - py) * 18,
      ry: (px - 0.5) * 20,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const handleLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const angle = Math.atan2(tilt.gy - 50, tilt.gx - 50) * (180 / Math.PI) + 90;

  return (
    <div
      ref={containerRef}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={{
        perspective: "1200px",
      }}
      className={`relative mx-auto ${className}`}
    >
      <div
        style={
          is3DEnabled
            ? {
                transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
                transformStyle: "preserve-3d",
                transition: tilt.active
                  ? "transform 80ms linear"
                  : "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
              }
            : undefined
        }
        className="holo-border-glow relative rounded-[20px] bg-gradient-to-br from-cyan-400/50 via-fuchsia-400/40 to-indigo-400/55 p-[2px] shadow-[0_28px_80px_-20px_rgba(34,211,238,0.45)]"
      >
        <div className="relative overflow-hidden rounded-[18px] bg-[#040714]">
          {children}

          {/* Prismatic rainbow holographic foil sheen */}
          {is3DEnabled && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 mix-blend-color-dodge transition-opacity duration-300"
                style={{
                  opacity: tilt.active ? 0.38 : 0.14,
                  background: `linear-gradient(${angle.toFixed(0)}deg, rgba(56,189,248,0) 15%, rgba(56,189,248,0.65) 35%, rgba(232,121,249,0.7) 50%, rgba(251,191,36,0.55) 65%, rgba(52,211,153,0) 85%)`,
                }}
              />
              {/* Cursor-tracking specular glare */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                style={{
                  opacity: tilt.active ? 0.45 : 0,
                  background: `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.42), rgba(103,232,249,0.12) 40%, transparent 72%)`,
                }}
              />
            </>
          )}
        </div>
      </div>

      {is3DEnabled && (
        <p className="mt-2.5 text-center text-[10px] font-medium uppercase tracking-widest text-cyan-200/70">
          Tilt card to inspect holographic foil
        </p>
      )}
    </div>
  );
}
