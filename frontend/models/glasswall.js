// Procedural geometry and matching physical parts for glasswall.
export default function draw({color,dark,part}) {
 for(const x of [-.48,0,.48])part(x,0,0,.035,1,1,dark);for(const y of [0,.98])part(0,y,0,1,.02,1,dark);part(0,.02,0,.96,.96,.16,color,true,true);return;
}
