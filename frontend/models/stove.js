// Procedural geometry and matching physical parts for stove.
export default function draw({dark,part}) {
 part(0,0,0,1,.91,1);part(0,.91,0,1,.09,1,dark);part(0,.20,.51,.72,.46,.025,dark,false);for(const x of [-.25,.25])for(const z of [-.25,.25])part(x,1,z,.30,.025,.30,0x1d2227,false);return;
}
