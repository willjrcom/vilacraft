// Procedural geometry and matching physical parts for pool, poolsmall, spa.
export default function draw({ghost,h,color,part,poolWater}) {
 {
  const wall=.065;part(0,0,0,1,.09,1,0xd6e3df);
  for(const x of [-.5+wall/2,.5-wall/2]){part(x,.09,0,wall,.91,1,0xd9dcd1);part(x,.91,0,wall*1.12,.09,1,0xf2f0e6)}
  for(const z of [-.5+wall/2,.5-wall/2]){part(0,.09,z,1-2*wall,.91,wall,0xd9dcd1);part(0,.91,z,1-2*wall,.09,wall*1.12,0xf2f0e6)}
  part(0,poolWater(h),0,1-2*wall,.014,1-2*wall,color,false,true);if(ghost)part(0,1,0,1,.025,1,color,false);return;
 }
}
