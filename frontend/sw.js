// Cache a complete public shell per deployment. Never cache API, avatars or portraits.
// Docker substitutes the content hash, so every frontend change installs a new shell.
const CACHE='vilacraft-shell-v4-__BUILD_ID__';
const SHELL=['/','/index.html','/manifest.webmanifest','/assets/vilacraft-192.png','/assets/vilacraft-512.png','/assets/vilacraft-maskable.png','/assets/vilacraft-logo.svg','/editor-history.js','/construction-snap.js','/scene-distance.js','/finishes.js','/vehicles.js','/auth-form.js','/multiplayer.js','/village-layout.js','/plot-map.js','/vendor/three.module.js','/vendor/OrbitControls.js'];
const publicPaths=new Set(SHELL);

self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 // Bypass HTTP caches and precache atomically; a failed deployment leaves the old worker active.
 await cache.addAll(SHELL.map(path=>new Request(new URL(path,self.location.origin),{cache:'reload'})));
})()));

self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(key=>key.startsWith('vilacraft-shell-')&&key!==CACHE).map(key=>caches.delete(key)));
 await self.clients.claim();
})()));

// Activate early only when the user chooses to reload from the initial menu.
self.addEventListener('message',event=>{
 if(event.data?.type==='ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 const navigation=request.mode==='navigate'&&(url.pathname==='/'||url.pathname==='/index.html');
 if(!navigation&&(!publicPaths.has(url.pathname)||url.search))return;
 // Pin HTML and modules to the same release; the invite query remains in location.search.
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const cached=await cache.match(navigation?'/':request);
  return cached||fetch(request);
 })());
});
