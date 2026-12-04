// Procedural geometry and matching physical parts for roofpergola.
export default function draw({wood,part}) {
 for(let i=0;i<10;i++)part(-.46+i*.102,0,0,.045,1,1);for(const z of [-.45,.45])part(0,0,z,1,.46,.09,wood);return;
}
