import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';

const root=new URL('../frontend/',import.meta.url);
const source=readFileSync(new URL('sw.js',root),'utf8');
function worker(){
 const listeners={},storage=new Map(),network=[];
 let claimed=false,skipped=false,offline=false;
 const origin='https://vila.example';
 const caches={
  async open(key){if(!storage.has(key))storage.set(key,new Map());const entries=storage.get(key);
   return {async addAll(requests){for(const r of requests){assert.equal(r.cache,'reload');const pathname=new URL(r.url).pathname;assert.ok(existsSync(new URL(pathname==='/'?'index.html':pathname.slice(1),root)),pathname);entries.set(pathname,'cached:'+pathname)}},async match(r){return entries.get(typeof r==='string'?r:new URL(r.url).pathname)}};
  },
  async keys(){return [...storage.keys()]},
  async delete(key){return storage.delete(key)}
 };
 const self={location:{origin},addEventListener:(type,fn)=>listeners[type]=fn,clients:{claim:async()=>{claimed=true}},skipWaiting:async()=>{skipped=true}};
 vm.runInNewContext(source,{self,caches,Request,URL,Response,fetch:async request=>{network.push(request.url);if(offline)throw new Error('offline');return 'network'}});
 const fire=async(type,data={})=>{let work;listeners[type]({...data,waitUntil:p=>work=p,respondWith:p=>work=p});return work};
 return {fire,storage,network,offline:()=>{offline=true},claimed:()=>claimed,skipped:()=>skipped,request:(path,mode='cors',method='GET')=>({url:new URL(path,origin).href,mode,method})};
}
test('precache includes the complete locally imported game and icon assets',async()=>{
 const w=worker();await w.fire('install');
 const entries=[...w.storage.values()][0];
 const html=readFileSync(new URL('index.html',root),'utf8');
 for(const match of html.matchAll(/from ['"]\.\/(.*?)['"]/g))assert.ok(entries.has('/'+match[1]),match[1]);
 const manifest=JSON.parse(readFileSync(new URL('manifest.webmanifest',root),'utf8'));
 assert.equal(manifest.start_url,'/');assert.equal(manifest.scope,'/');
 for(const icon of manifest.icons)assert.ok(entries.has('/'+icon.src),icon.src);
 assert.ok(entries.has('/vendor/three.module.js'));assert.ok(entries.has('/vendor/OrbitControls.js'));
});
test('navigation including invitation links and public modules stays on one shell release',async()=>{
 const w=worker();await w.fire('install');
 assert.equal(await w.fire('fetch',{request:w.request('/?vila=invite','navigate')}),'cached:/');
 assert.equal(await w.fire('fetch',{request:w.request('/index.html','navigate')}),'cached:/');
 assert.equal(await w.fire('fetch',{request:w.request('/multiplayer.js')}),'cached:/multiplayer.js');
 assert.deepEqual(w.network,[]);
});
test('private traffic and writes do not enter CacheStorage; activation preserves unrelated caches',async()=>{
 const w=worker();await w.fire('install');w.storage.set('vilacraft-shell-v3',new Map());w.storage.set('other-app',new Map());
 for(const request of [w.request('/api/world'),w.request('/api/avatar/1'),w.request('/assets/rosto-1.png'),w.request('/api/auth/login','cors','POST'),w.request('https://other.example/index.html')])assert.equal(await w.fire('fetch',{request}),undefined);
 await w.fire('activate');assert.equal(w.storage.has('vilacraft-shell-v3'),false);assert.equal(w.storage.has('other-app'),true);assert.equal(w.claimed(),true);
 assert.equal(w.skipped(),true);await w.fire('message',{data:{type:'ACTIVATE_UPDATE'}});assert.equal(w.skipped(),true);
});

test('an evicted shell while offline returns a recovery page and never exposes API data',async()=>{
 const w=worker();await w.fire('install');w.storage.clear();w.offline();
 const response=await w.fire('fetch',{request:w.request('/?vila=invite','navigate')});
 assert.equal(response.status,503);assert.match(await response.text(),/Tentar novamente/);
 assert.equal(await w.fire('fetch',{request:w.request('/api/world')}),undefined);
});
test('manifest allows manual rotation when orientation locking is unavailable',()=>{
 const manifest=JSON.parse(readFileSync(new URL('manifest.webmanifest',root),'utf8'));
 assert.equal(manifest.display,'standalone');assert.equal(manifest.orientation,'any');
 assert.ok(!manifest.display_override.includes('fullscreen'));
});
