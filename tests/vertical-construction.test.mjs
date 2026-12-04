import {drawPiece} from '../frontend/models/index.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as T from '../frontend/vendor/three.module.js?v=__BUILD_ID__';
import * as snap from '../frontend/construction-snap.js';
import {thirdPersonOrbit} from '../frontend/camera-orbit.js';
import {stairGeometry,stairPort,stairSnapCandidates,stairWallCandidates,STAIR_RUN_METRES} from '../frontend/stairs.js';
import {drawMinimap,MAP_COLORS,plotStatus} from '../frontend/minimap.js';
import {characterFilesForOutfit} from '../frontend/character-models.js';
import {createFacade} from '../frontend/facade-render.js';
import {frontage,normalizeFacade,gateMotion,GATE_STYLES} from '../frontend/facade.js';
import {createLots} from '../frontend/village-layout.js';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
const cut=(a,b)=>{const i=html.indexOf('function '+a+'('),j=html.indexOf('function '+b+'(',i);assert.ok(i>=0&&j>i);return html.slice(i,j)};
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
const extent=(w,d,a)=>({x:Math.abs(Math.cos(a))*w+Math.abs(Math.sin(a))*d,z:Math.abs(Math.cos(a))*d+Math.abs(Math.sin(a))*w});
const d={type:'buildstairs',x:0,z:0,y:0,w:1,d:4,h:2.83,angle:0,color:0x9d7958};
test('third-person orbit reacts to vertical input and clips against terrain or obstacles',()=>{
 const t={x:0,y:1.12,z:0},mid=thirdPersonOrbit(t,0,0,3.2),above=thirdPersonOrbit(t,0,-.7,3.2),below=thirdPersonOrbit(t,0,.4,3.2);
 assert.ok(above.y>mid.y&&below.y<mid.y);
 const left=thirdPersonOrbit(t,Math.PI/2,0,3.2);near(left.z,0);assert.ok(left.x>3);
 const floor=thirdPersonOrbit(t,0,1.4,3.2,p=>p.y<.10);assert.ok(floor.y>=.1&&floor.distance<3.2);
 const blocked=thirdPersonOrbit(t,0,-.8,3.2,p=>p.y>1.8);assert.ok(blocked.y<1.8&&blocked.distance<1.1);
 assert.match(html,/thirdPersonOrbit\(target,yaw,pitch/);
});
test('every stair variant has short physical risers, rails and correctly rotated ports',()=>{
 for(const type of snap.stairTypes){
  const r={...d,type,w:type==='stairsl'?3:1,d:type==='stairsl'?3:4};
  const {steps,rails}=stairGeometry(r);assert.ok(rails.length>=2);
  let last=0;for(const s of steps){assert.ok(s.top-last<=.19+1e-8);assert.ok(s.w>0&&s.d>0);last=s.top}near(last,d.h);
  const upper=stairPort({...r,angle:Math.PI/2},'upper');near(upper.y,r.h);near(upper.dx,type==='stairsl'?0:1);near(upper.dz,type==='stairsl'?-1:0);
  assert.ok(snap.gridTypes.has(type));assert.match(html,new RegExp(type+":\\{name:[^\\n]+cat:'stairs'"));
 }
});
test('stairs snap exactly to slab edges at actual heights, from different directions and floor levels',()=>{
 const slab={l:-1,r:1,t:2,b:4,top:3.017};
 const dir={x:0,y:1.497/5,z:4.983/5}; // looking towards the front edge from below
 for(const type of snap.stairTypes){
  const rec={...d,type,w:type==='stairsl'?3:1,d:type==='stairsl'?3:4};
  const candidates=stairSnapCandidates(rec,[slab],{x:0,y:1.52,z:-3},dir,10,()=>.044);
  assert.ok(candidates.length,type);
  const best=candidates[0],p=stairPort(best,'upper');near(p.y,slab.top);near(p.z,slab.t);near(p.dz,1);near(best.y,.044);
 }
 const higher={...slab,top:6.12};
 const candidates=stairSnapCandidates(d,[higher],{x:0,y:4.5,z:-3},{x:0,y:.308,z:.951},10,()=>3.05);
 assert.ok(candidates.length);near(candidates[0].h,3.07);
 assert.deepEqual(stairSnapCandidates({...d,h:2.65},[slab],{x:0,y:1.52,z:-3},dir,10,()=>0,{resize:false}),[],'legacy stair cannot be silently stretched beyond step tolerance');
});
test('real stair meshes allow walking up and down without jumping, with a landing and rail collisions',()=>{
 const c={T,stairGeometry,isLevelFloor:type=>snap.floorTypes.has(type),FLOOR_SURFACE_THICKNESS:snap.FLOOR_SURFACE_THICKNESS,unitCube:new T.BoxGeometry(1,1,1),catalog:Object.fromEntries([...snap.stairTypes].map(type=>[type,{cat:'stairs'}])),buildMaterial:color=>new T.MeshStandardMaterial({color}),buildGlass:new T.MeshStandardMaterial({transparent:true}),rotatedExtent:extent,doorCollisionParts:()=>false,
  activeItemCollision:()=>true,itemNearPoint:()=>true,PLAYER_BODY:1.38,STEP_HEIGHT:.255,condo:{l:-20,r:20,t:-20,b:20},playerGround:()=>0,swimmingAt:()=>null,crouched:false,LOW_BODY:1,CROUCH_BODY:1.1,bodyHeightAt:()=>1.52,stairHeadroom:()=>Infinity,structureBands:()=>[],levelAt:()=>0,stairAt:()=>false};
 c.drawPiece=drawPiece;vm.createContext(c);vm.runInContext(cut('makeBuildModel','cleanFacades') .split('const buildGlass=')[0]+cut('itemParts','markPetBounds')+cut('navigationStep','updateWalkLocation'),c);
 c.wallBlocked=c.furnitureBlocked;c.surfaceSupport=(x,z,limit)=>c.furnitureSupport(x,z,0,limit);
 for(const type of snap.stairTypes){
  const rec={...d,type,w:type==='stairsl'?3:1,d:type==='stairsl'?3:STAIR_RUN_METRES},model=c.makeBuildModel(rec);
  c.movableItems=[{parts:model.parts,group:model.group,yaw:0,buildType:type}];
  const turn=type==='stairsl',start=turn?{x:-1,z:-1.75}:{x:0,z:-STAIR_RUN_METRES/2-.25},path=[];
  for(let z=start.z;z<=(turn?1:STAIR_RUN_METRES/2-.01);z+=.025)path.push({x:start.x,z});
  if(turn)for(let x=-1;x<=1.49;x+=.025)path.push({x,z:1});
  let state={...start,absoluteY:0,grounded:true,level:0};
  const move=pt=>{const result=c.navigationStep(state,pt.x,pt.z);assert.ok(result,`${type} blocked at ${JSON.stringify(pt)} feet=${state.absoluteY}`);state={...result,absoluteY:result.absolute};};
  path.forEach(move);near(state.absoluteY,rec.h);
  path.reverse().forEach(move);near(state.absoluteY,0);
  assert.ok(c.furnitureBlocked(turn?-1.45:-.45,turn?-.9:-1.65,.3,1.38),'rail is solid');
 }
});
test('minimap identifies own lot, houses, claimed and free plots; draws real remote positions',()=>{
 assert.equal(plotStatus({owner:'me'},'me',true),'own');assert.equal(plotStatus({owner:'other'},'me',true),'built');
 assert.equal(plotStatus({owner:'other'},'me',false),'claimed');assert.equal(plotStatus({},'me',false),'free');
 const calls=[],c=new Proxy({}, {get:(o,k)=>k==='measureText'?s=>({width:s.length*8}):(...args)=>calls.push([k,...args]),set:(o,k,v)=>{calls.push([k,v]);return true}});
 const lots=[{id:'a',l:0,r:3,t:0,b:3},{id:'b',l:3,r:6,t:0,b:3},{id:'c',l:6,r:9,t:0,b:3},{id:'d',l:9,r:12,t:0,b:3}];
 drawMinimap(c,290,200,{bounds:{l:0,r:12,t:0,b:3},roads:[],lots,states:new Map([['a',{owner:'me'}],['b',{owner:'other'}],['c',{owner:'other'}]]),playerId:'me',built:new Set(['a','b']),players:[{x:1,z:2},{x:5,z:2}],self:{x:7,z:1,yaw:.4}});
 for(const key of ['own','built','claimed','free','player','self'])assert.ok(calls.some(c=>c[0]==='fillStyle'&&c[1]===MAP_COLORS[key]),key);
 assert.equal(calls.filter(c=>c[0]==='arc').length,4);assert.ok(calls.some(c=>c[0]==='fillText'&&c[1]==='Online 2'));
});
test('opening gate leaves are passable while fixed walls and posts remain solid',()=>{
 const lot=createLots()[0],front=frontage(lot),agent={x:front.center,y:0,z:front.z};
 for(const [key,style] of Object.entries(GATE_STYLES)){
  const m=createFacade(lot,normalizeFacade({gate:key})),n=gateMotion(style.kind,0,front).length;if(!n)continue;
  assert.ok(m.solids.every(s=>!s.passable));m.update([agent],.016);
  assert.ok(m.solids.slice(-n).every(s=>s.passable));assert.ok(m.solids.slice(0,-n).every(s=>!s.passable));
  m.update([], .016);assert.ok(m.solids.every(s=>!s.passable));m.dispose();
 }
});
test('avatar startup requests only required models; wardrobe can still preload every outfit',()=>{
 assert.deepEqual(characterFilesForOutfit({sex:'male',shirt:'tee',pants:'jeans',hair:'short',shoes:'casual'}),['casual']);
 assert.deepEqual(characterFilesForOutfit({sex:'female',shirt:'tee',pants:'jeans',hair:'long',shoes:'casual'}),['casual','long']);
 assert.equal(characterFilesForOutfit(null).length,10);
 assert.match(html,/new Uint8Array\(petCols\*petRows\),petLargeGrid=new Uint8Array/);
 assert.match(html,/if\(!originalHouse\|\|!petMapsReady\)/);assert.match(html,/performance.now\(\)\+4/);
 assert.match(html,/wardrobeModel=makePlayerAvatar\(p,true\)/);
 assert.doesNotMatch(html,/id="buildHeightRow"/);
});

test('new stairs have an integer footprint and connect their entire upper edge to the aimed floor',()=>{
 assert.equal(STAIR_RUN_METRES,5);
 for(const type of snap.stairTypes){
  const turn=type==='stairsl';assert.match(html,new RegExp(type+":\\{[^\\n]+dims:\\["+(turn?"3,2.83,3":"1,2.83,STAIR_RUN_METRES")+"\\]"));
  const slab={l:-2.25,r:2.75,t:2.4,b:5.4,top:2.937};
  const rec={...d,type,w:turn?3:1,d:turn?3:STAIR_RUN_METRES};
  const options=stairSnapCandidates(rec,[slab],{x:.21,y:5,z:1.8},{x:0,y:-1,z:.4},10,()=>.014);
  assert.ok(options.length,type);const best=options[0],port=stairPort(best,'upper');
  near(port.z,slab.t);near(port.y,slab.top);near(port.x,slab.l+2.5);near(best.y,.014);
  assert.equal(best.w%1,0);assert.equal(best.d%1,0);
 }
});

test('aiming at the lower landing joins the same stairs to the upper slab',()=>{
 const rec={...d,d:5},lower={l:-1,r:1,t:-4,b:0,top:.08},upper={l:-1,r:1,t:5,b:7,top:2.95};
 const baseAt=(x,z)=>z<.001&&z>=-4?.08:0;
 for(const [origin,dir] of [[{x:-.5,y:1.6,z:-2},{x:0,y:-.7,z:1}],[{x:-.5,y:4.5,z:6},{x:0,y:-1,z:-.6}]]){
  const candidates=stairSnapCandidates(rec,[lower,upper],origin,dir,10,baseAt);
  assert.ok(candidates.some(c=>Math.abs(c.z-2.5)<1e-8&&Math.abs(c.y-.08)<1e-8&&Math.abs(c.h-2.87)<1e-8));
 }
 const wall={a:-1,b:0,c:-1,d:5,y:2.95,thickness:.2};
 const choices=stairWallCandidates(rec,wall,{along:2.5},{x:1,z:2.5},()=>.08);
 assert.ok(choices.some(c=>Math.abs(c.x+.4)<1e-8&&Math.abs(c.z-2.5)<1e-8&&Math.abs(c.y+c.h-2.95)<1e-8));
});

test('swing door has clearance at the jamb and its lintel meets the posts without overlap',()=>{
 const c=vm.createContext({T,catalog:{doorwhite:{doorStyle:'panel'}},buildMaterial:color=>new T.MeshStandardMaterial({color}),unitCube:new T.BoxGeometry(1,1,1)});
 vm.runInContext(cut('makeDoorLeaves','doorCollisionParts'),c);
 const group=new T.Group(),fixed=[];
 c.makeDoorLeaves(group,{type:'doorwhite',w:1,h:2.65,d:.18,color:0xf1eee6},null,(_x,y,_z,_w,h)=>fixed.push({y,h}));
 near(fixed[0].y+fixed[0].h,fixed[2].y);
 near(fixed[1].y+fixed[1].h,fixed[2].y);
 const rig=group.userData.doorRig,leaf=rig.leaves[0];
 const innerJamb=-.5+.065;
 for(const direction of [-1,1]){
  c.doorPose(rig,1,direction);
  near(Math.abs(leaf.pivot.rotation.y),Math.PI/2);
  const panelEdge=leaf.thickness*.52+.006;
  assert.ok(leaf.hinge-panelEdge>innerJamb);
 }
});
