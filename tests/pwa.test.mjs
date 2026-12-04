import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';

const root=new URL('../frontend/',import.meta.url);
const source=readFileSync(new URL('sw.js',root),'utf8').replaceAll('__BUILD_ID__','release1');
const html=readFileSync(new URL('index.html',root),'utf8').replaceAll('__BUILD_ID__','release1');
function worker(){
 const listeners={},storage=new Map(),network=[];
 let claimed=false,skipped=false,offline=false,latest='release1';
 const origin='https://vila.example';
 const caches={
  async open(){throw new Error('The online-only worker must never open a cache')},
  async keys(){return [...storage.keys()]},
  async delete(key){return storage.delete(key)}
 };
 const self={location:{origin},addEventListener:(type,fn)=>listeners[type]=fn,clients:{claim:async()=>{claimed=true}},skipWaiting:async()=>{skipped=true}};
 vm.runInNewContext(source,{self,caches,Request,URL,Response,fetch:async (request,opts)=>{const url=new URL(request.url||request.href||request);network.push({path:url.pathname+url.search,cache:opts?.cache});if(offline)throw new Error('offline');return new Response(url.pathname==='/'?html.replaceAll('release1',latest):'network:'+url.pathname+url.search)}});
 const fire=async(type,data={})=>{let work;listeners[type]({...data,waitUntil:p=>work=p,respondWith:p=>work=p});return work};
 return {fire,storage,network,offline:()=>{offline=true},release:v=>{latest=v},claimed:()=>claimed,skipped:()=>skipped,request:(path,mode='cors',method='GET')=>({url:new URL(path,origin).href,mode,method})};
}
const warm=w=>w.fire('message',{data:{type:'PREPARE_OFFLINE'}});

test('worker installs immediately without requiring an app download',async()=>{
 const w=worker();await w.fire('install');assert.equal(w.skipped(),true);assert.equal(w.storage.size,0);assert.deepEqual(w.network,[]);
});
test('installation manifest keeps the standalone shortcut and icon files',()=>{
 const manifest=JSON.parse(readFileSync(new URL('manifest.webmanifest',root),'utf8'));
 assert.equal(manifest.start_url,'/');assert.equal(manifest.scope,'/');assert.equal(manifest.display,'standalone');
 for(const icon of manifest.icons)assert.ok(existsSync(new URL(icon.src,root)),icon.src);
});
test('obsolete warm messages cannot download or write any resources',async()=>{
 const w=worker();await warm(w);assert.equal(w.storage.size,0);assert.deepEqual(w.network,[]);
 assert.doesNotMatch(html,/PREPARE_OFFLINE|offlineStart|Jogar localmente/);
 assert.doesNotMatch(source,/caches\.open|cache\.addAll|cache\.match/);
});
test('online navigation bypasses the HTTP cache; public assets use server-managed revalidation; invite query survives',async()=>{
 const w=worker();w.storage.set('vilacraft-shell-v7-old',new Map([['/',new Response('old')]]));w.release('release2');
 const nav=await w.fire('fetch',{request:w.request('/?vila=invite','navigate')});
 assert.match(await nav.text(),/release2/);
 for(const path of ['/outfits.js?v=release2','/assets/characters/Male_Suit.glb']){
  assert.equal(await w.fire('fetch',{request:w.request(path)}),undefined);
 }
 const manifest=await w.fire('fetch',{request:w.request('/manifest.webmanifest')});
 assert.equal(await manifest.text(),'network:/manifest.webmanifest');
 assert.deepEqual(w.network.map(x=>x.cache),['no-store','no-store']);
});
test('worker has no offline fallback for public assets or game, even if legacy cache exists',async()=>{
 const w=worker();w.storage.set('vilacraft-shell-v7-old',new Map([['/',new Response(html)],['/outfits.js?v=release1',new Response('cached')]]));w.offline();
 const nav=await w.fire('fetch',{request:w.request('/?vila=invite','navigate')});
 assert.equal(nav.status,503);assert.match(await nav.text(),/totalmente online/);assert.doesNotMatch(await (await w.fire('fetch',{request:w.request('/','navigate')})).text(),/release1/);
 for(const path of ['/outfits.js?v=release1','/assets/characters/Male_Suit.glb'])assert.equal(await w.fire('fetch',{request:w.request(path)}),undefined);
});
test('private traffic, recovery route and writes are not intercepted; activation removes all VilaCraft shell caches',async()=>{
 const w=worker();await w.fire('install');w.storage.set('vilacraft-shell-v4-old',new Map());w.storage.set('vilacraft-shell-v7-release1',new Map());w.storage.set('other-app',new Map());
 for(const request of [w.request('/api/world'),w.request('/api/avatar/1'),w.request('/api/house/portrait/rapaz'),w.request('/api/private.js'),w.request('/atualizar','navigate'),w.request('/api/auth/login','cors','POST'),w.request('https://other.example/index.html')])assert.equal(await w.fire('fetch',{request}),undefined);
 await w.fire('activate');assert.deepEqual([...w.storage.keys()],['other-app']);assert.equal(w.claimed(),true);
 await w.fire('message',{data:{type:'ACTIVATE_UPDATE'}});assert.equal(w.skipped(),true);
});
test('entry and active gameplay require a server connection and a prepared player',()=>{
 assert.match(html,/function gameOnline\(\)\{return navigator\.onLine&&!!village\?\.player&&village\.socket\?\.readyState===WebSocket\.OPEN/);
 assert.match(html,/\$\('startWalk'\)\.disabled=!online\|\|!preparedLocalAvatar\(\)/);
 assert.match(html,/if\(\$\('startMenu'\)\.hidden&&!gameOnline\(\)\)\{if\(!\$\('onlineBlock'\)\.open\)syncOnlineUI\(\);return\}/);
 assert.match(html,/id="onlineBlock"/);
 assert.match(html,/body\.add\(legacy\);legacy\.visible=false/);
 assert.match(html,/await avatar\.ready/);
});
test('recovery only unregisters the root VilaCraft worker and removes VilaCraft caches',()=>{
 const recovery=readFileSync(new URL('atualizar.html',root),'utf8');
 assert.match(recovery,/reg\.scope===root/);assert.match(recovery,/pathname==='\/sw\.js'/);
 assert.match(recovery,/key\.startsWith\('vilacraft-shell-'\)/);
 assert.doesNotMatch(recovery,/localStorage\.(clear|removeItem)|sessionStorage\.(clear|removeItem)|indexedDB\.deleteDatabase|document\.cookie\s*=/);
 assert.match(recovery,/location\.replace\('\/'\)/);
});
test('manifest allows manual rotation when orientation locking is unavailable',()=>{
 const manifest=JSON.parse(readFileSync(new URL('manifest.webmanifest',root),'utf8'));
 assert.equal(manifest.display,'standalone');assert.equal(manifest.orientation,'any');
 assert.ok(!manifest.display_override.includes('fullscreen'));
});

test('legacy recovery verifies network before removing only VilaCraft cache and worker',async()=>{
 const script=readFileSync(new URL('atualizar.html',root),'utf8').match(/<script>([\s\S]+?)<\/script>/)[1];
 for(const available of [true,false]){
  const events=[],status={},retry={};
  const origin='https://vila.example';
  const reg=(scope,name)=>({scope:origin+scope,active:{scriptURL:origin+name},unregister:async()=>events.push('unregister:'+name)});
  const context={document:{getElementById:id=>id==='status'?status:retry},location:{origin,replace:p=>events.push('navigate:'+p)},
   navigator:{serviceWorker:{getRegistrations:async()=>[reg('/','/sw.js'),reg('/other/','/other/sw.js'),reg('/','/different.js')]}},
   caches:{keys:async()=>['vilacraft-shell-v4-old','unrelated'],delete:async k=>events.push('delete:'+k)},
   fetch:async()=>({ok:available}),URL,Date,window:{caches:true}};
  await vm.runInNewContext(script,context);
  assert.deepEqual(events,available?['unregister:/sw.js','delete:vilacraft-shell-v4-old','navigate:/']:[]);
  assert.equal(retry.hidden,available);
 }
});
