import test from 'node:test';
import assert from 'node:assert/strict';
import {historyScope,loadHistory,saveHistory,removeHistory,snapshotShape,sharedEntryShape,protectBeforeEdit,rebaseHistory} from '../frontend/editor-history.js';
import {chooseSnap,snapCandidates} from '../frontend/construction-snap.js';
function storage(){const map=new Map();return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}}
const state=id=>({objects:id?[{id}]:[],original:[]});
const entry=(id,revision,from,to)=>({id,revision,from:state(from),to:state(to)});
test('persisted history is scoped to account, village and offline map',()=>{
 const s=storage(),a=historyScope({id:'alice',condo:'villa'}),b=historyScope({id:'bob',condo:'villa'}),c=historyScope({id:'alice',condo:'other'});
 const item=entry('N3',1,'','chair');
 assert.ok(saveHistory(s,a,[item],[]));
 assert.deepEqual(loadHistory(s,a,sharedEntryShape).undo,[item]);
 for(const scope of [b,c,historyScope(null,'map')])assert.deepEqual(loadHistory(s,scope,sharedEntryShape).undo,[]);
 removeHistory(s,a);assert.deepEqual(loadHistory(s,a,sharedEntryShape).undo,[]);
});
test('history caps stacks and ignores malformed data',()=>{
 const s=storage(),scope=historyScope(null,'map');
 saveHistory(s,scope,[null,...Array.from({length:23},(_,i)=>state(String(i)))],[]);
 const h=loadHistory(s,scope,snapshotShape);
 assert.equal(h.undo.length,20);assert.equal(h.undo[0].objects[0].id,'3');
 assert.equal(saveHistory({getItem(){throw Error()},setItem(){throw Error()}},scope,[],[]),false);
});
test('same state at a different revision invalidates only that lot',()=>{
 const u=[entry('N3',2,'','chair'),entry('N4',4,'','table')],r=[entry('N3',2,'desk','chair')];
 protectBeforeEdit(u,r,'N3',3);
 assert.deepEqual(u.map(e=>e.id),['N4']);assert.deepEqual(r,[]);
});
test('acknowledged undo rebases only matching previous history entry',()=>{
 const u=[entry('N3',2,'','chair'),entry('N4',4,'','table')];const equals=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
 rebaseHistory(u,'N3',5,state('chair'),equals);assert.equal(u[0].revision,5);assert.equal(u[1].revision,4);
 rebaseHistory(u,'N3',6,state('wrong'),equals);assert.equal(u[0].revision,5);
});
test('wall ends snap exactly, with rotation maintained',()=>{
 const n={x:0,z:0,w:3,d:.18,angle:0},d={x:3.12,z:.08,w:3,d:.18,angle:0,y:0};
 const p=chooseSnap(d,[n],()=>true);assert.equal(p.x,3);assert.equal(p.z,0);assert.equal(p.angle,0);
});
test('rotated walls and floors align without changing the vertical datum',()=>{
 const n={x:0,z:0,w:3,d:.18,angle:Math.PI/2},d={x:.02,z:3.20,w:3,d:.18,angle:Math.PI/2,y:2.65};
 const p=chooseSnap(d,[n],()=>true);assert.ok(Math.abs(p.x)<1e-5);assert.ok(Math.abs(p.z-3)<1e-5);assert.equal(p.y,2.65);
 const tile={x:3.2,z:.03,w:3,d:3,angle:0,y:0};
 const floor=chooseSnap(tile,[{...tile,x:0,z:0}],()=>true);assert.equal(floor.x,3);assert.equal(floor.z,0);
});
test('snap cannot force invalid or distant placement',()=>{
 const n={x:0,z:0,w:3,d:3,angle:0},d={...n,x:3.1,z:0};
 assert.equal(chooseSnap(d,[n],()=>false),null);
 assert.equal(snapCandidates({...d,x:9},[n]).length,0);
});

test('walls close a visible gap while aligning their faces',()=>{
 const wall={x:0,z:0,w:3,d:.18,angle:0};
 const next={...wall,x:3.4,z:.12};
 const snapped=chooseSnap(next,[wall],()=>true);
 assert.equal(snapped.x,3);
 assert.equal(snapped.z,0);
});

test('wall snapping closes an offset gap and retains the face alignment',async()=>{
 const {chooseWallSnap}=await import('../frontend/construction-snap.js');
 const n={x:0,z:0,w:3,d:.18,angle:0},d={...n,x:3.65,z:.4};
 assert.deepEqual(chooseWallSnap(d,[n],()=>true),{...d,x:3,z:0});
});
test('wall snapping joins a perpendicular wall at its corner',async()=>{
 const {chooseWallSnap}=await import('../frontend/construction-snap.js');
 const n={x:0,z:0,w:3,d:.18,angle:0},d={x:1.65,z:1.7,w:3,d:.18,angle:Math.PI/2};
 const p=chooseWallSnap(d,[n],()=>true);
 assert.ok(Math.abs(p.x-1.59)<1e-8);assert.ok(Math.abs(p.z-1.59)<1e-8);
 assert.equal(chooseWallSnap(d,[n],()=>false),null);
});

test('wall attraction reaches the neighboring end from a wider aiming area',async()=>{
 const {chooseWallSnap}=await import('../frontend/construction-snap.js');
 const neighbor={x:0,z:0,w:3,d:.18,angle:0};
 const draft={x:1.1,z:.15,w:2,d:.18,angle:0};
 const result=chooseWallSnap(draft,[neighbor],()=>true,1.8);
 assert.equal(result.x,2.5);assert.equal(result.z,0);
});
test('history migration keeps old snapshots and runs only once',async()=>{
 const {migrateStoredHistory}=await import('../frontend/editor-history.js');const s=storage(),scope=historyScope(null,'old-map');
 saveHistory(s,scope,[{objects:[{id:'chair',x:42}],original:[]}],[]);
 migrateStoredHistory(s);migrateStoredHistory(s);
 assert.equal(loadHistory(s,scope,snapshotShape).undo[0].objects[0].x,54);
});
