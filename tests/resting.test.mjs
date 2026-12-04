import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import {bedRest,bedWakeCandidates,chooseHomeRest,publicCandidates,inside,RECONNECT_GRACE_MS,positionLease,recentPosition,mergePositionLease,chooseResumeSpawn,ownOverview} from '../frontend/resting.js';
import {createLots,CONDO} from '../frontend/village-layout.js';
import {VillageClient} from '../frontend/multiplayer.js';
import {readFileSync} from 'node:fs';
import * as T from '../frontend/vendor/three.module.js?v=__BUILD_ID__';
import {GLTFLoader} from '../frontend/vendor/loaders/GLTFLoader.js?v=__BUILD_ID__';
import {composeCharacter} from '../frontend/character-models.js';
import {settleSleepingModel} from '../frontend/sleep-pose.js';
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
test('real 3D avatar curls on its side with hands near face, centered and grounded on each bed rotation',async()=>{
 const b=readFileSync(new URL('../frontend/assets/characters/Casual_2.glb',import.meta.url));
 const g=await new Promise((r,j)=>new GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',r,j));
 const avatar=composeCharacter({casual:g}),root=new T.Group(),body=new T.Group();root.add(body);body.add(avatar.model);
 for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const rest=bedRest({...bed,yaw});
  root.position.set(rest.x,rest.y,rest.z);root.rotation.y=rest.yaw;
  const result=settleSleepingModel(root,body,avatar,rest);
  const joint=n=>avatar.model.getObjectByName(n).getWorldPosition(new T.Vector3());
  const head=joint('Head'),foot=joint('FootL'),knee=joint('LowerLegL'),hip=joint('UpperLegL');
  const towardsPillow=new T.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
  const side=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
  assert.ok(head.clone().sub(foot).dot(towardsPillow)>.6);
  assert.ok(Math.abs(head.y-foot.y)<.35);
  assert.ok(hip.clone().sub(knee).normalize().dot(foot.clone().sub(knee).normalize())>.1,'knees flex instead of straight legs');
  assert.ok(joint('WristL').distanceTo(head)<.37,'hand near face');
  assert.ok(root.localToWorld(result.head.clone()).distanceTo(head)<1e-6);
  const bounds=new T.Box3();avatar.model.traverseVisible(o=>{if(o.isSkinnedMesh)o.skeleton.update();if(o.isMesh)bounds.expandByObject(o,true)});
  assert.ok(Math.abs(bounds.min.y-rest.surfaceY-.012)<.001,'rests on mattress');
  assert.ok(Math.abs(bounds.getCenter(new T.Vector3()).sub(new T.Vector3(bed.x,0,bed.z)).dot(side))<.001,'centered on bed');
  assert.ok(Math.abs(head.clone().sub(new T.Vector3(bed.x,0,bed.z)).dot(towardsPillow))<bed.depth/2);
 }
 avatar.update(0);assert.ok(avatar.model.getObjectByName('FootL').position.distanceTo(new T.Vector3())<.5,'animation can restore normal foot control');
});
test('online transition removes sleeping avatar and menu never sends active poses',()=>{
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 assert.match(html,/function receivePose\(data\)\{[^\n]*removeSleepingAvatar\(data.id\)/);
 assert.match(html,/village\.sleep\(\);lastActivePose=null;lastActivePoseSentAt=0;clearSleepingPlayers\(\)/);
 assert.match(html,/if\(poseClock>=\.1&&\$\('startMenu'\)\.hidden\)/);
 assert.match(html,/\$\('startMenu'\)\.hidden=true;resumeGame\(\)/);
 assert.doesNotMatch(html,/restoreWalkPosition|savedWalkPosition/);
});

test('reconnect lease is valid for less than five minutes, not at expiry',()=>{
 const pose={x:15,y:2.9,z:40,yaw:.7},now=100000;
 const lease=positionLease(pose,now,RECONNECT_GRACE_MS);
 assert.equal(lease.until,now+300000);
 assert.deepEqual(recentPosition(lease,now+299999),lease);
 assert.equal(recentPosition(lease,now+300000),null);
 assert.equal(positionLease(pose,now,0),null);
 assert.equal(positionLease({...pose,x:NaN},now,1000),null);
});
test('server-relative TTL does not refresh an older saved position',()=>{
 const p={x:10,y:0,z:22,yaw:1};
 const lease=positionLease(p,1000,300000);
 assert.deepEqual(mergePositionLease(lease,{...p,x:7,remainingMs:1000},2000),lease);
 assert.equal(mergePositionLease(null,{...p,remainingMs:1200},900000).until,901200);
 assert.equal(mergePositionLease(lease,{...p,remainingMs:0},301000),null);
});
test('reconnect restores exact road or upper-floor coordinates and heading',()=>{
 for(const p of [{x:20,y:0,z:22,yaw:2},{x:55,y:5.8,z:35,yaw:1.5}]){
  assert.deepEqual(chooseResumeSpawn(p,(_,__,height)=>height),p);
 }
});
test('reconnect searches nearby when blocked and falls back home if no safe spot',()=>{
 const p={x:20,y:2.9,z:35,yaw:2};
 const nearby=chooseResumeSpawn(p,(x,z)=>x===p.x&&z===p.z?null:2.9);
 assert.ok(nearby);assert.equal(nearby.y,p.y);assert.ok(Math.hypot(nearby.x-p.x,nearby.z-p.z)<=1.41);
 assert.equal(chooseResumeSpawn(p,()=>null),null);
 assert.equal(chooseResumeSpawn(p,(x,z)=>x===p.x&&z===p.z?null:0),null);
 assert.equal(chooseResumeSpawn(null,()=>0),null);
});
test('2D and 3D both frame the owned lot, never another player’s principal house',()=>{
 const plots=createLots(),states=new Map([['N3',{owner:'other'}],['S3',{owner:'will'}]]);
 const own=plots.find(p=>p.id==='S3');
 assert.deepEqual(ownOverview(plots,states,'will',CONDO),{id:'S3',x:(own.l+own.r)/2,z:(own.t+own.b)/2,width:own.r-own.l,depth:own.b-own.t});
 assert.equal(ownOverview(plots,states,'other',CONDO).id,'N3');
 const fallback=ownOverview(plots,states,'unassigned',CONDO);
 assert.equal(fallback.id,null);assert.equal(fallback.x,(CONDO.l+CONDO.r)/2);
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 assert.match(html,/ownOverview\(villageLots,village\?\.lots\|\|new Map\(\),village\?\.player\?\.id,condo\)/);
 assert.match(html,/if\(mode!=='walk'&&\(!incremental\|\|ownChanged\)\)reset\(mode\)/);
 assert.match(html,/\$\('orbit'\)\.onclick=\(\)=>reset\('orbit'\);\$\('top'\)\.onclick=\(\)=>reset\('top'\)/);
});
test('only sent poses extend the local grace period',()=>{
 const last=globalThis.WebSocket;globalThis.WebSocket={OPEN:1};
 try{
  const messages=[],c=new VillageClient(()=>{},()=>{},()=>{},()=>{});
  c.socket={readyState:1,bufferedAmount:0,send:msg=>messages.push(JSON.parse(msg))};
  assert.equal(c.send({x:1}),true);
  c.socket.bufferedAmount=8192;assert.equal(c.send({x:2}),false);
  c.socket.readyState=0;assert.equal(c.send({x:3}),false);
  assert.deepEqual(messages,[{x:1}]);
 }finally{if(last===undefined)delete globalThis.WebSocket;else globalThis.WebSocket=last}
});

test('home spawn lies down in the selected bed and offers waking at its clear side',()=>{
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 const start=html.indexOf('function spawnAtHome()'),end=html.indexOf('function placeSpawn(spawn)',start);
 const plan=chooseHomeRest({plot,beds:[bed],safe:(x,z)=>inside(plot,x,z)?bed.y:null});
 const button={},classes=new Set(),spawns=[];
 const context=vm.createContext({
  $:()=>button,localBedRest:null,keys:{},resetJoystick(){},performance:{now:()=>0},
  document:{body:{classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)}}},
  village:{player:{}},homeRest:()=>plan,chooseResumeSpawn,resumeSafe:()=>bed.y,
  placeSpawn(spawn){spawns.push(spawn);context.clearLocalBedRest()}
 });
 vm.runInContext(html.slice(start,end),context);
 context.spawnAtHome();
 assert.equal(context.localBedRest.sleep.bedId,bed.id);
 assert.equal(button.textContent,'Levantar');
 assert.ok(classes.has('bed-resting'));
 assert.equal(button.onclick(),true);
 assert.equal(context.localBedRest,null);
 assert.equal(spawns.length,2);
 assert.deepEqual({...spawns[1]},plan.spawn);
});
