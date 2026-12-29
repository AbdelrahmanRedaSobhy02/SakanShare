/* SakanShare Service Worker — Static App Shell Only
 * SECURITY INVARIANT:
 *   Never cache Supabase API data, Auth tokens, RPC responses,
 *   or private Storage signed receipt URLs.
 */

const CACHE_NAME = 'sakanshare-static-v1';
const OFFLINE_URL = '/offline.html';

const PRECACHE_ASSETS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icons/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

const SENSITIVE_PATH_PATTERNS = [
  '/rest/v1/',
  '/auth/v1/',
  '/storage/v1/',
  '/functions/v1/',
  '/realtime/v1/',
  '/sign/',
  '/receipts/',
  '/api/',
];

function shouldBypassCache(request, url) {
  // Never cache mutations or non-GET requests
  if (request.method !== 'GET') return true;

  // Never cache cross-origin traffic (e.g., *.supabase.co, analytics, external APIs)
  if (url.origin !== self.location.origin) return true;

  // Never cache Supabase/API endpoints or signed URLs
  if (SENSITIVE_PATH_PATTERNS.some((pattern) => url.pathname.includes(pattern))) {
    return true;
  }
  if (url.searchParams.has('token') || url.searchParams.has('signature')) {
    return true;
  }

  return false;
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === OFFLINE_URL ||
    /\.(?:js|css|png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(url.pathname)
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldBypassCache(request, url)) {
    return; // Default browser network-only fetch
  }

  // Navigation requests: strictly network-first, fall back to offline.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match(OFFLINE_URL))
    );
    return;
  }

  // Static same-origin assets: cache-first with safe basic-response caching
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
  }
});
