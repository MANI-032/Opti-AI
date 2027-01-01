"use client";

interface SpatialBackdropProps {
  variant?: "cosmic" | "clinical";
  children: React.ReactNode;
  className?: string;
}

/**
 * Astra Deep-Space Starfield & Smoked Obsidian Backdrop.
 * Zero arcade clutter — subtle pinpoint stars, restrained sapphire/indigo/champagne
 * radial depth, and generous editorial calm across every non-test surface.
 */
export function SpatialBackdrop({
  variant = "clinical",
  children,
  className = "",
}: SpatialBackdropProps) {
  const isHero = variant === "cosmic";

  return (
    <div
      className={`astra-shell relative overflow-x-clip bg-[#03050C] text-[#F8FAFC] ${
        isHero ? "" : "min-h-screen"
      } ${className}`}
    >
      {/* Ambient radial deep-space nebulas */}
      <div
        aria-hidden="true"
        className={`pointer-events-none ${isHero ? "absolute" : "fixed"} inset-0 z-0 overflow-hidden`}
      >
        <div className="absolute -left-40 -top-48 h-[620px] w-[620px] rounded-full bg-sky-500/[0.09] blur-[150px]" />
        <div className="absolute -right-32 top-8 h-[560px] w-[560px] rounded-full bg-indigo-500/[0.11] blur-[160px]" />
        <div className="absolute bottom-0 left-1/3 h-[380px] w-[560px] rounded-full bg-[#E2C275]/[0.045] blur-[150px]" />

        {/* Fine pinpoint deep-space starfield (pure CSS radial dots — zero canvas overhead) */}
        <div
          className="astra-starfield absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "radial-gradient(1px 1px at 14% 22%, rgba(248,250,252,0.75) 50%, transparent 100%), radial-gradient(1.2px 1.2px at 42% 11%, rgba(226,194,117,0.65) 50%, transparent 100%), radial-gradient(1px 1px at 78% 18%, rgba(56,189,248,0.65) 50%, transparent 100%), radial-gradient(1px 1px at 88% 64%, rgba(248,250,252,0.6) 50%, transparent 100%), radial-gradient(1.2px 1.2px at 26% 74%, rgba(129,140,248,0.6) 50%, transparent 100%), radial-gradient(1px 1px at 63% 84%, rgba(248,250,252,0.5) 50%, transparent 100%), radial-gradient(1px 1px at 9% 52%, rgba(248,250,252,0.45) 50%, transparent 100%), radial-gradient(1px 1px at 54% 46%, rgba(56,189,248,0.45) 50%, transparent 100%)",
            backgroundSize: "340px 280px",
          }}
        />

        {/* Hairline celestial coordinate grid */}
        {isHero && (
          <div
            className="absolute inset-0 opacity-[0.045]"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(226,232,240,0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(226,232,240,0.4) 1px, transparent 1px)",
              backgroundSize: "64px 64px",
              maskImage:
                "radial-gradient(ellipse 80% 70% at 50% 35%, black 20%, transparent 90%)",
            }}
          />
        )}
      </div>

      <div className="relative z-10">{children}</div>
    </div>
  );
}
