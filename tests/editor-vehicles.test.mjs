import test from 'node:test';
import assert from 'node:assert/strict';
import {FINISHES,validFinish,normalizeFinish,canFinish} from '../frontend/finishes.js';
import {canDriveAt,vehicleStep,VEHICLES} from '../frontend/vehicles.js';
import {lotVisible,distanceToLot} from '../frontend/scene-distance.js';
import {createLots} from '../frontend/village-layout.js';
test('finish allowlist and legacy default',()=>{
 for(const f of Object.keys(FINISHES))assert.equal(normalizeFinish(f),f);
 for(const f of [null,undefined,'__proto__','unknown',2]){assert.equal(validFinish(f),false);assert.equal(normalizeFinish(f),'')}
 assert.equal(canFinish('pool'),false);assert.equal(canFinish('chair'),true);
});
test('vehicle footprint stays on roads and acceleration and brakes are bounded',()=>{
 assert.ok(canDriveAt('car',0,22,-Math.PI/2));assert.ok(canDriveAt('bike',-58,0,0));
 assert.equal(canDriveAt('car',0,0,0),false);assert.equal(canDriveAt('car',0,19,0),false);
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
 assert.equal(canDriveAt('car',0,18.15,-Math.PI/2),false);
 assert.equal(canDriveAt('bike',0,18.15,-Math.PI/2,()=>true),false);
 let bike={kind:'bike',x:0,z:18.9,yaw:0,speed:2};
 for(let i=0;i<10;i++)bike=vehicleStep(bike,{throttle:1},.05);
 assert.ok(bike.z<18.683);
});
