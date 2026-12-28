/**
 * Lightweight in-memory pub/sub relay for Phone-as-Remote mode.
 * Zero external services, zero video frames, strictly ephemeral directional events.
 */

export type RemoteCommandValue = "up" | "down" | "left" | "right" | "skip";

export interface RemoteMessage {
  type: "connected" | "paired" | "command" | "state";
  sessionId: string;
  command?: RemoteCommandValue;
  label?: string;
  prompt?: string;
  timestamp: number;
}

type Subscriber = (msg: RemoteMessage) => void;

interface SessionChannel {
  subscribers: Set<Subscriber>;
  phoneConnected: boolean;
  lastStateLabel: string;
  lastStatePrompt: string;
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
  // Prune stale idle sessions gently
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
      lastStateLabel: "Ready",
      lastStatePrompt: "Waiting for screening to begin on desktop.",
      updatedAt: Date.now(),
    };
    store.set(sessionId, ch);
  }
  return ch;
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
  } else {
    handler({
      type: "connected",
      sessionId,
      label: ch.phoneConnected ? "Phone Connected" : "Waiting for Phone",
      timestamp: Date.now(),
    });
  }

  if (role === "phone") {
    handler({
      type: "state",
      sessionId,
      label: ch.lastStateLabel,
      prompt: ch.lastStatePrompt,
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
    if (msg.label) ch.lastStateLabel = msg.label;
    if (msg.prompt) ch.lastStatePrompt = msg.prompt;
  }

  for (const sub of ch.subscribers) {
    try {
      sub(msg);
    } catch {
      // Closed stream listener — cleaned up by abort handler
    }
  }
}
