import test from 'node:test';
import assert from 'node:assert/strict';
import {bedRest,bedWakeCandidates,chooseHomeRest,publicCandidates,inside} from '../frontend/resting.js';
import {VillageClient} from '../frontend/multiplayer.js';
import {readFileSync} from 'node:fs';
import * as T from '../frontend/vendor/three.module.js?v=__BUILD_ID__';
import {GLTFLoader} from '../frontend/vendor/loaders/GLTFLoader.js?v=__BUILD_ID__';
import {composeCharacter} from '../frontend/character-models.js';
const plot={l:0,r:12,t:0,b:12,front:'b'};
const bed={id:'bed',x:6,z:6,y:2.9,yaw:0,width:1,depth:2.05,mattress:.7};
const ground=(x,z,limit)=>inside(plot,x,z)?0:null;
test('home spawn prefers a free side of the bed even on a higher floor',()=>{
 const rotated={...bed,yaw:Math.PI/2};
 const sides=bedWakeCandidates(rotated);
 const blocked=sides[0];
 const safe=(x,z,limit)=>x===blocked.x&&z===blocked.z?null:limit>2?2.9:0;
 const {sleep,spawn}=chooseHomeRest({plot,beds:[rotated],safe});
 assert.equal(sleep.bedId,'bed');assert.equal(spawn.y,2.9);
 assert.ok(Math.abs(sleep.x-(bed.x+bed.depth/2-.13))<1e-9);
 assert.notDeepEqual({x:spawn.x,z:spawn.z},{x:blocked.x,z:blocked.z});
 assert.ok(inside(plot,spawn.x,spawn.z));
});
test('without bed, spawn and rest on a free part of own plot',()=>{
 const {spawn,sleep}=chooseHomeRest({plot,safe:ground});
 assert.ok(inside(plot,spawn.x,spawn.z));assert.ok(inside(plot,sleep.x,sleep.z));
 assert.equal(spawn.y,0);assert.equal(sleep.y,.13);
});
test('blocked bed sides use a safe spawn elsewhere without losing the bed',()=>{
 const {spawn,sleep}=chooseHomeRest({plot,beds:[bed],safe:(x,z,limit)=>limit<1?ground(x,z,limit):null});
 assert.equal(sleep.bedId,'bed');assert.equal(spawn.y,0);assert.ok(inside(plot,spawn.x,spawn.z));
});
test('public sidewalk fallback is repeatable and skips obstructed locations',()=>{
 const sidewalk=[{l:-20,r:20,t:-2,b:0}];
 const points=[...publicCandidates('resident',sidewalk)];
 assert.deepEqual(points,[...publicCandidates('resident',sidewalk)]);
 const first=points[0];
 const {sleep,spawn}=chooseHomeRest({publicPoints:points,safe:(x,z)=>Math.abs(x-first.x)<.1?null:.067});
 assert.ok(spawn);assert.ok(sleep);assert.notEqual(spawn.x,first.x);assert.equal(spawn.z,-1);
 assert.equal(spawn.y,.067);
});
test('sleep message uses the connected realtime channel',()=>{
 const last=globalThis.WebSocket;globalThis.WebSocket={OPEN:1};
 try{
  const messages=[],c=new VillageClient(()=>{},()=>{},()=>{},()=>{});
  c.socket={readyState:1,send:msg=>messages.push(JSON.parse(msg))};
  c.sleep();assert.deepEqual(messages,[{type:'sleep'}]);
  c.socket.readyState=0;c.sleep();assert.equal(messages.length,1);
 }finally{if(last===undefined)delete globalThis.WebSocket;else globalThis.WebSocket=last}
});
test('real 3D avatar lies head toward pillow for each cardinal bed rotation',async()=>{
 const b=readFileSync(new URL('../frontend/assets/characters/Casual_2.glb',import.meta.url));
 const g=await new Promise((r,j)=>new GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',r,j));
 const avatar=composeCharacter({casual:g}),root=new T.Group(),body=new T.Group();root.add(body);body.add(avatar.model);
 avatar.play('Idle');avatar.update(0);avatar.pose(1);
 for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const rest=bedRest({...bed,yaw});
  root.position.set(rest.x,rest.y,rest.z);root.rotation.y=rest.yaw;body.rotation.x=Math.PI/2;body.scale.setScalar(rest.scale);root.updateMatrixWorld(true);
  const head=avatar.head.getWorldPosition(new T.Vector3());
  const foot=avatar.model.getObjectByName('FootL').getWorldPosition(new T.Vector3());
  const towardsPillow=new T.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
  assert.ok(head.clone().sub(foot).dot(towardsPillow)>1,'head lies towards pillow');
  assert.ok(Math.abs(head.y-foot.y)<.35,'body lies nearly horizontal');
  assert.ok(head.clone().sub(new T.Vector3(bed.x,bed.y,bed.z)).dot(towardsPillow)<bed.depth/2,'head stays inside mattress');
 }
});
test('online transition removes sleeping avatar and menu never sends active poses',()=>{
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 assert.match(html,/function receivePose\(data\)\{[^\n]*removeSleepingAvatar\(data.id\)/);
 assert.match(html,/village\.sleep\(\);lastActivePose=null;clearSleepingPlayers\(\)/);
 assert.match(html,/if\(poseClock>=\.1&&\$\('startMenu'\)\.hidden\)/);
 assert.match(html,/\$\('startMenu'\)\.hidden=true;spawnAtHome\(\)/);
 assert.doesNotMatch(html,/restoreWalkPosition|savedWalkPosition/);
});
