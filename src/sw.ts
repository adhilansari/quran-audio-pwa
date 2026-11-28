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

/**
 * Handle HTTP Range requests for cached audio.
 * Required for iOS Safari and mobile Chrome audio seeking when offline.
 */
async function handleAudioRequest(request: Request): Promise<Response> {
  const url = request.url;

  try {
    const audioCache = await caches.open('quran-audio-v1');
    const cachedResponse = await audioCache.match(url);

    if (cachedResponse) {
      const rangeHeader = request.headers.get('range');

      // If client requested a partial range (e.g. bytes=0- or bytes=1048576-)
      if (rangeHeader) {
        try {
          const arrayBuffer = await cachedResponse.arrayBuffer();
          const total = arrayBuffer.byteLength;

          // Parse range: "bytes=start-end"
          const matches = rangeHeader.match(/bytes=(\d*)-(\d*)/);
          if (matches) {
            const rawStart = matches[1];
            const rawEnd = matches[2];

            let start = rawStart ? parseInt(rawStart, 10) : 0;
            let end = rawEnd ? parseInt(rawEnd, 10) : total - 1;

            if (isNaN(start)) start = 0;
            if (isNaN(end) || end >= total) end = total - 1;

            // Sliced buffer for partial response
            const slicedBuffer = arrayBuffer.slice(start, end + 1);

            return new Response(slicedBuffer, {
              status: 206,
              statusText: 'Partial Content',
              headers: {
                'Content-Type': cachedResponse.headers.get('content-type') || 'audio/mpeg',
                'Content-Range': `bytes ${start}-${end}/${total}`,
                'Content-Length': String(slicedBuffer.byteLength),
                'Accept-Ranges': 'bytes',
                'Access-Control-Allow-Origin': '*',
                'Cache-Control': 'public, max-age=31536000, immutable'
              }
            });
          }
        } catch (err) {
          console.warn('[SW] Range slicing failed, returning full cached response:', err);
        }
      }

      // Return full response if no Range header or fallback
      return cachedResponse.clone();
    }
  } catch (cacheErr) {
    console.warn('[SW] Cache check error:', cacheErr);
  }

  // Not in cache: stream natively over network.
  // Never synthesize 503 or application/json for an audio element,
  // which causes "The element has no supported sources".
  return fetch(request);
}

// 5. Intercept audio requests (Cloudflare R2, EveryAyah, IslamicNetwork, local mp3s, or any audio file)
registerRoute(
  ({ request, url }) => {
    return (
      request.destination === 'audio' ||
      url.pathname.endsWith('.mp3') ||
      url.pathname.includes('/audio/') ||
      url.hostname.includes('r2.dev') ||
      url.hostname.includes('everyayah.com') ||
      url.hostname.includes('islamic.network') ||
      url.pathname.includes('malayalam quran mp3')
    );
  },
  async ({ request }) => {
    return handleAudioRequest(request);
  }
);

// 6. Handle update prompts and message passing
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
