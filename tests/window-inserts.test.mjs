import {drawPiece} from '../frontend/models/index.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as T from '../frontend/vendor/three.module.js?v=__BUILD_ID__';
import * as snap from '../frontend/construction-snap.js';
import * as windows from '../frontend/window-inserts.js';
const {insertedWindowTypes,windowSupports,windowsOverlap,aimWindow,wallWindowCuts,wallRectangles}=windows;
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
const wall={id:'wall',type:'wall',x:0,z:0,y:0,w:1,h:2.65,d:.18,angle:0,color:0xece4d7};
const win={id:'window',type:'windowinsert',x:0,z:0,y:1,w:.8,h:1.10,d:.18,angle:0,color:0x39444a};
const wide={...win,type:'widewindowinsert',w:1.8};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const cut=(a,b)=>html.slice(html.indexOf('function '+a+'('),html.indexOf(b,html.indexOf('function '+a+'(')));
const modelSource=cut('makeBuildModel','const buildGlass=');
function renderContext(){
 const material=color=>new T.MeshStandardMaterial({color});
 const c={...snap,...windows,T,catalog:Object.fromEntries(['wall','shortwall','brickwall','windowinsert','widewindowinsert'].map(type=>[type,{cat:insertedWindowTypes.has(type)?'windows':'walls'}])),isLevelFloor:()=>false,unitCube:new T.BoxGeometry(1,1,1),buildMaterial:material,buildGlass:new T.MeshStandardMaterial({transparent:true,opacity:.4})};
 c.drawPiece=drawPiece;c.staticBatches={untrack(){}};c.trackStaticItem=()=>{};vm.createContext(c);vm.runInContext(modelSource,c);return c;
}
test('avulsa snaps to the aimed module, follows wall rotation and actual storey height',()=>{
 for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
  const host={...wall,x:10,z:-8,y:3.02,angle};
  const point={x:host.x+Math.cos(angle)*.25,y:host.y+1.54,z:host.z-Math.sin(angle)*.25};
  const d=aimWindow(win,host,point,[host]);
  near(d.x,host.x);near(d.z,host.z);near(d.y,host.y+1);
  assert.equal(d.angle,angle);assert.equal(d.d,host.d);
  assert.equal(windowSupports(d,[host]).length,1);
 }
});
test('panoramic window fits across two adjacent one-metre blocks, but not a gap or a corner',()=>{
 const left={...wall,id:'left',x:-.5},right={...wall,id:'right',x:.5,type:'brickwall'};
 const d=aimWindow(wide,left,{x:-.15,y:1.55,z:.09},[left,right]);
 near(d.x,0);assert.equal(windowSupports(d,[left,right]).length,2);
 assert.equal(windowSupports(d,[left]).length,0);
 assert.equal(windowSupports(d,[left,{...right,x:.55}]).length,0);
 assert.equal(windowSupports(d,[left,{...right,angle:Math.PI/2}]).length,0);
 assert.equal(windowSupports({...d,y:-.01},[left,right]).length,0);
 assert.equal(windowSupports({...d,y:2},[left,right]).length,0);
 assert.equal(windowSupports(d,[left,{...right,type:'glasswall'}]).length,0);
 assert.equal(windowSupports(d,[left,{...right,z:.025}]).length,0);
});
test('real cut rectangles preserve each wall’s dimensions, edges and solid area',()=>{
 for(const type of ['wall','brickwall','shortwall']){
  const rec={...wall,type,w:4},second={...win,id:'window2',x:1};
  const cuts=wallWindowCuts(rec,[win,second]);
  const rects=wallRectangles(rec,cuts);
  assert.equal(cuts.length,2);
  near(rects.reduce((area,r)=>area+(r.r-r.l)*(r.t-r.b),0),rec.w*rec.h-2*win.w*win.h);
  assert.ok(rects.every(r=>!cuts.some(q=>r.l<q.r-1e-7&&r.r>q.l+1e-7&&r.b<q.t-1e-7&&r.t>q.b+1e-7)));
 }
 assert.ok(windowsOverlap(win,{...win,id:'another',x:.2}));
 assert.equal(windowsOverlap(win,{...win,id:'another',x:.85}),false);
 assert.equal(windowsOverlap(win,{...win,id:'another',z:.18}),false);
 assert.equal(windowsOverlap(win,{...win,id:'another',y:2.1}),false);
 assert.equal(windowsOverlap(win,win),false);
});
test('real Three.js wall and brick meshes are open at the pane, including physical parts',()=>{
 const c=renderContext();
 for(const type of ['wall','brickwall']){
  const rec={...wall,type},cuts=wallWindowCuts(rec,[win]),model=c.makeBuildModel(rec,false,cuts);
  model.group.updateMatrixWorld(true);
  const ray=(x,y)=>new T.Raycaster(new T.Vector3(x,y,2),new T.Vector3(0,0,-1)).intersectObject(model.group,true);
  assert.equal(ray(0,1.55).length,0,type+' glass opening occluded');
  assert.ok(ray(0,.5).length>0,type+' lower wall missing');
  assert.ok(ray(0,2.45).length>0,type+' lintel missing');
  assert.ok(ray(.46,1.55).length>0,type+' side jamb missing');
  assert.ok(!model.parts.some(p=>p.min.x<0&&p.max.x>0&&p.min.y<1.55&&p.max.y>1.55));
  const restored=c.makeBuildModel(rec);restored.group.updateMatrixWorld(true);
  assert.ok(new T.Raycaster(new T.Vector3(0,1.55,2),new T.Vector3(0,0,-1)).intersectObject(restored.group,true).length>0);
 }
 const m=c.makeBuildModel(win);m.group.position.y=win.y;m.group.updateMatrixWorld(true);
 const hit=new T.Raycaster(new T.Vector3(.2,1.55,2),new T.Vector3(0,0,-1)).intersectObject(m.group,true);
 assert.ok(hit.length>0);assert.ok(hit.some(h=>h.object.material===c.buildGlass));
 assert.ok(m.parts.some(p=>p.min.x<.2&&p.max.x>.2&&p.min.y<.55&&p.max.y>.55),'glass collision present');
 const ghost=c.makeBuildModel(win,true);ghost.group.updateMatrixWorld(true);
 assert.ok(new T.Box3().setFromObject(ghost.group).getSize(new T.Vector3()).z>win.d,'visible preview extends slightly beyond solid wall face');
});
test('saved inserts rebuild only affected walls; moving and deleting close the old opening',()=>{
 const c=renderContext(),scene=new T.Group();
 Object.assign(c,{movableItems:[],lotAt:x=>({id:x>10?'other':'mine'}),markPetDirty:()=>{},disposeBuildGeometry:()=>{},serializeBuild:i=>i.rec});
 const make=rec=>{
  const m=c.makeBuildModel(rec),item={id:rec.id,rec,custom:true,buildType:rec.type,group:m.group,parts:m.parts};scene.add(item.group);c.movableItems.push(item);return item;
 };
 const source=html.slice(html.indexOf('let windowSyncBatch=0;'),html.indexOf('function currentWindowWalls'));
 vm.runInContext(source,c);
 const a=make(wall),b=make({...wall,id:'second',x:2}),unrelated=make({...wall,id:'other',x:15});
 const aGroup=a.group,untouched=unrelated.group.children[0],oldB=b.group.children[0];
 const windowItem=make(win);c.queueWindowSync(win);
 assert.ok(a.windowAttached);assert.ok(a.windowCutSignature);
 assert.equal(a.group,aGroup);assert.equal(b.group.children[0],oldB);assert.equal(unrelated.group.children[0],untouched);
 const before=windowItem.rec;windowItem.rec={...win,x:2};c.queueWindowSync(before,windowItem.rec);
 assert.equal(a.windowAttached,false);assert.equal(a.windowCutSignature,'');assert.ok(b.windowAttached);
 c.movableItems.splice(c.movableItems.indexOf(windowItem),1);c.queueWindowSync(windowItem.rec);
 assert.equal(b.windowAttached,false);assert.equal(b.windowCutSignature,'');assert.equal(b.parts.length,1);
 assert.equal(unrelated.group.children[0],untouched);
});
test('catalog and authoritative server use independent window types without changing legacy windows',()=>{
 const server=readFileSync(new URL('../backend/catalog.go',import.meta.url),'utf8');
 const world=readFileSync(new URL('../backend/world.go',import.meta.url),'utf8');
 for(const type of insertedWindowTypes){assert.match(html,new RegExp(type+":\\{name:[^\\n]+cat:'windows'"));assert.ok(server.includes('"'+type+'"'))}
 assert.match(html,/window:\{name:'Janela com parede'/);
 assert.match(html,/if\(insertedWindowTypes.has\(d.type\)\)return aimInsertedWindow/);
 assert.match(html,/if\(insertedWindowTypes.has\(d.type\)\)return windowPlacementValid/);
 assert.match(world,/if !validWindowInserts\(objects\)/);
});
test('game crosshair aligns on the wall and collision rejects a second window in the same opening',()=>{
 const c=renderContext();
 const create=rec=>{
  const m=c.makeBuildModel(rec);m.group.position.set(rec.x,rec.y,rec.z);m.group.rotation.y=rec.angle;
  return {id:rec.id,buildType:rec.type,custom:true,group:m.group,parts:m.parts,size:{x:rec.w,y:rec.h,z:rec.d},yaw:rec.angle,rec};
 };
 const host=create(wall),lot={id:'mine'};
 const extent=(w,d,a)=>({x:Math.abs(Math.cos(a))*w+Math.abs(Math.sin(a))*d,z:Math.abs(Math.sin(a))*w+Math.abs(Math.cos(a))*d});
 Object.assign(c,{cam:{position:new T.Vector3(.12,1.55,3)},movableItems:[host],itemRay:new T.Ray(),itemHit:new T.Vector3(),heldItem:null,buildEditSource:null,itemEnabled:i=>!i.held,itemNearPoint:()=>true,lotAt:()=>lot,rotatedExtent:extent,itemExtent:i=>extent(i.size.x,i.size.z,i.yaw),carryWallClear:()=>true,serializeBuild:i=>i.rec,doorCollisionParts:()=>false});
 vm.runInContext(cut('boundsOfItem','function nearestCarryItem')+cut('itemParts','function furnitureBlocked')+cut('structuralRecord','function buildingWallAnchors')+cut('currentWindowWalls','function captureEditor'),c);
 const result=c.aimInsertedWindow(win,new T.Vector3(0,0,-1),10);
 assert.equal(result.snapped,true);near(result.x,0);near(result.z,0);near(result.y,1);
 assert.equal(c.windowPlacementValid(result),true);
 const inserted=create({...result,id:'first'});c.movableItems.push(inserted);
 assert.equal(c.windowPlacementValid({...result,id:'second'}),false);
 assert.equal(c.windowPlacementValid({...result,id:'first'},inserted),true);
 c.movableItems=[inserted];
 assert.equal(c.windowPlacementValid(result),false);
 assert.equal(c.aimInsertedWindow(win,new T.Vector3(0,0,-1),10),null);
});

test('an occupied cell at a seam snaps to the adjacent free cell only when aimed nearby',()=>{
 const left={...wall,id:'left',x:0},right={...wall,id:'right',x:1};
 const placed={...win,id:'previous',x:0};
 const free=d=>!windowsOverlap(d,placed);
 const d={...win,id:'next'};
 for(const from of [left,right]){
  const next=aimWindow(d,from,{x:.49,y:1.55,z:.09},[left,right],free);
  near(next.x,1);assert.ok(free(next));
 }
 const blocked=aimWindow(d,left,{x:.15,y:1.55,z:.09},[left,right],free);
 near(blocked.x,0);assert.equal(free(blocked),false,'do not jump a whole metre from the targeted opening');
});

test('successive windows on a brick wall or adjacent one-metre modules stay independently placeable after each physical rebuild',()=>{
 for(const segmented of [false,true])for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
  const c=renderContext(),scene=new T.Group();
  const u={x:Math.round(Math.cos(angle)),z:-Math.round(Math.sin(angle))};
  const n={x:Math.round(Math.sin(angle)),z:Math.round(Math.cos(angle))};
  const origin={x:4,z:8},storey=2.865,lot={id:'mine'};
  const extent=(w,d,a)=>({x:Math.abs(Math.cos(a))*w+Math.abs(Math.sin(a))*d,z:Math.abs(Math.cos(a))*d+Math.abs(Math.sin(a))*w});
  const create=rec=>{
   const m=c.makeBuildModel(rec);m.group.position.set(rec.x,rec.y,rec.z);m.group.rotation.y=rec.angle;scene.add(m.group);
   const item={id:rec.id,buildType:rec.type,custom:true,group:m.group,parts:m.parts,size:{x:rec.w,y:rec.h,z:rec.d},yaw:rec.angle,rec};c.movableItems.push(item);return item;
  };
  Object.assign(c,{cam:{position:new T.Vector3()},movableItems:[],itemRay:new T.Ray(),itemHit:new T.Vector3(),heldItem:null,buildEditSource:null,itemEnabled:i=>!i.held,itemNearPoint:()=>true,lotAt:()=>lot,rotatedExtent:extent,itemExtent:i=>extent(i.size.x,i.size.z,i.yaw),carryWallClear:()=>true,serializeBuild:i=>i.rec,doorCollisionParts:()=>false,markPetDirty:()=>{},disposeBuildGeometry:()=>{}});
  vm.runInContext(html.slice(html.indexOf('let windowSyncBatch=0;'),html.indexOf('function captureEditor'))+cut('boundsOfItem','function nearestCarryItem')+cut('itemParts','function furnitureBlocked')+cut('structuralRecord','function buildingWallAnchors'),c);
  if(segmented)for(let i=0;i<6;i++)create({...wall,id:'wall'+i,type:'brickwall',angle,x:origin.x+(i+.5)*u.x,z:origin.z+(i+.5)*u.z,y:storey});
  else create({...wall,id:'continuous',type:'brickwall',w:6,angle,x:origin.x+3*u.x,z:origin.z+3*u.z,y:storey});
  const aim=(cell,side=1,offset=0)=>{
   const x=origin.x+(cell+.5+offset)*u.x,z=origin.z+(cell+.5+offset)*u.z;
   c.cam.position.set(x+side*3*n.x,storey+1.55,z+side*3*n.z);
   return c.aimInsertedWindow({...win,id:'next'},new T.Vector3(-side*n.x,0,-side*n.z),10);
  };
  // Start with two separated panes, then target every remaining module.
  for(const cell of [0,2,1,5,3,4]){
   const d=aim(cell,cell%2===0?1:-1,.08);
   assert.ok(d?.snapped,segmented+' '+angle+' '+cell);
   assert.equal(c.windowPlacementIssue(d),'',segmented+' '+angle+' '+cell);
   near(d.x,origin.x+(cell+.5)*u.x);near(d.z,origin.z+(cell+.5)*u.z);
   const rec={...d,id:'placed'+cell};create(rec);c.queueWindowSync(rec);
   assert.equal(c.windowPlacementValid(aim(cell)),false,'existing opening must remain occupied');
  }
  assert.equal(c.movableItems.filter(i=>i.buildType==='windowinsert').length,6);
  assert.ok(c.movableItems.filter(i=>i.buildType==='brickwall').every(i=>i.windowAttached));
 }
});

test('batched wall render geometry opens and restores window holes without altering neighboring records',async()=>{
 const {createStaticBatches}=await import('../frontend/static-batches.js');
 const c=renderContext(),scene=new T.Scene(),batcher=createStaticBatches(T),cache=new Map();
 c.buildMaterial=color=>{if(!cache.has(color))cache.set(color,new T.MeshStandardMaterial({color}));return cache.get(color)};
 const make=rec=>{
  const m=c.makeBuildModel(rec),item={id:rec.id,rec,custom:true,buildType:rec.type,group:m.group,parts:m.parts};
  item.group.position.set(rec.x,rec.y,rec.z);item.group.rotation.y=rec.angle;scene.add(item.group);c.movableItems.push(item);batcher.track(item);return item;
 };
 Object.assign(c,{movableItems:[],lotAt:()=>({id:'mine'}),markPetDirty:()=>{},disposeBuildGeometry:()=>{},serializeBuild:i=>i.rec,staticBatches:batcher,trackStaticItem:i=>batcher.track(i)});
 vm.runInContext(html.slice(html.indexOf('let windowSyncBatch=0;'),html.indexOf('function currentWindowWalls')),c);
 const a=make(wall),neighbor=make({...wall,id:'neighbor',x:1}),otherParts=neighbor.parts;
 const rayHits=x=>{
  const raycaster=new T.Raycaster(new T.Vector3(x,1.5,4),new T.Vector3(0,0,-1),0,10);
  return raycaster.intersectObjects(batcher.raycastRoots(raycaster.ray,10)).length;
 };
 batcher.flush();assert.equal(batcher.stats().batches,1);assert.ok(rayHits(.15));
 const w=make(win);c.queueWindowSync(win);batcher.flush();
 assert.equal(rayHits(.15),0,'opaque wall and batch must have a matching hole through the glass');
 assert.ok(rayHits(1));assert.equal(neighbor.parts,otherParts);
 batcher.untrack(w);w.group.removeFromParent();c.movableItems.splice(c.movableItems.indexOf(w),1);c.queueWindowSync(w.rec);
 batcher.flush();assert.ok(rayHits(.15));assert.equal(batcher.stats().instances,2);
 assert.equal(a.parts.length,1);assert.equal(neighbor.parts,otherParts);
});

test('a door frame cuts brick and collision at a shallow joint and moving it restores the wall',()=>{
 const c=renderContext(),scene=new T.Group(),brick={...wall,id:'brick',type:'brickwall',color:0xa75236};
 const door={...wall,id:'door',type:'door',x:.96};
 const m=c.makeBuildModel(brick),host={id:brick.id,rec:brick,custom:true,buildType:brick.type,group:m.group,parts:m.parts};
 const opening={id:door.id,rec:door,custom:true,buildType:door.type,group:new T.Group()};
 scene.add(host.group);
 Object.assign(c,{movableItems:[host,opening],lotAt:()=>({id:'mine'}),markPetDirty:()=>{},disposeBuildGeometry:()=>{},serializeBuild:i=>i.rec});
 vm.runInContext(html.slice(html.indexOf('let windowSyncBatch=0;'),html.indexOf('function currentWindowWalls')),c);
 c.queueWindowSync(door);
 const bounds=new T.Box3().setFromObject(host.group);
 near(bounds.max.x,.46);
 near(Math.max(...host.parts.map(p=>p.max.x)),.46);
 opening.rec={...door,x:2};c.queueWindowSync(door,opening.rec);
 near(new T.Box3().setFromObject(host.group).max.x,.5);
 near(Math.max(...host.parts.map(p=>p.max.x)),.5);
});

test('framed openings clear only neighboring host pieces and never cut other frames',()=>{
 const door={...wall,type:'sliding',x:.94};
 const glass={...wall,type:'glasswall'};
 const railing={...wall,type:'glassrail',d:.09,h:1.05};
 for(const host of [glass,railing]){
  const [cut]=windows.frameWallCuts(host,[door]);assert.ok(cut);
  near(cut.l,.44);near(cut.t,host.h);
 }
 assert.deepEqual(windows.frameWallCuts({...door,x:0},[door]),[]);
 const integrated={...door,type:'window'};
 assert.equal(windows.frameWallCuts(wall,[integrated]).length,1);
 assert.deepEqual(windows.frameWallCuts(wall,[{...integrated,x:0}]),[]);
});
