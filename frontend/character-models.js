import * as T from './vendor/three.module.js?v=__BUILD_ID__';
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js?v=__BUILD_ID__';
import {clone as cloneRig} from './vendor/utils/SkeletonUtils.js?v=__BUILD_ID__';
import {bikePedalTargets,BIKE_SEAT,BIKE_HANDLE} from './bike-rig.js?v=__BUILD_ID__';

const FILES={casual:'Casual_2',hoodie:'Casual_Hoodie',beach:'Beach',worker:'Worker',long:'Female_Casual',maleSuit:'Male_Suit',malePunk:'Male_Punk',femaleFormal:'Female_Formal',femalePunk:'Female_Punk',femaleWorker:'Female_Worker'};
const loader=new GLTFLoader(),models={},pending=new Map();
export function characterSlots(o){
 const female=o.sex==='female',male=o.sex==='male',base=female?'long':'casual';
 const body=({hoodie:'hoodie',jacket:'worker',tank:'beach',blouse:'long',formal:male?'maleSuit':'femaleFormal',punk:female?'femalePunk':'malePunk',work:male?'worker':'femaleWorker'})[o.shirt]||base;
 const legs=({shorts:'beach',jogger:'hoodie',formal:female?'femaleFormal':'maleSuit',punk:male?'malePunk':'femalePunk',work:male?'worker':'femaleWorker'})[o.pants]||base;
 const head=({long:'long',curly:'hoodie',ponytail:'femaleWorker',styled:'femaleFormal',punk:'malePunk'})[o.hair]||base;
 const feet=({formal:'maleSuit',boots:'femaleWorker',summer:'beach',flipflops:'beach',sandals:'beach'})[o.shoes]||base;
 return {body,legs,head,feet};
}
export function characterFilesForOutfit(o){return o?[...new Set(['casual',...Object.values(characterSlots(o))])]:Object.keys(FILES)}
export function getLoadedCharacterModels(outfit=null){return characterFilesForOutfit(outfit).every(id=>models[id])?models:null}
export function loadCharacterModels(outfit=null){
 const ids=characterFilesForOutfit(outfit);
 return Promise.all(ids.map(id=>{
  if(models[id])return models[id];
  if(!pending.has(id)){const path='./assets/characters/'+FILES[id]+'.glb',url=globalThis.vilaAssetURL?.(path)||path;pending.set(id,loader.loadAsync(url,e=>globalThis.vilaAssetProgress?.(url,e.loaded,e.lengthComputable?e.total:0)).then(model=>models[id]=model).finally(()=>{pending.delete(id);globalThis.vilaAssetProgress?.(url,null)}));}
  return pending.get(id);
 })).then(()=>models);
}
function findPart(scene,slot){let found=null;scene.traverse(o=>{if(!found&&o.name.endsWith('_'+slot))found=o});return found}
function duplicateMaterials(mesh){
 mesh.geometry=mesh.geometry.clone();
 mesh.material=Array.isArray(mesh.material)?mesh.material.map(m=>m.clone()):mesh.material.clone();
 mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
}
// All five Quaternius packs use the same named humanoid skeleton. Rebind
// clothing and heads to one cloned skeleton so every visible part animates together.
export function composeCharacter(models){
 const model=cloneRig(models.casual.scene),arm=model.getObjectByName('CharacterArmature'),bones=new Map();
 model.traverse(o=>{if(o.isBone)bones.set(o.name,o);if(o.isSkinnedMesh)duplicateMaterials(o)});
 if(!arm||!bones.get('Head'))throw new Error('Esqueleto do personagem indisponível');
 const slots={};for(const slot of ['Body','Legs','Head','Feet'])slots['casual:'+slot]=findPart(model,slot);
 function ensurePart(name,slot){
  const key=name+':'+slot;if(key in slots)return slots[key];
  if(!models[name])return null;const source=findPart(models[name].scene,slot);if(!source)return slots[key]=null;
  const part=source.clone(true);part.traverse(mesh=>{if(!mesh.isSkinnedMesh)return;duplicateMaterials(mesh);const sourceBones=mesh.skeleton.bones,target=sourceBones.map(b=>bones.get(b.name));if(target.some(b=>!b))throw new Error('Peça com esqueleto incompatível');const skeleton=new T.Skeleton(target,mesh.skeleton.boneInverses.map(m=>m.clone()));mesh.bind(skeleton,mesh.bindMatrix)});
  part.visible=false;arm.add(part);return slots[key]=part;
 }
 model.rotation.y=Math.PI;model.scale.setScalar(.94);const mixer=new T.AnimationMixer(model);let action=null,animation='';
 function play(name){const clip=models.casual.animations.find(c=>c.name===name)||models.casual.animations.find(c=>c.name==='Idle');if(!clip||animation===clip.name)return;animation=clip.name;const next=mixer.clipAction(clip);if(action){action.fadeOut(.15);next.reset().fadeIn(.15).play()}else next.reset().setEffectiveWeight(1).play();action=next}
 function appearance(o,shirtColor){
  const female=o.sex==='female',{body,legs,head,feet}=characterSlots(o);
  // Keep the last fully dressed model visible while a new pack downloads.
  if([body,legs,head,feet].some(id=>!models[id]))return false;
  model.scale.x=female?.88:.94;
  const active=new Set([body+':Body',legs+':Legs',head+':Head',feet+':Feet']);
  for(const key of active){const [name,slot]=key.split(':');ensurePart(name,slot)}
  for(const [key,part] of Object.entries(slots))if(part){part.visible=active.has(key);if(part.visible)part.traverse(mesh=>{if(!mesh.isMesh)return;for(const mat of (Array.isArray(mesh.material)?mesh.material:[mesh.material])){if(!mat?.color)continue;const name=mat.name||'';if(key.endsWith(':Body')&&!/skin|eye|hair/i.test(name))mat.color.setHex(shirtColor);if(key.endsWith(':Legs')&&!/skin|eye|hair/i.test(name))mat.color.setHex(o.pantsColor);if(key.endsWith(':Feet')&&!/skin|eye|hair/i.test(name))mat.color.setHex(o.shoesColor??0x343e47);if(key.endsWith(':Head')&&(/hair/i.test(name)||head==='femaleWorker'&&/^(DarkBrown|Brown)$/.test(name)||head==='femaleFormal'&&name==='Brown'||head==='malePunk'&&/^Red/.test(name))){mat.visible=o.hair!=='bald';mat.color.setHex(o.hairColor)}}})}
  return true;
 }
 // Render a garment on its own for a catalog thumbnail, restoring the avatar afterwards.
 function isolatePart(slot){const visibility=[],materials=new Map();for(const [key,part] of Object.entries(slots)){if(!part)continue;visibility.push([part,part.visible]);if(!key.endsWith(':'+slot))part.visible=false;else if(part.visible)part.traverse(mesh=>{if(!mesh.isMesh)return;for(const mat of (Array.isArray(mesh.material)?mesh.material:[mesh.material]))if(mat&&/skin/i.test(mat.name||'')){if(!materials.has(mat))materials.set(mat,mat.visible);mat.visible=false}})}return ()=>{for(const [part,visible] of visibility)part.visible=visible;for(const [mat,visible] of materials)mat.visible=visible}}
 // Pose in character space, not the imported bone's arbitrary local axes.
 // Aim each segment at an anatomical direction after the animation mixer.
 const poseBones=[...bones].filter(([name])=>/^(UpperArm|LowerArm|Wrist|Index[1-4]|Middle[1-4]|Ring[1-4]|Pinky[1-4]|Thumb[1-3])\.?[LR]$/.test(name));
 const bikeBones=[...bones].filter(([name])=>/^(Body|Abdomen|Torso|Chest|Neck|UpperLeg[LR]|LowerLeg[LR]|Foot[LR])$/.test(name));
 const bikeRest=new Map(bikeBones.map(([name,bone])=>[name,{position:bone.position.clone(),quaternion:bone.quaternion.clone()}]));
 // Keep the mixer's actual animated transform intact. Three caches unchanged
 // tracks: resetting bones to bind/idle each frame discards the cached pose.
 const layers=[...poseBones,...bikeBones].map(([,bone])=>({bone,position:bone.position.clone(),quaternion:bone.quaternion.clone()}));
 let elapsed=0,overridden=false;
 function clearOverrides(){if(!overridden)return;for(const l of layers){l.bone.position.copy(l.position);l.bone.quaternion.copy(l.quaternion)}overridden=false}
 function captureOverrides(){if(overridden)return;for(const l of layers){l.position.copy(l.bone.position);l.quaternion.copy(l.bone.quaternion)}overridden=true}
 function update(dt){clearOverrides();elapsed+=dt;mixer.update(dt)}
 const vec=(x,y,z)=>new T.Vector3(x,y,z);
 function aim(name,childName,direction,world=false){
  const b=bones.get(name),child=bones.get(childName);if(!b||!child)return;
  b.parent.updateWorldMatrix(true,false);
  const inverse=new T.Matrix4().copy(b.parent.matrixWorld).invert();
  const from=child.getWorldPosition(vec(0,0,0)).applyMatrix4(inverse).sub(b.position).normalize();
  const to=direction.clone().normalize();if(!world){model.updateWorldMatrix(true,false);to.transformDirection(model.matrixWorld)}to.transformDirection(inverse);
  if(from.lengthSq()<.5||to.lengthSq()<.5)return;
  b.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(from,to)).normalize();

 }
 function aimArm(side,upper,lower,hand=lower){
  aim('UpperArm'+side,'LowerArm'+side,vec(...upper));aim('LowerArm'+side,'Wrist'+side,vec(...lower));aim('Wrist'+side,'Middle2'+side,vec(...hand));
 }
 function curl(side,names){
  model.updateWorldMatrix(true,true);
  const wrist=bones.get('Wrist'+side),middle=bones.get('Middle2'+side),index=bones.get('Index2'+side),pinky=bones.get('Pinky2'+side);
  if(!wrist||!middle||!index||!pinky)return;
  const long=middle.getWorldPosition(vec(0,0,0)).sub(wrist.getWorldPosition(vec(0,0,0))).normalize();
  const across=index.getWorldPosition(vec(0,0,0)).sub(pinky.getWorldPosition(vec(0,0,0))).normalize();
  const palm=long.clone().cross(across).normalize().multiplyScalar(side==='L'?1:-1);
  for(const finger of names){
   for(const [j,dir] of [[2,long.clone().multiplyScalar(.3).add(palm)],[3,long.clone().multiplyScalar(-.65).add(palm)]])aim(finger+j+side,finger+(j+1)+side,dir,true);
  }
 }
 // Exact joint locations in model space, including after a rotated/scaled root.
 function joint(name){return model.worldToLocal(bones.get(name).getWorldPosition(vec(0,0,0)))}
 function aimAt(name,child,target){aim(name,child,target.clone().sub(joint(name)))}
 // Two-link IK keeps the wrist at a chosen anatomical position and bends
 // the elbow outwards/downwards instead of rotating the entire arm backwards.
 function armTo(side,target,bend){
  const upper='UpperArm'+side,lower='LowerArm'+side,wrist='Wrist'+side;
  const shoulder=joint(upper),l1=joint(lower).distanceTo(shoulder),l2=joint(wrist).distanceTo(joint(lower));
  const axis=target.clone().sub(shoulder),distance=T.MathUtils.clamp(axis.length(),Math.abs(l1-l2)+.001,l1+l2-.001);axis.normalize();
  const t=(l1*l1-l2*l2+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,l1*l1-t*t));
  const normal=bend.clone().addScaledVector(axis,-bend.dot(axis)).normalize();
  const elbow=shoulder.clone().addScaledVector(axis,t).addScaledVector(normal,height);
  aimAt(upper,lower,elbow);aimAt(lower,wrist,target);
 }
 function orientHand(side,long,across){
  const wrist='Wrist'+side;
  aim(wrist,'Middle2'+side,long);
  const axis=joint('Middle2'+side).sub(joint(wrist)).normalize();
  const current=joint('Index2'+side).sub(joint('Pinky2'+side));
  current.addScaledVector(axis,-current.dot(axis)).normalize();
  const target=across.clone().addScaledVector(axis,-across.dot(axis)).normalize();
  const angle=Math.atan2(axis.dot(current.clone().cross(target)),current.dot(target));
  const bone=bones.get(wrist);bone.parent.updateWorldMatrix(true,false);
  const localAxis=axis.transformDirection(model.matrixWorld).transformDirection(bone.parent.matrixWorld.clone().invert());
  bone.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(localAxis,angle)).normalize();
 }
 function heart(side,s,bob){
  const wrist=vec(s*.085,1.325+bob,.31);
  armTo(side,wrist,vec(s*.55,-1,-.1));
  orientHand(side,vec(s*.21,.97,.02),vec(-s,0,0));
  // The index fingers form the upper lobes and meet at the central notch.
  // Thumbs angle inwards and meet at the lower point, leaving an open heart.
  aimAt('Index1'+side,'Index2'+side,vec(s*.066,1.462+bob,.325));
  aimAt('Index2'+side,'Index3'+side,vec(s*.032,1.491+bob,.325));
  aimAt('Index3'+side,'Index4'+side,vec(s*.002,1.469+bob,.325));
  aimAt('Thumb1'+side,'Thumb2'+side,vec(s*.028,1.343+bob,.315));
  aimAt('Thumb2'+side,'Thumb3'+side,vec(s*.002,1.350+bob,.315));
  curl(side,['Middle','Ring','Pinky']);
 }
 function pose(id,nested=false){
  if(!nested)clearOverrides();if(id<2||id>6)return;captureOverrides();
  const wave=Math.sin(elapsed*3.6),bob=Math.sin(elapsed*2.4)*.018;
  if(id===2){aimArm('R',[-.78,.40,.36],[-.03,.96,.20],[-.18+wave*.36,.96,.12]);return}
  for(const side of ['L','R']){
   const s=side==='L'?1:-1;
   if(id===3){aimArm(side,[s*(.48+bob*3),.83,.26],[s*(.22+wave*.07),.96,.15]);}
   if(id===4){aimArm(side,[s*.95,.14+bob,.14],[-s*(.22+wave*.06),.95,.10],[-s*.24,.96,.07]);curl(side,['Index','Middle','Ring','Pinky']);}
   if(id===5&&side==='R'){
    aimArm(side,[-.68,.35,.47],[.07,.92,.38],[.05+wave*.08,.95,.30]);curl(side,['Ring','Pinky']);
    const long=joint('Middle2'+side).sub(joint('Wrist'+side)).normalize(),across=joint('Index2'+side).sub(joint('Pinky2'+side)).normalize();
    for(const [finger,sign] of [['Index',1],['Middle',-1]])for(const n of [2,3])aim(finger+n+side,finger+(n+1)+side,long.clone().addScaledVector(across,.34*sign));
   }
   if(id===6)heart(side,s,bob);
  }
 }
 // Set the pelvis and shoes in bike coordinates; bend the two rigid leg
 // segments towards the pedal rather than replaying a walking animation.
 function setJoint(name,target){const bone=bones.get(name);bone.position.copy(bone.parent.worldToLocal(model.localToWorld(target.clone())))}
 function aimAxis(name,localAxis,direction){
  const bone=bones.get(name);bone.parent.updateWorldMatrix(true,false);model.updateWorldMatrix(true,false);
  const from=localAxis.clone().applyQuaternion(bone.quaternion).normalize();
  const to=direction.clone().transformDirection(model.matrixWorld).transformDirection(bone.parent.matrixWorld.clone().invert());
  bone.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(from,to)).normalize();
 }
 function legTo(side,foot){
  const upper='UpperLeg'+side,lower='LowerLeg'+side,shoe='Foot'+side;
  const hip=joint(upper),ankle=foot.clone().add(vec(0,.065,0)),axis=ankle.clone().sub(hip),l1=joint(lower).distanceTo(hip),l2=.46;
  const distance=T.MathUtils.clamp(axis.length(),Math.abs(l1-l2)+.001,l1+l2-.001);axis.normalize();
  const bend=vec(side==='L'?.14:-.14,0,1);bend.addScaledVector(axis,-bend.dot(axis)).normalize();
  const t=(l1*l1-l2*l2+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,l1*l1-t*t)),knee=hip.clone().addScaledVector(axis,t).addScaledVector(bend,height);
  aimAt(upper,lower,knee);aimAxis(lower,vec(0,1,0),ankle.clone().sub(joint(lower)));
  setJoint(shoe,foot);bones.get(shoe).quaternion.copy(bikeRest.get(shoe).quaternion);aimAxis(shoe,vec(0,1,0),vec(0,0,1));
 }
 function bikePose(frame,phase=0,photo=0){
  clearOverrides();captureOverrides();
  const local=(x,y,z)=>model.worldToLocal(frame.localToWorld(vec(x,y,z)));
  setJoint('Body',local(0,BIKE_SEAT.y,BIKE_SEAT.z));bones.get('Body').quaternion.identity();
  const lean=photo>1?.24:.82,up=Math.sqrt(1-lean*lean);
  aim('Abdomen','Torso',vec(0,up,lean));aim('Torso','Chest',vec(0,up,lean));aim('Chest','Neck',vec(0,.88,.48));
  // Remove the idle torso's twist so both shoulders can reach the bar.
  const chest=bones.get('Chest'),upAxis=joint('Neck').sub(joint('Chest')).normalize();
  const across=joint('UpperArmL').sub(joint('UpperArmR'));across.addScaledVector(upAxis,-across.dot(upAxis)).normalize();
  const targetAcross=vec(1,0,0);targetAcross.addScaledVector(upAxis,-targetAcross.dot(upAxis)).normalize();
  const twist=Math.atan2(upAxis.dot(across.clone().cross(targetAcross)),across.dot(targetAcross));
  chest.parent.updateWorldMatrix(true,false);const chestAxis=upAxis.clone().transformDirection(model.matrixWorld).transformDirection(chest.parent.matrixWorld.clone().invert());
  chest.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(chestAxis,twist)).normalize();
  aim('Neck','Head',vec(0,.98,.15));
  for(const pedal of bikePedalTargets(phase)){
   const side=pedal.side<0?'L':'R',sign=side==='L'?1:-1;
   legTo(side,local(pedal.x,pedal.y+.028,pedal.z+.025));
   if(photo<=1){
    armTo(side,local(pedal.side*BIKE_HANDLE.halfWidth,BIKE_HANDLE.y+.025,BIKE_HANDLE.z+.055),vec(sign*.35,-1,.1));
    orientHand(side,vec(0,-.13,1),vec(sign,0,0));curl(side,['Index','Middle','Ring','Pinky']);
   }
  }
  if(photo>1)pose(photo,true);
 }
 function sleepPose(){
  clearOverrides();captureOverrides();
  // A curled side-lying posture in the rig's anatomical coordinates.
  aim('Abdomen','Torso',vec(0,.98,.18));aim('Torso','Chest',vec(0,.94,.34));aim('Chest','Neck',vec(0,.98,.20));aim('Neck','Head',vec(0,.95,.31));
  for(const side of ['L','R']){
   const sign=side==='L'?1:-1,upper='UpperLeg'+side,lower='LowerLeg'+side,shoe='Foot'+side;
   aim(upper,lower,vec(sign*.12,.35,.93));
   // Foot bones are independently rooted IK controls in this asset.
   const shin=vec(sign*.04,-.90,-.43).normalize(),ankle=joint(lower).addScaledVector(shin,.46);
   aimAxis(lower,vec(0,1,0),shin);
   setJoint(shoe,ankle.clone().addScaledVector(shin,.06));bones.get(shoe).quaternion.copy(bikeRest.get(shoe).quaternion);aimAxis(shoe,vec(0,1,0),shin.clone().negate());
   const face=joint('Head').add(vec(sign*.13,-.10,.18));
   armTo(side,face,vec(sign*.4,-1,.3));orientHand(side,vec(0,.94,-.3),vec(sign,0,0));
  }
 }
 play('Idle');update(0);return {model,head:bones.get('Head'),appearance,play,pose,update,isolatePart,bikePose,sleepPose};
}
