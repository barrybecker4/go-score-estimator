import { version } from '$app/env';
import { assets, immutable, prerendered } from '$app/manifest';
import { self } from '$app/service-worker';

const CACHE = `go-score-${version}`;
// SW is served at /<base>/service-worker.js; manifest paths are relative to that base.
const BASE = self.location.pathname.replace(/\/[^/]*$/, '');

// Only the built app is cached. Photos are session data URLs and never enter this list.
const SHELL = [
  ...new Set(
    [...immutable, ...assets, ...prerendered].map((file) => {
      const path = file.path.startsWith('/') ? file.path : `/${file.path}`;
      return `${BASE}${path}`;
    })
  )
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(await shellUrls());
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(cachedOrNetwork(event.request));
});

async function shellUrls(): Promise<string[]> {
  const extra: string[] = [];
  for (const path of SHELL) {
    if (!path.includes('/workers/')) continue;
    const response = await fetch(path);
    if (!response.ok) continue;
    const source = await response.text();
    for (const match of source.matchAll(/assets\/[^"'`\s]+\.wasm/g)) {
      extra.push(new URL(match[0], new URL(path, self.location.origin)).pathname);
    }
  }
  return [...new Set([...SHELL, ...extra])];
}

async function cachedOrNetwork(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  return fetch(request);
}
