// Cache a complete public shell per deployment. Never cache API, avatars or portraits.
// Docker substitutes the content hash, so every frontend change installs a new shell.
const CACHE='vilacraft-shell-v6-__BUILD_ID__';
const SHELL=['/','/index.html','/manifest.webmanifest','/assets/vilacraft-192.png','/assets/vilacraft-512.png','/assets/vilacraft-maskable.png','/assets/vilacraft-logo.svg','/editor-history.js','/construction-snap.js','/scene-distance.js','/finishes.js','/vehicles.js','/auth-form.js','/object-scale.js','/outfits.js','/multiplayer.js','/village-layout.js','/plot-map.js','/vendor/three.module.js','/vendor/OrbitControls.js'];
const publicPaths=new Set(SHELL);

self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 // Bypass HTTP caches and precache atomically; a failed deployment leaves the old worker active.
 await cache.addAll(SHELL.map(path=>new Request(new URL(path,self.location.origin),{cache:'reload'})));
 // Do not rely on a broken or outdated installed page to activate the new shell.
 await self.skipWaiting();
})()));

self.addEventListener('activate',event=>event.waitUntil((async()=>{
 // Switch control before removing the previous shell so an old worker cannot
 // recreate its cache during activation.
 await self.clients.claim();
 const keys=await caches.keys();
 await Promise.all(keys.filter(key=>key.startsWith('vilacraft-shell-')&&key!==CACHE).map(key=>caches.delete(key)));
})()));

// Compatibility with older clients that explicitly request activation.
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
  if(cached)return cached;
  try{return await fetch(request)}catch(error){
   if(!navigation)throw error;
   // If storage has been evicted, show a recovery page instead of a blank PWA.
   return new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VilaCraft</title><style>body{background:#14282f;color:#e4f2e8;font:16px system-ui;text-align:center;padding:20vh 24px}button{padding:14px 32px;border:0;border-radius:12px;background:#dcead9;color:#17352c;font-weight:bold}</style><h1>VilaCraft</h1><p>Conecte-se à internet para carregar o jogo novamente.</p><button onclick="location.reload()">Tentar novamente</button></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
  }
 })());
});
