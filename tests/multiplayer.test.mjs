import test from 'node:test';
import assert from 'node:assert/strict';
import { VillageClient } from '../frontend/multiplayer.js';

const world = revision => ({player:{id:'a'},lots:[{id:'N3',editable:true,revision,objects:[],original:[]}]});
test('an unapplied world does not advance the revision baseline', async () => {
  let apply = true, revision = 1;
  const c = new VillageClient(() => apply,()=>{},()=>{},()=>{});
  c.request = async () => world(revision);
  await c.enter();
  apply = false; revision = 2;
  assert.equal(await c.enter(), null);
  assert.equal(c.lots.get('N3').revision, 1);
  assert.equal(c.generation, 1);
});
test('a conflicting save invalidates already queued changes', async () => {
  const c = new VillageClient(()=>true,()=>{},()=>{},()=>{});
  let writes = 0;
  c.request = async (_, method) => {
    if (!method) return world(1);
    writes++;
    throw Object.assign(new Error('Conflict'),{status:409});
  };
  await c.enter();
  const results = await Promise.allSettled([c.save('N3',[],[]),c.save('N3',[],[])]);
  assert.deepEqual(results.map(r=>r.status),['rejected','rejected']);
  assert.equal(writes,1);
  assert.equal(c.refreshNeeded,true);
});
test('a queued save cannot rebase on a world it was not built from',async () => {
  const c = new VillageClient(()=>true,()=>{},()=>{},()=>{});
  let revision = 1, writes=0;
  c.request = async (_,method) => {
    if (!method) return world(revision);
    writes++; return {revision:revision+1};
  };
  await c.enter();
  revision=2;
  const refresh=c.enter(), save=c.save('N3',[],[]);
  await Promise.all([refresh,assert.rejects(save,/vila mudou/)]);
  assert.equal(writes,0);
});
test('an acknowledged save advances the exact lot revision', async () => {
  const c=new VillageClient(()=>true,()=>{},()=>{},()=>{});
  const revisions=[];
  c.request=async (_,method,data)=> {
    if(!method)return world(4);
    revisions.push(data.revision);
    return {revision:data.revision+1};
  };
  await c.enter();
  await c.save('N3',[{id:'one'}],[]);
  await c.save('N3',[],[]);
  assert.deepEqual(revisions,[4,5]);
  assert.deepEqual(c.lots.get('N3').objects,[]);
});
test('profile change sends only display name/color and refreshes the player', async () => {
  const c=new VillageClient(()=>true,()=>{},()=>{},()=>{});
  let player={id:'a',username:'will',name:'Will',color:12};
  const writes=[];let reconnects=0;
  c.request=async(path,method,data)=>{
    if(path==='profile'){writes.push(data);player={...player,...data};return {ok:true}}
    return {...world(1),player};
  };
  c.connect=()=>reconnects++;
  await c.enter();await c.profile({name:'Will da Vila',color:42});
  assert.deepEqual(writes,[{name:'Will da Vila',color:42}]);
  assert.equal(c.player.username,'will');assert.equal(c.player.name,'Will da Vila');
  assert.equal(c.player.color,42);assert.equal(reconnects,1);
  await c.color(30);assert.equal(c.player.name,'Will da Vila');
});

test('registration sends the character selection and login does not',async()=>{
 const c=new VillageClient(()=>true,()=>{},()=>{},()=>{});
 const old=globalThis.location;globalThis.location={search:'?vila=invite'};
 try{
  const requests=[];
  c.request=async(path,method,data)=>{requests.push({path,method,data});return world(1)};
  c.connect=()=>{};
  await c.login('will','testpassword',true,'female');
  await c.login('will','testpassword',false,'male');
  assert.deepEqual(requests[0].data,{username:'will',password:'testpassword',sex:'female',condo:'invite'});
  assert.deepEqual(requests[2].data,{username:'will',password:'testpassword',condo:'invite'});
 }finally{if(old===undefined)delete globalThis.location;else globalThis.location=old}
});

test('rejected sequential placement refreshes from the server and preserves only the next unplaced draft',async()=>{
 const {readFileSync}=await import('node:fs'),vm=await import('node:vm');
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 const cut=(a,b)=>html.slice(html.indexOf('function '+a+'('),html.indexOf(b,html.indexOf('function '+a+'(')));
 const record={id:'draft',type:'windowinsert',x:2,z:3,y:1,w:.8,h:1.1,d:.18,angle:0,color:0x39444a,finish:'matte'};
 const saved=[{id:'saved-window',type:'windowinsert'}];
 const server=(revision)=>({player:{id:'a',originalVilla:false},lots:[{id:'S3',owner:'a',editable:true,revision,objects:saved,original:[]}]});
 const ui={networkStatus:{textContent:''}};
 let writes=0,reads=0,restored=null,applied=null;
 const c=vm.createContext({
  mode:'walk',heldItem:null,heldPet:null,buildDraft:null,buildEditSource:null,buildManualRotation:false,buildNominalWidth:.8,buildNominalDepth:.18,stairTypes:new Set(),
  sharedPending:0,sharedRefresh:false,sharedAccessRefresh:false,sharedBusy:false,
  worldReady:true,originalHouse:false,sharedPermissions:[],friendships:[],visitAccess:[],archivedConstruction:false,villageMembers:[],undoStack:[],redoStack:[],
  config:{open:false},propertyEditItem:null,lotAt:()=>({id:'S3'}),cam:{position:{x:2,z:3}},restrictedPosition:()=>false,
  houseRoot:{},vacantN3:{},lotById:new Map([['N3',{}]]),remotePlayers:new Map(),
  $:id=>ui[id]||{},copyData:r=>JSON.parse(JSON.stringify(r)),flushLocalStore(){},mergeWorldResume:()=>false,invalidateRestPlans(){},cleanBuild:x=>x,syncFacades(){},hideHousePortraits(){},loadHousePortraits(){},restoreSharedHistory(){},refreshSharedHistory(){},renderVillage(){},bulkSelection:null,
  applyEditorData(data){applied=data.objects;c.buildDraft=null},
  startBuild(type,template){restored={type,template};c.buildDraft={...template,id:'new-unplaced-id'}},
 });
 vm.runInContext(cut('applySharedWorld','async function saveSharedEditor')+'async '+cut('refreshShared','function setAccountFieldError'),c);
 // Use the actual client: first save succeeds, second fails with a revision
 // conflict. Recovery must not replay the rejected snapshot.
 const v=new VillageClient(w=>w?c.applySharedWorld(w):(c.sharedRefresh=true),()=>{},()=>{},()=>{});
 c.village=v;
 v.request=async(path,method)=>{
  if(!method){reads++;return server(reads===1?1:3)}
  writes++;
  if(writes===1)return {revision:2};
  if(writes===2)throw Object.assign(new Error('Conflict'),{status:409});
  return {revision:4};
 };
 await v.enter();
 c.buildDraft={...record};c.buildManualRotation=true;
 await v.save('S3',saved,[]);
 // Ordinary background refresh must still defer throughout a placement.
 c.sharedRefresh=true;await c.refreshShared();assert.equal(reads,1);assert.equal(restored,null);
 await assert.rejects(v.save('S3',[...saved,{id:'rejected'}],[]),/Conflict/);
 assert.equal(v.refreshNeeded,true);
 await c.refreshShared();
 assert.equal(reads,2);assert.equal(writes,2,'do not automatically replay failed save');
 assert.equal(v.refreshNeeded,false);assert.equal(v.lots.get('S3').revision,3);
 assert.deepEqual(applied,saved);assert.deepEqual(JSON.parse(JSON.stringify(restored.template)),record);assert.equal(restored.type,record.type);
 assert.equal(c.buildDraft.id,'new-unplaced-id');assert.equal(c.buildManualRotation,true);
 assert.match(ui.networkStatus.textContent,/Confira a última peça/);
 await v.save('S3',[...saved,{id:'new-unplaced-id'}],[]);
 assert.equal(writes,3);assert.equal(v.lots.get('S3').revision,4);
});
