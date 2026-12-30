"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { RemoteCommandValue, RemoteMessage } from "./sessionBus";

export type RemoteTransport = "supabase" | "sse" | "none";

export interface UseRemoteControllerOptions {
  sessionId: string | null;
  onCommand?: (command: RemoteCommandValue) => void;
}

/**
 * Dual-transport Phone-as-Remote hook:
 * - Uses Supabase Realtime Broadcast (`optiai-remote:<sessionId>`) when configured,
 *   enabling worldwide pairing over 4G/5G and static Netlify hosting.
 * - Falls back automatically to `/api/remote` local SSE when Supabase is unconfigured.
 */
export function useRemoteController({
  sessionId,
  onCommand,
}: UseRemoteControllerOptions) {
  const [connected, setConnected] = useState(false);
  const [phoneConnected, setPhoneConnected] = useState(false);
  const [lastCommand, setLastCommand] = useState<RemoteCommandValue | null>(null);
  const [transport, setTransport] = useState<RemoteTransport>("none");

  const onCommandRef = useRef(onCommand);
  const channelRef = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseBrowserClient>>["channel"]> | null>(null);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    if (!sessionId) return;

    const client = getSupabaseBrowserClient();
    let cancelled = false;
    let source: EventSource | null = null;

    const startSseFallback = () => {
      if (cancelled) return;
      setTransport("sse");
      source = new EventSource(
        `/api/remote?session=${encodeURIComponent(sessionId)}&role=desktop`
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
          if (msg.type === "connected" && msg.label === "Phone Connected") {
            setPhoneConnected(true);
          } else if (msg.type === "paired") {
            setPhoneConnected(true);
          } else if (msg.type === "command" && msg.command) {
            setLastCommand(msg.command);
            setPhoneConnected(true);
            onCommandRef.current?.(msg.command);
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
          if (!cancelled) setPhoneConnected(true);
        })
        .on("broadcast", { event: "command" }, (payload) => {
          const cmd = (payload?.payload as { command?: RemoteCommandValue } | undefined)?.command;
          if (!cancelled && cmd) {
            setLastCommand(cmd);
            setPhoneConnected(true);
            onCommandRef.current?.(cmd);
          }
        })
        .subscribe((status) => {
          if (cancelled) return;
          if (status === "SUBSCRIBED") {
            setTransport("supabase");
            setConnected(true);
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
  }, [sessionId]);

  const sendStateUpdate = useCallback(
    (label: string, prompt: string) => {
      if (!sessionId) return;

      if (channelRef.current) {
        void channelRef.current.send({
          type: "broadcast",
          event: "state",
          payload: { label, prompt, timestamp: Date.now() },
        });
        return;
      }

      void fetch("/api/remote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          type: "state",
          label,
          prompt,
        }),
      }).catch(() => {
        // Silent no-op if unconfigured or on static export
      });
    },
    [sessionId]
  );

  return {
    connected: sessionId ? connected : false,
    phoneConnected: sessionId ? phoneConnected : false,
    lastCommand: sessionId ? lastCommand : null,
    transport: sessionId ? transport : "none",
    sendStateUpdate,
  };
}
