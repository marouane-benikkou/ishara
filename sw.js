/* إشارة — عامل الخدمة: يجعل الطوارئ والقاموس والدروس تعمل دون اتصال. */

const VERSION = 'ishara-v2';
const CORE_CACHE = `${VERSION}-core`;
const RUNTIME_CACHE = `${VERSION}-runtime`;

const CORE = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/recognizer.js',
  './js/tracker.js',
  './js/speech.js',
  './js/selftest.js',
  './data/signs.json',
  './data/dictionary.json',
  './data/emergency.json',
  './data/lessons.json',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// تُخزَّن عند أول استعمال، أو مسبقاً عبر زر «جهّز العمل دون اتصال».
const VENDOR = [
  './vendor/mediapipe/vision_bundle.mjs',
  './vendor/mediapipe/wasm/vision_wasm_internal.js',
  './vendor/mediapipe/wasm/vision_wasm_internal.wasm',
  './vendor/mediapipe/models/hand_landmarker.task'
];

const url = (p) => new URL(p, self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE_CACHE);
    await Promise.all(CORE.map(async (p) => {
      try {
        await cache.add(new Request(url(p), { cache: 'reload' }));
      } catch (err) {
        // ملف واحد ناقص لا يجب أن يمنع التثبيت.
        console.warn('[ishara] لم يُخزَّن', p, err && err.message);
      }
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => !n.startsWith(VERSION)).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'precache-vendor') {
    event.waitUntil((async () => {
      const cache = await caches.open(RUNTIME_CACHE);
      const result = { type: 'precache-result', ok: 0, failed: [] };
      for (const p of VENDOR) {
        try {
          await cache.add(new Request(url(p), { cache: 'reload' }));
          result.ok++;
        } catch (err) {
          result.failed.push(p);
        }
      }
      const clients = await self.clients.matchAll();
      clients.forEach((c) => c.postMessage(result));
    })());
  }
  if (data.type === 'version') {
    event.waitUntil((async () => {
      const clients = await self.clients.matchAll();
      clients.forEach((c) => c.postMessage({ type: 'version', version: VERSION }));
    })());
  }
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && res.ok && res.type === 'basic') cache.put(request, res.clone());
  return res;
}

async function networkFirst(request) {
  try {
    const res = await fetch(request);
    if (res && res.ok) {
      const cache = await caches.open(CORE_CACHE);
      cache.put(request, res.clone());
    }
    return res;
  } catch (err) {
    const cache = await caches.open(CORE_CACHE);
    const hit = await cache.match(request) || await cache.match(url('./index.html'));
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const sameOrigin = new URL(request.url).origin === self.location.origin;
  if (!sameOrigin) return; // GitHub، الخطوط الخارجية: لا نتدخل

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }
  event.respondWith(cacheFirst(request, CORE_CACHE).catch(async () => {
    return cacheFirst(request, RUNTIME_CACHE);
  }));
});
