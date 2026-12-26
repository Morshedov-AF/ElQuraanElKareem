// Offline cache for the app shell, including the Quran corpus chunks.
// Audio downloads use their own elquraanelkareem-audio-* caches and are never touched here.
// Tafsir, translation, Mafatih and Nahj books are not precached: the app
// downloads them from the GitHub books repo on first use into the
// elquraanelkareem-books-* caches.
const SHELL_CACHE_PREFIX = 'elquraanelkareem-shell-';
const SHELL_CACHE = SHELL_CACHE_PREFIX + 'v7';
const AUDIO_CACHE_PREFIX = 'elquraanelkareem-audio-';

function isAudioCache(name) {
  return name.startsWith(AUDIO_CACHE_PREFIX);
}

// Files that are not part of the Vite manifest but are needed offline.
const EXTRA_PRECACHE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/pattern.svg',
  '/icons/icon-64.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-rounded-192.png',
  '/icons/icon-rounded-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

function collectManifestFiles(manifest, key, seen, out) {
  if (!key || seen.has(key)) return;
  seen.add(key);
  const entry = manifest[key];
  if (!entry || typeof entry !== 'object') return;
  if (entry.file) out.add('/' + entry.file);
  for (const cssFile of entry.css || []) out.add('/' + cssFile);
  for (const assetFile of entry.assets || []) out.add('/' + assetFile);
  for (const dep of entry.imports || []) collectManifestFiles(manifest, dep, seen, out);
  for (const dep of entry.dynamicImports || []) collectManifestFiles(manifest, dep, seen, out);
}

// Small bundled data files written by the build (none at present; all books are remote).
async function fetchOfflineAssets() {
  try {
    const response = await fetch('/offline-precache.json', { cache: 'no-store' });
    if (!response.ok) return [];
    const list = await response.json();
    return Array.isArray(list)
      ? list.filter((url) => typeof url === 'string' && url.startsWith('/'))
      : [];
  } catch (error) {
    return [];
  }
}

// Adds URLs in parallel; one missing file must not stop the rest of the cache.
async function cacheUrls(cache, urls) {
  const queue = [...urls];
  const worker = async () => {
    while (queue.length) {
      const url = queue.shift();
      try {
        await cache.add(new Request(url, { credentials: 'same-origin' }));
      } catch (error) {
        // Skip this file and keep caching the others.
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, () => worker()));
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    const urls = new Set(EXTRA_PRECACHE);
    try {
      const response = await fetch('/.vite/manifest.json', { cache: 'no-store' });
      if (response.ok) {
        const manifest = await response.json();
        const collected = new Set();
        for (const key of Object.keys(manifest)) {
          collectManifestFiles(manifest, key, new Set(), collected);
        }
        for (const url of collected) urls.add(url);
      }
    } catch (error) {
      // The manifest is optional; runtime caching still covers later visits.
    }
    for (const url of await fetchOfflineAssets()) urls.add(url);
    await cacheUrls(cache, urls);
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

function isBypassPath(pathname) {
  return pathname === '/sw.js' || pathname === '/.vite/manifest.json';
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never serve a stale service worker or manifest.
  if (isBypassPath(url.pathname)) {
    event.respondWith((async () => {
      try {
        const networkResponse = await fetch(request);
        return networkResponse;
      } catch (error) {
        const cache = await caches.open(SHELL_CACHE);
        const cached = await cache.match(request, { ignoreVary: true });
        return cached || Response.error();
      }
    })());
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const cached = await cache.match('/index.html', { ignoreVary: true });
      try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
          cache.put(request, networkResponse.clone()).catch(() => {});
          cache.put('/index.html', networkResponse.clone()).catch(() => {});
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
    const cached = await cache.match(request, { ignoreVary: true });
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