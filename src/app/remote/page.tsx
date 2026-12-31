"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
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
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { RemoteCommandValue, RemoteMessage } from "@/features/remote/sessionBus";
import type { Orientation } from "@/lib/psychophysics/quest";
import {
  playVoiceConfirmationBeep,
  useVoiceControl,
} from "@/features/test-session/useVoiceControl";
import { ORIENTATION_META } from "@/features/test-session/voiceParser";

function RemoteControllerInner() {
  const searchParams = useSearchParams();
  const sessionId = (searchParams.get("session") ?? "").toUpperCase();

  const [connected, setConnected] = useState(false);
  const [transport, setTransport] = useState<"supabase" | "sse">("sse");
  const [stageLabel, setStageLabel] = useState("Paired Controller");
  const [stagePrompt, setStagePrompt] = useState(
    "Tap or say W, M, E, 3 to match the open side of the E."
  );
  const [lastTap, setLastTap] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [highlightedAction, setHighlightedAction] = useState<
    Orientation | "skip" | null
  >(null);

  const highlightTimerRef = useRef<number | null>(null);
  const channelRef = useRef<ReturnType<
    NonNullable<ReturnType<typeof getSupabaseBrowserClient>>["channel"]
  > | null>(null);

  const flashActionButton = useCallback((action: Orientation | "skip") => {
    setHighlightedAction(action);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedAction(null);
      highlightTimerRef.current = null;
    }, 220);
  }, []);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    };
  }, []);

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

  const sendCommand = useCallback(
    async (command: RemoteCommandValue) => {
      if (!sessionId || sending) return;
      setSending(true);
      setLastTap(
        command === "skip" ? "SKIP" : ORIENTATION_META[command].label
      );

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
    },
    [sessionId, sending, transport]
  );

  // Hands-free Voice Mode (W / M / E / 3, Up/Down/Left/Right, Skip)
  const voice = useVoiceControl({
    canListen: Boolean(sessionId),
    onCommand: (cmd) => {
      if (cmd.kind === "skip") {
        flashActionButton("skip");
        playVoiceConfirmationBeep("skip", voiceMuted);
        void sendCommand("skip");
      } else {
        flashActionButton(cmd.orientation);
        playVoiceConfirmationBeep("orientation", voiceMuted);
        void sendCommand(cmd.orientation);
      }
    },
  });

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

  const getPadBtnClass = (dir: Orientation) => {
    const isActive = highlightedAction === dir;
    return [
      "flex h-24 w-24 flex-col items-center justify-center rounded-3xl border shadow-lg transition duration-150",
      isActive
        ? "scale-95 border-emerald-400 bg-emerald-500/30 text-emerald-100 ring-4 ring-emerald-400/60"
        : "border-slate-700 bg-slate-900 text-white active:scale-95 active:border-teal-400 active:bg-teal-600",
    ].join(" ");
  };

  const renderDirPadContent = (dir: Orientation) => {
    const meta = ORIENTATION_META[dir];
    const Icon =
      dir === "up"
        ? ArrowUp
        : dir === "down"
          ? ArrowDown
          : dir === "left"
            ? ArrowLeft
            : ArrowRight;

    return (
      <span className="flex items-center gap-1.5 font-bold tracking-tight">
        <span className="text-2xl">{meta.shape}</span>
        <Icon className="h-7 w-7" />
      </span>
    );
  };

  const isSkipHighlighted = highlightedAction === "skip";

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-slate-950 px-5 py-6 text-white select-none">
      {/* Header status */}
      <div className="flex items-center justify-between gap-2">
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

      {/* Stage hint + Voice Mode control bar */}
      <div className="my-4 space-y-2.5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3 text-center">
          <div className="text-xs font-semibold uppercase tracking-wider text-teal-400">
            {stageLabel}
          </div>
          <p className="mt-1 text-sm text-slate-300">{stagePrompt}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!voice.supported}
            onClick={() => {
              if (
                voice.status === "permission-denied" ||
                voice.status === "unsupported-engine" ||
                voice.status === "error"
              ) {
                voice.retryStart();
              } else {
                voice.toggle();
              }
            }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
              voice.status === "listening"
                ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                : voice.status === "starting"
                  ? "border-teal-400/50 bg-teal-500/15 text-teal-200"
                  : voice.status === "permission-denied" ||
                      voice.status === "unsupported-engine" ||
                      voice.status === "error"
                    ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                    : "border-slate-700 bg-slate-900 text-slate-200 hover:border-teal-500/60"
            }`}
          >
            {voice.status === "listening" ? (
              <Mic className="h-4 w-4 animate-pulse text-emerald-300" />
            ) : (
              <MicOff className="h-4 w-4" />
            )}
            <span>
              {!voice.supported
                ? "Voice Unsupported"
                : voice.status === "listening"
                  ? "Voice Mode On (W / M / E / 3)"
                  : voice.status === "starting"
                    ? "Starting Mic…"
                    : voice.status === "permission-denied" ||
                        voice.status === "unsupported-engine" ||
                        voice.status === "error"
                      ? "Voice Unavailable — Try Again"
                      : "Voice Mode (W / M / E / 3)"}
            </span>
          </button>

          {voice.active && voice.supported && (
            <button
              type="button"
              onClick={() => setVoiceMuted((m) => !m)}
              aria-label={voiceMuted ? "Unmute beep" : "Mute beep"}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-700 bg-slate-900 text-slate-200"
            >
              {voiceMuted ? (
                <VolumeX className="h-4 w-4 text-slate-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-300" />
              )}
            </button>
          )}
        </div>

        {voice.errorMessage && (
          <div
            role="alert"
            className="flex flex-col items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-center text-xs leading-relaxed text-amber-200"
          >
            <span>{voice.errorMessage}</span>
            {(voice.status === "permission-denied" ||
              voice.status === "unsupported-engine" ||
              voice.status === "error") && (
              <button
                type="button"
                onClick={voice.retryStart}
                className="rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
              >
                Try Again
              </button>
            )}
          </div>
        )}

        {voice.heardFeedback && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200"
          >
            <Mic className="h-3.5 w-3.5 text-emerald-300" />
            <span>
              Heard &ldquo;{voice.heardFeedback.raw}&rdquo; → Sending{" "}
              {voice.heardFeedback.targetLabel}
            </span>
          </div>
        )}
      </div>

      {/* Thumb-friendly 4-way directional pad with W/M/E/3 dual labels */}
      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => void sendCommand("up")}
          aria-label="W — Up"
          className={getPadBtnClass("up")}
        >
          {renderDirPadContent("up")}
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void sendCommand("left")}
            aria-label="3 — Left"
            className={getPadBtnClass("left")}
          >
            {renderDirPadContent("left")}
          </button>

          <button
            type="button"
            onClick={() => void sendCommand("down")}
            aria-label="M — Down"
            className={getPadBtnClass("down")}
          >
            {renderDirPadContent("down")}
          </button>

          <button
            type="button"
            onClick={() => void sendCommand("right")}
            aria-label="E — Right"
            className={getPadBtnClass("right")}
          >
            {renderDirPadContent("right")}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void sendCommand("skip")}
          className={`mt-5 inline-flex w-full max-w-xs items-center justify-center gap-2 rounded-2xl border py-4 text-base font-semibold transition duration-150 ${
            isSkipHighlighted
              ? "scale-95 border-amber-400 bg-amber-500/35 text-amber-100 ring-4 ring-amber-400/60"
              : "border-slate-700 bg-slate-800/90 text-slate-200 active:scale-95 active:bg-amber-600 active:text-white"
          }`}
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
          <span>Say W, M, E, 3 — or Up, Down, Left, Right</span>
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
