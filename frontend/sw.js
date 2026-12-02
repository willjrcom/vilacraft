// Only public game shell assets are cached. API, portraits and avatars never enter CacheStorage.
const CACHE='vilacraft-shell-v3';
const SHELL=['/','/index.html','/manifest.webmanifest','/assets/vilacraft-192.png','/assets/vilacraft-512.png','/assets/vilacraft-maskable.png','/assets/vilacraft-logo.svg','/editor-history.js','/construction-snap.js','/scene-distance.js','/finishes.js','/vehicles.js','/auth-form.js','/multiplayer.js','/village-layout.js','/plot-map.js','/vendor/three.module.js','/vendor/OrbitControls.js'];
const publicPaths=new Set(SHELL);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('vilacraft-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.pathname.includes('rosto-'))return;
 if(request.mode==='navigate'&&url.pathname==='/'){
  event.respondWith(fetch(request).then(response=>{if(response.ok&&!url.search){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put('/',copy)))}return response}).catch(()=>caches.match('/')));return;
 }
 if(!publicPaths.has(url.pathname)||url.search)return;
 event.respondWith(fetch(request).then(response=>{if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(request,copy)))}return response}).catch(()=>caches.match(request)));
});
