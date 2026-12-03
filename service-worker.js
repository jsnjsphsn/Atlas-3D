const CACHE_VERSION = 'atlas-world-v1';
const APP_CACHE = `${CACHE_VERSION}-app`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// فقط فایل‌های محلی در نصب اولیه Cache می‌شوند.
// منابع خارجی در این مرحله Cache نمی‌شوند.
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

// فعال‌سازی نسخه جدید و حذف Cacheهای قدیمی
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key !== APP_CACHE && key !== RUNTIME_CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;

  // فقط GET
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  // درخواست‌های همان سایت:
  // ابتدا Cache، سپس شبکه و در صورت موفقیت ذخیره در Cache
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request)
        .then(cachedResponse => {
          if (cachedResponse) {
            return cachedResponse;
          }

          return fetch(request)
            .then(response => {
              if (!response || response.status !== 200) {
                return response;
              }

              const responseClone = response.clone();

              caches.open(RUNTIME_CACHE)
                .then(cache => cache.put(request, responseClone));

              return response;
            });
        })
    );

    return;
  }

  // منابع خارجی:
  // در اولین اجرای آنلاین از شبکه دریافت و سپس Cache می‌شوند.
  // در حالت آفلاین از Cache قبلی استفاده می‌شود.
  event.respondWith(
    caches.match(request)
      .then(cachedResponse => {
        if (cachedResponse) {
          return cachedResponse;
        }

        return fetch(request)
          .then(response => {
            if (!response || (!response.ok && response.type !== 'opaque')) {
              return response;
            }

            const responseClone = response.clone();

            caches.open(RUNTIME_CACHE)
              .then(cache => cache.put(request, responseClone));

            return response;
          })
          .catch(() => {
            // اگر منبع خارجی قبلاً Cache نشده باشد،
            // همان خطای شبکه برگردانده می‌شود.
            return Response.error();
          });
      })
  );
});