// Static render batches are intentionally separate from the saved objects and
// their collision parts. Editing an individual item never rewrites its neighbors.
// Keep small spatial buckets so edits and frustum culling remain local.
export function createStaticBatches(T,{cellSize=16,levelHeight=3,geometryKey=mesh=>mesh.geometry.uuid}={}){
 const tracked=new Map(),regions=new Map(),dirty=new Set();
 const local=new T.Matrix4(),transform=new T.Matrix4();
 const rayBounds=new T.Box3(),regionBounds=new T.Box3();
 const opaque=mesh=>{
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  return mesh.isMesh&&!mesh.isSkinnedMesh&&!mesh.isBatchedMesh&&mesh.visible&&mesh.geometry&&
   (!mesh.isInstancedMesh||mesh.count>0)&&!mesh.morphTargetInfluences&&!mesh.instanceColor&&!mesh.customDepthMaterial&&!mesh.customDistanceMaterial&&
   materials.length>0&&materials.every(m=>m&&!m.transparent&&m.opacity===1&&m.depthWrite);
 };
 const keyFor=(item,mesh)=>JSON.stringify([
  geometryKey(mesh,item),Array.isArray(mesh.material)?mesh.material.map(m=>m.uuid):mesh.material.uuid,
  mesh.castShadow,mesh.receiveShadow,mesh.renderOrder,mesh.layers.mask,mesh.frustumCulled
 ]);
 function regionFor(parent,item,origin){
  const p=item.group.position;
  const key=[parent.uuid,Math.floor((p.x-origin.x)/cellSize),Math.floor(p.y/levelHeight),Math.floor((p.z-origin.z)/cellSize)].join(':');
  let region=regions.get(key);
  if(!region){
   const root=new T.Group();root.name='static-render-batch';parent.add(root);
   region={key,root,entries:new Set(),meshes:new Map(),members:new Map(),dirtyKeys:new Set(),bounds:new T.Box3()};regions.set(key,region);
  }
  return region;
 }
 function mark(entry){
  const {region,parts}=entry;
  for(const key of parts.keys())region.dirtyKeys.add(key);
  dirty.add(region);
 }
 function track(item,origin={x:0,z:0}){
  if(tracked.has(item)||item.held||item.remoteHeld||item.animal||item.group.userData.doorRig||item.group.userData.signFace||!item.group.parent)return;
  // Only direct, static mesh children. Animated rigs and transparent glass/water
  // retain their original draw order and independent behavior.
  const meshes=item.group.children.filter(opaque);
  if(!meshes.length)return;
  const parent=item.group.parent,region=regionFor(parent,item,origin);
  const parts=new Map();
  for(const mesh of meshes){
   const key=keyFor(item,mesh);
   if(!parts.has(key))parts.set(key,[]);
   parts.get(key).push(mesh);
  }
  const entry={item,region,parent,meshes,parts,visible:item.group.visible};
  for(const key of parts.keys()){
   if(!region.members.has(key))region.members.set(key,new Set());
   region.members.get(key).add(entry);
  }
  tracked.set(item,entry);region.entries.add(entry);
  for(const mesh of meshes)item.group.remove(mesh);
  // Avoid traversing thousands of empty item groups on every render. Their
  // logical transforms remain on the item and are restored on demand.
  if(!item.group.children.length)item.group.removeFromParent();
  mark(entry);
 }
 function untrack(item){
  const entry=tracked.get(item);if(!entry)return;
  // Restore exact source meshes before preview, cloning, disposal or rebuilding.
  if(!item.group.parent)entry.parent.add(item.group);
  for(const mesh of entry.meshes)item.group.add(mesh);
  tracked.delete(item);entry.region.entries.delete(entry);
  for(const key of entry.parts.keys()){
   const members=entry.region.members.get(key);
   members.delete(entry);if(!members.size)entry.region.members.delete(key);
  }
  mark(entry);
 }
 function setVisible(item,visible){
  item.group.visible=visible;
  const entry=tracked.get(item);
  if(entry&&entry.visible!==visible){entry.visible=visible;mark(entry)}
 }
 function disposeBatch(batch){
  batch.mesh.removeFromParent();batch.mesh.dispose();batch.mesh.geometry.dispose();
 }
 function rebuild(region){
  const buckets=new Map();
  for(const key of region.dirtyKeys)for(const {item,parts,visible} of region.members.get(key)||[]){
   if(!visible)continue;
   item.group.updateMatrix();
   for(const mesh of parts.get(key)){
    mesh.updateMatrix();
    let bucket=buckets.get(key);
    if(!bucket){bucket={source:mesh,parts:[],count:0};buckets.set(key,bucket)}
    const count=mesh.isInstancedMesh?mesh.count:1;
    bucket.parts.push({matrix:item.group.matrix.clone().multiply(mesh.matrix),mesh,count});bucket.count+=count;
   }
  }
  for(const key of region.dirtyKeys)if(!buckets.has(key)){
   const prior=region.meshes.get(key);if(prior){disposeBatch(prior);region.meshes.delete(key)}
  }
  region.dirtyKeys.clear();
  for(const [key,{source,parts,count}] of buckets){
   if(!count)continue;
   let batch=region.meshes.get(key);
   if(!batch||batch.capacity<count){
    if(batch)disposeBatch(batch);
    // Own the combined geometry, independent of individual item lifetimes.
    // A removed pitched roof or grass tile can safely dispose its source.
    const capacity=2**Math.ceil(Math.log2(count)),mesh=new T.InstancedMesh(source.geometry.clone(),source.material,capacity);
    mesh.name='static-instances';mesh.castShadow=source.castShadow;mesh.receiveShadow=source.receiveShadow;
    mesh.renderOrder=source.renderOrder;mesh.layers.mask=source.layers.mask;mesh.frustumCulled=source.frustumCulled;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);region.root.add(mesh);
    batch={mesh,capacity};region.meshes.set(key,batch);
   }
   const mesh=batch.mesh;let index=0;
   for(const part of parts){
    if(part.mesh.isInstancedMesh){
     for(let n=0;n<part.count;n++){part.mesh.getMatrixAt(n,local);transform.multiplyMatrices(part.matrix,local);mesh.setMatrixAt(index++,transform)}
    }else mesh.setMatrixAt(index++,part.matrix);
   }
   mesh.count=count;mesh.instanceMatrix.needsUpdate=true;
   // Compute instance bounds once; the enclosing box sphere is conservative
   // for frustum culling and avoids a second traversal of all instances.
   mesh.computeBoundingBox();
   if(!mesh.boundingSphere)mesh.boundingSphere=new T.Sphere();
   mesh.boundingBox.getBoundingSphere(mesh.boundingSphere);
  }
  region.bounds.makeEmpty();
  for(const {mesh} of region.meshes.values())region.bounds.union(mesh.boundingBox);
  if(!region.entries.size){
   for(const batch of region.meshes.values())disposeBatch(batch);
   region.meshes.clear();region.root.removeFromParent();regions.delete(region.key);
  }
 }
 function flush(){for(const region of dirty){rebuild(region);dirty.delete(region)}}
 function raycastRoots(ray,range){
  flush();const roots=[];
  for(const {root,meshes,bounds:localBounds} of regions.values()){
   let visible=true;for(let node=root;node;node=node.parent)if(!node.visible){visible=false;break}
   if(!visible)continue;
   if(localBounds.isEmpty())continue;
   root.updateWorldMatrix(true,false);
   regionBounds.copy(localBounds).applyMatrix4(root.matrixWorld);
   if(regionBounds.distanceToPoint(ray.origin)>range||(!regionBounds.containsPoint(ray.origin)&&!ray.intersectsBox(regionBounds)))continue;
   // Instanced meshes own accurate bounds after every region rebuild.
   for(const {mesh} of meshes.values()){
    mesh.updateWorldMatrix(false,false);
    const bounds=rayBounds.copy(mesh.boundingBox).applyMatrix4(mesh.matrixWorld);
    if(bounds.distanceToPoint(ray.origin)>range)continue;
    if(bounds.containsPoint(ray.origin)||ray.intersectsBox(bounds))roots.push(mesh);
   }
  }
  return roots;
 }
 function stats(){
  let instances=0,batches=0;
  for(const region of regions.values())for(const {mesh} of region.meshes.values()){batches++;instances+=mesh.count}
  return {items:tracked.size,regions:regions.size,batches,instances,pending:dirty.size};
 }
 return {track,untrack,setVisible,flush,raycastRoots,stats};
}
