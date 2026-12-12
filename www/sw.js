const CACHE_NAME = 'lifesync-v4';
const APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './css/mobile.css',
  './js/app.js',
  './js/dashboard.js',
  './js/tasks.js',
  './js/habits.js',
  './js/focus.js',
  './js/expenses.js',
  './js/mood.js',
  './js/goals.js',
  './js/assistant.js',
  './vendor/chart.umd.min.js',
  './vendor/gsap.min.js',
  './manifest.webmanifest',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png'
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // AI and other API traffic must always hit the network, never the cache.
  if (url.origin === location.origin && (url.pathname === '/api' || url.pathname.startsWith('/api/'))) return;
  // Network-first for navigation so updates land
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(res => {
        const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put('./index.html', copy));
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }
  // Network-first for same-origin assets so edits show up on the next
  // reload, with the cache as an offline fallback
  if (url.origin === location.origin) {
    event.respondWith(
      fetch(req).then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }
  // Stale-while-revalidate for CDN assets
  event.respondWith(
    caches.match(req).then(cached => {
      const fetchPromise = fetch(req).then(res => {
        if (res && res.status === 200) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
