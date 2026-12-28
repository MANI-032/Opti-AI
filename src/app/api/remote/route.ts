import { networkInterfaces } from "node:os";
import { NextRequest, NextResponse } from "next/server";
import {
  isValidSessionId,
  publishRemoteMessage,
  subscribeRemoteSession,
  type RemoteCommandValue,
} from "@/features/remote/sessionBus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_COMMANDS = new Set<RemoteCommandValue>([
  "up",
  "down",
  "left",
  "right",
  "skip",
]);

function getLanIpv4Addresses(): string[] {
  const nets = networkInterfaces();
  const addresses: string[] = [];
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === "IPv4" && !net.internal) {
        addresses.push(net.address);
      }
    }
  }
  return addresses;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  if (searchParams.get("info") === "lan") {
    return NextResponse.json({
      lanAddresses: getLanIpv4Addresses(),
    });
  }

  const sessionId = (searchParams.get("session") ?? "").toUpperCase();
  const roleParam = searchParams.get("role") === "phone" ? "phone" : "desktop";

  if (!isValidSessionId(sessionId)) {
    return NextResponse.json({ error: "Invalid session ID" }, { status: 400 });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;
  let keepAlive: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        } catch {
          // Stream closed
        }
      };

      cleanup = subscribeRemoteSession(sessionId, roleParam, (msg) => {
        send(msg);
      });

      keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          if (keepAlive) clearInterval(keepAlive);
        }
      }, 15000);
    },
    cancel() {
      if (keepAlive) clearInterval(keepAlive);
      if (cleanup) cleanup();
    },
  });

  req.signal.addEventListener("abort", () => {
    if (keepAlive) clearInterval(keepAlive);
    if (cleanup) cleanup();
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function POST(req: NextRequest) {
  let body: {
    sessionId?: unknown;
    type?: unknown;
    command?: unknown;
    label?: unknown;
    prompt?: unknown;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const sessionId =
    typeof body.sessionId === "string" ? body.sessionId.toUpperCase() : "";
  if (!isValidSessionId(sessionId)) {
    return NextResponse.json({ error: "Invalid session ID" }, { status: 400 });
  }

  if (body.type === "command") {
    const cmd = typeof body.command === "string" ? body.command : "";
    if (!ALLOWED_COMMANDS.has(cmd as RemoteCommandValue)) {
      return NextResponse.json({ error: "Invalid command" }, { status: 400 });
    }
    publishRemoteMessage(sessionId, {
      type: "command",
      sessionId,
      command: cmd as RemoteCommandValue,
      timestamp: Date.now(),
    });
    return NextResponse.json({ ok: true });
  }

  if (body.type === "state") {
    publishRemoteMessage(sessionId, {
      type: "state",
      sessionId,
      label: typeof body.label === "string" ? body.label.slice(0, 60) : undefined,
      prompt: typeof body.prompt === "string" ? body.prompt.slice(0, 140) : undefined,
      timestamp: Date.now(),
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported message type" }, { status: 400 });
}
