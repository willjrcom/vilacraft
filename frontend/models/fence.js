// Procedural geometry and matching physical parts for fence.
export default function draw({w,wood,part}) {
 {const count=Math.max(1,Math.round(w*4));for(let i=0;i<count;i++)part(-.5+(i+.5)/count,0,0,.54/count,1,1);for(const y of [.15,.78])part(0,y,0,1,.06,.70,wood);return;}
}
