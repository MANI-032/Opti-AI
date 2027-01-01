/**
 * Lightweight in-memory pub/sub relay for Phone-as-Remote mode (local SSE fallback).
 * Zero external services, zero video frames, strictly ephemeral stage & command events.
 */

import {
  DEFAULT_WAITING_STAGE_STATE,
  sanitizeRemoteStageState,
  type RemoteCommand,
  type RemoteDirectionValue,
  type RemoteStageState,
} from "./types";

export type RemoteCommandValue = RemoteDirectionValue;

export interface RemoteMessage {
  type: "connected" | "paired" | "command" | "state";
  sessionId: string;
  command?: RemoteCommand;
  stageState?: RemoteStageState;
  label?: string;
  prompt?: string;
  timestamp: number;
}

type Subscriber = (msg: RemoteMessage) => void;

interface SessionChannel {
  subscribers: Set<Subscriber>;
  phoneConnected: boolean;
  lastStageState: RemoteStageState;
  updatedAt: number;
}

const SESSION_TTL_MS = 1000 * 60 * 60; // 1 hour

const globalForBus = globalThis as typeof globalThis & {
  __optiaiRemoteSessions?: Map<string, SessionChannel>;
};

function getStore(): Map<string, SessionChannel> {
  if (!globalForBus.__optiaiRemoteSessions) {
    globalForBus.__optiaiRemoteSessions = new Map();
  }
  const now = Date.now();
  for (const [key, ch] of globalForBus.__optiaiRemoteSessions.entries()) {
    if (ch.subscribers.size === 0 && now - ch.updatedAt > SESSION_TTL_MS) {
      globalForBus.__optiaiRemoteSessions.delete(key);
    }
  }
  return globalForBus.__optiaiRemoteSessions;
}

export function isValidSessionId(id: string): boolean {
  return /^[A-Z0-9-]{4,24}$/.test(id);
}

export function generateRemoteSessionId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)] ?? "A";
  }
  return `OPT-${code}`;
}

function getOrCreateChannel(sessionId: string): SessionChannel {
  const store = getStore();
  let ch = store.get(sessionId);
  if (!ch) {
    ch = {
      subscribers: new Set(),
      phoneConnected: false,
      lastStageState: DEFAULT_WAITING_STAGE_STATE,
      updatedAt: Date.now(),
    };
    store.set(sessionId, ch);
  }
  return ch;
}

export function getLastRemoteStageState(sessionId: string): RemoteStageState {
  return getOrCreateChannel(sessionId).lastStageState;
}

export function subscribeRemoteSession(
  sessionId: string,
  role: "desktop" | "phone",
  handler: Subscriber
): () => void {
  const ch = getOrCreateChannel(sessionId);
  ch.subscribers.add(handler);
  ch.updatedAt = Date.now();

  if (role === "phone") {
    ch.phoneConnected = true;
    publishRemoteMessage(sessionId, {
      type: "paired",
      sessionId,
      label: "Phone Connected",
      timestamp: Date.now(),
    });
    handler({
      type: "state",
      sessionId,
      stageState: ch.lastStageState,
      label: ch.lastStageState.title,
      prompt: ch.lastStageState.instruction,
      timestamp: Date.now(),
    });
  } else {
    handler({
      type: "connected",
      sessionId,
      label: ch.phoneConnected ? "Phone Connected" : "Waiting for Phone",
      timestamp: Date.now(),
    });
  }

  return () => {
    ch.subscribers.delete(handler);
    ch.updatedAt = Date.now();
  };
}

export function publishRemoteMessage(sessionId: string, msg: RemoteMessage): void {
  const ch = getOrCreateChannel(sessionId);
  ch.updatedAt = Date.now();

  if (msg.type === "state") {
    const clean = sanitizeRemoteStageState(msg.stageState);
    if (clean) {
      ch.lastStageState = clean;
    } else if (msg.label || msg.prompt) {
      ch.lastStageState = {
        ...ch.lastStageState,
        title: msg.label ?? ch.lastStageState.title,
        instruction: msg.prompt ?? ch.lastStageState.instruction,
      };
    }
  }

  for (const sub of ch.subscribers) {
    try {
      sub(msg);
    } catch {
      // Closed stream listener — cleaned up by abort handler
    }
  }
}
