/**
 * OptiAI Offline-Resilient Service Worker
 * - Cache-first for self-hosted MediaPipe WASM/model assets (/mediapipe/*) and static assets
 * - Network-first (with shell cache fallback) for page navigations
 * - Strictly network-only for /api/* and supabase.co (Auth, Postgres, Realtime)
 */

const SHELL_CACHE = "optiai-shell-v17";
const MEDIAPIPE_CACHE = "optiai-mediapipe-v17";
const ALLOWED_CACHES = new Set([SHELL_CACHE, MEDIAPIPE_CACHE]);

const SHELL_PRECACHE_URLS = [
  "/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.allSettled(
        SHELL_PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: "reload" }))
        )
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => !ALLOWED_CACHES.has(key))
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

function isBypassRequest(url) {
  // Never intercept Supabase Auth/Postgres/Realtime or API routes
  if (url.hostname.includes("supabase.co")) return true;
  if (url.origin !== self.location.origin) return true;
  if (url.pathname.startsWith("/api/")) return true;
  if (url.pathname === "/sw.js") return true;
  return false;
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached && cached.status === 200 && cached.type === "basic") {
    return cached;
  }

  const response = await fetch(request);
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  const isHtmlForBinary =
    (request.url.endsWith(".wasm") || request.url.endsWith(".task")) &&
    contentType.includes("text/html");

  if (
    response &&
    response.status === 200 &&
    response.type === "basic" &&
    !isHtmlForBinary
  ) {
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === "basic") {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (request.mode === "navigate") {
      const shellFallback = await cache.match("/");
      if (shellFallback) return shellFallback;
    }
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (isBypassRequest(url)) return;

  // Self-hosted MediaPipe model & WASM binaries: cache-first for instant repeat loads
  if (url.pathname.startsWith("/mediapipe/")) {
    event.respondWith(cacheFirst(request, MEDIAPIPE_CACHE));
    return;
  }

  // Immutable Next.js build chunks & PWA icons: cache-first
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(cacheFirst(request, SHELL_CACHE));
    return;
  }

  // Navigations & manifest: network-first with offline fallback
  if (
    request.mode === "navigate" ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(networkFirst(request, SHELL_CACHE));
  }
});
