"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RemoteCommandValue, RemoteMessage } from "./sessionBus";

export interface UseRemoteControllerOptions {
  sessionId: string | null;
  onCommand?: (command: RemoteCommandValue) => void;
}

export function useRemoteController({
  sessionId,
  onCommand,
}: UseRemoteControllerOptions) {
  const [connected, setConnected] = useState(false);
  const [phoneConnected, setPhoneConnected] = useState(false);
  const [lastCommand, setLastCommand] = useState<RemoteCommandValue | null>(null);
  const onCommandRef = useRef(onCommand);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    if (!sessionId) return;

    const source = new EventSource(
      `/api/remote?session=${encodeURIComponent(sessionId)}&role=desktop`
    );

    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);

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
        // Ignore malformed pings
      }
    };

    return () => {
      source.close();
      setConnected(false);
    };
  }, [sessionId]);

  const sendStateUpdate = useCallback(
    (label: string, prompt: string) => {
      if (!sessionId) return;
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
        // Silent failure if phone isn't paired yet
      });
    },
    [sessionId]
  );

  return {
    connected: sessionId ? connected : false,
    phoneConnected: sessionId ? phoneConnected : false,
    lastCommand: sessionId ? lastCommand : null,
    sendStateUpdate,
  };
}
