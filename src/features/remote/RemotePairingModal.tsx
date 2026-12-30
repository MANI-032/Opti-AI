"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  CheckCircle2,
  Copy,
  Globe,
  Loader2,
  Smartphone,
  Wifi,
  X,
} from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/env";

interface RemotePairingModalProps {
  sessionId: string;
  phoneConnected: boolean;
  onClose: () => void;
}

export function RemotePairingModal({
  sessionId,
  phoneConnected,
  onClose,
}: RemotePairingModalProps) {
  const supabaseEnabled = isSupabaseConfigured();
  const [baseOrigin, setBaseOrigin] = useState<string>(() =>
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"
  );
  const [lanAddresses, setLanAddresses] = useState<string[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const isLocalhost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1");

  useEffect(() => {
    // On production HTTPS deployments, use the public domain directly for 4G/5G/Wi-Fi pairing
    if (!isLocalhost) return;

    let cancelled = false;
    void fetch("/api/remote?info=lan")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { lanAddresses?: string[] } | null) => {
        if (cancelled || !data) return;
        const list = Array.isArray(data.lanAddresses) ? data.lanAddresses : [];
        setLanAddresses(list);
        if (list[0]) {
          const port = window.location.port ? `:${window.location.port}` : "";
          setBaseOrigin(`${window.location.protocol}//${list[0]}${port}`);
        }
      })
      .catch(() => {
        // Ignore if running on static export without /api/remote
      });

    return () => {
      cancelled = true;
    };
  }, [isLocalhost]);

  const remoteUrl = `${baseOrigin.replace(/\/+$/, "")}/remote?session=${encodeURIComponent(
    sessionId
  )}`;

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(remoteUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [remoteUrl]);

  const handleCopy = () => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(remoteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pair phone as wireless remote"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 ring-1 ring-teal-100">
              <Smartphone className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Use Phone as Remote
              </h3>
              <p className="text-xs text-slate-500">
                Step back 2–3 meters and answer with your thumb.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pairing dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Status + Transport Pill */}
        <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
          <div className="flex flex-col gap-0.5">
            <span className="font-mono font-semibold text-slate-700">
              Code: {sessionId}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-teal-700">
              {supabaseEnabled ? (
                <>
                  <Globe className="h-3 w-3" />
                  Cloud Realtime (4G/5G &amp; Wi-Fi)
                </>
              ) : (
                <>
                  <Wifi className="h-3 w-3" />
                  Local Wi-Fi SSE
                </>
              )}
            </span>
          </div>

          {phoneConnected ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Phone Connected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
              Waiting for scan…
            </span>
          )}
        </div>

        {/* QR Display */}
        <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
          {qrDataUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={qrDataUrl}
              alt="QR code to open OptiAI mobile remote"
              className="h-52 w-52 rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
            />
          ) : (
            <div className="flex h-52 w-52 items-center justify-center rounded-xl bg-white">
              <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
            </div>
          )}

          <p className="mt-3 text-center text-[11px] text-slate-500">
            {supabaseEnabled && !isLocalhost ? (
              <>
                <Globe className="mr-1 inline h-3.5 w-3.5 text-teal-600" />
                Works over <strong>4G/5G or any Wi-Fi network</strong> worldwide.
              </>
            ) : (
              <>
                <Wifi className="mr-1 inline h-3.5 w-3.5 text-slate-400" />
                Scan with your phone camera on the <strong>same Wi-Fi network</strong>.
              </>
            )}
          </p>
        </div>

        {/* Editable Host URL */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={baseOrigin}
              onChange={(e) => setBaseOrigin(e.target.value)}
              aria-label="Remote host base URL"
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 focus:border-teal-500 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copied" : "Copy"}
            </button>
          </div>

          {lanAddresses.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {lanAddresses.map((ip) => {
                const port =
                  typeof window !== "undefined" && window.location.port
                    ? `:${window.location.port}`
                    : "";
                const candidate = `http://${ip}${port}`;
                return (
                  <button
                    key={ip}
                    type="button"
                    onClick={() => setBaseOrigin(candidate)}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${
                      baseOrigin === candidate
                        ? "border-teal-300 bg-teal-50 text-teal-800"
                        : "border-slate-200 text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    {ip}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
        >
          {phoneConnected ? "Done — Back to Screening" : "Continue"}
        </button>
      </div>
    </div>
  );
}
