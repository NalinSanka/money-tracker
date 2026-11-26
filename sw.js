// sw.js
const CACHE_NAME = 'money-tracker-v2';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll([
          '/',
          'index.html',
          'style.css',
          'storage.js',
          'sms.js',
          'app.js',
          'manifest.json',
          'icon-1024.png',
          'icon-512.png',
          'icon-180.png'
        ]);
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request)
      .then((response) => {
        if (response) {
          return response;
        }

        return fetch(event.request).catch(() => {
          if (event.request.headers.get('Accept')?.includes('text/html')) {
            return caches.match('/index.html');
          }
          return Response.error();
        });
      })
  );
});
