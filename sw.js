/* Service worker: офлайн-кэш для PWA «Косатка — ввысь за рыбками» */
const CACHE_NAME = 'kosatka-v19';
const ASSETS = [
  './',
  './index.html',
  './boss.js',
  './music.js',
  './version.json',
  './manifest.json',
  './icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.startsWith('kosatka-v') && key !== CACHE_NAME) return caches.delete(key);
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Манифест обновления нельзя отдавать из старого кэша после переключения версии.
  if (url.pathname === new URL('./version.json', self.location.href).pathname) {
    event.respondWith(fetch(req).catch(() => caches.match('./version.json')));
    return;
  }

  // Навигация: всегда свежая версия из сети в обход HTTP-кэша (GitHub Pages кэширует HTML на 10 минут),
  // при отсутствии сети — кэш
  if (req.mode === 'navigate') {
    const freshReq = new Request(req.url, { cache: 'no-store', credentials: 'same-origin' });
    event.respondWith(
      fetch(freshReq).then(function (resp) {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put('./index.html', copy);
          });
        }
        return resp;
      }).catch(function () {
        return caches.match('./index.html').then(function (r) {
          return r || caches.match('./');
        });
      })
    );
    return;
  }

  // Остальные файлы: из кэша, а в фоне обновляем кэш из сети
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      const network = fetch(req).then(function (resp) {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return resp;
      }).catch(function () {
        return cached;
      });
      return cached || network;
    })
  );
});
