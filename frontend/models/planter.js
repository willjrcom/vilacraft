// Procedural geometry and matching physical parts for planter.
export default function draw({wood,part}) {
 part(0,0,0,.75,.40,.75);part(0,.4,0,.11,.36,.11,wood);for(const [x,y,z] of [[-.20,.55,0],[.20,.61,0],[0,.66,.20],[0,.70,-.20],[0,.77,0]])part(x,y,z,.48,.23,.48,0x50854d);return;
}
