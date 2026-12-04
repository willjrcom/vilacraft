// Procedural geometry and matching physical parts for glassroof.
export default function draw({color,dark,part}) {
 part(0,.14,0,1,.72,1,color,true,true);for(const x of [-.47,0,.47])part(x,0,0,.045,1,1,dark);for(const z of [-.47,.47])part(0,0,z,1,1,.045,dark);return;
}
