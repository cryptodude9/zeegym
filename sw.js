/* Offline cache. Gyms have poor signal; the app must not need any. */
const CACHE = 'zeegym-v3';
const ASSETS = [
  './', './index.html', './css/app.css',
  './js/data.js', './js/basicfit.js', './js/pelvic.js', './js/util.js', './js/lock.js',
  './js/store.js', './js/art.js', './js/gym.js', './js/ui.js',
  './js/screens.js', './js/boot.js',
  './manifest.webmanifest',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then(hit => {
      if (hit) {
        // Refresh in the background so updates land next launch.
        fetch(event.request).then(response => {
          if (response && response.status === 200) {
            caches.open(CACHE).then(cache => cache.put(event.request, response.clone()));
          }
        }).catch(() => {});
        return hit;
      }
      return fetch(event.request).then(response => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
