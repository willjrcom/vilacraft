// Installation and online updates only. Never store or serve an offline game.
const BUILD='__BUILD_ID__';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 try{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith('vilacraft-shell-')).map(key=>caches.delete(key)));
 }finally{await self.clients.claim()}
})()));
self.addEventListener('message',event=>{
 if(event.data?.type==='ACTIVATE_UPDATE'||event.data?.type==='SKIP_WAITING')event.waitUntil(self.skipWaiting());
});
function connectionRequired(){
 return new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VilaCraft</title><style>body{background:#14282f;color:#e4f2e8;font:16px system-ui;text-align:center;padding:20vh 24px}button{padding:14px 32px;border:0;border-radius:12px;background:#dcead9;color:#17352c;font-weight:bold}</style><h1>VilaCraft</h1><p>O jogo é totalmente online. Conecte-se à internet para jogar.</p><button onclick="location.reload()">Tentar novamente</button></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 const navigation=request.mode==='navigate'&&(url.pathname==='/'||url.pathname==='/index.html');
 // Versioned public resources use the browser HTTP cache, independently
 // of the online shell; direct requests expose their transfer sizes.
 // Only navigation, the worker and manifest bypass the HTTP cache entirely.
 const shell=url.pathname==='/sw.js'||url.pathname==='/manifest.webmanifest';
 if(!navigation&&!shell)return;
 event.respondWith(fetch(request,{cache:'no-store'}).catch(error=>{
  if(navigation)return connectionRequired();
  throw error;
 }));
});
