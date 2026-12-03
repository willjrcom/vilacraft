// Keep the orbit's pitch independent of the player's walking height.
export function thirdPersonOrbit(target,yaw,pitch,maxDistance,blocked=()=>false){
 const elevation=Math.max(-1.17,Math.min(1.38,Math.atan2(.55,3.2)-pitch));
 const c=Math.cos(elevation),v={x:Math.sin(yaw)*c,y:Math.sin(elevation),z:Math.cos(yaw)*c};
 const point=d=>({x:target.x+v.x*d,y:target.y+v.y*d,z:target.z+v.z*d});
 let distance=maxDistance;
 for(let d=.1;d<=maxDistance+.001;d+=.1){if(blocked(point(d))){distance=Math.max(.05,d-.13);break}}
 if(distance===maxDistance&&blocked(point(distance)))distance=Math.max(.05,distance-.13);
 return {...point(distance),distance};
}
