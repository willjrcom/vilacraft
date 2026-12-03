// Keep the orbit's pitch independent of the player's walking height.
export function thirdPersonOrbit(target,yaw,pitch,maxDistance,blocked=()=>false,shoulder=0){
 const elevation=Math.max(-1.17,Math.min(1.38,Math.atan2(.55,3.2)-pitch));
 const c=Math.cos(elevation),v={x:Math.sin(yaw)*c,y:Math.sin(elevation),z:Math.cos(yaw)*c};
 // Trace from the player to the shoulder camera, not just straight behind.
 // In a narrow corridor, fall back to a centered camera instead of clipping.
 const trace=offset=>{
  const point=d=>({x:target.x+v.x*d+Math.cos(yaw)*offset*d/maxDistance,y:target.y+v.y*d,z:target.z+v.z*d-Math.sin(yaw)*offset*d/maxDistance});
  let distance=maxDistance;
  for(let d=.1;d<=maxDistance+.001;d+=.1){if(blocked(point(d))){distance=Math.max(.05,d-.13);break}}
  if(distance===maxDistance&&blocked(point(distance)))distance=Math.max(.05,distance-.13);
  return {...point(distance),distance};
 };
 const result=trace(shoulder);
 if(shoulder&&result.distance<maxDistance-.40){
  const center=trace(0);
  if(center.distance>result.distance+.35){
   const half=trace(shoulder*.5);
   return half.distance>=center.distance-.35?half:center;
  }
 }
 return result;
}
