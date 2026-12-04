// Procedural geometry and matching physical parts for pergola.
export default function draw({part}) {
 for(const x of [-.45,.45])for(const z of [-.45,.45])part(x,0,z,.085,.90,.085);for(const z of [-.45,.45])part(0,.90,z,1,.1,.09);for(let i=0;i<8;i++)part(-.46+i*.132,.95,0,.057,.05,1);return;
}
