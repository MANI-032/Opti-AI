"use client";

import { useRef, useState } from "react";
import { useSpatialMode } from "@/lib/three/SpatialProvider";

interface SpatialButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "cosmic" | "clinical" | "glass";
  children: React.ReactNode;
}

/**
 * Astra Luxury Pearl/Gold Primary & Smoked Glass Secondary Buttons.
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
    setOffset({ x: dx * 6, y: dy * 4 });
  };

  const handleLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerLeave?.(e);
    setOffset({ x: 0, y: 0 });
  };

  const variantClasses =
    variant === "cosmic"
      ? "border border-[#E2C275]/55 bg-gradient-to-r from-[#F8FAFC] via-[#F1E8D0] to-[#E2C275] text-[#050814] shadow-[0_14px_38px_-12px_rgba(226,194,117,0.45),inset_0_1px_0_rgba(255,255,255,0.85)] hover:brightness-105"
      : variant === "glass"
        ? "border border-white/15 bg-white/[0.06] text-[#F8FAFC] backdrop-blur-xl shadow-[0_10px_28px_-14px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.14)] hover:border-white/30 hover:bg-white/[0.11]"
        : "border border-[#38BDF8]/40 bg-gradient-to-b from-[#0ea5e9]/90 to-[#0369a1]/90 text-white shadow-[0_10px_26px_-10px_rgba(56,189,248,0.4),inset_0_1px_0_rgba(255,255,255,0.3)] hover:brightness-110";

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
      className={`inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-semibold tracking-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E2C275] focus-visible:ring-offset-2 focus-visible:ring-offset-[#03050C] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${variantClasses} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
