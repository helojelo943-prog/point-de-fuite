// Deux caches distincts : principal et bêta ne doivent jamais se purger l'un l'autre.
const PREFIX = self.location.pathname.includes('/beta/') ? 'pdfbeta-' : 'pdf-';
const CACHE = PREFIX + 'v19';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.png',
  './css/app.css',
  './js/state.js',
  './js/history.js',
  './js/render.js',
  './js/perspective.js',
  './js/tools.js',
  './js/tone.js',
  './js/ui-layers.js',
  './js/io.js',
  './js/app.js'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-first : réseau prioritaire pour éviter toute désynchronisation sur iPadOS, cache en secours hors ligne.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async c => {
      try {
        const net = await fetch(e.request, { cache: 'no-cache' });
        if (net && net.ok) c.put(e.request, net.clone());
        return net;
      } catch {
        const hit = await c.match(e.request, { ignoreSearch: true });
        if (hit) return hit;
        if (e.request.mode === 'navigate') {
          const shell = await c.match('./index.html', { ignoreSearch: true });
          if (shell) return shell;
        }
        return new Response('Hors ligne', { status: 503, statusText: 'Offline' });
      }
    })
  );
});
