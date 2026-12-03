import test from 'node:test';
import assert from 'node:assert/strict';
import {thirdPersonOrbit} from '../frontend/camera-orbit.js';
import {drawMinimap} from '../frontend/minimap.js';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
test('shoulder camera follows yaw and pitch, above and to the right of the character',()=>{
 const target={x:0,y:1.52,z:0},offset=.95,eye=thirdPersonOrbit(target,0,0,3.2,undefined,offset);
 assert.ok(eye.x>.9&&eye.z>3&&eye.y>2);
 const turn=thirdPersonOrbit(target,Math.PI/2,0,3.2,undefined,offset);
 assert.ok(turn.x>3&&turn.z<-.9);
 const high=thirdPersonOrbit(target,0,-.6,3.2,undefined,offset),low=thirdPersonOrbit(target,0,.5,3.2,undefined,offset);
 assert.ok(high.y>eye.y&&low.y<eye.y);
 assert.match(html,/car\?0:ride\?\.kind==='bike'\?\.7:\.95/);
 assert.match(html,/const aim=ride\?target:cam\.position\.clone\(\)\.addScaledVector\(cam\.getWorldDirection/);
 assert.match(html,/thirdCamera\.lookAt\(aim\)/);
});
test('shoulder camera falls back to centered in a narrow passage and respects a rear wall',()=>{
 const target={x:0,y:1.52,z:0},eye=thirdPersonOrbit(target,0,0,3.2,p=>Math.abs(p.x)>.35,.95);
 assert.ok(eye.distance>3&&Math.abs(eye.x)<=.35);
 const back=thirdPersonOrbit(target,0,0,3.2,p=>p.z>1,.95);
 assert.ok(back.z<=1&&back.distance<1.2);
});
test('own map marker is large in CSS pixels, high-contrast and preserves heading across density',()=>{
 for(const dpr of [1,2]){
  const calls=[],c=new Proxy({}, {get:(o,k)=>(...args)=>calls.push([k,...args]),set:(o,k,v)=>{calls.push([k,v]);return true}});
  drawMinimap(c,640*dpr,330*dpr,{bounds:{l:0,r:100,t:0,b:50},roads:[],lots:[],states:new Map(),playerId:1,built:new Set(),players:[{x:15,z:15}],self:{x:40,z:30,yaw:1.3},legend:false,pixelRatio:dpr});
  const arcs=calls.filter(x=>x[0]==='arc');
  assert.equal(arcs.length,3);
  assert.ok(arcs[2][3]/dpr>=15&&arcs[2][3]/dpr<=18);
  assert.ok(arcs[2][3]>arcs[0][3]*2.8);
  assert.ok(calls.some(x=>x[0]==='rotate'&&x[1]===-1.3));
  assert.ok(calls.some(x=>x[0]==='strokeStyle'&&x[1]==='#eafff7'));
 }
});
