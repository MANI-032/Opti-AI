"use client";

import { useRef, useState } from "react";
import { useSpatialMode } from "@/lib/three/SpatialProvider";

interface SpatialCardProps {
  children: React.ReactNode;
  className?: string;
  variant?: "light" | "dark";
  maxTiltDeg?: number;
  disableTilt?: boolean;
}

/**
 * Astra Smoked Frosted Obsidian Glass Card with razor-thin luminous border,
 * subtle metallic hover sheen, and spring-damped 3D perspective micro-tilt.
 */
export function SpatialCard({
  children,
  className = "",
  maxTiltDeg = 4.5,
  disableTilt = false,
}: SpatialCardProps) {
  const { is3DEnabled } = useSpatialMode();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState(
    "perspective(1200px) rotateX(0deg) rotateY(0deg) translateZ(0px)"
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
      `perspective(1200px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateZ(4px)`
    );
    setGlare({ x: px * 100, y: py * 100, opacity: 1 });
  };

  const handleLeave = () => {
    setTransform(
      "perspective(1200px) rotateX(0deg) rotateY(0deg) translateZ(0px)"
    );
    setGlare((prev) => ({ ...prev, opacity: 0 }));
  };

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
            ? "transform 90ms linear, border-color 220ms ease, box-shadow 220ms ease"
            : "transform 440ms cubic-bezier(0.22, 1, 0.36, 1), border-color 220ms ease, box-shadow 220ms ease",
      }}
      className={`astra-card relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[rgba(11,17,36,0.62)] text-[#F8FAFC] shadow-[0_18px_48px_-24px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl will-change-transform hover:border-[#E2C275]/35 ${className}`}
    >
      {activeTilt && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: glare.opacity,
            background: `radial-gradient(360px circle at ${glare.x}% ${glare.y}%, rgba(226, 194, 117, 0.09), rgba(56, 189, 248, 0.06) 38%, transparent 70%)`,
          }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
