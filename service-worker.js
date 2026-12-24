// OK Mart Khata service worker (2026-11-13)
// Cache-first for the same-origin app shell + the logo. Everything else
// (Firebase, CDNs) passes through to the network untouched.
// Relative URLs so the app works on root hosts AND subpaths (GitHub Pages project site).
importScripts('app-release.js');
const CACHE_PREFIX = 'okmart-khata-';
const CACHE_NAME = CACHE_PREFIX + self.OK_MART_RELEASE;
const LOGO_URL = 'https://blogger.googleusercontent.com/img/a/AVvXsEjfBhFUQu97TtoyBqkTmnXHAX0wwrVBZTDnD5NXtYp0ZLrcZsEwqzFAnrAVyGNd0lA7V_fptO0i2d0OjZROR4_44XeVBUCynuddGzAZohimGJkrrZjw1ZWoqOh0aJdUPDROPqOW0Ir5cIL5q0e4mPC5Q-sFAPUDE1xZAKYk6IrrLjZgFZgHAr8FfZSR=rw';
const urlsToCache = [
  './',
  'index.html',
  'customers.html',
  'customer-detail.html',
  'group-khata.html',
  'expenses.html',
  'profit-loss.html',
  'reports.html',
  'loyalty-points.html',
  'bulk-reminder.html',
  'pay-qr.html',
  'collect-payment.html',
  'settings.html',
  'login.html',
  'manifest.json',
  'app-update.js',
  'app-update.css',
  'css/khata.css',
  'css/customer-layout.css',
  'js/firebase.js',
  'js/customer-display.js',
  'js/mobile-nav.js',
  'js/upi-qr.js',
  'js/qrcode.min.js',
  'js/html2pdf.bundle.min.js',
  'assets/images/okmart-logo.png',
  'assets/images/okmart-payment-qr.jpg'
];

// A release is ready only after the full local application shell is cached.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache =>
    cache.addAll(urlsToCache.map(url => new Request(url, { cache: 'reload' })))
  ));
});

// An existing app continues to work until its owner presses Update.
self.addEventListener('message', event => {
  if (event.data?.type === 'OK_MART_APPLY_UPDATE') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map(key => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && event.request.url !== LOGO_URL) return;
  // Use only this release's cache, including customer-detail.html?id=...
  // Queries are not stored; Firebase/customer records stay network-only.
  event.respondWith(caches.open(CACHE_NAME).then(cache =>
    cache.match(event.request, { ignoreSearch: sameOrigin }).then(response =>
      response || fetch(event.request))
  ));
});
