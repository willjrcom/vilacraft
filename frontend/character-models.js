import * as T from './vendor/three.module.js?v=__BUILD_ID__';
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js?v=__BUILD_ID__';
import {clone as cloneRig} from './vendor/utils/SkeletonUtils.js?v=__BUILD_ID__';

const FILES={casual:'Casual_2',hoodie:'Casual_Hoodie',beach:'Beach',worker:'Worker',long:'Female_Casual'};
const loader=new GLTFLoader();let modelsPromise;
export function loadCharacterModels(){
 if(!modelsPromise)modelsPromise=Promise.all(Object.entries(FILES).map(async([id,name])=>[id,await loader.loadAsync('./assets/characters/'+name+'.glb')])).then(entries=>Object.fromEntries(entries)).catch(error=>{modelsPromise=null;throw error});
 return modelsPromise;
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
 for(const [name,gltf] of Object.entries(models))if(name!=='casual'){
  for(const slot of ['Body','Legs','Head','Feet']){
   const source=findPart(gltf.scene,slot);if(!source)continue;
   const part=source.clone(true);part.traverse(mesh=>{if(!mesh.isSkinnedMesh)return;duplicateMaterials(mesh);const sourceBones=mesh.skeleton.bones,target=sourceBones.map(b=>bones.get(b.name));if(target.some(b=>!b))throw new Error('Peça com esqueleto incompatível');const skeleton=new T.Skeleton(target,mesh.skeleton.boneInverses.map(m=>m.clone()));mesh.bind(skeleton,mesh.bindMatrix)});
   part.visible=false;arm.add(part);slots[name+':'+slot]=part;
  }
 }
 model.rotation.y=Math.PI;model.scale.setScalar(.94);const mixer=new T.AnimationMixer(model);let action=null,animation='';
 function play(name){const clip=models.casual.animations.find(c=>c.name===name)||models.casual.animations.find(c=>c.name==='Idle');if(!clip||animation===clip.name)return;animation=clip.name;const next=mixer.clipAction(clip);if(action)action.fadeOut(.15);action=next;next.reset().fadeIn(.15).play()}
 function appearance(o,shirtColor){
  const body=o.shirt==='hoodie'?'hoodie':o.shirt==='jacket'?'worker':'casual';
  const legs=o.pants==='shorts'?'beach':o.pants==='jogger'?'hoodie':'casual';
  const head=o.hair==='long'?'long':o.hair==='curly'?'hoodie':'casual';
  const active=new Set([body+':Body',legs+':Legs',head+':Head','casual:Feet']);
  for(const [key,part] of Object.entries(slots))if(part){part.visible=active.has(key);if(part.visible)part.traverse(mesh=>{if(!mesh.isMesh)return;for(const mat of (Array.isArray(mesh.material)?mesh.material:[mesh.material])){if(!mat?.color)continue;const name=mat.name||'';if(key.endsWith(':Body')&&!/skin|eye|hair/i.test(name))mat.color.setHex(shirtColor);if(key.endsWith(':Legs')&&!/skin|eye|hair/i.test(name))mat.color.setHex(o.pantsColor);if(key.endsWith(':Head')&&/hair/i.test(name)){mat.visible=o.hair!=='bald';mat.color.setHex(o.hairColor)}}})}
 }
 function pose(id){if(id!==3)return;const left=bones.get('UpperArm.L'),right=bones.get('UpperArm.R');if(left)left.rotation.z+=1.8;if(right)right.rotation.z-=1.8}
 play('Idle');mixer.update(0);return {model,head:bones.get('Head'),appearance,play,pose,update:dt=>mixer.update(dt)};
}
