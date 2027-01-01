"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  detectPrefersReducedMotion,
  detectWebGLSupport,
  shouldEnableSpatial3D,
  type SpatialPreference,
} from "./webglSupport";

const STORAGE_KEY = "optiai_spatial_mode";

interface SpatialContextValue {
  is3DEnabled: boolean;
  ecoMode: boolean;
  webglSupported: boolean;
  prefersReducedMotion: boolean;
  preference: SpatialPreference;
  toggleEcoMode: () => void;
  setPreference: (pref: SpatialPreference) => void;
}

const SpatialContext = createContext<SpatialContextValue>({
  is3DEnabled: false,
  ecoMode: false,
  webglSupported: false,
  prefersReducedMotion: false,
  preference: "3d",
  toggleEcoMode: () => {},
  setPreference: () => {},
});

const emptySubscribe = () => () => {};

function readStoredPreference(): SpatialPreference {
  if (typeof window === "undefined") return "3d";
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "eco" ? "eco" : "3d";
  } catch {
    return "3d";
  }
}

function subscribeReducedMotion(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function SpatialProvider({ children }: { children: React.ReactNode }) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    detectPrefersReducedMotion,
    () => false
  );
  const [prefOverride, setPrefOverride] = useState<SpatialPreference | null>(null);

  const webglSupported = isClient ? detectWebGLSupport() : false;
  const preference = prefOverride ?? (isClient ? readStoredPreference() : "3d");
  const ecoMode = preference === "eco";

  const setPreference = useCallback((next: SpatialPreference) => {
    setPrefOverride(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage failures
    }
  }, []);

  const toggleEcoMode = useCallback(() => {
    setPreference(preference === "eco" ? "3d" : "eco");
  }, [preference, setPreference]);

  const is3DEnabled = useMemo(
    () =>
      isClient &&
      shouldEnableSpatial3D({
        webglSupported,
        ecoMode,
        prefersReducedMotion: reducedMotion,
      }),
    [isClient, webglSupported, ecoMode, reducedMotion]
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dataset.spatial = is3DEnabled ? "3d" : "eco";
  }, [is3DEnabled]);

  const value = useMemo<SpatialContextValue>(
    () => ({
      is3DEnabled,
      ecoMode,
      webglSupported,
      prefersReducedMotion: reducedMotion,
      preference,
      toggleEcoMode,
      setPreference,
    }),
    [
      is3DEnabled,
      ecoMode,
      webglSupported,
      reducedMotion,
      preference,
      toggleEcoMode,
      setPreference,
    ]
  );

  return (
    <SpatialContext.Provider value={value}>{children}</SpatialContext.Provider>
  );
}

export function useSpatialMode(): SpatialContextValue {
  return useContext(SpatialContext);
}
