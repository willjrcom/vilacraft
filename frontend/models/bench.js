// Procedural geometry and matching physical parts for bench.
export default function draw({part,legs}) {
 legs(.38,.36,.46,.10);part(0,.46,0,1,.09,1);for(const i of [0,1,2])part(0,.62+i*.12,-.42,1,.10,.12);return;
}
