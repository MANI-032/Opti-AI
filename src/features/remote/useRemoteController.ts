"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { RemoteMessage } from "./sessionBus";
import {
  normalizeRemoteCommand,
  sanitizeRemoteStageState,
  type RemoteCommand,
  type RemoteStageState,
} from "./types";

export type RemoteTransport = "supabase" | "sse" | "none";

export interface UseRemoteControllerOptions {
  sessionId: string | null;
  stageState?: RemoteStageState | null;
  onCommand?: (command: RemoteCommand) => void;
}

/**
 * Dual-transport host Phone-as-Remote hook:
 * - Uses Supabase Realtime Broadcast (`optiai-remote:<sessionId>`) when configured,
 *   enabling worldwide pairing over 4G/5G and static Netlify hosting.
 * - Falls back automatically to `/api/remote` local SSE when Supabase is unconfigured.
 * - Automatically replies to `sync_request` (and phone `paired` events) with the
 *   latest `stageState` so opening or refreshing `/remote` mid-test hydrates immediately.
 */
export function useRemoteController({
  sessionId,
  stageState = null,
  onCommand,
}: UseRemoteControllerOptions) {
  const [connected, setConnected] = useState(false);
  const [phoneConnected, setPhoneConnected] = useState(false);
  const [lastCommand, setLastCommand] = useState<RemoteCommand | null>(null);
  const [transport, setTransport] = useState<RemoteTransport>("none");

  const onCommandRef = useRef(onCommand);
  const latestStageStateRef = useRef<RemoteStageState | null>(stageState);
  const channelRef = useRef<ReturnType<
    NonNullable<ReturnType<typeof getSupabaseBrowserClient>>["channel"]
  > | null>(null);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    latestStageStateRef.current = stageState;
  }, [stageState]);

  const sendStageState = useCallback(
    (state: RemoteStageState) => {
      if (!sessionId) return;
      const sanitized = sanitizeRemoteStageState(state);
      if (!sanitized) return;
      latestStageStateRef.current = sanitized;

      if (channelRef.current) {
        void channelRef.current.send({
          type: "broadcast",
          event: "state",
          payload: {
            stageState: sanitized,
            label: sanitized.title,
            prompt: sanitized.instruction,
            timestamp: Date.now(),
          },
        });
        return;
      }

      void fetch("/api/remote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          type: "state",
          stageState: sanitized,
          label: sanitized.title,
          prompt: sanitized.instruction,
        }),
      }).catch(() => {
        // Silent no-op on static export when Supabase is unconfigured
      });
    },
    [sessionId]
  );

  // Backward-compatible simple updater for any remaining callers
  const sendStateUpdate = useCallback(
    (label: string, prompt: string) => {
      sendStageState({
        stage: latestStageStateRef.current?.stage ?? "acuity",
        title: label,
        instruction: prompt,
      });
    },
    [sendStageState]
  );

  // Automatically re-broadcast whenever the host's structured stageState changes
  const stageJson = stageState ? JSON.stringify(stageState) : null;
  useEffect(() => {
    if (!sessionId || !connected || !stageJson) return;
    try {
      const parsed = JSON.parse(stageJson) as RemoteStageState;
      sendStageState(parsed);
    } catch {
      // Ignore malformed JSON
    }
  }, [sessionId, connected, stageJson, sendStageState]);

  useEffect(() => {
    if (!sessionId) return;

    const client = getSupabaseBrowserClient();
    let cancelled = false;
    let source: EventSource | null = null;

    const replyWithCurrentState = () => {
      const current = latestStageStateRef.current;
      if (current) {
        sendStageState(current);
      }
    };

    const startSseFallback = () => {
      if (cancelled) return;
      setTransport("sse");
      source = new EventSource(
        `/api/remote?session=${encodeURIComponent(sessionId)}&role=desktop`
      );
      source.onopen = () => {
        if (!cancelled) {
          setConnected(true);
          replyWithCurrentState();
        }
      };
      source.onerror = () => {
        if (!cancelled) setConnected(false);
      };
      source.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as RemoteMessage;
          if (msg.type === "connected" && msg.label === "Phone Connected") {
            setPhoneConnected(true);
            replyWithCurrentState();
          } else if (msg.type === "paired") {
            setPhoneConnected(true);
            replyWithCurrentState();
          } else if (msg.type === "command" && msg.command) {
            const cmd = normalizeRemoteCommand(msg.command);
            if (!cmd) return;
            setPhoneConnected(true);
            if (cmd.type === "sync_request") {
              replyWithCurrentState();
            } else {
              setLastCommand(cmd);
              onCommandRef.current?.(cmd);
            }
          }
        } catch {
          // ignore malformed ping
        }
      };
    };

    if (client) {
      const channel = client.channel(`optiai-remote:${sessionId}`, {
        config: { broadcast: { self: false } },
      });
      channelRef.current = channel;

      channel
        .on("broadcast", { event: "paired" }, () => {
          if (cancelled) return;
          setPhoneConnected(true);
          replyWithCurrentState();
        })
        .on("broadcast", { event: "command" }, (payload) => {
          if (cancelled) return;
          const rawCmd = (payload?.payload as { command?: unknown } | undefined)
            ?.command;
          const cmd = normalizeRemoteCommand(rawCmd);
          if (!cmd) return;
          setPhoneConnected(true);
          if (cmd.type === "sync_request") {
            replyWithCurrentState();
          } else {
            setLastCommand(cmd);
            onCommandRef.current?.(cmd);
          }
        })
        .subscribe((status) => {
          if (cancelled) return;
          if (status === "SUBSCRIBED") {
            setTransport("supabase");
            setConnected(true);
            replyWithCurrentState();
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
      if (source) {
        source.close();
      }
      setConnected(false);
    };
  }, [sessionId, sendStageState]);

  return {
    connected: sessionId ? connected : false,
    phoneConnected: sessionId ? phoneConnected : false,
    lastCommand: sessionId ? lastCommand : null,
    transport: sessionId ? transport : "none",
    sendStageState,
    sendStateUpdate,
  };
}
