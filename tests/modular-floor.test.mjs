import * as windowInserts from '../frontend/window-inserts.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as snap from '../frontend/construction-snap.js';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
function cut(from,to){const a=html.indexOf('function '+from+'('),b=html.indexOf('function '+to+'(',a);assert.ok(a>=0&&b>a);return html.slice(a,b)}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const lot={id:'N4',l:-10,r:10,t:-10,b:10};
const deck={id:'deck',type:'deck',x:.5,z:.5,y:-.192,w:1,d:1,h:.2,angle:0,color:123};
const extent=(w,d,a)=>({x:Math.abs(Math.cos(a))*w+Math.abs(Math.sin(a))*d,z:Math.abs(Math.cos(a))*d+Math.abs(Math.sin(a))*w});
function context(records=[],{house=false,pool=false}={}){
 const c={...windowInserts,...snap,originalHouse:house,inHouse:(x,z)=>house&&x<0,scale:.0335,LEVEL_HEIGHT:2.9,HOUSE_BASE:.12,pergola:{l:999,r:999,t:999,b:999},frontRoom:{left:0},village:null,buildEditSource:null,structuralSurfaces:[],solariumMode:true,
 lotAt:(x,z)=>x>=lot.l&&x<=lot.r&&z>=lot.t&&z<=lot.b?lot:null,
 rotatedExtent:extent,movableItems:records.map(r=>({custom:true,id:r.id,buildType:r.type,group:{position:{x:r.x,y:r.y,z:r.z}},size:{x:r.w,y:r.h,z:r.d},yaw:r.angle,rec:r})),
 builtPoolBounds:pool?[{outerL:1.2,outerR:3,outerT:-1,outerB:1}]:[],customPoolAt:(x,z)=>pool&&x>1.2&&x<3&&z>-1&&z<1,inPool:()=>false,structureBands:()=>[],itemEnabled:()=>true,itemParts:()=>false,MAX_OBJECTS:512,
 itemExtent:i=>extent(i.size.x,i.size.z,i.yaw),serializeBuild:i=>i.rec};
 vm.createContext(c);
 vm.runInContext(cut('isLevelFloor','slideTop')+cut('gridBuildPosition','smartBuildSnap')+cut('floorReplacementPlan','buildPlacementValid'),c);
 return c;
}
test('coverings and previously saved floors rise above native grass and existing slabs',()=>{
 const c=context();
 const rec=c.normalizeFloor(deck);near(rec.y+rec.h,.044);assert.ok(rec.y+rec.h>.009);assert.ok(c.floorPlacementValid(rec));
 const house=context([],{house:true});const h=house.normalizeFloor({...deck,x:-.5});near(h.y+h.h,.155);assert.ok(house.floorPlacementValid(h));
 const crossing=house.normalizeFloor({...deck,x:.1});near(crossing.y+crossing.h,.155);assert.ok(house.floorPlacementValid(crossing));
});
test('overlap replaces the exact area and does not delete the rest of an old floor',()=>{
 const old={...deck,x:0,z:0,w:3,d:3,y:-.156,id:'old'};
 const c=context([old]);const next=c.normalizeFloor({...deck,x:0,z:0,type:'woodfloor',h:.12});
 assert.ok(c.floorPlacementValid(next));
 const changes=c.floorReplacementPlan(next);assert.equal(changes.length,1);assert.equal(changes[0].item.id,'old');
 near(changes[0].pieces.reduce((n,p)=>n+p.w*p.d,0),8);
});
test('grid cells near pool rim clip to dry ground while cells on water are rejected',()=>{
 const c=context([],{pool:true});
 const p=c.gridBuildPosition({...deck,x:1.1,z:.5,y:-.156});
 near(p.x+p.w/2,1.2);assert.ok(c.floorPlacementValid(p));
 const wet=c.gridBuildPosition({...deck,x:2,z:0,y:-.156});assert.equal(c.floorPlacementValid(wet),false);
});
test('new catalog footprints use the common grid and doorway height',()=>{
 const dims=type=>html.match(new RegExp(' '+type+':\\{[^\\n]*dims:\\[([^\\]]+)\\]'))[1].split(',').map(Number);
 for(const type of ['wall','shortwall','brickwall','door','doorwood','doorwhite','doordark','doorglass','doorbarn','window'])assert.deepEqual(dims(type),[1,2.65,.18],type);
 for(const type of ['sliding','doordouble','doorfrench','widewindow'])assert.deepEqual(dims(type),[2,2.65,.18],type);
 for(const type of snap.floorTypes){const [w,,d]=dims(type);assert.equal(w,1,type);assert.equal(d,1,type)}
 for(const type of snap.roofTypes){const [w,,d]=dims(type);assert.equal(w,1,type);assert.equal(d,1,type)}
});

test('crosshair targets ground rather than the bottom of the pool',()=>{
 const c=context([],{pool:true}),dir={x:.3,y:-1.476,z:-2.5};
 const len=Math.hypot(dir.x,dir.y,dir.z);for(const k of ['x','y','z'])dir[k]/=len;
 Object.assign(c,{catalog:{deck:{}},cam:{position:{x:.8,y:1.52,z:3},updateMatrixWorld(){},getWorldDirection(d){Object.assign(d,dir)}},placementDirection:{},feetY:0,jumpY:0,heldItem:null});
 vm.runInContext(cut('aimBuildRecord','rotateDraft'),c);
 const p=c.aimBuildRecord(deck,0);assert.ok(p);assert.ok(Math.abs(p.x-1.1)<.03);assert.ok(Math.abs(p.z-.5)<.06);
 const cell=c.gridBuildPosition({...deck,...p});assert.ok(c.floorPlacementValid(cell));near(cell.x+cell.w/2,1.2);
});

test('a flat roof or platform accepts a covering at its own height; unsupported gaps are rejected',()=>{
 const slab={...deck,type:'cover',id:'roof',x:.5,z:.5,w:1,d:1,h:.18,y:2.65};
 const c=context([slab]),ray={x:0,y:-1,z:0},origin={x:.5,y:4.4,z:.5};
 const hit=c.aimFloor(deck,origin,ray,8);
 const next=c.gridBuildPosition({...deck,...hit});
 near(next.y+next.h,2.65+.18+snap.FLOOR_CLEARANCE);
 assert.ok(c.floorPlacementValid(next));near(c.normalizeFloor(next).y,next.y);
 assert.equal(c.floorPlacementValid({...next,x:1}),false,'half unsupported');
 const replace=context([slab,{...next,id:'previous'}]);const newHit=replace.aimFloor({...deck,h:.12},origin,ray,8);
 near(newHit.y+.12,next.y+next.h,'replacement must not accumulate layers');
 assert.ok(replace.floorPlacementValid({...next,type:'woodfloor',h:.12,y:newHit.y}));
 const unsupported=context([{...slab,type:'gable'}]);const flat=unsupported.aimFloor(deck,origin,ray,8);near(flat.y+deck.h,.044);
 const legacy=context([{...slab,x:.68,z:.32}]);const placed=legacy.gridBuildPosition({...deck,...legacy.aimFloor(deck,{...origin,x:.68,z:.32},ray,8)});
 near(placed.x,.68);near(placed.z,.32);assert.ok(legacy.floorPlacementValid(placed));
});
