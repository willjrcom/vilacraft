import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from '../frontend/vendor/loaders/GLTFLoader.js?v=__BUILD_ID__';
import * as T from '../frontend/vendor/three.module.js?v=__BUILD_ID__';
import {bikePedalPhase,bikePedalTargets,walkAnimation,BIKE_RIDER_SCALE,BIKE_SEAT,BIKE_HANDLE} from '../frontend/bike-rig.js';
import {clone as cloneRig} from '../frontend/vendor/utils/SkeletonUtils.js?v=__BUILD_ID__';
import {composeCharacter} from '../frontend/character-models.js';
const files={casual:'Casual_2',hoodie:'Casual_Hoodie',beach:'Beach',worker:'Worker',long:'Female_Casual',maleSuit:'Male_Suit',malePunk:'Male_Punk',femaleFormal:'Female_Formal',femalePunk:'Female_Punk',femaleWorker:'Female_Worker'};
test('modular character meshes bind to one rig and swap clothing',async()=>{
 const loaded={};for(const [key,name] of Object.entries(files)){const b=readFileSync(new URL('../frontend/assets/characters/'+name+'.glb',import.meta.url));loaded[key]=await new Promise((resolve,reject)=>new GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',resolve,reject))}
 const avatar=composeCharacter(loaded);
 assert.equal(avatar.head.name,'Head');
 const opts={shirt:'hoodie',pants:'shorts',hair:'long',pantsColor:0x123456,hairColor:0x432100};avatar.appearance(opts,0x337755);
 const arm=avatar.model.getObjectByName('CharacterArmature');
 for(const [name,visible] of [['Casual_Body',true],['Beach_Legs',true],['Casual2_Body',false],['Casual2_Legs',false]])assert.ok(arm.children.some(n=>n.name===name&&n.visible===visible),name);
 for(const [shirt,pants,shoes,hair] of [['tank','formal','formal','styled'],['formal','punk','boots','ponytail'],['punk','work','summer','punk']]){avatar.appearance({...opts,shirt,pants,shoes,hair},0x337755);assert.ok(arm.children.some(n=>n.name.endsWith('_Body')&&n.visible));assert.ok(arm.children.some(n=>n.name.endsWith('_Legs')&&n.visible));assert.ok(arm.children.some(n=>n.name.endsWith('_Feet')&&n.visible));assert.ok(arm.children.some(n=>n.name.endsWith('_Head')&&n.visible))}
 const before=arm.children.filter(n=>/_(Body|Legs|Head|Feet)$/.test(n.name)&&n.visible).map(n=>n.name).sort();
 const restore=avatar.isolatePart('Body');const during=arm.children.filter(n=>/_(Body|Legs|Head|Feet)$/.test(n.name)&&n.visible).map(n=>n.name);assert.ok(during.length>0&&during.every(n=>n.endsWith('_Body')),'only the selected garment is visible');restore();assert.deepEqual(arm.children.filter(n=>/_(Body|Legs|Head|Feet)$/.test(n.name)&&n.visible).map(n=>n.name).sort(),before,'thumbnail restores the avatar');
 const style={...opts,shirt:'tee',pants:'jeans',hair:'short',shoes:'casual'};
 avatar.appearance({...style,sex:'female'},0x337755);
 const female=arm.children.filter(n=>n.name.endsWith('_Body')&&n.visible).map(n=>n.name);
 avatar.appearance({...style,sex:'male'},0x337755);
 const male=arm.children.filter(n=>n.name.endsWith('_Body')&&n.visible).map(n=>n.name);
 assert.equal(female.length,1);assert.deepEqual(male,['Casual2_Body']);assert.notDeepEqual(female,male);
 avatar.play('Idle');avatar.update(0);
 const armBone=avatar.model.getObjectByName('UpperArmR');const neutral=armBone.quaternion.clone();
 for(const pose of [4,5,6]){avatar.update(0);avatar.pose(pose);assert.ok(1-Math.abs(armBone.quaternion.dot(neutral))>.001,`pose ${pose} must move the arm`);const once=armBone.quaternion.clone();avatar.update(0);avatar.pose(pose);assert.ok(1-Math.abs(armBone.quaternion.dot(once))<1e-8,`pose ${pose} must not accumulate`)}
 avatar.update(0);assert.ok(1-Math.abs(armBone.quaternion.dot(neutral))<1e-8,'natural restores the arm');
 // Actual rig joint positions, not Euler axis assumptions: all raised
 // wrists must be in front of the body and above the elbow, even rotated.
 const root=new T.Group();root.rotation.y=1.2;root.add(avatar.model);
 const pos=name=>avatar.model.worldToLocal(avatar.model.getObjectByName(name).getWorldPosition(new T.Vector3()));
 for(const id of [2,3,4,5,6]){avatar.update(0);avatar.pose(id);root.updateMatrixWorld(true);for(const side of id===2||id===5?['R']:['L','R']){
  const shoulder=pos('UpperArm'+side),elbow=pos('LowerArm'+side),wrist=pos('Wrist'+side);
  assert.ok(wrist.y>elbow.y+.04,'raised wrist '+id+side);
  assert.ok(wrist.z>shoulder.z+.01,'wrist in front '+id+side);
 }}
 // Real GLB finger tips must touch at the top and bottom of a recognizable
 // heart, and the space between the lobes must stay open.
 for(const sex of ['male','female']){
  avatar.appearance({...style,sex},0x337755);avatar.update(0);avatar.pose(6);root.updateMatrixWorld(true);
  const indexL=pos('Index4L'),indexR=pos('Index4R'),thumbL=pos('Thumb3L'),thumbR=pos('Thumb3R');
  assert.ok(indexL.distanceTo(indexR)<.045,'index fingertips form the notch');
  assert.ok(thumbL.distanceTo(thumbR)<.045,'thumb tips meet');
  assert.ok(indexL.y-thumbL.y>.075,'heart stays open vertically');
  assert.ok(pos('Index2L').x-pos('Index2R').x>.09,'heart has two rounded lobes');
  const old=pos('WristL');avatar.update(.35);avatar.pose(6);root.updateMatrixWorld(true);
  assert.ok(old.distanceTo(pos('WristL'))>.002,'heart has continuous subtle motion');
  assert.ok(pos('Index4L').distanceTo(pos('Index4R'))<.045,'motion preserves heart');
 }
 avatar.update(0);avatar.pose(2);const wave=pos('Index4R');avatar.update(.25);avatar.pose(2);assert.ok(wave.distanceTo(pos('Index4R'))>.003,'wave changes over time');
 avatar.play('Walk');avatar.update(.1);
});

test('real bike rig stays seated, tracks opposing crank pedals, and holds handlebars',async()=>{
 const b=readFileSync(new URL('../frontend/assets/characters/Casual_2.glb',import.meta.url));
 const g=await new Promise((r,j)=>new GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',r,j));
 const avatar=composeCharacter({casual:g}),root=new T.Group(),body=new T.Group();root.add(body);body.add(avatar.model);body.position.set(0,.2,.3);body.scale.setScalar(BIKE_RIDER_SCALE);root.position.set(3,0,-4);root.rotation.y=1.2;
 const pos=n=>root.worldToLocal(avatar.model.getObjectByName(n).getWorldPosition(new T.Vector3()));
 assert.equal(bikePedalPhase(1,0),1);assert.notEqual(bikePedalPhase(1,1),1);
 for(const pose of [1,2,6])for(const phase of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  avatar.update(.016);avatar.bikePose(root,phase,pose);root.updateMatrixWorld(true);
  assert.ok(pos('Body').distanceTo(new T.Vector3(0,BIKE_SEAT.y,BIKE_SEAT.z))<.001,'pelvis remains on saddle');
  for(const p of bikePedalTargets(phase)){
   const side=p.side<0?'L':'R';
   assert.ok(pos('Foot'+side).distanceTo(new T.Vector3(p.x,p.y+.028,p.z+.025))<.001,'foot follows crank');
   if(pose===1)assert.ok(pos('Wrist'+side).distanceTo(new T.Vector3(p.side*BIKE_HANDLE.halfWidth,BIKE_HANDLE.y+.025,BIKE_HANDLE.z+.055))<.14,'wrist near handle');
  }
 }
 avatar.update(0);avatar.play('Walk');avatar.update(.2);assert.ok(pos('Body').distanceTo(new T.Vector3(0,BIKE_SEAT.y,BIKE_SEAT.z))>.04,'leaving bicycle restores the normal rig');
});

test('walking uses the untouched native animation and restores it after custom poses',async()=>{
 const b=readFileSync(new URL('../frontend/assets/characters/Casual_2.glb',import.meta.url));
 const g=await new Promise((r,j)=>new GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',r,j));
 const avatar=composeCharacter({casual:g}),reference=cloneRig(g.scene),mixer=new T.AnimationMixer(reference);
 const idle=mixer.clipAction(g.animations.find(c=>c.name==='Idle')).play();mixer.update(0);
 const walk=mixer.clipAction(g.animations.find(c=>c.name==='Walk'));idle.fadeOut(.15);walk.reset().fadeIn(.15).play();avatar.play('Walk');
 for(let frame=0;frame<100;frame++){
  avatar.update(.016);mixer.update(.016);
  if(frame%5===0)avatar.pose(1);
  for(const name of ['UpperArmR','LowerArmL','Body','UpperLegL','LowerLegR','FootL','FootR']){
   const a=avatar.model.getObjectByName(name),r=reference.getObjectByName(name);
   assert.ok(a.position.distanceTo(r.position)<1e-6,name+' translation');
   assert.ok(1-Math.abs(a.quaternion.dot(r.quaternion))<1e-6,name+' rotation');
  }
  if(frame%10===0)avatar.pose(2);
 }
 assert.equal(walkAnimation(0,0,0,.016).clip,'Idle');
 assert.equal(walkAnimation(0,-.064,0,.016).clip,'Walk');
 assert.equal(walkAnimation(0,.064,0,.016).clip,'Run_Back');
 assert.equal(walkAnimation(.064,0,0,.016).clip,'Run_Right');
 assert.equal(walkAnimation(0,-.11,0,.016).clip,'Run');
 assert.ok(bikePedalTargets(bikePedalPhase(0,.05))[0].z<bikePedalTargets(0)[0].z);
 assert.ok(bikePedalTargets(bikePedalPhase(0,-.05))[0].z>bikePedalTargets(0)[0].z);
});
