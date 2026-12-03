import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {FINISHES,validFinish,normalizeFinish,canFinish} from '../frontend/finishes.js';
import {canDriveAt,vehicleStep,vehicleFootprint,vehicleOverlaps,vehicleOverlapsRect,VEHICLES} from '../frontend/vehicles.js';
import {lotVisible,distanceToLot} from '../frontend/scene-distance.js';
import {createLots} from '../frontend/village-layout.js';
test('finish allowlist and legacy default',()=>{
 for(const f of Object.keys(FINISHES))assert.equal(normalizeFinish(f),f);
 for(const f of [null,undefined,'__proto__','unknown',2]){assert.equal(validFinish(f),false);assert.equal(normalizeFinish(f),'')}
 assert.equal(canFinish('pool'),false);assert.equal(canFinish('chair'),true);
});
test('vehicle footprint stays inside the village and acceleration and brakes are bounded',()=>{
 assert.ok(canDriveAt('car',0,22,-Math.PI/2));assert.ok(canDriveAt('bike',-58,0,0));
 assert.ok(canDriveAt('car',0,0,0));assert.ok(canDriveAt('car',0,19,0));assert.equal(canDriveAt('car',-64,0,0),false);
 let s={kind:'car',x:0,z:22,yaw:-Math.PI/2,speed:0};
 for(let i=0;i<80;i++)s=vehicleStep(s,{throttle:1},.05);
 assert.ok(s.x>10);assert.ok(s.speed<=VEHICLES.car.forward);
 for(let i=0;i<80;i++)s=vehicleStep(s,{brake:true},.05);
 assert.equal(s.speed,0);
 const q=vehicleStep(s,{throttle:1},.05,()=>true);assert.equal(q.x,s.x);assert.equal(q.speed,0);
});
test('distance visibility uses plot edges and hysteresis',()=>{
 const l=createLots().find(l=>l.id==='N3');
 assert.equal(distanceToLot(0,0,l),0);assert.ok(lotVisible(l,0,0,'low'));
 assert.equal(lotVisible(l,180,0,'high'),false);
 assert.equal(lotVisible(l,l.r+56,0,'low',true),true);
 assert.equal(lotVisible(l,l.r+56,0,'low',false),false);
});
test('bike can cross the curb onto the sidewalk but not ride through obstacles',()=>{
 assert.ok(canDriveAt('bike',0,18.15,-Math.PI/2));
 assert.ok(canDriveAt('car',0,18.15,-Math.PI/2));
 assert.equal(canDriveAt('bike',0,18.15,-Math.PI/2,()=>true),false);
 let bike={kind:'bike',x:0,z:18.9,yaw:0,speed:2};
 for(let i=0;i<10;i++)bike=vehicleStep(bike,{throttle:1},.05);
 assert.ok(bike.z<18.683);
});

test('car enters a clear garage opening but stops at thin walls',()=>{
 const walls=[[-8,-1,-.06,.06],[1,8,-.06,.06],[-8,8,-5.06,-4.94]];
 const occupancy=(kind,x,z,yaw)=>canDriveAt(kind,x,z,yaw)&&!walls.some(w=>vehicleOverlapsRect(kind,x,z,yaw,...w));
 let s={kind:'car',x:0,z:3,yaw:0,speed:10};
 for(let i=0;i<100;i++)s=vehicleStep(s,{throttle:1},.05,undefined,occupancy);
 assert.ok(s.z<-1.75&&s.z>-3.3);assert.equal(s.speed,0);
 assert.equal(occupancy('car',1.1,0,0),false);
 assert.equal(occupancy('car',0,0,Math.PI/2),false);
});

test('live vehicle collision accepts floors, rejects walls, pools and restricted lots',()=>{
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 const code=html.slice(html.indexOf('function driveContext('),html.indexOf('function vehicleAction('));
 const context=vm.createContext({VEHICLES,canDriveAt,vehicleFootprint,vehicleOverlaps,vehicleOverlapsRect,
  movableItems:[],solids:[],lots:[],village:{lots:new Map()},activeItemCollision:()=>true,itemNearPoint:()=>true,
  originalHouse:false,solariumMode:false,playerWaterAt:()=>null,playerGround:()=>0,sidewalkSupport:()=>.06,
  isLevelFloor:type=>type==='deck',itemExtent:i=>({x:i.size.x,z:i.size.z}),
  itemParts:(i,fn)=>fn(i.group.position.x-i.size.x/2,i.group.position.x+i.size.x/2,i.group.position.y,i.group.position.y+i.size.y,i.group.position.z-i.size.z/2,i.group.position.z+i.size.z/2)});
 vm.runInContext(code,context);
 const at=()=>vm.runInContext('drivePose("car",0,0,0)',context);
 assert.equal(at(),.06);
 context.movableItems.push({buildType:'deck',size:{x:4,y:.12,z:4},group:{position:{x:0,y:0,z:0},userData:{}}});
 assert.equal(at(),.12);
 context.solids.push({x1:-3,z1:.2,x2:3,z2:.2,y:0,height:2.65,thickness:.1,public:true});
 assert.equal(at(),null);context.solids[0].passable=true;assert.equal(at(),.12);
 context.playerWaterAt=()=>({});assert.equal(at(),null);context.playerWaterAt=()=>null;
 context.lots.push({id:'S1',l:.7,r:10,t:-5,b:5});context.village.lots.set('S1',{visitable:false});assert.equal(at(),null);
});
test('vehicle game update retains independent camera yaw and pitch during driving',()=>{
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8'),code=html.slice(html.indexOf('function updateRide('),html.indexOf('function syncRemoteVehicle('));
 const g={position:{y:0,set(x,y,z){Object.assign(this,{x,y,z})}},rotation:{}};
 const context=vm.createContext({VEHICLES,vehicleStep,ride:{kind:'car',x:0,z:0,yaw:0,speed:3,model:{g,wheels:[]},ground:0},
  yaw:1.1,pitch:.35,keys:{w:true,d:true},joystick:{x:0,y:0},performance:{now:()=>100},
  canRent:()=>false,$:()=>({}),driveContext:()=>({}),drivePose:()=>0,cam:{position:{},rotation:{set(){}}},
  feetY:0,jumpY:0,jumpV:0,grounded:true,T:{MathUtils:{lerp:(a,b,t)=>a+(b-a)*t}},overhead:()=>Infinity});
 vm.runInContext(code+';updateRide(.05,false)',context);
 assert.ok(context.ride.z<0&&context.ride.yaw!==0);
 assert.ok(Math.abs(context.yaw-context.ride.yaw-1.1)<1e-9);
 assert.equal(context.pitch,.35);
});
