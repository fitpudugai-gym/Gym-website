self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Network-first so Supabase auth and live gym data never break
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});