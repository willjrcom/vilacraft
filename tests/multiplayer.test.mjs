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
