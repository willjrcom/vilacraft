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
 const requestKey=r=>typeof r==='string'?r:new URL(r.url).pathname+new URL(r.url).search;
 const caches={
  async open(key){if(!storage.has(key))storage.set(key,new Map());const entries=storage.get(key);
   return {async addAll(requests){for(const r of requests){assert.equal(r.cache,'reload');const pathname=new URL(r.url).pathname;assert.ok(existsSync(new URL(pathname==='/'?'index.html':pathname.slice(1),root)),pathname);entries.set(requestKey(r),new Response(pathname==='/'?html.replaceAll('release1',latest):'cached:'+requestKey(r))) }},async match(r){return entries.get(requestKey(r))?.clone()}};
  },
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
test('offline snapshot includes every versioned module and manifest icon',async()=>{
 const w=worker();await warm(w);const entries=[...w.storage.values()][0];
 assert.ok(entries.has('/'));
 for(const match of html.matchAll(/from ['"]\.\/(.*?\.js\?v=release1)['"]/g))assert.ok(entries.has('/'+match[1]),match[1]);
 const manifest=JSON.parse(readFileSync(new URL('manifest.webmanifest',root),'utf8'));
 assert.equal(manifest.start_url,'/');assert.equal(manifest.scope,'/');
 for(const icon of manifest.icons)assert.ok(entries.has('/'+icon.src),icon.src);
 assert.ok(entries.has('/vendor/three.module.js?v=release1'));
 assert.ok(entries.has('/vendor/OrbitControls.js?v=release1'));
});
test('online navigation and scripts always use network even with a cached shell; invite query survives',async()=>{
 const w=worker();await warm(w);w.release('release2');w.network.length=0;
 const nav=await w.fire('fetch',{request:w.request('/?vila=invite','navigate')});
 assert.match(await nav.text(),/release2/);
 const script=await w.fire('fetch',{request:w.request('/outfits.js?v=release2')});
 assert.equal(await script.text(),'network:/outfits.js?v=release2');
 assert.deepEqual(w.network,[{path:'/?vila=invite',cache:'no-store'},{path:'/outfits.js?v=release2',cache:'no-store'}]);
});
test('offline fallback uses the exact build only; unknown version scripts never use stale cache',async()=>{
 const w=worker();await warm(w);w.offline();
 const nav=await w.fire('fetch',{request:w.request('/?vila=invite','navigate')});assert.match(await nav.text(),/release1/);
 const js=await w.fire('fetch',{request:w.request('/outfits.js?v=release1')});assert.equal(await js.text(),'cached:/outfits.js?v=release1');
 await assert.rejects(w.fire('fetch',{request:w.request('/outfits.js?v=release2')}),/offline/);
 await assert.rejects(w.fire('fetch',{request:w.request('/outfits.js')}),/offline/);
});
test('a worker refuses an offline snapshot from a different release',async()=>{
 const w=worker();w.release('release2');await warm(w);assert.ok(![...w.storage.values()][0]?.has('/'));
});
test('private traffic, recovery route and writes are never intercepted; activation removes only own old caches',async()=>{
 const w=worker();await w.fire('install');w.storage.set('vilacraft-shell-v4-old',new Map());w.storage.set('other-app',new Map());
 for(const request of [w.request('/api/world'),w.request('/api/avatar/1'),w.request('/api/house/portrait/rapaz'),w.request('/atualizar','navigate'),w.request('/assets/rosto-1.png'),w.request('/api/auth/login','cors','POST'),w.request('https://other.example/index.html')])assert.equal(await w.fire('fetch',{request}),undefined);
 await w.fire('activate');assert.equal(w.storage.has('vilacraft-shell-v4-old'),false);assert.equal(w.storage.has('other-app'),true);assert.equal(w.claimed(),true);
 await w.fire('message',{data:{type:'ACTIVATE_UPDATE'}});assert.equal(w.skipped(),true);
});
test('an evicted shell while offline shows a recovery page',async()=>{
 const w=worker();w.offline();const response=await w.fire('fetch',{request:w.request('/?vila=invite','navigate')});
 assert.equal(response.status,503);assert.match(await response.text(),/Tentar novamente/);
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
