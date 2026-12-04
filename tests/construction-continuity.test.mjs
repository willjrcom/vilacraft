import * as windowInserts from '../frontend/window-inserts.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as snap from '../frontend/construction-snap.js';
import {roofPrism} from '../frontend/roof-geometry.js';

const {FENCE_UNIT,fenceTypes,modularTypes,openingTypes,linearTypes,roofTypes,chooseStructuralSnap,structuralOverlap,roofEdgeContact,chooseRoofEdgeSnap,splitStructuralBlock}=snap;
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
const EPS=1e-7,near=(a,b)=>assert.ok(Math.abs(a-b)<EPS,`${a} != ${b}`);
const wall={type:'wall',x:0,y:0,z:0,w:3,h:2.65,d:.18,angle:0};
const tile={type:'gable',x:0,y:2.65,z:0,w:3,h:.85,d:3,angle:0};
const fence={type:'fenceranch',x:0,y:0,z:0,w:FENCE_UNIT,h:1.2,d:.16,angle:0};
const door={type:'doorwood',x:0,y:0,z:0,w:1.2,h:2.65,d:.18,angle:0};
const extent=(w,d,angle)=>({x:w*Math.abs(Math.cos(angle))+d*Math.abs(Math.sin(angle)),z:w*Math.abs(Math.sin(angle))+d*Math.abs(Math.cos(angle))});
const item=rec=>({custom:true,buildType:rec.type,group:{position:{x:rec.x,y:rec.y,z:rec.z}},size:{x:rec.w,y:rec.h,z:rec.d},yaw:rec.angle,held:false});
function cut(from,to){const a=html.indexOf('function '+from+'('),b=html.indexOf('function '+to+'(',a);assert.ok(a>=0&&b>a,from);return html.slice(a,b)}
// Exercise the actual game validation and aiming functions, not just the
// mathematical helper. A mock scene supplies dimensions and ground only.
function scene(records=[],{camera={x:0,y:1.52,z:4},obstructed=false,fixedWalls=[]}={}){
 const lot={id:'test',l:-20,r:20,t:-20,b:20};
 const catalog=Object.fromEntries([...linearTypes,...roofTypes].map(type=>[type,{elevated:roofTypes.has(type),structure:true}]));
 const ctx={...snap,...windowInserts,camera,cam:{position:camera},feetY:0,jumpY:0,EYE_HEIGHT:1.52,village:null,condo:lot,lotAt:(x,z)=>x>=lot.l&&x<=lot.r&&z>=lot.t&&z<=lot.b?lot:null,buildEditSource:null,buildManualRotation:false,sharedBusy:false,movableItems:records.map(item),originalHouse:false,solids:fixedWalls,solariumMode:false,scale:.0335,catalog,
  isBuiltPool:()=>false,isLevelFloor:()=>false,inPool:()=>false,customPoolAt:()=>false,buildSurface:()=>0,carryWallClear:()=>true,structureBands:()=>[],overhead:()=>.25, // walking clearance that falsely blocked adjacent rails
  itemEnabled:i=>!i.held&&!i.editorRemoved&&!i.remoteHeld,rotatedExtent:extent,itemExtent:i=>extent(i.size.x,i.size.z,i.held?i.holdingYaw:i.yaw),rectangleHitsWall:()=>obstructed,
  itemParts:(i,fn)=>{const e=extent(i.size.x,i.size.z,i.yaw),p=i.group.position;return fn(p.x-e.x/2,p.x+e.x/2,p.y,p.y+i.size.y,p.z-e.z/2,p.z+e.z/2)},
  MAX_OBJECTS:300,MAX_ANIMALS:20
 };
 const code=cut('isFreestandingFurniture','rectangleHitsWall')+cut('validateItemDrop','findACDrop')+cut('snapCategory','clearBuildSelection')+cut('roofSupports','poolPlacementValid')+cut('fitsLot','updateBuildAim');
 vm.createContext(ctx);vm.runInContext(code,ctx);if(fixedWalls.length)vm.runInContext(cut('rectangleHitsWall','validateItemDrop'),ctx);
 return ctx;
}
test('each fence catalog style is exactly one metre and retains structural connections',()=>{
 assert.equal(FENCE_UNIT,1);
 for(const type of fenceTypes){
  assert.match(html,new RegExp(" "+type+":\\{[^\\n]*cat:'fences'[^\\n]*dims:\\[1,"));
  assert.ok(linearTypes.has(type));assert.ok(!modularTypes.has(type));
 }
 for(const section of ['walls','roofs','fences','doors','windows','gates'])assert.match(html,new RegExp('data-section="'+section+'"'));
 assert.match(html,/repeat=!editing;/);
 assert.match(html,/if\(!template&&fenceTypes\.has\(type\)\)buildDraft\.w=FENCE_UNIT/);
});
test('real placement accepts fence ends, corners, legacy lengths and wall-door joins',()=>{
 const old={...fence,w:3};
 for(const candidate of [{...fence,x:2.04,z:.05},{...fence,x:1.4,z:.55},{...fence,x:-1.99,z:.01}]){
  const c=scene([old]);const result=c.smartBuildSnap(candidate);
  assert.ok(result,'fence should snap even with padded walking clearance');near(result.w,1);assert.ok(c.buildPlacementValid(result));
  assert.equal(structuralOverlap(result,old),false);
 }
 const c=scene([wall]);const result=c.smartBuildSnap({...door,x:2.08,z:.04});
 assert.ok(result);near(result.x,2.1);assert.ok(c.buildPlacementValid(result));
 const reverse=scene([door]);
 // The moving leaf may temporarily sweep outside its closed footprint.
 // Architectural placement uses the fixed jamb/door envelope instead.
 reverse.itemParts=(_item,fn)=>fn(-1,5,0,2.65,-1,1);
 const r=reverse.smartBuildSnap({...wall,x:2.1,z:.03});assert.ok(r);near(r.x,2.1);
});
test('structural collision rejects genuine overlap and respects plot boundaries',()=>{
 const c=scene([fence]);
 assert.equal(c.buildPlacementValid({...fence,x:.7}),false);
 assert.equal(c.buildPlacementValid({...fence,x:1}),true);
 assert.equal(c.buildPlacementValid({...fence,x:19.8}),false);
 assert.equal(scene([],{obstructed:true}).buildPlacementValid(fence),false);
 const c2=scene([wall,{...wall,x:4.25}]);const fitted=c2.smartBuildSnap({...door,x:2.12,z:.03});
 assert.ok(fitted);near(fitted.w,1.2);near(fitted.x,2.1);
 // A final fence fills a smaller legacy gap exactly.
 const c3=scene([fence,{...fence,x:1.75}]);
 const f=c3.smartBuildSnap({...fence,x:.875,z:0});
 assert.ok(f);near(f.w,.75);near(f.x,.875);
 const old={...fence,w:3};const split=splitStructuralBlock(old,{x:.1,z:0});
 assert.equal(split.length,2);near(split.reduce((sum,p)=>sum+p.w,0),2);
 assert.equal(splitStructuralBlock(fence,fence),null);
});
test('roof placement starts from a wall and continues through unsupported interior',()=>{
 const wallSide={...wall,x:0,z:-1.5};
 const first=scene([wallSide]);assert.equal(first.buildPlacementValid(tile),true);
 const initial=first.roofSnap(tile,{x:0,y:1.52,z:4},{x:0,y:.20,z:-.98},10);
 assert.ok(initial?.snapped);near(initial.z,0);near(initial.y,2.65);
 // No wall underneath the second and third segments; same-level shared edge
 // is sufficient. A disconnected floating roof is still rejected.
 const second={...tile,z:3},third={...tile,z:6};
 const c=scene([wallSide,tile],{camera:{x:0,y:1.52,z:2.5}});
 assert.equal(c.buildPlacementValid(second),true);
 assert.equal(c.buildPlacementValid(third),false);
 const hit=c.roofSnap(tile,{x:0,y:1.52,z:3},{x:0,y:1,z:0},10);
 assert.ok(hit?.snapped);near(hit.z,3);near(hit.y,2.65);
 const wide=scene([wallSide,tile,second]);
 const end=wide.roofSnap(tile,{x:0,y:1.52,z:6},{x:0,y:1,z:0},10);
 assert.ok(end?.snapped);near(end.z,6);assert.equal(wide.buildPlacementValid({...tile,...end}),true);
 const across=wide.roofSnap(tile,{x:3,y:1.52,z:3},{x:0,y:1,z:0},10);
 assert.ok(across);near(across.x,3);near(across.z,3);
 const side=c.roofSnap(tile,{x:0,y:2.8,z:4},{x:0,y:0,z:-1},10);
 assert.ok(side?.snapped);near(side.z,3);
 assert.equal(wide.buildPlacementValid({...tile,x:1,z:0}),false);
 assert.equal(wide.buildPlacementValid({...tile,x:3,z:3,y:3.1}),false);
 assert.equal(wide.buildPlacementValid({...tile,x:3,z:6}),false,'corner-only support not sufficient');
});
test('roof edges join in all directions, preserve orientation, and respect rejected candidates',()=>{
 for(const angle of [0,Math.PI/2]){
  const n={...tile,angle,w:4,d:2},rot=extent(n.w,n.d,angle);
  for(const [x,z] of [[rot.x,0],[-rot.x,0],[0,rot.z],[0,-rot.z]]){
   const target={x,y:1,z};
   const res=chooseRoofEdgeSnap({...n,angle:angle+Math.PI/2},[n],target,{x:0,y:1,z:0},10,c=>!structuralOverlap(c,n));
   assert.ok(res);near(res.x,x);near(res.z,z);near(res.angle,angle);assert.equal(roofEdgeContact(res,n),true);
  }
 }
 assert.equal(chooseRoofEdgeSnap(tile,[tile],{x:0,y:1,z:3},{x:0,y:1,z:0},10,()=>false),null);
 assert.equal(chooseRoofEdgeSnap(tile,[tile],{x:30,y:1,z:30},{x:0,y:1,z:0},10,()=>true),null);
});
test('pitched roofs are watertight triangular prisms with matching collision profiles',()=>{
 for(const type of ['gable','shedroof']){
  const w=3,h=.85,d=4;const {positions,uvs,strips}=roofPrism(type,w,h,d);
  assert.equal(positions.length,8*9);assert.equal(uvs.length,8*6);
  const edges=new Map();let vol=0,bottom=0,front=0,back=0;
  const pointKey=p=>p.map(x=>x.toFixed(7)).join(',');
  for(let i=0;i<positions.length;i+=9){
   const [a,b,c]=[positions.slice(i,i+3),positions.slice(i+3,i+6),positions.slice(i+6,i+9)];
   for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=[pointKey(u),pointKey(v)].sort().join(';');edges.set(k,(edges.get(k)||0)+1)}
   const cross=[b[1]*c[2]-b[2]*c[1],b[2]*c[0]-b[0]*c[2],b[0]*c[1]-b[1]*c[0]];
   vol+=(a[0]*cross[0]+a[1]*cross[1]+a[2]*cross[2])/6;
   if([a,b,c].every(p=>p[1]===0))bottom++;
   if([a,b,c].every(p=>p[2]===d/2))front++;
   if([a,b,c].every(p=>p[2]===-d/2))back++;
  }
  assert.ok([...edges.values()].every(n=>n===2));near(vol,w*h*d/2);
  assert.equal(bottom,2);assert.equal(front,1);assert.equal(back,1);
  assert.equal(strips.length,24);near(strips[0].min[0],-w/2);near(strips.at(-1).max[0],w/2);
  for(let i=0;i<strips.length;i++){const s=strips[i];assert.equal(s.min[1],0);assert.ok(s.max[1]>0&&s.max[1]<=h+EPS);if(i)near(s.min[0],strips[i-1].max[0])}
 }
 assert.match(readFileSync(new URL('../frontend/models/pitched-roof.js',import.meta.url),'utf8'),/g\.userData\.roofGeometry=geometry/);
 assert.match(html,/g\.userData\.roofGeometry\?\.dispose\(\)/);
});

test('real placement reaches the inside face of the fixed perimeter with a half-metre fence',()=>{
 const old={...fence,x:18.91};
 const boundary={x1:20,z1:-20,x2:20,z2:20,y:0,height:1.7,thickness:.18,radius:.28,public:true};
 const c=scene([old],{camera:{x:15,y:1.52,z:4},fixedWalls:[boundary]});
 const p=c.smartBuildSnap({...fence,x:19.66,z:.02});assert.ok(p);near(p.w,.5);near(p.x+p.w/2,19.91);
 assert.ok(c.buildPlacementValid(p));assert.equal(c.buildPlacementValid({...p,x:19.70}),false);
});
test('door, window and wall modules keep the same roof datum and grid',()=>{
 const pieces=['wall','doorwood','window','wall'].map((type,k)=>({...wall,type,x:k-1.5,z:-1,w:1,h:2.65}));
 const c=scene(pieces,{camera:{x:-.5,y:1.52,z:2}});
 const d={...tile,w:1,d:1,h:.28};
 const first=c.roofSnap(d,{x:-.5,y:1.52,z:2},{x:0,y:.37,z:-1},10);
 assert.ok(first?.snapped);near(first.x,-.5);near(first.z,-.5);near(first.y,2.65);
 const roofs=[...pieces,{...d,...first}];
 const next=scene(roofs);
 const overDoor=next.roofSnap(d,{x:.5,y:1.52,z:-.5},{x:0,y:1,z:0},10);
 assert.ok(overDoor?.snapped);near(overDoor.x,.5);near(overDoor.z,-.5);near(overDoor.y,2.65);
});

test('aimed wall section takes precedence over a nearby roof and uses exact metre cells',()=>{
 const longWall={...wall,x:1.25,z:0,w:6};
 const small={...tile,w:1,d:1,h:.28,y:2.65};
 const nearby={...small,x:-.25,z:.5};
 const c=scene([longWall,nearby],{camera:{x:3.7,y:1.52,z:3}});
 const aim=c.roofSnap(small,{x:3.7,y:1.52,z:3},{x:0,y:.2,z:-1},10);
 assert.ok(aim?.snapped);near(aim.x,3.75);near(aim.z,.5);near(aim.y,2.65);
 const top=c.roofSnap(small,{x:1.8,y:5,z:0},{x:0,y:-1,z:0},10);
 assert.ok(top?.snapped);near(top.x,1.75);near(top.y,2.65);
});

test('one-cell counter fits against both walls and a neighboring counter with shallow overlap',()=>{
 const counter={type:'countermodule',x:.5,y:0,z:.31,w:1,h:.9,d:.62,angle:0};
 const left={...wall,x:0,z:1,w:4,angle:Math.PI/2};
 const back={...wall,x:1,z:0,w:4};
 const fixedBack={x1:-1,x2:3,z1:0,z2:0,y:0,height:2.65,thickness:.18,public:true};
 const neighbor={...counter,x:1.47};
 const c=scene([left,neighbor],{fixedWalls:[fixedBack]});
 Object.assign(c.catalog.wall,{cat:'walls'});
 c.catalog.countermodule={cat:'cozinha'};
 // The walking headroom check looks 10 cm sideways and can sample the
 // underside of the adjacent countertop, even when the furniture fits.
 c.overhead=x=>x>=neighbor.x-neighbor.w/2-.10 ? .86 : 10;
 c.structuralCeiling=()=>10;
 assert.equal(c.buildPlacementValid(counter),true);
 c.structuralCeiling=()=>.80;
 assert.match(c.buildPlacementValidAtAngle(counter,null,null,true),/laje ou cobertura/);
 c.structuralCeiling=()=>10;
 assert.equal(c.buildPlacementValid({...counter,x:.45}),false);
 assert.equal(c.buildPlacementValid({...counter,z:.25}),false);
 assert.equal(c.buildPlacementValid({...counter,w:1.04}),false);
 c.movableItems.push(item(back));
 assert.equal(c.buildPlacementValid(counter),true);
 c.movableItems.push(item({...counter,x:1.40}));
 assert.equal(c.buildPlacementValid(counter),false);
});

test('an upper cabinet mounts facing the player above a counter and preserves overhead clearance',async()=>{
 const {aimWallCabinet}=await import('../frontend/cabinet-placement.js');
 const wallFace={a:-2,b:0,c:2,d:0,bottom:0,y:2.65,thickness:.18};
 const cabinet={type:'wallcabinet',w:.9,h:.65,d:.34};
 const origin={x:0,y:1.61,z:2};
 const attached=aimWallCabinet(cabinet,origin,{x:0,y:0,z:-1},6,[wallFace]);
 assert.ok(attached.snapped);
 near(attached.y,1.3);near(attached.z,.272);near(attached.angle,0);
 const opposite=aimWallCabinet(cabinet,{...origin,z:-2},{x:0,y:0,z:1},6,[wallFace]);
 near(opposite.z,-.272);near(Math.abs(opposite.angle),Math.PI);
 assert.equal(aimWallCabinet(cabinet,origin,{x:1,y:0,z:0},6,[wallFace]),null);
 const c=scene([{type:'countermodule',x:0,y:0,z:.39,w:1,h:.9,d:.62,angle:0}]);
 c.catalog.wallcabinet={cat:'cozinha'};c.catalog.countermodule={cat:'cozinha'};
 c.structuralCeiling=()=>2.6;
 assert.equal(c.buildPlacementValid({...cabinet,...attached}),true);
 c.structuralCeiling=()=>1.8;
 assert.equal(c.buildPlacementValid({...cabinet,...attached}),false);
 assert.match(readFileSync(new URL('../backend/catalog.go',import.meta.url),'utf8'),/"wallcabinet":\s+true/);
});

test('walls stack without flooring and a roof lip retracts when the facade continues',()=>{
 const lower={...wall,id:'lower',z:0};
 const upper={...lower,id:'upper',y:lower.y+lower.h};
 const roof={...tile,type:'cover',id:'roof',z:1.5,y:2.65,h:.18};
 const base=snap.footprintBounds(roof);
 near(base.t,0);
 const exposed=snap.wallPanelEdges(roof,[lower]);
 near(snap.footprintBounds(exposed).t,-.09);
 const hidden=snap.wallPanelEdges(roof,[upper,lower]);
 near(snap.footprintBounds(hidden).t,.09);
 near(snap.footprintBounds(hidden).b,base.b);
 const c=scene([lower,roof],{camera:{x:0,y:1.52,z:4}});
 c.floorTargets=()=>[];
 assert.equal(c.buildPlacementValid(upper),true);
 assert.equal(c.buildPlacementValid({...upper,z:.25}),false);
 assert.equal(c.buildPlacementValid({...upper,x:1.1}),false);
 assert.equal(scene([lower,upper]).buildPlacementValid(roof),true);
 const high={...roof,y:2.76};
 near(snap.wallPanelEdges(high,[lower]).y,2.65);
});
test('floor reaches the inside wall face and the missing exterior corner quadrant is filled once',()=>{
 const first={...wall,id:'a',x:-.5,z:0,w:1};
 const second={...wall,id:'b',x:0,z:.5,w:1,angle:Math.PI/2};
 const fills=snap.wallCornerFills(first,[first,second]);
 assert.equal(fills.length,1);
 near(fills[0].x,.545);near(fills[0].z,-.045);
 assert.equal(snap.wallCornerFills(second,[first,second]).length,0);
 const floor={type:'tilefloor',x:-.5,z:.57,y:0,w:1,h:.05,d:1,angle:0};
 const bounds=snap.footprintBounds(snap.wallPanelEdges(floor,[first,second]));
 near(bounds.t,.09);near(bounds.r,-.09);
});

test('ceiling fixtures attach beneath a flat slab and do not snap in open air',()=>{
 const c=scene([{...tile,type:'cover',x:0,z:0,y:2.65,h:.18}]);
 vm.runInContext(cut('aimCeilingLight','aimBuildRecord'),c);
 const origin={x:0,y:1.52,z:0},up={x:0,y:1,z:0};
 const d={type:'pendantlamp',w:.42,h:.62,d:.42};
 const hit=c.aimCeilingLight(d,origin,up,6);
 assert.equal(hit.snapped,true);
 near(hit.y+d.h,2.642);
 assert.equal(c.aimCeilingLight(d,origin,{x:0,y:-1,z:0},6),null);
 assert.equal(c.aimCeilingLight(d,{...origin,x:5},up,6),null);
 const server=readFileSync(new URL('../backend/catalog.go',import.meta.url),'utf8');
 for(const type of ['ceilinglamp','pendantlamp','ceilingspot','walllamp','floorlamp']){
  assert.match(server,new RegExp('"'+type+'":\\s+true'));
 }
});

test('a partition stops at the inside face across a seam between exterior wall blocks',()=>{
 const exterior={...wall,id:'front-a',w:1,x:-.5,z:0};
 const next={...exterior,id:'front-b',x:.5};
 const inside={...wall,id:'partition',w:1,x:0,z:.5,angle:Math.PI/2};
 const records=[exterior,next,inside];
 const trimmed=snap.trimPartitionEnds(inside,records);
 near(snap.footprintBounds(trimmed).t,.09);
 near(snap.footprintBounds(trimmed).b,1);
 assert.equal(snap.trimPartitionEnds(exterior,records),exterior);
 assert.equal(snap.trimPartitionEnds(next,records),next);
 assert.deepEqual(records.flatMap(record=>snap.wallCornerFills(record,records)),[]);
 assert.equal(snap.trimPartitionEnds(inside,[exterior,inside]),inside,'an isolated L corner remains a corner');
 const wide={...exterior,x:0,w:3};
 near(snap.footprintBounds(snap.trimPartitionEnds({...inside,z:.46},[wide])).t,.09);
});

test('a floor below a roof does not block it, while an overlapping roof still does',()=>{
 const exterior={...wall,x:0,z:-1.5};
 const slab={...tile,type:'cover',y:2.65,h:.18};
 const finish={...slab,type:'tilefloor',y:2.64,h:.06};
 const c=scene([exterior,finish],{camera:{x:3,y:1.52,z:3}});
 c.structureBands=()=>[{kind:'slab',bottom:2.60,top:2.68}];
 assert.equal(c.buildPlacementValid(slab),true);
 c.movableItems.push(item({...slab,x:.1}));
 assert.equal(c.buildPlacementValid(slab),false);
});

test('box and boundary wall share a cell in either placement order without allowing a crossing',()=>{
 const box={type:'shower',x:.5,y:0,z:.5,w:.9,h:2.05,d:.9,angle:0};
 const edge={...wall,x:.5,z:0,w:1};
 const configure=records=>{
  const c=scene(records);c.catalog.shower={cat:'banheiro'};c.catalog.wall.cat='walls';
  c.structuralCeiling=()=>Infinity;
  return c;
 };
 const afterWall=configure([edge]);
 assert.equal(afterWall.buildPlacementValid(box),true);
 assert.equal(afterWall.buildPlacementValid({...box,z:.43}),false);
 const afterBox=configure([box]);
 assert.equal(afterBox.buildPlacementValid(edge),true);
 assert.equal(afterBox.buildPlacementValid({...edge,z:.07}),false);
 assert.equal(afterBox.buildPlacementValid({...edge,x:0,z:.5,angle:Math.PI/2}),true);
});

test('a roof can continue across a supporting wall without competing with the existing lip',()=>{
 const wallBelow={...wall,id:'support',x:0,z:0,y:.04};
 const newSlab={...tile,id:'new',type:'cover',w:1,d:1,h:.18,y:2.65,z:.5};
 const saved={...newSlab,id:'saved',z:-.5};
 const c=scene([wallBelow,saved]);
 c.movableItems[1].joinedPanel=snap.wallPanelEdges(saved,[wallBelow]);
 near(snap.footprintBounds(c.movableItems[1].joinedPanel).b,.09);
 near(snap.footprintBounds(snap.wallPanelEdges(saved,[wallBelow],[newSlab])).b,0);
 assert.equal(c.buildPlacementValid(newSlab),true);
 assert.equal(c.buildPlacementValid({...newSlab,z:.25}),false);
});

test('resizing a roof keeps the near corner fixed from either side and at quarter turns',()=>{
 const roof={...tile,type:'cover',x:4,z:6,w:1,d:1};
 for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2]){
  const original={...roof,angle};
  const edges=snap.footprintBounds(original);
  for(const side of [-1,1]){
   const result=snap.resizeRoofFromNearEdge(original,7,5,{x:4+side*3,z:6+side*3},{x:-side,z:-side});
   const after=snap.footprintBounds(result);
   near(after[side<0?'l':'r'],edges[side<0?'l':'r']);
   near(after[side<0?'t':'b'],edges[side<0?'t':'b']);
   near(result.y,roof.y);
  }
 }
});

test('wall-edge clearance applies to large and small furniture, in either placement order',()=>{
 const edge={...wall,x:1,z:0,w:3};
 const fixed={x1:-.5,x2:2.5,z1:0,z2:0,y:0,height:2.65,thickness:.18,public:true};
 for(const [type,cat,w,h,d] of [
  ['bed','quarto',1.6,.75,2],
  ['fridge','cozinha',.85,1.85,.9],
  ['sofa','sala',2.1,.9,.9],
  ['bathvanity','banheiro',1.2,.85,.55],
  ['floorlamp','lighting',.42,1.7,.42]
 ]){
  const furniture={type,x:1,y:0,z:d/2+.01,w,h,d,angle:0};
  const configure=(records,options)=>{
   const c=scene(records,options);
   c.catalog[type]={cat};c.overhead=c.structuralCeiling=()=>Infinity;
   return c;
  };
  assert.equal(configure([edge]).buildPlacementValid(furniture),true,type);
  assert.equal(configure([furniture]).buildPlacementValid(edge),true,type);
  assert.equal(configure([],{fixedWalls:[fixed]}).buildPlacementValid(furniture),true,type);
  assert.equal(configure([edge]).buildPlacementValid({...furniture,z:d/2-.05}),false,type);
  assert.equal(configure([furniture]).buildPlacementValid({...edge,z:.06}),false,type);
 }
});

test('a guardrail and wall meet the face of a perpendicular guardrail on a slab corner',()=>{
 const slab={l:0,r:3,t:0,b:3,top:2.65};
 const side={type:'glassrail',x:2.955,z:.5,y:2.65,w:1,h:1.05,d:.09,angle:Math.PI/2};
 const origin={x:2.5,y:4.15,z:.05},dir={x:0,y:-1,z:0};
 for(const draft of [{...side,angle:0},{...wall,w:1,angle:0}]){
  const candidates=snap.slabLinearCandidates(draft,[slab],origin,dir,6,{autoRotate:false,neighbors:[side]});
  const fit=candidates.find(p=>p.z<.12&&Math.abs(p.x-2.455)<.01);
  assert.ok(fit,draft.type);
  near(snap.footprintBounds(fit).r,snap.footprintBounds(side).l);
  assert.equal(snap.structuralOverlap(fit,side),false);
  assert.equal(snap.slabFootprintSupport(fit,[slab]),slab.top);
 }
});

test('an upper brick wall fits between both inside faces on the aimed slab edge',()=>{
 const slab={l:0,r:3,t:0,b:3,top:2.65};
 const left={...wall,id:'left',x:1,z:1,w:2,y:2.65,angle:Math.PI/2};
 const right={...left,id:'right',x:2};
 const draft={...wall,type:'brickwall',w:1,angle:0};
 const positions=snap.slabLinearCandidates(draft,[slab],{x:1.5,y:4.2,z:.04},{x:0,y:-1,z:0},6,{autoRotate:false,neighbors:[left,right]});
 const fit=positions.find(p=>p.z<.1&&Math.abs(p.x-1.5)<.01);
 assert.ok(fit);
 near(fit.w,.82);
 assert.equal(snap.structuralOverlap(fit,left),false);
 assert.equal(snap.structuralOverlap(fit,right),false);
});

test('saved glass and metal guardrails survive client map sanitation at catalog depth',()=>{
 const c=scene();
 Object.assign(c,{canFinish:()=>false,normalizeFinish:()=>'',lotAt:()=>({l:-4,r:4,t:-4,b:4})});
 for(const type of ['glassrail','metalrail'])c.catalog[type]={cat:'fences'};
 vm.runInContext(cut('cleanBuild','cleanOriginal'),c);
 for(const [type,d] of [['glassrail',.09],['metalrail',.10]]){
  const rail={...wall,id:type,type,w:1,h:1.05,d,y:2.65,color:0x334455};
  assert.equal(c.cleanBuild(rail)?.d,d);
  assert.equal(c.cleanBuild({...rail,d:d-.01}),null);
 }
 assert.equal(c.cleanBuild({...wall,id:'wall',d:.09,color:0}),null);
});

test('glass guardrail fills the slab gap beside a perpendicular sliding door and wall',()=>{
 const slab={l:0,r:3,t:0,b:4,top:2.65};
 const left={id:'left',type:'glassrail',x:1.5,z:.045,y:2.65,w:1,d:.09,h:1.05,angle:0};
 const door={...wall,id:'door',type:'sliding',x:2.94,z:1,y:2.65,w:2,angle:Math.PI/2};
 const right={...door,id:'right',type:'brickwall',z:2.5,w:1};
 const c=scene([left,door,right]);
 c.catalog.glassrail={cat:'fences'};
 c.floorTargets=()=>[slab];
 const aim={x:2.52,y:4.4,z:.04};
 const candidates=snap.slabLinearCandidates({...left,id:'new'},[slab],aim,{x:0,y:-1,z:0},6,{autoRotate:false,neighbors:[left,door,right]});
 const fitted=candidates.find(p=>Math.abs(snap.footprintBounds(p).r-2.85)<.00001&&p.z<.1);
 assert.ok(fitted);
 near(snap.footprintBounds(fitted).l,2);
 assert.equal(c.buildPlacementValid(fitted),true);
 assert.equal(c.buildPlacementValid({...fitted,x:2.94}),false);
});
