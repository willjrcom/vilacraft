// Procedural geometry and matching physical parts for fencewood, fencewhite, fencemetal, fenceranch.
export default function draw({w,type,part,FENCE_UNIT}) {
 {
  const isMetal=type==='fencemetal',ranch=type==='fenceranch';
  const post=Math.min(.16,(Math.abs(w-FENCE_UNIT)<1e-6?.06:.12)/w);for(const x of [-.5+post/2,.5-post/2])part(x,0,0,post,1,1);
  for(const y of ranch?[.28,.68]:[.18,.76])part(0,y,0,1,.07,.80);
  if(!ranch){const n=Math.max(1,Math.round(w*(isMetal?5:10/3)));for(let i=0;i<n;i++)part(-.5+(i+.5)/n,.05,0,Math.min(.8/n,(isMetal?.036:.135)/w),.90,isMetal?.55:.70)}
  return;
 }
}
