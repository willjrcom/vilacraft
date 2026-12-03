import * as T from './vendor/three.module.js?v=__BUILD_ID__';
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js?v=__BUILD_ID__';
import {clone as cloneRig} from './vendor/utils/SkeletonUtils.js?v=__BUILD_ID__';

const FILES={casual:'Casual_2',hoodie:'Casual_Hoodie',beach:'Beach',worker:'Worker',long:'Female_Casual',maleSuit:'Male_Suit',malePunk:'Male_Punk',femaleFormal:'Female_Formal',femalePunk:'Female_Punk',femaleWorker:'Female_Worker'};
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
 function ensurePart(name,slot){
  const key=name+':'+slot;if(key in slots)return slots[key];
  const source=findPart(models[name]?.scene,slot);if(!source)return slots[key]=null;
  const part=source.clone(true);part.traverse(mesh=>{if(!mesh.isSkinnedMesh)return;duplicateMaterials(mesh);const sourceBones=mesh.skeleton.bones,target=sourceBones.map(b=>bones.get(b.name));if(target.some(b=>!b))throw new Error('Peça com esqueleto incompatível');const skeleton=new T.Skeleton(target,mesh.skeleton.boneInverses.map(m=>m.clone()));mesh.bind(skeleton,mesh.bindMatrix)});
  part.visible=false;arm.add(part);return slots[key]=part;
 }
 model.rotation.y=Math.PI;model.scale.setScalar(.94);const mixer=new T.AnimationMixer(model);let action=null,animation='';
 function play(name){const clip=models.casual.animations.find(c=>c.name===name)||models.casual.animations.find(c=>c.name==='Idle');if(!clip||animation===clip.name)return;animation=clip.name;const next=mixer.clipAction(clip);if(action)action.fadeOut(.15);action=next;next.reset().fadeIn(.15).play()}
 function appearance(o,shirtColor){
  const female=o.sex==='female',male=o.sex==='male',base=female?'long':'casual';
  model.scale.x=female?.88:.94;
  const body=({hoodie:'hoodie',jacket:'worker',tank:'beach',blouse:'long',formal:male?'maleSuit':'femaleFormal',punk:female?'femalePunk':'malePunk',work:male?'worker':'femaleWorker'})[o.shirt]||base;
  const legs=({shorts:'beach',jogger:'hoodie',formal:female?'femaleFormal':'maleSuit',punk:male?'malePunk':'femalePunk',work:male?'worker':'femaleWorker'})[o.pants]||base;
  const head=({long:'long',curly:'hoodie',ponytail:'femaleWorker',styled:'femaleFormal',punk:'malePunk'})[o.hair]||base;
  const feet=({formal:'maleSuit',boots:'femaleWorker',summer:'beach',flipflops:'beach',sandals:'beach'})[o.shoes]||base;
  const active=new Set([body+':Body',legs+':Legs',head+':Head',feet+':Feet']);
  for(const key of active){const [name,slot]=key.split(':');ensurePart(name,slot)}
  for(const [key,part] of Object.entries(slots))if(part){part.visible=active.has(key);if(part.visible)part.traverse(mesh=>{if(!mesh.isMesh)return;for(const mat of (Array.isArray(mesh.material)?mesh.material:[mesh.material])){if(!mat?.color)continue;const name=mat.name||'';if(key.endsWith(':Body')&&!/skin|eye|hair/i.test(name))mat.color.setHex(shirtColor);if(key.endsWith(':Legs')&&!/skin|eye|hair/i.test(name))mat.color.setHex(o.pantsColor);if(key.endsWith(':Feet')&&!/skin|eye|hair/i.test(name))mat.color.setHex(o.shoesColor??0x343e47);if(key.endsWith(':Head')&&(/hair/i.test(name)||head==='femaleWorker'&&/^(DarkBrown|Brown)$/.test(name)||head==='femaleFormal'&&name==='Brown'||head==='malePunk'&&/^Red/.test(name))){mat.visible=o.hair!=='bald';mat.color.setHex(o.hairColor)}}})}
 }
 // Render a garment on its own for a catalog thumbnail, restoring the avatar afterwards.
 function isolatePart(slot){const visibility=[],materials=new Map();for(const [key,part] of Object.entries(slots)){if(!part)continue;visibility.push([part,part.visible]);if(!key.endsWith(':'+slot))part.visible=false;else if(part.visible)part.traverse(mesh=>{if(!mesh.isMesh)return;for(const mat of (Array.isArray(mesh.material)?mesh.material:[mesh.material]))if(mat&&/skin/i.test(mat.name||'')){if(!materials.has(mat))materials.set(mat,mat.visible);mat.visible=false}})}return ()=>{for(const [part,visible] of visibility)part.visible=visible;for(const [mat,visible] of materials)mat.visible=visible}}
 // Reset pose bones before evaluating animation so offsets never accumulate.
 const poseBones=[...bones].filter(([name])=>/^(UpperArm|LowerArm|Wrist|Index[1-4]|Middle[1-4]|Thumb[1-3])\.?[LR]$/.test(name));
 const rest=new Map(poseBones.map(([name,bone])=>[name,bone.quaternion.clone()]));
 function update(dt){for(const [name,bone] of poseBones)bone.quaternion.copy(rest.get(name));mixer.update(dt)}
 function turn(name,x=0,y=0,z=0){const b=bones.get(name)||bones.get(name.replace('.', ''));if(!b)return;b.rotateX(x);b.rotateY(y);b.rotateZ(z)}
 function pose(id){
  if(id===3){turn('UpperArm.L',0,0,1.8);turn('UpperArm.R',0,0,-1.8)}
  if(id===4){turn('UpperArm.L',0,0,1.25);turn('UpperArm.R',0,0,-1.25);turn('LowerArm.L',0,0,1.1);turn('LowerArm.R',0,0,-1.1)}
  if(id===5){turn('UpperArm.R',0,0,-1.65);turn('LowerArm.R',0,0,-.8);turn('Wrist.R',0,.3,0);turn('Thumb1.R',0,0,.8);turn('Index1.R',0,0,-.18);turn('Middle1.R',0,0,.18)}
  if(id===6){turn('UpperArm.L',0,0,1.05);turn('UpperArm.R',0,0,-1.05);turn('LowerArm.L',0,0,-1.3);turn('LowerArm.R',0,0,1.3);turn('Wrist.L',0,.45,0);turn('Wrist.R',0,-.45,0);turn('Thumb1.L',0,0,.6);turn('Thumb1.R',0,0,-.6)}
 }
 play('Idle');update(0);return {model,head:bones.get('Head'),appearance,play,pose,update,isolatePart};
}
