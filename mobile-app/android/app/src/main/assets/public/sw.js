// Service Worker for Spy Sec Music PWA Mobile App - Fast Network-First with Cache Stash
const CACHE_NAME = "spysec-music-v10";

// Pre-cache core shell assets
const CORE_SHELL_ASSETS = [
  "/",
  "/index.html",
  "/index.css",
  "/app.js",
  "/logo.png",
  "/manifest.json",
  "/favicon.ico"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(CORE_SHELL_ASSETS).catch(() => {});
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  // Never intercept non-GET requests (POST, PUT, DELETE, etc.)
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  // Never intercept API endpoints, auth routes, or live audio streams
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  // Network-first with automatic dynamic caching
  event.respondWith(
    fetch(event.request).then((networkRes) => {
      if (networkRes && networkRes.status === 200 && networkRes.type === "basic") {
        const resClone = networkRes.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, resClone));
      }
      return networkRes;
    }).catch(() => caches.match(event.request))
  );
});
