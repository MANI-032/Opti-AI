"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Compass,
  Equal,
  Eye,
  EyeOff,
  Globe,
  Mic,
  MicOff,
  RefreshCw,
  Sparkles,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { useVoiceGuide } from "@/lib/audio/useVoiceGuide";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { RemoteMessage } from "@/features/remote/sessionBus";
import {
  DEFAULT_WAITING_STAGE_STATE,
  formatRemoteCommandLabel,
  sanitizeRemoteStageState,
  type RemoteCommand,
  type RemoteStageState,
} from "@/features/remote/types";
import { ASTIGMATISM_MERIDIANS_DEG } from "@/features/astigmatism/astigmatismMath";
import type { Orientation } from "@/lib/psychophysics/quest";
import {
  playVoiceConfirmationBeep,
  useVoiceControl,
} from "@/features/test-session/useVoiceControl";
import { ORIENTATION_META } from "@/features/test-session/voiceParser";

type HighlightKey = Orientation | "skip" | "continue" | "red" | "green" | "equal" | "astig_equal" | null;

function RemoteControllerInner() {
  const { lang, setLang, t } = useLanguage();
  const voiceGuide = useVoiceGuide(lang);
  const searchParams = useSearchParams();
  const sessionId = (searchParams.get("session") ?? "").toUpperCase();

  const [connected, setConnected] = useState(false);
  const [transport, setTransport] = useState<"supabase" | "sse">("sse");
  const [stageState, setStageState] = useState<RemoteStageState>(
    DEFAULT_WAITING_STAGE_STATE
  );
  const [lastSentLabel, setLastSentLabel] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [highlightedAction, setHighlightedAction] = useState<HighlightKey>(null);

  const highlightTimerRef = useRef<number | null>(null);
  const channelRef = useRef<ReturnType<
    NonNullable<ReturnType<typeof getSupabaseBrowserClient>>["channel"]
  > | null>(null);

  const flashHighlight = useCallback((key: Exclude<HighlightKey, null>) => {
    setHighlightedAction(key);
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

  const transmitCommand = useCallback(
    async (cmd: RemoteCommand, silent = false) => {
      if (!sessionId) return;
      if (!silent && sending) return;

      if (!silent) {
        setSending(true);
        setLastSentLabel(formatRemoteCommandLabel(cmd));
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(18);
        }
      }

      try {
        if (channelRef.current && transport === "supabase") {
          await channelRef.current.send({
            type: "broadcast",
            event: "command",
            payload: { command: cmd, timestamp: Date.now() },
          });
        } else {
          await fetch("/api/remote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionId,
              type: "command",
              command: cmd,
            }),
          });
        }
      } finally {
        if (!silent) {
          window.setTimeout(() => setSending(false), 120);
        }
      }
    },
    [sessionId, sending, transport]
  );

  useEffect(() => {
    if (!sessionId) return;

    const client = getSupabaseBrowserClient();
    let cancelled = false;
    let source: EventSource | null = null;

    const applyIncomingState = (rawPayload: unknown) => {
      if (cancelled || !rawPayload || typeof rawPayload !== "object") return;
      const p = rawPayload as {
        stageState?: unknown;
        label?: string;
        prompt?: string;
      };
      const clean = sanitizeRemoteStageState(p.stageState);
      if (clean) {
        if (clean.lang) setLang(clean.lang);
        setStageState(clean);
      } else if (p.label || p.prompt) {
        setStageState((prev) => ({
          ...prev,
          title: p.label ?? prev.title,
          instruction: p.prompt ?? prev.instruction,
        }));
      }
    };

    const startSseFallback = () => {
      if (cancelled) return;
      setTransport("sse");
      source = new EventSource(
        `/api/remote?session=${encodeURIComponent(sessionId)}&role=phone`
      );
      source.onopen = () => {
        if (!cancelled) {
          setConnected(true);
          void fetch("/api/remote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionId,
              type: "command",
              command: { type: "sync_request" },
            }),
          }).catch(() => {});
        }
      };
      source.onerror = () => {
        if (!cancelled) setConnected(false);
      };
      source.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as RemoteMessage;
          if (msg.type === "state") {
            applyIncomingState(msg);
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
          applyIncomingState(payload?.payload);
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
            void channel.send({
              type: "broadcast",
              event: "command",
              payload: { command: { type: "sync_request" }, timestamp: Date.now() },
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
  }, [sessionId, setLang]);

  const voiceAllowed =
    Boolean(sessionId) &&
    stageState.stage !== "waiting" &&
    stageState.stage !== "amsler" &&
    stageState.stage !== "color" &&
    stageState.stage !== "complete";

  // Vibrate gently once when host reports a live guardrail pause
  const prevGuardrailPausedRef = useRef(false);
  useEffect(() => {
    if (stageState.guardrailPaused && !prevGuardrailPausedRef.current) {
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate([80, 40, 80]);
      }
    }
    prevGuardrailPausedRef.current = Boolean(stageState.guardrailPaused);
  }, [stageState.guardrailPaused]);

  // Speak stage prompt on `/remote` whenever stage transitions while Spoken Guide is ON
  const prevRemoteStageKeyRef = useRef("");
  useEffect(() => {
    if (!voiceGuide.enabled) return;
    const key = `${stageState.stage}:${stageState.title}`;
    if (prevRemoteStageKeyRef.current === key) return;
    prevRemoteStageKeyRef.current = key;
    if (stageState.stage === "intermission") {
      const cueKey = stageState.title.toLowerCase().includes("right")
        ? "prep-right"
        : "prep-left";
      voiceGuide.speakCue(cueKey);
    } else if (stageState.stage === "duochrome") {
      voiceGuide.speakCue("duochrome");
    } else if (stageState.stage === "near") {
      voiceGuide.speakCue("near");
    } else if (stageState.stage === "astigmatism") {
      voiceGuide.speakCue("astigmatism");
    } else if (stageState.stage === "complete") {
      voiceGuide.speakCue("complete");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageState.stage, stageState.title, voiceGuide.enabled]);

  // Stage-aware mobile Voice Mode (EN + Telugu + Hindi + W/M/E/3, Start, Red/Green/Equal, All Sharp)
  const voice = useVoiceControl({
    canListen: voiceAllowed,
    stage:
      stageState.stage === "amsler" || stageState.stage === "color"
        ? "waiting"
        : stageState.stage,
    lang,
    trialKey: `${stageState.stage}:${stageState.progress ?? ""}`,
    isGuideSpeakingRef: voiceGuide.isSpeakingRef,
    guideEndedAtRef: voiceGuide.lastSpeechEndedAtRef,
    onStageCommand: (cmd) => {
      if (cmd.kind === "skip") {
        flashHighlight("skip");
        playVoiceConfirmationBeep("skip", voiceMuted);
        void transmitCommand({ type: "direction", value: "skip" });
      } else if (cmd.kind === "orientation") {
        flashHighlight(cmd.orientation);
        playVoiceConfirmationBeep("orientation", voiceMuted);
        void transmitCommand({ type: "direction", value: cmd.orientation });
      } else if (cmd.kind === "action") {
        flashHighlight("continue");
        playVoiceConfirmationBeep("orientation", voiceMuted);
        void transmitCommand({ type: "action", value: "continue" });
      } else if (cmd.kind === "duochrome") {
        flashHighlight(cmd.value);
        playVoiceConfirmationBeep("orientation", voiceMuted);
        void transmitCommand({ type: "duochrome", value: cmd.value });
      } else if (cmd.kind === "astigmatism_equal") {
        flashHighlight("astig_equal");
        playVoiceConfirmationBeep("orientation", voiceMuted);
        void transmitCommand({ type: "astigmatism_equal" });
      }
    },
  });

  if (!sessionId) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-center text-white">
        <Eye className="h-10 w-10 text-teal-400" />
        <h1 className="mt-4 text-xl font-semibold">{t.remote.unpairedTitle}</h1>
        <p className="mt-2 max-w-xs text-sm text-slate-400">
          {t.remote.unpairedDesc}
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

  const selectedAngles = stageState.astigmatismSelected ?? [];

  const handleToggleMeridian = (angle: number) => {
    setStageState((prev) => {
      const current = prev.astigmatismSelected ?? [];
      const next = current.includes(angle)
        ? current.filter((a) => a !== angle)
        : [...current, angle].sort((a, b) => a - b);
      return { ...prev, astigmatismSelected: next };
    });
    void transmitCommand({ type: "astigmatism_toggle", angle });
  };

  const voiceHintForStage = () => {
    if (stageState.stage === "intermission") return 'say "Start" or "Ready"';
    if (stageState.stage === "duochrome") return 'say "Red", "Green", or "Equal"';
    if (stageState.stage === "astigmatism") return 'say "Equal" or "All Sharp"';
    return "say W, M, E, or 3";
  };

  const isDirectionalStage =
    stageState.stage === "acuity" ||
    stageState.stage === "contrast" ||
    stageState.stage === "near";

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-slate-950 px-5 py-6 text-white select-none">
      {/* Header status */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600">
            <Eye className="h-4 w-4" />
          </span>
          <div>
            <div className="text-sm font-semibold leading-tight">{t.remote.appTitle}</div>
            <div className="font-mono text-[11px] text-slate-400">{sessionId}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {voiceGuide.supported && (
            <button
              type="button"
              onClick={voiceGuide.toggle}
              aria-pressed={voiceGuide.enabled}
              aria-label={voiceGuide.enabled ? "Turn off spoken guide" : "Turn on spoken guide"}
              title={voiceGuide.enabled ? "Spoken AI Guide ON" : "Spoken AI Guide OFF"}
              className={`inline-flex h-8 items-center gap-1 rounded-full border px-2 text-[11px] font-semibold transition ${
                voiceGuide.enabled
                  ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                  : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
              }`}
            >
              {voiceGuide.enabled ? (
                <Volume2 className={`h-3.5 w-3.5 ${voiceGuide.isSpeaking ? "animate-pulse" : ""}`} />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <LanguageToggle variant="dark" />
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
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
                <span className="hidden sm:inline">
                  {transport === "supabase" ? t.remote.realtimeLive : t.remote.sseLive}
                </span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.remote.connecting}</span>
              </>
            )}
          </span>
        </div>
      </div>

      {/* Stage banner + Voice Mode control bar */}
      <div className="my-4 space-y-2.5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3 text-center">
          <div className="flex items-center justify-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-teal-400">
              {stageState.title}
            </span>
            {stageState.progress && (
              <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-300">
                {stageState.progress}
              </span>
            )}
          </div>
          {stageState.instruction && (
            <p className="mt-1 text-sm text-slate-300">{stageState.instruction}</p>
          )}
        </div>

        {stageState.guardrailPaused && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-400/50 bg-amber-500/20 px-4 py-2.5 text-center text-xs font-semibold text-amber-100"
          >
            {stageState.guardrailCue || "Adjust your distance to resume"}
          </div>
        )}

        {voiceAllowed && (
          <>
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
                    ? t.remote.voiceUnsupported
                    : voice.status === "listening"
                      ? t.remote.voiceOnLabel
                      : voice.status === "starting"
                        ? t.test.startingMic
                        : voice.status === "permission-denied" ||
                            voice.status === "unsupported-engine" ||
                            voice.status === "error"
                          ? t.remote.voiceUnavailable
                          : t.remote.voiceModeLabel}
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

            {/* Live Heard Transcript bar */}
            {voice.listening && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-center text-xs font-medium text-emerald-200"
              >
                <Mic className="h-3.5 w-3.5 shrink-0 animate-pulse text-emerald-300" />
                <span>
                  {voice.liveTranscript ? (
                    <>
                      Listening… Heard: <strong>&ldquo;{voice.liveTranscript}&rdquo;</strong>
                      {voice.heardFeedback ? (
                        <> → Sent <strong>{voice.heardFeedback.targetLabel}</strong></>
                      ) : (
                        <> — {voiceHintForStage()}</>
                      )}
                    </>
                  ) : (
                    <>Listening… {voiceHintForStage()}</>
                  )}
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Dynamic stage body */}
      <div className="flex flex-1 flex-col items-center justify-center">
        {stageState.stage === "waiting" && (
          <div className="w-full max-w-xs space-y-4 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-900 text-teal-400 ring-1 ring-slate-700">
              <Eye className="h-8 w-8 animate-pulse" />
            </div>
            <p className="text-sm text-slate-300">
              {t.remote.waitingDesc}
            </p>
            <button
              type="button"
              onClick={() => void transmitCommand({ type: "sync_request" }, true)}
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-teal-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t.remote.syncStage}
            </button>
          </div>
        )}

        {stageState.stage === "intermission" && (
          <div className="flex w-full max-w-xs flex-col items-center gap-5 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
              <Eye className="h-10 w-10" />
            </div>
            <button
              type="button"
              onClick={() => {
                flashHighlight("continue");
                void transmitCommand({ type: "action", value: "continue" });
              }}
              className={`flex w-full items-center justify-center gap-2.5 rounded-3xl py-5 text-lg font-bold shadow-lg transition duration-150 ${
                highlightedAction === "continue"
                  ? "scale-95 bg-emerald-400 text-slate-950 ring-4 ring-emerald-300/60"
                  : "bg-emerald-500 text-slate-950 active:scale-95 hover:bg-emerald-400"
              }`}
            >
              <span>{stageState.ctaLabel ?? "Continue"}</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        )}

        {isDirectionalStage && (
          <div className="flex w-full flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => {
                flashHighlight("up");
                void transmitCommand({ type: "direction", value: "up" });
              }}
              aria-label="W — Up"
              className={getPadBtnClass("up")}
            >
              {renderDirPadContent("up")}
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  flashHighlight("left");
                  void transmitCommand({ type: "direction", value: "left" });
                }}
                aria-label="3 — Left"
                className={getPadBtnClass("left")}
              >
                {renderDirPadContent("left")}
              </button>

              <button
                type="button"
                onClick={() => {
                  flashHighlight("down");
                  void transmitCommand({ type: "direction", value: "down" });
                }}
                aria-label="M — Down"
                className={getPadBtnClass("down")}
              >
                {renderDirPadContent("down")}
              </button>

              <button
                type="button"
                onClick={() => {
                  flashHighlight("right");
                  void transmitCommand({ type: "direction", value: "right" });
                }}
                aria-label="E — Right"
                className={getPadBtnClass("right")}
              >
                {renderDirPadContent("right")}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                flashHighlight("skip");
                void transmitCommand({ type: "direction", value: "skip" });
              }}
              className={`mt-5 inline-flex w-full max-w-xs items-center justify-center gap-2 rounded-2xl border py-4 text-base font-semibold transition duration-150 ${
                highlightedAction === "skip"
                  ? "scale-95 border-amber-400 bg-amber-500/35 text-amber-100 ring-4 ring-amber-400/60"
                  : "border-slate-700 bg-slate-800/90 text-slate-200 active:scale-95 active:bg-amber-600 active:text-white"
              }`}
            >
              <EyeOff className="h-5 w-5" />
              <span>{t.remote.cantSeeSkip}</span>
            </button>
          </div>
        )}

        {stageState.stage === "duochrome" && (
          <div className="flex w-full max-w-xs flex-col gap-3.5">
            <button
              type="button"
              onClick={() => {
                flashHighlight("red");
                void transmitCommand({ type: "duochrome", value: "red" });
              }}
              className={`w-full rounded-3xl py-6 text-lg font-bold text-white shadow-lg transition duration-150 ${
                highlightedAction === "red"
                  ? "scale-95 ring-4 ring-white/70"
                  : "active:scale-95"
              }`}
              style={{ backgroundColor: "#E53935" }}
            >
              {t.duochrome.redSharper}
            </button>

            <button
              type="button"
              onClick={() => {
                flashHighlight("equal");
                void transmitCommand({ type: "duochrome", value: "equal" });
              }}
              className={`flex w-full items-center justify-center gap-2 rounded-3xl border py-5 text-base font-semibold transition duration-150 ${
                highlightedAction === "equal"
                  ? "scale-95 border-teal-300 bg-slate-700 text-white ring-4 ring-teal-300/50"
                  : "border-slate-600 bg-slate-800 text-slate-100 active:scale-95"
              }`}
            >
              <Equal className="h-5 w-5" />
              <span>{t.duochrome.bothEqual}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                flashHighlight("green");
                void transmitCommand({ type: "duochrome", value: "green" });
              }}
              className={`w-full rounded-3xl py-6 text-lg font-bold text-white shadow-lg transition duration-150 ${
                highlightedAction === "green"
                  ? "scale-95 ring-4 ring-white/70"
                  : "active:scale-95"
              }`}
              style={{ backgroundColor: "#43A047" }}
            >
              {t.duochrome.greenSharper}
            </button>
          </div>
        )}

        {stageState.stage === "astigmatism" && (
          <div className="flex w-full max-w-sm flex-col gap-4">
            <button
              type="button"
              onClick={() => {
                flashHighlight("astig_equal");
                void transmitCommand({ type: "astigmatism_equal" });
              }}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-base font-bold transition duration-150 ${
                highlightedAction === "astig_equal"
                  ? "scale-95 bg-emerald-400 text-slate-950 ring-4 ring-emerald-300/60"
                  : "bg-emerald-500 text-slate-950 active:scale-95 hover:bg-emerald-400"
              }`}
            >
              <CheckCircle2 className="h-5 w-5" />
              <span>{t.astigmatism.allEqual}</span>
            </button>

            <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5">
              <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-slate-400">
                <Compass className="h-3.5 w-3.5 text-teal-400" />
                <span>{t.astigmatism.tapAnglesHint}</span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {ASTIGMATISM_MERIDIANS_DEG.map((deg) => {
                  const isSelected = selectedAngles.includes(deg);
                  return (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => handleToggleMeridian(deg)}
                      className={`rounded-xl border py-3 font-mono text-sm font-semibold transition active:scale-95 ${
                        isSelected
                          ? "border-teal-400 bg-teal-600 text-white shadow-sm"
                          : "border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500"
                      }`}
                    >
                      {deg}°
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={selectedAngles.length === 0}
                onClick={() => void transmitCommand({ type: "astigmatism_submit" })}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-sm font-semibold text-white transition hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>
                  {t.astigmatism.confirmSelected}
                  {selectedAngles.length > 0 ? ` (${selectedAngles.length})` : ""}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {(stageState.stage === "amsler" || stageState.stage === "color") && (
          <div className="w-full max-w-xs space-y-3 rounded-3xl border border-slate-700 bg-slate-900/90 p-6 text-center shadow-xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-500/15 text-teal-300 ring-1 ring-teal-400/30">
              <Eye className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold text-white">{stageState.title}</h2>
            <p className="text-sm leading-relaxed text-slate-300">
              {stageState.instruction ||
                "Complete this interactive screen check directly on your main display. Distance alerts stay synced here."}
            </p>
          </div>
        )}

        {stageState.stage === "complete" && (
          <div className="w-full max-w-xs space-y-4 rounded-3xl border border-emerald-500/30 bg-gradient-to-b from-slate-900 to-indigo-950/70 p-6 text-center shadow-xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40">
              <Sparkles className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-bold text-white">{t.remote.completeTitle}</h2>
            <p className="text-sm leading-relaxed text-slate-300">
              {t.remote.completeDesc}
            </p>
          </div>
        )}
      </div>

      {/* Last sent feedback */}
      <div className="mt-4 flex h-8 items-center justify-center text-xs text-slate-400">
        {lastSentLabel ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t.remote.sentLabel}: {lastSentLabel}
          </span>
        ) : (
          <span>
            {stageState.stage === "complete"
              ? t.remote.completeFooter
              : t.remote.liveSynced}
          </span>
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
