"use client";

import {
  computeCrowdingBarGeometry,
  type OptotypeKind,
} from "@/lib/optics/crowding";
import type { Orientation } from "@/lib/psychophysics/quest";
import { LandoltC } from "./LandoltC";
import { TumblingE } from "./TumblingE";

interface CrowdedOptotypeProps {
  kind?: OptotypeKind;
  crowded?: boolean;
  sizeCssPx: number;
  orientation: Orientation;
  color?: string;
  dimmed?: boolean;
}

/**
 * Renders either a Tumbling E or Landolt C optotype, optionally flanked by
 * 4 calibrated ISO 8596 crowding bars (separation = 0.5 × height, thickness = 1/5 × height).
 */
export function CrowdedOptotype({
  kind = "tumbling-e",
  crowded = false,
  sizeCssPx,
  orientation,
  color = "#000000",
  dimmed = false,
}: CrowdedOptotypeProps) {
  const optotype =
    kind === "landolt-c" ? (
      <LandoltC
        sizeCssPx={sizeCssPx}
        orientation={orientation}
        color={color}
        dimmed={dimmed}
      />
    ) : (
      <TumblingE
        sizeCssPx={sizeCssPx}
        orientation={orientation}
        color={color}
        dimmed={dimmed}
      />
    );

  if (!crowded) {
    return optotype;
  }

  const g = computeCrowdingBarGeometry(sizeCssPx);
  const barStyle = {
    backgroundColor: color,
    opacity: dimmed ? 0.22 : 1,
    transition: "opacity 120ms ease-out",
  };

  return (
    <div
      data-testid="iso-crowding-frame"
      className="relative flex items-center justify-center bg-white"
      style={{
        width: `${g.totalBoxPx}px`,
        height: `${g.totalBoxPx}px`,
      }}
    >
      {/* Top flanking bar */}
      <span
        aria-hidden="true"
        style={{
          ...barStyle,
          position: "absolute",
          top: 0,
          left: "50%",
          transform: "translateX(-50%)",
          width: `${g.barLengthPx}px`,
          height: `${g.barThicknessPx}px`,
        }}
      />
      {/* Bottom flanking bar */}
      <span
        aria-hidden="true"
        style={{
          ...barStyle,
          position: "absolute",
          bottom: 0,
          left: "50%",
          transform: "translateX(-50%)",
          width: `${g.barLengthPx}px`,
          height: `${g.barThicknessPx}px`,
        }}
      />
      {/* Left flanking bar */}
      <span
        aria-hidden="true"
        style={{
          ...barStyle,
          position: "absolute",
          left: 0,
          top: "50%",
          transform: "translateY(-50%)",
          width: `${g.barThicknessPx}px`,
          height: `${g.barLengthPx}px`,
        }}
      />
      {/* Right flanking bar */}
      <span
        aria-hidden="true"
        style={{
          ...barStyle,
          position: "absolute",
          right: 0,
          top: "50%",
          transform: "translateY(-50%)",
          width: `${g.barThicknessPx}px`,
          height: `${g.barLengthPx}px`,
        }}
      />

      {optotype}
    </div>
  );
}
