/**
 * Pure WebGL capability & spatial 3D mode gating logic.
 * Safe in SSR and Vitest environments.
 */

export type SpatialPreference = "3d" | "eco";

export interface SpatialGateInput {
  webglSupported: boolean;
  ecoMode: boolean;
  prefersReducedMotion: boolean;
}

/**
 * Pure decision function determining whether interactive 3D WebGL scenes
 * and perspective tilt effects should be enabled.
 */
export function shouldEnableSpatial3D(input: SpatialGateInput): boolean {
  if (!input.webglSupported) return false;
  if (input.ecoMode) return false;
  if (input.prefersReducedMotion) return false;
  return true;
}

let cachedWebGLSupport: boolean | null = null;

/**
 * Detects WebGL / WebGL2 availability cleanly without leaking an active context.
 */
export function detectWebGLSupport(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  if (cachedWebGLSupport !== null) return cachedWebGLSupport;

  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext("webgl", { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext("experimental-webgl");
    const supported = Boolean(gl);
    if (gl && "getExtension" in gl) {
      const loseExt = (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context");
      loseExt?.loseContext();
    }
    cachedWebGLSupport = supported;
    return supported;
  } catch {
    cachedWebGLSupport = false;
    return false;
  }
}

export function detectPrefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
