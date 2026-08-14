const CACHE_NAME = "thinkback-shell-v0.2.0";
const SHELL_URLS = [
  "./",
  "./index.html",
  "./styles.css",
  "./script.js",
  "./legacy-storage.js",
  "./manifest.webmanifest",
  "./icons/thinkback-icon.svg",
  "./src/ui-logic.js",
  "./src/ui-routing.js",
  "./src/config/product.js",
  "./src/content/en.js",
  "./dist/index.js",
  "./dist/config.js",
  "./dist/config/product.js",
  "./dist/domain.js",
  "./dist/validation.js",
  "./dist/runtime.js",
  "./dist/factories.js",
  "./dist/decision-color.js",
  "./dist/decision-color-share.js",
  "./dist/decision-snapshot.js",
  "./dist/decision-review.js",
  "./dist/practice-content.js",
  "./dist/practice.js",
  "./dist/company-mission.js",
  "./dist/risk-radar.js",
  "./dist/migration.js",
  "./dist/onboarding.js",
  "./dist/export-import.js",
  "./dist/storage/repositories.js",
  "./dist/storage/indexed-db.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith("thinkback-shell-") && name !== CACHE_NAME).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("./index.html")).then((response) => response || new Response("Offline shell unavailable", { status: 503 }))
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(async (cached) => {
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && ["script", "style", "image", "manifest"].includes(request.destination)) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    })
  );
});
