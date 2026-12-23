// Offline cache for the app shell, including the Quran corpus chunks.
// Audio downloads use their own sakina-audio-* caches and are never touched here.
const SHELL_CACHE_PREFIX = 'sakina-shell-';
const SHELL_CACHE = SHELL_CACHE_PREFIX + 'v2';
const AUDIO_CACHE_PREFIX = 'sakina-audio-';

function isAudioCache(name) {
  return name.startsWith(AUDIO_CACHE_PREFIX);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    const urls = new Set(['/', '/index.html', '/manifest.webmanifest']);
    try {
      const response = await fetch('/.vite/manifest.json', { cache: 'no-store' });
      if (response.ok) {
        const manifest = await response.json();
        for (const entry of Object.values(manifest)) {
          if (!entry || typeof entry !== 'object') continue;
          if (entry.file) urls.add('/' + entry.file);
          for (const cssFile of entry.css || []) urls.add('/' + cssFile);
          for (const assetFile of entry.assets || []) urls.add('/' + assetFile);
        }
      }
    } catch (error) {
      // The manifest is optional; runtime caching still covers later visits.
    }
    await cache.addAll([...urls].map((url) => new Request(url, { credentials: 'same-origin' })));
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.map((key) => {
        if (isAudioCache(key)) return undefined;
        if (key === SHELL_CACHE) return undefined;
        if (key.startsWith(SHELL_CACHE_PREFIX)) return caches.delete(key);
        return undefined;
      }),
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const cached = await cache.match('/index.html');
      try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
          cache.put(request, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      } catch (error) {
        return cached || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(SHELL_CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const networkResponse = await fetch(request);
      if (networkResponse && networkResponse.ok) {
        cache.put(request, networkResponse.clone()).catch(() => {});
      }
      return networkResponse;
    } catch (error) {
      return cached || Response.error();
    }
  })());
});
