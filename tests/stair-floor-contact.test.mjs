import {drawPiece} from '../frontend/models/index.js';
import * as windowInserts from '../frontend/window-inserts.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as T from '../frontend/vendor/three.module.js?v=__BUILD_ID__';
import * as snap from '../frontend/construction-snap.js';
import * as stairs from '../frontend/stairs.js';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
const cut=(a,b)=>{const i=html.indexOf('function '+a+'('),j=html.indexOf('function '+b+'(',i);assert.ok(i>=0&&j>i);return html.slice(i,j)};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const extent=(w,d,a)=>({x:Math.abs(Math.cos(a))*w+Math.abs(Math.sin(a))*d,z:Math.abs(Math.sin(a))*w+Math.abs(Math.cos(a))*d});
const stair={type:'buildstairs',x:.59,z:2.5,y:0,w:1,d:5,h:2.865,angle:0,color:0x998877};
const wall={type:'brickwall',x:0,z:2.5,y:0,w:5,d:.18,h:2.65,angle:Math.PI/2,color:0xaa5533};
const slab={type:'cover',x:.5,z:5.5,y:2.65,w:1,d:1,h:.18,angle:0,color:0xbbbbbb};
const deck={type:'deck',x:.5,z:5.5,y:2.665,w:1,d:1,h:.2,angle:0,color:0xbb7744};
const surface={l:0,r:1,t:5,b:6,top:2.865};
const wallSegment={a:0,b:0,c:0,d:5,y:2.65,bottom:0,thickness:.18};
function context(){
 const catalog=Object.fromEntries([...snap.floorTypes,...snap.roofTypes,...snap.linearTypes,...snap.stairTypes,'raisedfloor'].map(type=>[type,{cat:snap.stairTypes.has(type)?'stairs':snap.floorTypes.has(type)?'floors':'walls'}]));
 const c={...snap,...stairs,...windowInserts,T,catalog,unitCube:new T.BoxGeometry(1,1,1),buildMaterial:color=>new T.MeshStandardMaterial({color}),material:color=>new T.MeshStandardMaterial({color}),buildGlass:new T.MeshStandardMaterial({transparent:true}),rotatedExtent:extent,doorCollisionParts:()=>false,activeItemCollision:()=>true,itemNearPoint:()=>true,itemEnabled:i=>!i.held,PLAYER_BODY:1.38,EYE_HEIGHT:1.52,STEP_HEIGHT:.255,condo:{l:-20,r:20,t:-20,b:20},cam:{position:{x:3,y:1.52,z:2.5}},feetY:0,jumpY:0,playerGround:()=>0,buildSurface:()=>0,structureBands:()=>[],originalHouse:false,solariumMode:true,solids:[],movableItems:[],village:null,buildEditSource:null,inPool:()=>false,customPoolAt:()=>null,scale:.0335,lotAt:()=>({id:'a',l:-20,r:20,t:-20,b:20}),inHouse:()=>false,isLevelFloor:type=>snap.floorTypes.has(type),flatBuildSurface:type=>snap.floorTypes.has(type)||['cover','raisedfloor','roofmetal','glassroof'].includes(type),itemExtent:(i,a=i.held?i.holdingYaw:i.yaw)=>extent(i.size.x,i.size.z,a||0),structuralRecord:i=>({type:i.buildType,x:i.group.position.x,y:i.group.position.y,z:i.group.position.z,w:i.size.x,d:i.size.z,h:i.size.y,angle:i.yaw})};
 c.drawPiece=drawPiece;vm.createContext(c);vm.runInContext(cut('makeBuildModel','cleanFacades').split('const buildGlass=')[0]+cut('itemParts','markPetBounds')+cut('isFreestandingFurniture','findACDrop')+cut('fitsLot','buildPlacementValid'),c);
 c.add=rec=>{const m=c.makeBuildModel(rec);m.group.position.set(rec.x,rec.y,rec.z);m.group.rotation.y=rec.angle;const item={buildType:rec.type,custom:true,group:m.group,size:{x:rec.w,y:rec.h,z:rec.d},parts:m.parts,yaw:rec.angle};c.movableItems.push(item);return item};return c;
}
test('legacy and new coverings use a thin, separate render and collision layer above the unchanged slab',()=>{
 const c=context();const roof=c.add(slab),roofBounds=new T.Box3().setFromObject(roof.group);
 near(roofBounds.max.y,2.83);
 for(const type of snap.floorTypes)for(const height of [.05,.1,.2]){
  const rec={...deck,type,h:height,y:surface.top-height},item=c.add(rec),b=new T.Box3().setFromObject(item.group);
  assert.ok(Math.abs(b.max.y-surface.top)<1e-6,`${type} historic top`);assert.ok(Math.abs(b.min.y-(surface.top-snap.FLOOR_SURFACE_THICKNESS))<1e-6,`${type} bottom`);
  assert.ok(b.min.y>roofBounds.max.y+.009,`${type} visible layers must never intersect`);
  assert.ok(Math.abs(Math.min(...item.parts.map(p=>p.min.y+rec.y))-b.min.y)<1e-6,`${type} collision thickness`);
  assert.ok(Math.abs(Math.max(...item.parts.map(p=>p.max.y+rec.y))-b.max.y)<1e-6,`${type} collision top`);
 }
});
test('a slab snap moves by half a wall thickness, not by a full grid block, and remains walkable',()=>{
 const c=context();c.add(wall);c.add(slab);c.add(deck);
 const grid={...stair,x:.5};assert.equal(c.stairPlacementValid(grid),false,'centred grid intersects brick wall');
 const choices=stairs.stairSideSnapCandidates([grid],[wallSegment],[surface],()=>0);
 assert.equal(choices.length,1);const chosen=choices[0];near(chosen.x,.59);near(chosen.x-chosen.w/2,.09);near(chosen.z,2.5);near(stairs.stairPort(chosen,'upper').z,5);near(stairs.stairPort(chosen,'upper').y,2.865);
 assert.ok(c.stairPlacementValid(chosen),'flush placement beside wall');assert.equal(c.stairPlacementValid({...chosen,x:.54}),false,'cannot penetrate wall');
 // Equivalent fixed architectural wall ignores the inflated walking margin.
 c.movableItems=c.movableItems.filter(i=>i.buildType!=='brickwall');c.solids=[{public:true,x1:0,z1:0,x2:0,z2:5,y:0,height:2.65,thickness:.18,radius:.28}];
 assert.ok(c.stairPlacementValid(chosen),'flush placement beside fixed wall');assert.equal(c.stairPlacementValid({...chosen,x:.54}),false);
});
test('free ground placement snaps to the wall face for every stair model and orientation',()=>{
 for(const type of snap.stairTypes)for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
  const c=context(),w=type==='stairsl'?3:1,d=type==='stairsl'?3:5,half=extent(w,d,angle).x/2;
  c.cam.position.x=8;
  c.add({...wall,z:2.5,w:12});
  const grid={...stair,type,angle,w,d,x:half,z:2.5,h:2.65};
  assert.equal(c.stairPlacementValid(grid),false);
  const lower=stairs.stairPort(grid,'lower');
  const options=stairs.stairSideSnapCandidates([grid],[{...wallSegment,b:-3.5,d:8.5}],[],()=>0,{requireLanding:false});
  if(lower.dx<-.9){assert.equal(options.length,0,'a lower port cannot open into a wall');continue;}
  assert.equal(options.length,1);
  const chosen=options[0];near(chosen.x-half,.09);near(chosen.h,grid.h);
  assert.ok(c.stairPlacementValid(chosen),type+' '+angle+' flush');
 }
});
test('a stair can meet a perpendicular wall at its high end, with the actual upper landing height',()=>{
 const c=context(),w={a:-2,b:5,c:2,d:5,y:2.65,bottom:0,thickness:.18};c.add({...wall,x:0,z:5,w:4,angle:0});
 c.add({...slab,x:0,z:5.5});c.add({...deck,x:0,z:5.5});
 const options=stairs.stairWallCandidates({...stair,x:0},w,{along:2},{x:0,z:2},()=>0,{autoRotate:false,surfaces:[{l:-.5,r:.5,t:4.91,b:6,top:2.865}]});
 const p=options.find(v=>Math.abs(v.x)<1e-6);assert.ok(p);near(stairs.stairPort(p,'upper').z,4.91);near(p.h,2.865);
 assert.ok(c.stairPlacementValid(p));
 const wrong=stairs.stairWallCandidates({...stair,angle:Math.PI},w,{along:2},{x:0,z:2},()=>0,{autoRotate:false});assert.ok(wrong.every(v=>v.z>5),'lower port cannot enter the wall on the near side');
});
test('the actual grid placement path attaches a stair to a wall even without a roof',()=>{
 const c=context();c.add(wall);
 Object.assign(c,{gridOrigin:()=>({x:0,z:0}),heldItem:null,roofSupports:()=>[wallSegment],buildPlacementValid:d=>c.stairPlacementValid(d)});
 vm.runInContext(cut('gridBuildPosition','smartBuildSnap'),c);
 const placed=c.gridBuildPosition({...stair,x:.49,z:2.5,h:2.65});near(placed.x,.59);near(placed.z,2.5);assert.ok(c.stairPlacementValid(placed));
 const clear=c.gridBuildPosition({...stair,x:3.5,z:2.5,h:2.65});near(clear.x,3.5);
});
test('a real low slab rejects the stair, while a high slab above the bottom steps does not',()=>{
 const c=context();c.add({...slab,x:stair.x,z:.5,y:.8});assert.equal(c.stairPlacementValid(stair),false);
 c.movableItems=[];c.add({...slab,x:stair.x,z:.5,y:2.65});assert.equal(c.stairPlacementValid(stair),true);
});
test('compact contextual buttons use an icon row with no scroll or manual return control',()=>{
 const row=html.match(/<div id="carryTools">.*?<\/div>/s)[0];assert.match(row,/id="deleteAction"[^>]+aria-label="Excluir/);assert.match(row,/id="rotateAction"[^>]+aria-label="Girar/);assert.doesNotMatch(row,/returnAction|>Devolver<|>Girar<|>Excluir</);
 assert.match(html,/#carryTools\{[^}]*flex-direction:row[^}]*overflow:visible/);assert.match(html,/#carryTools #deleteAction\{[^}]*background:#713a3c/);assert.match(html,/\['deleteAction','trash'\],\['rotateAction','rotate'\]/);
 assert.match(html,/#carryActions #petAction,#placementHud #buildConfirm\{[^}]*height:var\(--action-height\)/);assert.match(html,/if\(open&&\(heldItem\|\|heldPet\)\)returnCarried\(\)/,'safely return item when changing mode');
});

test('upper fences and walls aim at the real slab edge, even above a pool',()=>{
 const c=context();
 const origin=new T.Vector3(2.2,4.4,4.3),target=new T.Vector3(.985,2.865,5.48);
 const direction=target.clone().sub(origin).normalize();
 Object.assign(c,{cam:{position:origin,updateMatrixWorld(){},getWorldDirection(v){return v.copy(direction)}},feetY:2.865,placementDirection:new T.Vector3(),heldItem:null,buildManualRotation:false,itemRay:new T.Ray(),itemHit:new T.Vector3(),inPool:()=>true,customPoolAt:()=>({rim:.045}),isBuiltPool:()=>false,carryWallClear:()=>true,structuralSupport:(x,z,base)=>base,snapCategory:t=>snap.linearTypes.has(t)?'wall':null,buildingWallAnchors:()=>[],structuralSurfaces:[],overhead:()=>Infinity});
 c.catalog.cover.cat='roofs';
 // Model-backed slab and thin floor on it, beside the staircase opening.
 c.add(slab).structure=true;c.add(deck).structure=true;
 vm.runInContext(cut('floorTargets','slideTop')+cut('buildSurface','aquaticZones')+cut('buildPlacementValid','rotateDraft'),c);
 for(const type of ['fencemetal','wall']){
  const d={type,x:0,y:0,z:0,w:1,h:type==='wall'?2.65:1.55,d:type==='wall'?.18:.16,angle:Math.PI/2,color:0x445566};
  const placed=c.aimBuildRecord(d);
  assert.ok(placed?.snapped,type);near(placed.y,2.865);near(placed.x,1-d.d/2);near(placed.z,5.5);
  assert.equal(c.buildPlacementValid({...d,...placed}),true,'rests on upper slab above pool');
  assert.equal(c.buildPlacementValid({...d,...placed,x:1.10}),false,'cannot place over the stair void');
  assert.equal(c.buildPlacementValid({...d,...placed,y:0}),false,'cannot place in underlying pool');
 }
});

test('slab edge alignment supports several contiguous metre tiles and refuses gaps or wrong manual rotation',()=>{
 const surfaces=[{l:0,r:1,t:0,b:1,top:2.83},{l:1,r:2,t:0,b:1,top:2.83},{l:2,r:3,t:0,b:1,top:2.83}];
 const d={type:'wall',w:3,h:2.65,d:.18,angle:0},origin={x:1.5,y:4,z:.01},dir={x:0,y:-1,z:0};
 const options=snap.slabLinearCandidates(d,surfaces,origin,dir,10,{autoRotate:false});
 assert.ok(options.length);near(options[0].x,1.5);near(options[0].z,.09);near(options[0].y,2.83);
 assert.equal(snap.slabLinearCandidates(d,[surfaces[0],surfaces[2]],origin,dir,10).length,0);
 assert.equal(snap.slabLinearCandidates({...d,angle:Math.PI/2},surfaces,origin,dir,10,{autoRotate:false}).length,0);
});

test('upper wall previews lock to the exact same edge throughout each metre cell',()=>{
 const d={type:'wall',w:1,h:2.65,d:.18,angle:0};
 const surfaces=[{l:0,r:1,t:0,b:2,top:2.83},{l:1,r:2,t:0,b:2,top:2.83},{l:2,r:3,t:0,b:2,top:2.83},
  {l:.04,r:.96,t:.04,b:1.96,top:2.865,covering:true}];
 const dir={x:0,y:-1,z:0};
 for(const x of [.12,.27,.49,.71,.88,1.11,1.5,1.88,2.11,2.5,2.88])for(const z of [-.12,.02,.10,.21,.31]){
  const choices=snap.slabLinearCandidates(d,surfaces,{x,y:4.4,z},dir,10,{autoRotate:false,gridOrigin:{x:0,z:0}});
  assert.ok(choices.length);
  near(choices[0].x,Math.floor(x)+.5);near(choices[0].z,.09);
 }
 // A true interior partition uses the lot grid, not the shifted finish.
 for(const x of [.2,.8,1.2,1.8])for(const z of [.84,.99,1.12]){
  const choices=snap.slabLinearCandidates(d,surfaces,{x,y:4.4,z},dir,10,{autoRotate:false,gridOrigin:{x:0,z:0}});
  near(choices[0].x,Math.floor(x)+.5);near(choices[0].z,1);
 }
});

test('the staircase clearance is fixed along a joined slab edge, not sampled from cursor offsets',()=>{
 const d={type:'wall',w:1,h:2.65,d:.18,angle:Math.PI/2};
 const surfaces=[{l:1,r:3,t:0,b:1,top:2.83},{l:1,r:3,t:1,b:2,top:2.83},{l:1,r:3,t:2,b:3,top:2.83}];
 const stairParts=[{l:.87,r:1.073,t:1,b:2,bottom:2.5,top:3.7}];
 for(const z of [.2,.7,1.2,1.7,2.2,2.7])for(const x of [.82,.98,1.05,1.15,1.28]){
  const [p]=snap.slabLinearCandidates(d,surfaces,{x,y:4.4,z},{x:0,y:-1,z:0},10,{autoRotate:false,stairParts});
  near(p.x,1.163);near(p.z,Math.floor(z)+.5);
 }
});

test('decorative ripado uses thin individual slats and subtle horizontal ties without changing its saved envelope',()=>{
 const c=context(),rec={type:'partition',x:0,y:0,z:0,w:2,h:2.65,d:.18,angle:0,color:0x987654};
 const model=c.makeBuildModel(rec),slats=model.parts.filter(p=>p.max.y-p.min.y>2),ties=model.parts.filter(p=>p.max.y-p.min.y<.10);
 assert.equal(slats.length,14);assert.equal(ties.length,2);
 for(const slat of slats){near(slat.max.x-slat.min.x,.045);near(slat.max.z-slat.min.z,.065)}
 for(const tie of ties){assert.ok(tie.max.y-tie.min.y<=.039);near(tie.max.z-tie.min.z,.045)}
});

test('a guardrail beside a real staircase rests on the adjacent upper landing, not the stair treads',()=>{
 const c=context();
 const origin=new T.Vector3(2.4,4.5,3.7),target=new T.Vector3(1.02,2.865,4.5),direction=target.clone().sub(origin).normalize();
 Object.assign(c,{cam:{position:origin,updateMatrixWorld(){},getWorldDirection(v){return v.copy(direction)}},feetY:2.865,placementDirection:new T.Vector3(),heldItem:null,buildManualRotation:false,itemRay:new T.Ray(),itemHit:new T.Vector3(),isBuiltPool:()=>false,carryWallClear:()=>true,structuralSupport:(x,z,base)=>base,snapCategory:t=>snap.linearTypes.has(t)?'wall':null,buildingWallAnchors:()=>[],structuralSurfaces:[],overhead:()=>Infinity});
 c.catalog.cover.cat='roofs';
 c.add({...slab,x:1.5,z:4.5}).structure=true;c.add({...deck,x:1.5,z:4.5}).structure=true;
 c.add({...stair,h:2.865}).structure=true;
 vm.runInContext(cut('floorTargets','slideTop')+cut('buildSurface','aquaticZones')+cut('buildPlacementValid','rotateDraft'),c);
 const fence={type:'fencemetal',w:1,h:1.55,d:.16,angle:Math.PI/2,color:0x445566};
 const placed=c.aimBuildRecord(fence);
 assert.ok(placed?.snapped);near(placed.x,1.17);near(placed.y,2.865);near(placed.z,4.5);
 assert.ok(c.buildPlacementValid({...fence,...placed}));
 // Flush is blocked by the existing offset stair rail; no overlapping geometry.
 assert.equal(c.buildPlacementValid({...fence,...placed,x:1.08}),false);
});

test('walls snap on either side of a staircase, even when aim is over the rail and finish is slightly higher',()=>{
 const c=context();
 c.catalog.cover.cat='roofs';
 const finishTop=2.90;
 c.add({...stair,h:2.865}).structure=true;
 for(const x of [-.41,1.59]){
  c.add({...slab,x,z:4.5}).structure=true;
  // Partial legacy finish, leaving part of the wall over the bare slab.
  c.add({...deck,x,z:4.25,d:.5,y:finishTop-.2}).structure=true;
 }
 Object.assign(c,{feetY:finishTop,placementDirection:new T.Vector3(),heldItem:null,buildManualRotation:false,itemRay:new T.Ray(),itemHit:new T.Vector3(),isBuiltPool:()=>false,carryWallClear:()=>true,structuralSupport:(x,z,base)=>base,snapCategory:t=>snap.linearTypes.has(t)?'wall':null,buildingWallAnchors:()=>[],structuralSurfaces:[],overhead:()=>Infinity});
 vm.runInContext(cut('floorTargets','slideTop')+cut('buildSurface','aquaticZones')+cut('buildPlacementValid','rotateDraft'),c);
 for(const side of [-1,1]){
  const edge=side<0?.09:1.09;
  const origin=new T.Vector3(edge+side*.8,finishTop+1.52,3.1),target=new T.Vector3(edge-side*.34,finishTop,4.5),direction=target.clone().sub(origin).normalize();
  c.cam={position:origin,updateMatrixWorld(){},getWorldDirection(v){return v.copy(direction)}};
  const d={type:'wall',w:1,h:2.65,d:.18,angle:Math.PI/2,color:0xbbaa99};
  const placed=c.aimBuildRecord(d);
  assert.ok(placed?.snapped,'find slab beside stair '+side);near(placed.y,2.83);near(placed.z,4.5);
  assert.ok(side*(placed.x-edge)>=.08,'base stays on correct side of the opening');
  assert.ok(c.buildPlacementValid({...d,...placed}),'allowed beside real rail');
  assert.equal(c.buildPlacementValid({...d,...placed,x:stair.x}),false,'real stair void remains prohibited');
 }
});

test('outer slab edge supports wall across bare slab and raised finish without allowing unsupported gaps',()=>{
 const d={type:'wall',w:2,h:2.65,d:.18,angle:0};
 const surfaces=[{l:0,r:1,t:0,b:1,top:2.83},{l:1,r:2,t:0,b:1,top:2.83},{l:1,r:2,t:0,b:1,top:2.90}];
 const origin={x:1,y:4.42,z:-.28},dir={x:0,y:-1,z:0};
 const choices=snap.slabLinearCandidates(d,surfaces,origin,dir,10,{autoRotate:false});
 assert.ok(choices.length);near(choices[0].x,1);near(choices[0].z,.09);near(choices[0].y,2.83);
 assert.equal(snap.slabFootprintSupport({...choices[0],z:-.12},surfaces),null);
 assert.equal(snap.slabFootprintSupport(choices[0],[surfaces[0]]),null);
});

test('modular kitchen pieces keep metre cells while planters use fine placement',()=>{
 const lot={l:-10,r:10,t:-10,b:10};
 const grid=d=>snap.furnitureGridPosition(d,snap.gridOrigin(lot));
 const plant={type:'planter',w:.45,h:.85,d:.45,angle:0,x:.22,z:.34,y:0};
 near(grid(plant).x,.2);near(grid(plant).z,.35);near(grid({...plant,x:1.22}).x,1.2);
 const sink={type:'kitchensink',w:2,h:1.12,d:.62,angle:0,x:.97,z:.23,y:0};
 const counter={type:'countermodule',w:1,h:.9,d:.62,angle:0,x:2.42,z:.3,y:0};
 near(grid(sink).x,1);near(grid(counter).x,2.5);
 near(grid(sink).x+sink.w/2,grid(counter).x-counter.w/2);near(grid(sink).z,grid(counter).z);
 const rotated=grid({...sink,angle:Math.PI/2,x:.3,z:1.1});
 near(rotated.x,.5);near(rotated.z,1);
 const c=context();c.catalog.planter={};
 Object.assign(c,{heldItem:null,buildSurface:()=>2.865,isBuiltPool:()=>false,cam:{position:new T.Vector3(0,4.4,2.5),getWorldDirection(v){return v.set(0,0,-1)}},feetY:2.865,walkLevel:2,yaw:0,rayDir:new T.Vector3(),lastDropCandidate:null,carryWallClear:()=>true,levelAt:()=>2});
 vm.runInContext(cut('gridBuildPosition','smartBuildSnap')+cut('findFurnitureDrop','settleStacks'),c);
 const p=c.gridBuildPosition({...plant,x:.22,z:1.34,y:2.83});
 near(p.x,.2);near(p.z,1.35);near(p.y,2.865);
 const item={custom:true,structure:false,held:true,holdingYaw:0,buildType:'planter',size:{x:.45,y:.85,z:.45},lastPosition:{x:0,z:0}};
 const drop=c.findFurnitureDrop(item);assert.ok(drop);near(drop.x,0);near(drop.z,1.35);near(drop.y,2.865);
 // An upper slab is a floor, not an arbitrary stackable tabletop.
 c.add({...slab,x:.5,z:1.5,y:2.685}).structure=true;
 c.cam.position.set(.22,4.385,2.7);
 c.cam.getWorldDirection=v=>v.set(0,-1,-.8).normalize();
 assert.equal(c.findFurnitureDrop(item)?.stacked,false);
 c.buildSurface=(x,z)=>x>.3?0:2.865;
 assert.equal(c.findFurnitureDrop(item),null,'cannot drop across a void after grid snap');
});

test('integrated sinks have recessed bowls, matching kitchen counter heights, and valid server catalog entries',()=>{
 const c=context(),backend=readFileSync(new URL('../backend/catalog.go',import.meta.url),'utf8');
 for(const type of ['countermodule','kitchensink','kitchensinkdouble','bathvanity','bathpedestal']){
  const record=html.match(new RegExp(' '+type+':\\{[^\\n]*dims:\\[([^\\]]+)\\]'))[1].split(',').map(Number);
  c.catalog[type]={cat:type.startsWith('bath')?'banheiro':'cozinha',dims:record};
  assert.match(backend,new RegExp('"'+type+'"\\s*:\\s*true'));
  for(const scale of [.5,1,2]){
   const [w,h,d]=record.map(v=>v*scale);
   const model=c.makeBuildModel({type,w,h,d,x:0,y:0,z:0,angle:0,color:0x987654});
   const bounds=new T.Box3().setFromObject(model.group);
   assert.ok(bounds.max.y<=h+.0001,type+' height');
   const top=(type.startsWith('bath')?.84:.90)*scale;
   const x=(type==='kitchensink'?-.48:type==='kitchensinkdouble'?-.25:0)*scale,z=.015*scale;
   const covering=model.parts.filter(p=>p.min.x<x&&p.max.x>x&&p.min.z<z&&p.max.z>z&&p.max.y>top-.015*scale);
   if(type==='countermodule')assert.ok(covering.length);
   else assert.equal(covering.length,0,type+' basin is not blocked by countertop');
  }
 }
});

test('complete wall-window module places without a host on dry grass next to path and pool',()=>{
 const c=context();
 Object.assign(c,{builtPoolBounds:[],buildWater:new T.MeshStandardMaterial({transparent:true}),heldItem:null,
  carryWallClear:()=>true,structuralSupport:(x,z,base)=>base,overhead:()=>Infinity});
 Object.assign(c.catalog,{pool:{name:'Piscina',cat:'pools'},window:{name:'Janela com parede',cat:'windows'},widewindow:{name:'Janela panorâmica com parede',cat:'windows'},raisedfloor:{name:'Plataforma',cat:'floors'},path:{name:'Caminho de jardim',cat:'floors'}});
 vm.runInContext(cut('isBuiltPool','floorIndex')+cut('buildSurface','aquaticZones')+cut('gridBuildPosition','smartBuildSnap')+cut('buildPlacementValid','updateBuildAim'),c);
 const pool=c.add({type:'pool',x:-2,z:0,w:2,d:3,h:1.4,y:c.poolBase(1.4),angle:0,color:0x77bbee});pool.structure=true;c.builtPoolBounds.push(c.poolBounds(pool));
 c.add({type:'path',x:.5,z:.5,w:1,d:1,h:.05,y:-.006,angle:0,color:0xaaaaaa}).structure=true;
 const window={type:'window',x:.5,z:0,w:1,d:.18,h:2.65,y:.009,angle:0,color:0xeeeeee};
 assert.ok(c.buildPlacementValid(window),'a standalone wall-window needs no existing wall');
 assert.ok(c.buildPlacementValid({...window,type:'widewindow',x:1,w:2}),'panoramic wall-window also places independently');
 assert.equal(c.buildPlacementValid({...window,x:-2}),false,'water remains blocked');
 // Ray hits a low platform close to a grid border, but the snapped
 // module is completely on dry, unobstructed ground. The old height
 // survived the snap and the support test incorrectly rejected it.
 c.add({type:'raisedfloor',x:.5,z:.8,w:1,d:1,h:.18,y:0,angle:0,color:0xaaaaaa}).structure=true;
 const raw={...window,z:.4,y:c.buildSurface(.5,.4,.3)};
 near(raw.y,.18);
 const stale=snap.modularPosition(raw,{x:0,z:0});
 assert.equal(c.buildPlacementValid(stale),false,'reproduces the previous false rejection');
 const placed=c.gridBuildPosition(raw);
 near(placed.x,.5);near(placed.z,0);near(placed.y,.009);
 assert.ok(c.buildPlacementValid(placed),'snapped height agrees with physical support');
 assert.equal(c.buildPlacementValidAtAngle(placed,null,null,true),'');
});

test('wall-window preview explains actual blockers instead of reporting all of them as occupied space',()=>{
 const c=context();
 Object.assign(c,{heldItem:null,isBuiltPool:()=>false,carryWallClear:()=>true,overhead:()=>Infinity,sharedBusy:false,MAX_OBJECTS:512,MAX_ANIMALS:24,village:{player:{id:'p'},editable:()=>true,refreshNeeded:false}});
 c.catalog.wall.name='Parede';
 vm.runInContext(cut('buildPlacementValid','updateBuildAim'),c);
 const win={type:'window',x:.5,z:0,w:1,d:.18,h:2.65,y:0,angle:0,color:0xeeeeee};
 const explain=d=>c.buildPlacementValidAtAngle(d,null,null,true);
 assert.equal(explain(win),'');
 c.village.refreshNeeded=true;assert.match(explain(win),/Sincronizando/);c.village.refreshNeeded=false;
 c.village.editable=()=>false;assert.match(explain(win),/permissão/);c.village.editable=()=>true;
 c.MAX_OBJECTS=0;assert.match(explain(win),/Limite de 0 objetos/);c.MAX_OBJECTS=512;
 c.customPoolAt=()=>({rim:.045});assert.match(explain(win),/piscina/);c.customPoolAt=()=>null;
 c.add({...win,type:'wall'});assert.match(explain(win),/Encaixe ocupado: Parede/);
 assert.equal(c.buildPlacementValid(win),false);
});

test('a straight stair shares the grid cell with the edge wall when a full-width shift is blocked',()=>{
 const c=context();
 c.add(wall);
 const candidate={...stair,x:.5,z:2.5,h:2.65};
 const results=stairs.stairSideSnapCandidates([candidate],[wallSegment],[],()=>0,{requireLanding:false,fitWidth:true});
 assert.equal(results.length,1);
 const [fitted]=results;
 near(fitted.x-fitted.w/2,.09);
 near(fitted.x+fitted.w/2,1);
 assert.ok(c.stairPlacementValid(fitted));
 assert.deepEqual(stairs.stairSideSnapCandidates([{...candidate,x:.2}],[wallSegment],[],()=>0,{requireLanding:false,fitWidth:true}),[]);
});

test('a downward aim anchors the first stair step to the selected cell even when a distant landing is valid',()=>{
 const c=context(),origin=new T.Vector3(1.15,1.52,-1.4),target=new T.Vector3(1.31,0,.27);
 const direction=target.clone().sub(origin).normalize();
 const distant={...stair,x:4.5,z:2.5};
 let blocked=false;
 Object.assign(c,{
  cam:{position:origin,updateMatrixWorld(){},getWorldDirection(v){return v.copy(direction)}},
  placementDirection:new T.Vector3(),heldItem:null,buildManualRotation:false,roofSupports:()=>[],
  floorTargets:()=>[],stairSnapCandidates:()=>[distant],buildPlacementValid:rec=>!blocked||rec.x===distant.x
 });
 vm.runInContext(cut('aimBuildRecord','rotateDraft'),c);
 for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  for(const type of ['buildstairs','stairsl']){
   const draft={...stair,type,angle};
   if(type==='stairsl'){draft.w=3;draft.d=3}
   for(const reject of [false,true]){
    blocked=reject;
    const chosen=c.aimBuildRecord(draft),foot=stairs.stairFootCenter(chosen);
    near(foot.x,1.5);near(foot.z,.5);near(chosen.angle,angle);
    assert.equal(c.buildPlacementValid(chosen),!blocked);
   }
  }
 }
});
