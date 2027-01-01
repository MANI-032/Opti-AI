"use client";

import { useRef, useState } from "react";
import { useSpatialMode } from "@/lib/three/SpatialProvider";

interface SpatialButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "cosmic" | "clinical" | "glass";
  children: React.ReactNode;
}

/**
 * Tactile 3D-elevated CTA button with subtle magnetic micro-tilt and luminous top edge highlight.
 */
export function SpatialButton({
  variant = "cosmic",
  className = "",
  children,
  onPointerMove,
  onPointerLeave,
  ...props
}: SpatialButtonProps) {
  const { is3DEnabled } = useSpatialMode();
  const ref = useRef<HTMLButtonElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerMove?.(e);
    if (!is3DEnabled || e.pointerType === "touch" || props.disabled) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width);
    const dy = (e.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height);
    setOffset({ x: dx * 7, y: dy * 5 });
  };

  const handleLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerLeave?.(e);
    setOffset({ x: 0, y: 0 });
  };

  const variantClasses =
    variant === "cosmic"
      ? "border border-cyan-300/40 bg-gradient-to-r from-cyan-500 via-teal-500 to-indigo-500 text-white shadow-[0_14px_34px_-10px_rgba(34,211,238,0.55),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-110"
      : variant === "glass"
        ? "border border-white/20 bg-white/10 text-white backdrop-blur-md shadow-[0_10px_24px_-12px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-white/15"
        : "border border-teal-500/30 bg-gradient-to-b from-teal-600 to-teal-700 text-white shadow-[0_10px_24px_-10px_rgba(15,118,110,0.5),inset_0_1px_0_rgba(255,255,255,0.28)] hover:from-teal-500 hover:to-teal-700";

  return (
    <button
      ref={ref}
      type={props.type ?? "button"}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={
        is3DEnabled
          ? {
              transform: `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0px)`,
              transition:
                offset.x === 0 && offset.y === 0
                  ? "transform 320ms cubic-bezier(0.22, 1, 0.36, 1), filter 200ms ease"
                  : "transform 80ms linear, filter 200ms ease",
            }
          : undefined
      }
      className={`inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${variantClasses} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
