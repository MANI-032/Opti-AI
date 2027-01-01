"use client";

interface SpatialBackdropProps {
  variant?: "cosmic" | "clinical";
  children: React.ReactNode;
  className?: string;
}

/**
 * Ambient volumetric spatial backdrop:
 * - "cosmic": Deep obsidian/indigo orbital atmosphere for the Landing Hero.
 * - "clinical": Subtle alabaster/teal spatial depth wash for elevated dashboards.
 */
export function SpatialBackdrop({
  variant = "clinical",
  children,
  className = "",
}: SpatialBackdropProps) {
  if (variant === "cosmic") {
    return (
      <div
        className={`relative overflow-hidden bg-[#040714] text-white ${className}`}
      >
        {/* Layered nebula light cones */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 -top-40 h-[540px] w-[540px] rounded-full bg-cyan-500/18 blur-[120px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 top-10 h-[520px] w-[520px] rounded-full bg-indigo-500/22 blur-[130px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/3 h-[340px] w-[480px] rounded-full bg-teal-500/10 blur-[110px]"
        />
        {/* Crisp subtle optical coordinate grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(148,163,184,0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.4) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage:
              "radial-gradient(ellipse 80% 70% at 50% 35%, black 30%, transparent 90%)",
          }}
        />
        <div className="relative z-10">{children}</div>
      </div>
    );
  }

  return (
    <div className={`relative min-h-screen bg-[#f4f7fb] ${className}`}>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full bg-teal-200/25 blur-[100px]" />
        <div className="absolute -right-28 top-1/4 h-[440px] w-[440px] rounded-full bg-indigo-200/25 blur-[110px]" />
        <div className="absolute bottom-0 left-1/3 h-[320px] w-[420px] rounded-full bg-cyan-200/20 blur-[100px]" />
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
