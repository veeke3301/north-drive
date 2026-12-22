// Generated build constants (see vite.config.js).
const VERSION = __NORTH_DRIVE_VERSION__;
const FILES = __NORTH_DRIVE_PRECACHE__;
const SCOPE = self.registration.scope;
const PREFIX = 'north-drive-pwa:' + SCOPE + ':';
const CACHE = PREFIX + VERSION;
const TO_URL = value => new URL(value, SCOPE).href;
const OPTIONAL = new Set(__NORTH_DRIVE_OPTIONAL__.map(TO_URL));
const HTML = TO_URL('index.html');
const ENTRY_PATHS = new Set([new URL(SCOPE).pathname,new URL(HTML).pathname]);
const ASSETS = new Set(FILES.filter(file => file !== 'index.html').map(TO_URL));
const savedShell = () => caches.open(CACHE).then(cache => cache.match(HTML));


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
    if (!ENTRY_PATHS.has(new URL(request.url).pathname)) return;
    event.respondWith((async () => {
      let network;
      try {
        network=await fetch(request,{cache:'no-cache'});
      } catch { /* Offline; use only the last complete game build. */ }
      if(network&&(network.status<500||network.status>=600)){
        if(network.ok&&network.headers.get('content-type')?.includes('text/html')){
          // An online tab must use the active worker's complete build, too.
          // Mixing versions while a worker waits can let an older client
          // overwrite preferences newly supported by a newer client.
          try{
            const saved=await savedShell();
            if(saved&&await network.clone().text()!==await saved.clone().text())return saved;
          }catch{ /* If app storage is unavailable, preserve normal navigation. */ }
        }
        // Keep 404s and other real non-server-error responses intact.
        return network;
      }
      try {
        const saved=await savedShell();
        if (saved) return saved;
      } catch { /* A missing cache must not swallow a real server response. */ }
      return network||Response.error();
    })());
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
