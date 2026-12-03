// VilaCraft uses network-first HTML and JavaScript, like GFood.
// The offline snapshot is warmed after boot, never on the critical update path.
const BUILD='__BUILD_ID__';
const CACHE='vilacraft-shell-v7-'+BUILD;
const MODULES=['/stairs.js','/camera-orbit.js','/minimap.js','/color-picker.js','/navigation-grid.js','/facade.js','/facade-render.js','/ui-icons.js','/character-models.js','/vendor/loaders/GLTFLoader.js','/vendor/utils/BufferGeometryUtils.js','/vendor/utils/SkeletonUtils.js','/editor-history.js','/construction-snap.js','/roof-geometry.js','/pranks.js','/prank-render.js','/scene-distance.js','/finishes.js','/vehicles.js','/auth-form.js','/object-scale.js','/outfits.js','/multiplayer.js','/village-layout.js','/plot-map.js','/vendor/three.module.js','/vendor/OrbitControls.js'];
const ASSETS=['/assets/characters/Male_Suit.glb','/assets/characters/Male_Punk.glb','/assets/characters/Female_Formal.glb','/assets/characters/Female_Punk.glb','/assets/characters/Female_Worker.glb','/assets/characters/Casual_2.glb','/assets/characters/Casual_Hoodie.glb','/assets/characters/Beach.glb','/assets/characters/Worker.glb','/assets/characters/Female_Casual.glb','/manifest.webmanifest','/assets/vilacraft-192.png','/assets/vilacraft-512.png','/assets/vilacraft-maskable.png','/assets/vilacraft-logo.svg'];
const SHELL=['/',...MODULES.map(path=>path+'?v='+BUILD),...ASSETS];
const publicPaths=new Set([...MODULES,...ASSETS]);
const marker='<meta name="vilacraft-build" content="'+BUILD+'">';
let warming;

self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));

self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim();
 const keys=await caches.keys();
 await Promise.all(keys.filter(key=>key.startsWith('vilacraft-shell-')&&key!==CACHE).map(key=>caches.delete(key)));
})()));

// An atomic, build-specific copy is only for genuinely offline use.
// If a release changes during the download, discard the snapshot.
async function prepareOffline(){
 const cache=await caches.open(CACHE);
 if(await cache.match('/'))return;
 try{
  const response=await fetch(new URL('/',self.location.origin),{cache:'no-store'});
  if(!response.ok||!(await response.text()).includes(marker))return;
  await cache.addAll(SHELL.map(path=>new Request(new URL(path,self.location.origin),{cache:'reload'})));
  const cached=await cache.match('/');
  const current=await fetch(new URL('/',self.location.origin),{cache:'no-store'});
  if(!cached||!(await cached.text()).includes(marker)||!current.ok||!(await current.text()).includes(marker))await caches.delete(CACHE);
 }catch{await caches.delete(CACHE)}
}

self.addEventListener('message',event=>{
 if(event.data?.type==='ACTIVATE_UPDATE'||event.data?.type==='SKIP_WAITING')event.waitUntil(self.skipWaiting());
 if(event.data?.type==='PREPARE_OFFLINE'){
  if(!warming)warming=prepareOffline().finally(()=>{warming=null});
  event.waitUntil(warming);
 }
});

function offlinePage(){
 return new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VilaCraft</title><style>body{background:#14282f;color:#e4f2e8;font:16px system-ui;text-align:center;padding:20vh 24px}button{padding:14px 32px;border:0;border-radius:12px;background:#dcead9;color:#17352c;font-weight:bold}</style><h1>VilaCraft</h1><p>Conecte-se à internet para carregar o jogo novamente.</p><button onclick="location.reload()">Tentar novamente</button></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}

self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 const navigation=request.mode==='navigate'&&(url.pathname==='/'||url.pathname==='/index.html');
 if(!navigation&&!publicPaths.has(url.pathname))return;
 // Never intercept /atualizar, APIs, private portraits, or arbitrary resources.
 // Even when cached, HTML and code always go to the network first.
 event.respondWith((async()=>{
  try{return await fetch(request,{cache:'no-store'})}catch(error){
   const cache=await caches.open(CACHE);
   // A module from a different release must never fall back to an old version.
   const matching=navigation||ASSETS.includes(url.pathname)&&!url.search||url.search==='?v='+BUILD;
   const cached=matching&&await cache.match(navigation?'/':request);
   if(cached)return cached;
   if(navigation)return offlinePage();
   throw error;
  }
 })());
});
