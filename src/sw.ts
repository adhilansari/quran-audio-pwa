/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, StaleWhileRevalidate } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope;

// 1. Precache app shell and build assets
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// 2. Offline fallback for SPA Navigation
const handler = createHandlerBoundToURL('/index.html');
const navigationRoute = new NavigationRoute(handler, {
  denylist: [/^\/api/, /^\/malayalam quran mp3/, /\.[a-z0-9]+$/i]
});
registerRoute(navigationRoute);

// 3. Cache translations, scripture APIs, manifests, and JSON data with StaleWhileRevalidate
registerRoute(
  ({ url }) =>
    url.pathname.includes('/data/') ||
    url.pathname.endsWith('.json') ||
    url.hostname.includes('alquran.cloud'),
  new StaleWhileRevalidate({
    cacheName: 'quran-data-v1'
  })
);

// 4. Cache Google Fonts stylesheets and webfonts
registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'google-fonts-cache-v1'
  })
);

// 5. Remote audio requests (Cloudflare R2, EveryAyah, IslamicNetwork)
// are intentionally NOT intercepted by Service Worker fetch() to allow the browser's
// native C++ media stack to handle HTTP Range requests (206 Partial Content) directly.
// This completely prevents Chromium Android's "Service Worker fetch breaks audio Range requests / The element has no supported sources" bug.
// Offline-downloaded audio is served seamlessly via CacheStorage Blob URLs directly in the main thread.

// 6. Handle update prompts and message passing
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
