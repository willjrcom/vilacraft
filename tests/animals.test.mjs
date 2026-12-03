import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../frontend/vendor/three.module.js?v=__BUILD_ID__';
import {ANIMAL_TYPES,createAnimalModel,releaseAnimalModel,animalAssetStats,animateAnimalRig,resetAnimalJoints} from '../frontend/animal-models.js';
import {chooseAnimalGoal,animalPause,animalPace} from '../frontend/animal-wander.js';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
const legacy={mutt:[.48,.93,1.25,0x222426,0x383334],golden:[.48,.93,1.25,0xce934c,0xe5b779],calico:[.36,.88,1.13,0xf1eee8,0xf1eee8],pointcat:[.36,.88,1.13,0xa99b88,0x362c2b],fatcat:[.52,.88,1.30,0x1f2123,0x222426]};
function create(type,extra={}){
 const m=html.match(new RegExp(' '+type+":\\{name:[^\\n]*?dims:\\[([^\\]]+)\\],color:(0x[0-9a-f]+)"));
 const [w,h,d,color,accent]=legacy[type]||[...m[1].split(',').map(Number),Number(m[2])];
 return createAnimalModel(type,{w,h,d,color,accent,legacy:!!legacy[type],...extra});
}
function random(seed){return ()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)}
test('every catalog species and original pet uses bounded, lightweight vertex-colored articulated geometry',()=>{
 assert.equal(ANIMAL_TYPES.length,28);
 for(const type of ANIMAL_TYPES){const a=create(type),box=new T.Box3().setFromObject(a.group),span=box.getSize(new T.Vector3());let triangles=0,meshes=0;
  assert.ok(a.head.children.length&&a.tail.children.length, type);
  if(!legacy[type]){assert.ok(Math.abs(box.min.y)<1e-5,type);assert.ok(span.x<=a.size.w+1e-5&&span.y<=a.size.h+1e-5&&span.z<=a.size.d+1e-5,type)}
  a.group.traverseVisible(o=>{if(!o.isMesh)return;meshes++;const g=o.geometry;assert.equal(g.type,'BufferGeometry');assert.ok(g.attributes.color&&g.attributes.normal);assert.ok(g.attributes.position.array.every(Number.isFinite));assert.ok(g.attributes.normal.array.every(Number.isFinite));triangles+=g.attributes.position.count/3;assert.equal(o.material.map,null);});
  assert.ok(triangles>250&&triangles<1500,`${type}: ${triangles}`);assert.ok(meshes<=18,`${type}: ${meshes}`);
  if(type==='golden')assert.equal(a.legs.length,3);else if(!a.aqua)assert.equal(a.legs.length,a.bird?2:4);
  releaseAnimalModel(a.group);
 }
 assert.equal(animalAssetStats().templates,0);
});
test('same species and appearance reuse geometry but have independent joints and ghost materials',()=>{
 const a=create('dog'),b=create('dog'),ghost=create('dog',{ghost:true});const geometry=a.head.getObjectByName('faceted-face').geometry;
 assert.equal(b.head.getObjectByName('faceted-face').geometry,geometry);assert.equal(ghost.head.getObjectByName('faceted-face').geometry,geometry);assert.notEqual(a.head,b.head);assert.equal(animalAssetStats().references,3);
 assert.notEqual(a.head.getObjectByName('faceted-face').material,ghost.head.getObjectByName('faceted-face').material);
 for(let i=0;i<30;i++)animateAnimalRig(a,1/30,{moving:true,speed:1});assert.ok(Math.abs(a.head.rotation.y)>.03);assert.equal(b.head.rotation.y,0);
 let disposed=0;geometry.addEventListener('dispose',()=>disposed++);releaseAnimalModel(ghost.group);ghost.previewMat.dispose();releaseAnimalModel(a.group);assert.equal(disposed,0);releaseAnimalModel(b.group);assert.equal(disposed,1);assert.equal(animalAssetStats().references,0);
});
test('gait, resting, head, tail and ears animate continuously and reset without leaving the body under the floor',()=>{
 for(const type of ['dog','cat','rabbit','horse','elephant','giraffe','cow','pig','turtle','whale','fish','shark','golden','goat','capybara','lion']){
  const a=create(type),angles=[],tail=[],heads=[];
  for(let i=0;i<90;i++){animateAnimalRig(a,1/30,{moving:true,speed:1,swimming:a.aqua});if(i%10===0){angles.push(a.legs[0]?.pivot.rotation.x??a.fins[0].rotation.z);tail.push(a.tail.rotation.x+a.tail.rotation.y);heads.push(a.head.rotation.y)}}
  assert.ok(Math.max(...angles)-Math.min(...angles)>.10,type);assert.ok(Math.max(...tail)-Math.min(...tail)>.1,type);assert.ok(Math.max(...heads)-Math.min(...heads)>.1,type);
  for(let i=0;i<100;i++)animateAnimalRig(a,1/30,{resting:true});const box=new T.Box3().setFromObject(a.group);
  assert.ok(box.min.y>=-.05*a.size.h-.035,`${type} resting floor ${box.min.y}`);
  if(!a.aqua&&!a.bird&&type!=='turtle')assert.ok(a.restAmount>.95);
  resetAnimalJoints(a);assert.equal(a.rig.position.y,0);assert.equal(a.head.rotation.y,0);assert.ok(a.legs.every(l=>l.pivot.rotation.x===0));releaseAnimalModel(a.group);
 }
});
test('random exploration chooses many new reachable targets, rejects a wall even if its far side is safe, and stops when trapped',()=>{
 const r=random(42),pos={x:0,z:0},goals=[];
 for(let i=0;i<32;i++){const goal=chooseAnimalGoal(pos,(x,z)=>x>=-2&&x<=2&&z>=-3&&z<=3&&!(x>.7&&x<.95),{random:r,min:.5,max:3,attempts:50,spacing:.1});assert.ok(goal);assert.ok(goal.x<.7);goals.push(goal)}
 assert.ok(new Set(goals.map(g=>`${g.x.toFixed(1)},${g.z.toFixed(1)}`)).size>25);
 assert.equal(chooseAnimalGoal(pos,(x,z)=>z<.2||z>.8,{random:()=>0,min:2,max:2,attempts:3,spacing:.1}),null);
 assert.equal(chooseAnimalGoal(pos,()=>false,{random:r}),null);
 const pauses=Array.from({length:60},()=>animalPause(r));assert.deepEqual(new Set(pauses.map(p=>p.state)),new Set(['rest','sniff','idle']));assert.ok(pauses.every(p=>p.seconds>0));assert.equal(animalPause(()=>0,{aquatic:true}).state,'idle');assert.ok(animalPace('turtle',.2)<animalPace('dog',.56));
});
test('world uses dynamic exploration on the simulation leader and guards pool and lounge transitions',()=>{
 assert.match(html,/if\(!authoritative\)\{/);assert.match(html,/chooseAnimalGoal\(p,valid/);assert.match(html,/if\(i\.animalWait===0&&plans<2\)/);assert.doesNotMatch(html,/function goldenPosition\(/);
 assert.match(html,/pos\.x-deckEntrance\.x,pos\.z-deckEntrance\.z\)<=\.95/);assert.match(html,/position\.x-nearSeat\.x,p\.root\.position\.z-nearSeat\.z\)<=\.95/);
 assert.match(html,/if\(!p\.grid\[target\]\)\{p\.route=\[\]/);assert.match(html,/customPoolAt\(x,z,radius\)/);assert.match(html,/if\(lastLeader!==null&&isSimLeader\(\)\)adoptPetAuthority\(\)/);
});

test('golden swims to multiple random targets, exits only at the entrance and later returns',async()=>{
 const {runInNewContext}=await import('node:vm');
 const r=random(17),math=Object.create(Math);math.random=r;
 const poolEntrance={x:5.54,z:7.62},deckEntrance={x:5.23,z:7.62},swimY=-.54,deckY=.052,goals=new Set();
 const a=create('golden');Object.assign(a,{angle:0,swimState:'swim',swimRemaining:25,swimming:true,route:[],wait:0,grid:[],speed:1.12});a.root.position.set(poolEntrance.x,swimY,poolEntrance.z);
 const ctx={T,Math:math,X:x=>x*.01,Z:z=>z*.01,swimY,deckY,poolEntrance,deckEntrance,petLargeGrid:[],petNearest:()=>1,petTurn(p,angle){p.angle=angle},goldenWaterEffects(){},animateAnimalRig,petHomeRoute(p){p.route=[1];return true},animateLand(p,dt){if(p.route.length){p.root.position.set(deckEntrance.x,deckY,deckEntrance.z);p.route=[]}else p.root.position.x=deckEntrance.x-1.4},p:a};
 const source=html.slice(html.indexOf('function goldenTransition('),html.indexOf('function goldenWaterEffects('))+html.slice(html.indexOf('function animateGolden('),html.indexOf('// Separate navigation maps'));
 runInNewContext(source+';globalThis.step=()=>animateGolden(p,.05)',ctx);
 const states=new Set();let hasLeft=false,returned=false;
 for(let i=0;i<3500;i++){ctx.step();states.add(a.swimState);if(a.swimState==='land')hasLeft=true;if(hasLeft&&a.swimState==='swim')returned=true;if(a.swimming&&a.swimGoal)goals.add(`${a.swimGoal.x.toFixed(2)},${a.swimGoal.z.toFixed(2)}`);if(a.swimState==='climb-out')assert.ok(a.root.position.x>=deckEntrance.x-.01&&a.root.position.x<=poolEntrance.x+.01)}
 assert.ok(hasLeft&&returned);assert.ok(goals.size>8);for(const s of ['swim','exit-approach','climb-out','land','return-pool','enter'])assert.ok(states.has(s),s);
 // A route interrupted by a new obstacle can't trigger a long-distance jump.
 a.root.position.set(0,deckY,0);a.swimState='return-pool';a.route=[];ctx.petHomeRoute=()=>false;ctx.step();assert.equal(a.swimState,'land');assert.equal(a.root.position.x,0);
 releaseAnimalModel(a.group);
});

test('lion eyes sit on the exposed skull and the mane does not hide its face',()=>{
 const a=create('lion');a.group.updateMatrixWorld(true);
 const meshes=[];a.head.traverseVisible(o=>{if(o.isMesh)meshes.push(o)});
 for(const eye of a.eyes){
  const p=eye.getWorldPosition(new T.Vector3()),out=new T.Vector3(0,0,1).transformDirection(eye.matrixWorld);
  const hit=new T.Raycaster(p.clone().addScaledVector(out,2),out.clone().negate()).intersectObjects(meshes,false)[0];
  assert.equal(hit?.object,eye.getObjectByName('iris'));
 }
 releaseAnimalModel(a.group);
});
test('chicken, rooster and chick walk, peck and flutter with individual articulated wings',()=>{
 for(const species of ['chicken','rooster','chick']){
  const a=create(species),pitch=[],flap=[],steps=[];
  for(let i=0;i<160;i++){
   animateAnimalRig(a,1/30,{moving:i<40,speed:.45,sniffing:i>=40});
   if(i<40)steps.push(a.legs[0].pivot.rotation.x);else pitch.push(a.head.rotation.x);
   flap.push(a.wings[0].rotation.z);
  }
  assert.ok(Math.max(...steps)-Math.min(...steps)>.2,species);
  assert.ok(Math.max(...pitch)-Math.min(...pitch)>.25,species);
  assert.ok(Math.max(...flap)-Math.min(...flap)>.1,species);
  assert.equal(a.legs.length,2);assert.equal(a.wings.length,2);
  releaseAnimalModel(a.group);
 }
});
test('new animals are catalogued and recognized by the authoritative server',()=>{
 const serverCatalog=readFileSync(new URL('../backend/catalog.go',import.meta.url),'utf8');
 const serverWorld=readFileSync(new URL('../backend/world.go',import.meta.url),'utf8');
 for(const species of ['rooster','chick','goat','capybara']){
  assert.ok(ANIMAL_TYPES.includes(species));assert.match(html,new RegExp(' '+species+':'));
  assert.ok(serverCatalog.includes('"'+species+'"'));assert.ok(serverWorld.includes('"'+species+'"'));
  assert.ok(animalPace(species,.8)>0);
 }
});
