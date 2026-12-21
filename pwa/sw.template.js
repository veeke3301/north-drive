// Generated build constants (see vite.config.js).
const VERSION = __NORTH_DRIVE_VERSION__;
const FILES = __NORTH_DRIVE_PRECACHE__;
const SCOPE = self.registration.scope;
const PREFIX = 'north-drive-pwa:' + SCOPE + ':';
const CACHE = PREFIX + VERSION;
const TO_URL = value => new URL(value, SCOPE).href;
const OPTIONAL = new Set(__NORTH_DRIVE_OPTIONAL__.map(TO_URL));
const HTML = TO_URL('index.html');
const ASSETS = new Set(FILES.filter(file => file !== 'index.html').map(TO_URL));

self.addEventListener('install', event => {
  // Any failed fetch fails install; the old complete cache stays usable.
  event.waitUntil(caches.open(CACHE).then(async cache => {
    try {
      await cache.addAll(FILES.map(file => new Request(TO_URL(file), {cache:'reload'})));
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  }));
});

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.map(key =>
      key.startsWith(PREFIX) && key !== CACHE ? caches.delete(key) : undefined
    ))),
  ]).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET' || !request.url.startsWith(SCOPE)) return;

  if (request.mode === 'navigate') {
    // A normal online navigation displays the newest deployed version. Only a
    // true network failure falls back to this worker's complete offline shell.
    event.respondWith(fetch(request, {cache:'no-cache'}).catch(async () =>
      (await (await caches.open(CACHE)).match(HTML)) || Response.error()
    ));
  } else if (OPTIONAL.has(request.url)) {
    event.respondWith(caches.open(CACHE).then(async cache=>{
      const hit=await cache.match(request);if(hit)return hit;
      const response=await fetch(request);
      if(response.ok){try{await cache.put(request,response.clone());}catch{/* Full quota must not stop play. */}}
      return response;
    }));
  } else if (ASSETS.has(request.url)) {
    event.respondWith(caches.open(CACHE).then(async cache =>
      (await cache.match(request)) || fetch(request)
    ));
  }
});
