// Procedural geometry and matching physical parts for poolladder.
export default function draw({metal,part}) {
 for(const x of [-.38,.38])part(x,0,0,.085,1,.12,metal);for(let i=0;i<5;i++)part(0,.10+i*.16,0,.78,.05,.60,metal);return;
}
