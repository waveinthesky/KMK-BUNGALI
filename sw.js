// Service Worker za Maja Karanfil Bungali — offline podrška
// v2.9.0 — single-file deployment (GitHub Pages)
//  • stranica: mreža prvo, keš ako nema interneta
//  • biblioteke (Firebase SDK, Chart.js, XLSX, Google fontovi): keširaju se da aplikacija radi i offline
//  • podaci (Firestore) i iCal proxy: NIKAD kroz keš (Firestore ima svoj offline keš)
const CACHE_NAME = 'kmk-bungali-v2.9.0';

const CACHE_FILES = [
  './',
  './index.html'
];

// Biblioteke sa CDN-a koje aplikacija učitava — pokušaj da se keširaju odmah (ako ne uspije, keširaju se pri prvom korišćenju)
const CDN_FILES = [
  'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js',
  'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js'
];

// Hostovi čiji se odgovori smiju keširati (statične, verzionisane datoteke)
const CACHEABLE_HOSTS = ['www.gstatic.com', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

// Glavna stranica može poslati SKIP_WAITING da odmah aktivira novu verziju
// (rješava "stara verzija ostaje na mobilnom" bez ručnog čišćenja keša)
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CACHE_FILES)
        // CDN je "best effort": greška ovdje NE smije spriječiti instalaciju nove verzije
        .then(() => Promise.all(CDN_FILES.map(u => cache.add(new Request(u, { mode: 'cors' })).catch(() => null)))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('firebaseio') ||
    url.hostname.includes('identitytoolkit') ||
    url.hostname.includes('securetoken') ||
    url.hostname.includes('firebaseinstallations') ||
    url.hostname.includes('booking.com') ||
    url.hostname.includes('allorigins') ||
    url.hostname.includes('thingproxy') ||
    url.hostname.includes('corsproxy') ||
    url.hostname.includes('overbridgenet') ||
    url.hostname.includes('workers.dev') ||
    url.hostname.includes('imgur.com')
  ) { return; }

  const sameOrigin = url.origin === self.location.origin;
  const cdn = CACHEABLE_HOSTS.includes(url.hostname);
  if (!sameOrigin && !cdn) return; // ostalo ide direktno na mrežu, bez SW-a

  event.respondWith(
    fetch(event.request)
      .then(response => {
        const ok = response && response.status === 200 && (response.type === 'basic' || (cdn && response.type === 'cors'));
        if (ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then(cached => {
        if (cached) return cached;
        // index.html kao zamjena SAMO za otvaranje stranice — nikad umjesto skripte/fonta
        if (event.request.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      }))
  );
});
