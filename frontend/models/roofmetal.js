// Procedural geometry and matching physical parts for roofmetal.
export default function draw({parts,h,part}) {
 part(0,0,0,1,.72,1);parts[parts.length-1].max.y=h;for(let i=0;i<14;i++)part(-.46+i*.071,.72,0,.023,.28,1,0x62757b,false);return;
}
