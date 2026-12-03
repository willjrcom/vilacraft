import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from '../frontend/vendor/loaders/GLTFLoader.js?v=__BUILD_ID__';
import * as T from '../frontend/vendor/three.module.js?v=__BUILD_ID__';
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
