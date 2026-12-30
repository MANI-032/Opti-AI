"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Wifi,
  WifiOff,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { RemoteCommandValue, RemoteMessage } from "@/features/remote/sessionBus";

function RemoteControllerInner() {
  const searchParams = useSearchParams();
  const sessionId = (searchParams.get("session") ?? "").toUpperCase();

  const [connected, setConnected] = useState(false);
  const [transport, setTransport] = useState<"supabase" | "sse">("sse");
  const [stageLabel, setStageLabel] = useState("Paired Controller");
  const [stagePrompt, setStagePrompt] = useState(
    "Tap the open side of the E you see on your screen."
  );
  const [lastTap, setLastTap] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const channelRef = useRef<ReturnType<
    NonNullable<ReturnType<typeof getSupabaseBrowserClient>>["channel"]
  > | null>(null);

  useEffect(() => {
    if (!sessionId) return;

    const client = getSupabaseBrowserClient();
    let cancelled = false;
    let source: EventSource | null = null;

    const startSseFallback = () => {
      if (cancelled) return;
      setTransport("sse");
      source = new EventSource(
        `/api/remote?session=${encodeURIComponent(sessionId)}&role=phone`
      );
      source.onopen = () => {
        if (!cancelled) setConnected(true);
      };
      source.onerror = () => {
        if (!cancelled) setConnected(false);
      };
      source.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as RemoteMessage;
          if (msg.type === "state") {
            if (msg.label) setStageLabel(msg.label);
            if (msg.prompt) setStagePrompt(msg.prompt);
          }
        } catch {
          // Ignore keepalive pings
        }
      };
    };

    if (client) {
      const channel = client.channel(`optiai-remote:${sessionId}`, {
        config: { broadcast: { self: false } },
      });
      channelRef.current = channel;

      channel
        .on("broadcast", { event: "state" }, (payload) => {
          const data = payload?.payload as { label?: string; prompt?: string } | undefined;
          if (!cancelled && data) {
            if (data.label) setStageLabel(data.label);
            if (data.prompt) setStagePrompt(data.prompt);
          }
        })
        .subscribe((status) => {
          if (cancelled) return;
          if (status === "SUBSCRIBED") {
            setTransport("supabase");
            setConnected(true);
            void channel.send({
              type: "broadcast",
              event: "paired",
              payload: { sessionId, timestamp: Date.now() },
            });
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            void client.removeChannel(channel);
            channelRef.current = null;
            startSseFallback();
          }
        });
    } else {
      startSseFallback();
    }

    return () => {
      cancelled = true;
      if (channelRef.current && client) {
        void client.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      if (source) source.close();
    };
  }, [sessionId]);

  const sendCommand = async (command: RemoteCommandValue) => {
    if (!sessionId || sending) return;
    setSending(true);
    setLastTap(command.toUpperCase());

    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(18);
    }

    try {
      if (channelRef.current && transport === "supabase") {
        await channelRef.current.send({
          type: "broadcast",
          event: "command",
          payload: { command, timestamp: Date.now() },
        });
      } else {
        await fetch("/api/remote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            type: "command",
            command,
          }),
        });
      }
    } finally {
      window.setTimeout(() => setSending(false), 120);
    }
  };

  if (!sessionId) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-center text-white">
        <Eye className="h-10 w-10 text-teal-400" />
        <h1 className="mt-4 text-xl font-semibold">OptiAI Mobile Remote</h1>
        <p className="mt-2 max-w-xs text-sm text-slate-400">
          Scan the QR code from your computer screen to link this phone as a
          wireless vision-test controller.
        </p>
      </div>
    );
  }

  const padBtn =
    "flex h-24 w-24 items-center justify-center rounded-3xl border border-slate-700 bg-slate-900 text-white shadow-lg transition active:scale-95 active:border-teal-400 active:bg-teal-600";

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-slate-950 px-5 py-6 text-white select-none">
      {/* Header status */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600">
            <Eye className="h-4 w-4" />
          </span>
          <div>
            <div className="text-sm font-semibold leading-tight">OptiAI Remote</div>
            <div className="font-mono text-[11px] text-slate-400">{sessionId}</div>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
            connected
              ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
              : "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
          }`}
        >
          {connected ? (
            <>
              {transport === "supabase" ? (
                <Globe className="h-3.5 w-3.5" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              {transport === "supabase" ? "Realtime Live" : "SSE Live"}
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5" />
              Connecting
            </>
          )}
        </span>
      </div>

      {/* Stage hint */}
      <div className="my-4 rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3 text-center">
        <div className="text-xs font-semibold uppercase tracking-wider text-teal-400">
          {stageLabel}
        </div>
        <p className="mt-1 text-sm text-slate-300">{stagePrompt}</p>
      </div>

      {/* Thumb-friendly 4-way directional pad */}
      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => void sendCommand("up")}
          aria-label="Up"
          className={padBtn}
        >
          <ArrowUp className="h-10 w-10" />
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void sendCommand("left")}
            aria-label="Left"
            className={padBtn}
          >
            <ArrowLeft className="h-10 w-10" />
          </button>

          <button
            type="button"
            onClick={() => void sendCommand("down")}
            aria-label="Down"
            className={padBtn}
          >
            <ArrowDown className="h-10 w-10" />
          </button>

          <button
            type="button"
            onClick={() => void sendCommand("right")}
            aria-label="Right"
            className={padBtn}
          >
            <ArrowRight className="h-10 w-10" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => void sendCommand("skip")}
          className="mt-5 inline-flex w-full max-w-xs items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-800/90 py-4 text-base font-semibold text-slate-200 active:scale-95 active:bg-amber-600 active:text-white"
        >
          <EyeOff className="h-5 w-5" />
          <span>Can&apos;t See / Skip</span>
        </button>
      </div>

      {/* Last sent feedback */}
      <div className="flex h-8 items-center justify-center text-xs text-slate-400">
        {lastTap ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Sent: {lastTap}
          </span>
        ) : (
          <span>Point to the open side of the E</span>
        )}
      </div>
    </div>
  );
}

export default function RemotePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
          Loading remote controller…
        </div>
      }
    >
      <RemoteControllerInner />
    </Suspense>
  );
}
