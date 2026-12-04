// Procedural geometry and matching physical parts for tree.
export default function draw({w,color,wood,part}) {
 part(0,0,0,.16,.69,.16,wood);for(const [x,y,z,w] of [[0,.56,0,.68],[-.23,.57,0,.5],[.23,.62,0,.5],[0,.72,-.17,.65],[0,.79,.11,.53]])part(x,y,z,w,.21,w,color,false);return;
}
