import * as T from './vendor/three.module.js?v=__BUILD_ID__';
// Pose and settle once per sleeper, rather than rebuild the skinned mesh in
// the animation loop. Bounds are sampled from the visible clothing only.
export function settleSleepingModel(root,body,modern,rest){
 modern.play('Idle');modern.update(0);modern.sleepPose();
 body.rotation.set(Math.PI/2,0,0);body.rotateY(Math.PI/2);
 body.scale.setScalar(rest.scale);body.position.y=0;
 root.updateMatrixWorld(true);
 const bounds=new T.Box3();
 modern.model.traverseVisible(object=>{
  if(object.isSkinnedMesh)object.skeleton.update();
  if(object.isMesh)bounds.expandByObject(object,true);
 });
 if(!bounds.isEmpty()){
  body.position.y+=rest.surfaceY+.012-bounds.min.y;
  // Center the curled silhouette on the mattress instead of hanging a knee
  // off one side of a narrow single bed.
  body.position.x-=root.worldToLocal(bounds.getCenter(new T.Vector3())).x;
 }
 root.updateMatrixWorld(true);
 return {head:root.worldToLocal(modern.head.getWorldPosition(new T.Vector3())),bounds};
}
