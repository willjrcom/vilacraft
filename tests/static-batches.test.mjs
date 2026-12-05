import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../frontend/vendor/three.module.js';
import {createStaticBatches} from '../frontend/static-batches.js';
import {readFileSync} from 'node:fs';

const cube=new T.BoxGeometry(1,1,1);
const mat=new T.MeshStandardMaterial({color:0xd6bfa1});
const glass=new T.MeshStandardMaterial({transparent:true,opacity:.4,depthWrite:false});
const identity=new T.Matrix4();
const scenario=()=>{const scene=new T.Scene(),lot=new T.Group();scene.add(lot);return {scene,lot,batches:createStaticBatches(T)}};
function make(parent,x,z,y=0,{material=mat,geometry=cube,count=1,angle=0,held=false,type='floor',shadow=true}={}){
 const group=new T.Group(),mesh=new T.InstancedMesh(geometry,material,count);
 for(let i=0;i<count;i++)mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(i*.10,.05,0).scale(new T.Vector3(1,.1,1)));
 mesh.castShadow=mesh.receiveShadow=shadow;group.add(mesh);group.position.set(x,y,z);group.rotation.y=angle;parent.add(group);
 return {id:'item-'+group.id,custom:true,buildType:type,group,mesh,held,parts:[{min:new T.Vector3(-.5,0,-.5),max:new T.Vector3(.5,.1,.5)}]};
}
const rendered=scene=>{const meshes=[];scene.traverseVisible(o=>{if(o.isMesh)meshes.push(o)});return meshes};
const roots=(s,x,z)=>s.batches.raycastRoots(new T.Ray(new T.Vector3(x,8,z),new T.Vector3(0,-1,0)),12);
const hits=(s,x,z)=>new T.Raycaster(new T.Vector3(x,8,z),new T.Vector3(0,-1,0),0,12).intersectObjects(roots(s,x,z),true);
test('100 neighboring tiles become one draw group without changing item ids or collision records',()=>{
 const s=scenario(),items=[];
 for(let z=0;z<10;z++)for(let x=0;x<10;x++)items.push(make(s.lot,x+.5,z+.5));
 const ids=items.map(i=>i.id),parts=items.map(i=>i.parts);
 assert.equal(rendered(s.scene).length,100);
 for(const i of items)s.batches.track(i);
 s.batches.flush();
 assert.deepEqual(s.batches.stats(),{items:100,regions:1,batches:1,instances:100,pending:0});
 assert.equal(rendered(s.scene).length,1);assert.equal(s.lot.children.length,1);
 assert.deepEqual(items.map(i=>i.id),ids);assert.deepEqual(items.map(i=>i.parts),parts);
 assert.ok(hits(s,5.5,6.5).length);assert.equal(hits(s,12,12).length,0);
 const instance=rendered(s.scene)[0];s.batches.flush();assert.equal(rendered(s.scene)[0],instance);
});
test('individual pickup, rotate, move, return and removal preserve exact transforms and leave holes',()=>{
 const s=scenario(),a=make(s.lot,.5,.5),b=make(s.lot,1.5,.5);
 for(const i of [a,b])s.batches.track(i);s.batches.flush();
 s.batches.untrack(a);a.held=true;a.group.removeFromParent();s.scene.add(a.group);a.group.position.set(8,4,8);s.batches.flush();
 assert.equal(s.batches.stats().instances,1);assert.equal(a.group.children[0],a.mesh);
 assert.equal(hits(s,.5,.5).length,0);assert.ok(hits(s,1.5,.5).length);
 a.held=false;a.group.position.set(3.5,0,2.5);a.group.rotation.y=Math.PI/2;
 s.lot.add(a.group);s.batches.track(a);s.batches.flush();
 const mesh=rendered(s.scene)[0],m=new T.Matrix4();mesh.getMatrixAt(1,m);
 a.mesh.getMatrixAt(0,identity);a.group.updateMatrix();
 assert.ok(m.elements.every((v,i)=>Math.abs(v-a.group.matrix.clone().multiply(identity).elements[i])<1e-6));
 assert.ok(hits(s,3.5,2.5).length);assert.equal(hits(s,.5,.5).length,0);
 s.batches.untrack(a);a.group.removeFromParent();s.batches.flush();
 assert.equal(hits(s,3.5,2.5).length,0);assert.equal(s.batches.stats().instances,1);
 s.batches.untrack(b);b.group.removeFromParent();s.batches.flush();
 assert.equal(s.lot.children.length,0);assert.deepEqual(s.batches.stats(),{items:0,regions:0,batches:0,instances:0,pending:0});
});
test('material, shadow state, transparency, floor, region and plot boundaries are respected',()=>{
 const s=scenario(),secondLot=new T.Group();s.scene.add(secondLot);
 const blue=new T.MeshStandardMaterial({color:0x123456});
 const items=[make(s.lot,1,1)];
 items.push(make(s.lot,2,1),make(s.lot,3,1,0,{material:blue}),make(s.lot,4,1,0,{shadow:false}),
  make(s.lot,1,1,3),make(s.lot,17,1),make(secondLot,1,1),make(s.lot,5,1,0,{material:glass}));
 for(const i of items)s.batches.track(i);s.batches.flush();
 assert.equal(s.batches.stats().items,7);assert.equal(s.batches.stats().regions,4);
 assert.equal(s.batches.stats().batches,6);assert.equal(s.batches.stats().instances,7);
 assert.equal(items.at(-1).group.children[0],items.at(-1).mesh);
 s.lot.visible=false;assert.equal(rendered(s.scene).length,1);
 assert.equal(roots(s,2,1).length,0);
});
test('visibility filters and remote carry restore source meshes and only rebuild changed regions',()=>{
 const s=scenario(),a=make(s.lot,1,1),b=make(s.lot,2,1),c=make(s.lot,20,1);
 for(const i of [a,b,c])s.batches.track(i);s.batches.flush();
 const region=rendered(s.scene).find(m=>m.boundingBox.min.x>15);let version=region.instanceMatrix.version;
 s.batches.setVisible(a,false);s.batches.flush();
 assert.equal(s.batches.stats().instances,2);assert.equal(hits(s,1,1).length,0);
 s.batches.setVisible(a,true);s.batches.flush();assert.ok(hits(s,1,1).length);
 s.batches.untrack(b);b.remoteHeld=true;b.group.visible=false;const copy=b.group.clone();copy.visible=true;
 assert.equal(copy.children.length,1);s.batches.flush();assert.equal(hits(s,2,1).length,0);
 b.remoteHeld=false;b.group.visible=true;s.batches.track(b);s.batches.flush();assert.ok(hits(s,2,1).length);
 assert.equal(region.instanceMatrix.version,version);
});
test('complex multi-part geometry combines without combining shapes, and transparent portions stay independent',()=>{
 const s=scenario(),a=make(s.lot,1,1,0,{count:25}),b=make(s.lot,2,1,0,{count:25});
 const pane=new T.Mesh(cube,glass);a.group.add(pane);
 for(const i of [a,b])s.batches.track(i);s.batches.flush();
 assert.equal(s.batches.stats().instances,50);assert.equal(s.batches.stats().batches,1);
 assert.deepEqual(a.group.children,[pane]);
 s.batches.untrack(a);assert.ok(a.group.children.includes(a.mesh));assert.ok(a.group.children.includes(pane));
});
test('equivalent procedural roof or grass geometry shares a batch whose lifetime is independent',()=>{
 const s=scenario();s.batches=createStaticBatches(T,{geometryKey:(mesh,item)=>item.buildType});
 const a=make(s.lot,1,1,0,{geometry:cube.clone(),type:'gable'}),b=make(s.lot,2,1,0,{geometry:cube.clone(),type:'gable'});
 for(const i of [a,b])s.batches.track(i);s.batches.flush();const m=rendered(s.scene)[0];
 assert.equal(m.count,2);assert.notEqual(m.geometry,a.mesh.geometry);
 s.batches.untrack(a);a.group.removeFromParent();a.mesh.geometry.dispose();s.batches.flush();assert.equal(m.count,1);
 let disposed=0;m.geometry.addEventListener('dispose',()=>disposed++);
 s.batches.untrack(b);b.group.removeFromParent();s.batches.flush();assert.equal(disposed,1);
});
test('animated doors, animals, signs and held previews are excluded',()=>{
 const s=scenario(),items=Array.from({length:4},(_,i)=>make(s.lot,i,1));
 items[0].group.userData.doorRig={};items[1].animal=true;items[2].group.userData.signFace={};items[3].held=true;
 for(const i of items)s.batches.track(i);s.batches.flush();
 assert.equal(s.batches.stats().items,0);assert.equal(rendered(s.scene).length,4);
});
test('30 lots with 100 tiles each use 30 independent render groups and cull distant lots',()=>{
 const s=scenario(),lots=Array.from({length:30},()=>new T.Group());
 for(const lot of lots){s.scene.add(lot);for(let z=0;z<10;z++)for(let x=0;x<10;x++)s.batches.track(make(lot,x+.5,z+.5))}
 s.batches.flush();assert.equal(s.batches.stats().items,3000);assert.equal(s.batches.stats().batches,30);
 for(const lot of lots.slice(3))lot.visible=false;assert.equal(rendered(s.scene).length,3);
});
test('editor integrates batch lifecycle before original mesh operations and scene draws',()=>{
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 assert.match(html,/function positionItem\(item,pos\)\{if\(item.custom\)staticBatches.untrack\(item\)/);
 assert.match(html,/staticBatches.untrack\(item\);heldItem=item/);
 assert.match(html,/staticBatches.untrack\(item\);const model=makeBuildModel\(panel,false,cuts\)/);
 assert.match(html,/staticBatches.untrack\(i\);i.group.removeFromParent\(\)/);
 assert.match(html,/staticBatches.untrack\(item\);const mesh=cloneCarryModel/);
 assert.match(html,/staticBatches.raycastRoots\(ray,prankRay.far\)/);
 assert.match(html,/staticBatches.flush\(\);r.render\(scene,camera\)/);
});

test('actual game model generators batch repeated tiles, walls, roofs, fences, ripados, counters and furniture',async()=>{
 const vm=await import('node:vm'),{drawPiece}=await import('../frontend/models/index.js'),{roofPrism}=await import('../frontend/roof-geometry.js');
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 const catalogSource=html.match(/const catalog=\{\n[\s\S]*?\n\};/)[0];
 const floorTypes=new Set(['woodfloor','deck','tilefloor','stonefloor','path','grassfloor']);
 const materialCache=new Map(),buildMaterial=(color,finish='')=>{
  const key=[color,finish].join(':');if(!materialCache.has(key))materialCache.set(key,new T.MeshStandardMaterial({color}));
  return materialCache.get(key);
 };
 const context=vm.createContext({T,STAIR_RUN_METRES:5,drawPiece,roofPrism,unitCube:cube,FLOOR_SURFACE_THICKNESS:.025,isLevelFloor:type=>floorTypes.has(type),buildMaterial,material:buildMaterial,buildGlass:glass,FENCE_UNIT:1});
 const windows=await import('../frontend/window-inserts.js');Object.assign(context,windows);
 vm.runInContext(catalogSource+'\n'+html.slice(html.indexOf('function makeBuildModel('),html.indexOf('const buildGlass='))+'\nthis.catalog=catalog;',context);
 for(const type of ['woodfloor','tilefloor','grassfloor','wall','brickwall','cover','gable','shedroof','roofmetal','glassroof','fencewood','fencemetal','partition','counter','countermodule','kitchensink','bathvanity','sofa','chair','table']){
  const s=scenario();s.batches=createStaticBatches(T,{geometryKey(mesh,item){
   const data=item.group.userData;return [data.roofGeometry,data.grassGeometry].includes(mesh.geometry)?type:mesh.geometry.uuid;
  }});
  const c=context.catalog[type];assert.ok(c,type);const [w,h,d]=c.dims,items=[];
  for(let i=0;i<4;i++){const rec={type,w,h,d,color:c.color,angle:i%2*Math.PI/2},model=context.makeBuildModel(rec);
   const item={id:type+i,buildType:type,group:model.group,parts:model.parts};item.group.position.set(2+i*3,0,2);item.group.rotation.y=rec.angle;s.lot.add(item.group);items.push(item);
  }
  s.scene.updateMatrixWorld(true);const before=new T.Box3().setFromObject(s.lot),meshCount=rendered(s.scene).length;
  const partCount=items.map(i=>i.parts.length);
  for(const i of items)s.batches.track(i);s.batches.flush();s.scene.updateMatrixWorld(true);
  const after=new T.Box3().setFromObject(s.lot),delta=before.min.distanceTo(after.min)+before.max.distanceTo(after.max);
  assert.ok(delta<1e-4,type+' bounds changed: '+delta);
  assert.ok(rendered(s.scene).length<meshCount,type+' did not batch');
  assert.deepEqual(items.map(i=>i.parts.length),partCount,type);
 }
});


test('raycast rejects distant regions before updating individual mesh transforms',()=>{
 const s=scenario();
 for(let i=0;i<30;i++)s.batches.track(make(s.lot,i*32+.5,.5));
 s.batches.flush();
 const meshes=rendered(s.scene);let updates=0;
 for(const mesh of meshes){const original=mesh.updateWorldMatrix;mesh.updateWorldMatrix=function(...args){updates++;return original.apply(this,args)}}
 assert.equal(roots(s,.5,.5).length,1);
 assert.equal(updates,1);
 assert.equal(roots(s,16,.5).length,0);
 assert.equal(updates,1);
});

test('removing the last item with multiple meshes in one batch preserves other batches in its region',()=>{
 const s=scenario(),item=make(s.lot,1,1);
 const secondMesh=item.mesh.clone();secondMesh.position.x=2;item.group.add(secondMesh);
 const neighbor=make(s.lot,6,1,0,{shadow:false});
 for(const entry of [item,neighbor])s.batches.track(entry);
 s.batches.flush();
 const unaffected=rendered(s.scene).find(mesh=>!mesh.castShadow);
 const version=unaffected.instanceMatrix.version;
 assert.equal(s.batches.stats().instances,3);
 s.batches.untrack(item);
 assert.deepEqual(item.group.children,[item.mesh,secondMesh]);
 item.group.removeFromParent();s.batches.flush();
 assert.deepEqual(rendered(s.scene),[unaffected]);
 assert.equal(unaffected.instanceMatrix.version,version);
 assert.equal(hits(s,3,1).length,0);
 assert.ok(hits(s,6,1).length);
});
