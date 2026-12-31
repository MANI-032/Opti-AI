"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const IOS_TIP_DISMISS_KEY = "optiai_ios_install_tip_dismissed_v1";

const emptySubscribe = () => () => {};

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean(nav.standalone)
  );
}

function isIosSafariBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

/**
 * Compact header install button capturing the browser's `beforeinstallprompt` event.
 * Renders nothing if already installed or not currently installable.
 */
export function InstallPwaButton() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalled(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (installed || !deferredPrompt || isStandaloneMode()) return null;

  const handleInstall = async () => {
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
      }
      setDeferredPrompt(null);
    } catch {
      setDeferredPrompt(null);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleInstall()}
      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 shadow-xs transition hover:border-indigo-300 hover:bg-indigo-100"
    >
      <Download className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">Install App</span>
    </button>
  );
}

/**
 * Dismissible 1-line iOS Safari install tip ("Tap Share -> Add to Home Screen").
 */
export function IosInstallBanner() {
  const shouldShow = useSyncExternalStore(
    emptySubscribe,
    () => {
      if (isStandaloneMode() || !isIosSafariBrowser()) return false;
      try {
        return window.localStorage.getItem(IOS_TIP_DISMISS_KEY) !== "1";
      } catch {
        return true;
      }
    },
    () => false
  );
  const [dismissed, setDismissed] = useState(false);

  if (!shouldShow || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(IOS_TIP_DISMISS_KEY, "1");
    } catch {
      // Ignore storage failures
    }
  };

  return (
    <div className="mx-auto mt-5 flex max-w-md items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2 text-xs text-slate-600 shadow-2xs">
      <span className="inline-flex items-center gap-1.5">
        <Share className="h-3.5 w-3.5 shrink-0 text-teal-700" />
        <span>
          Install OptiAI: Tap <strong>Share</strong> →{" "}
          <strong>Add to Home Screen</strong>
        </span>
      </span>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss install tip"
        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
