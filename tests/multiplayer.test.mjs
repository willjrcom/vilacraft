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
