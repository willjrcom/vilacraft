// Procedural geometry and matching physical parts for partition.
export default function draw({w,h,d,wood,part}) {
 {const count=Math.max(1,Math.round(w*7));for(let i=0;i<count;i++)part(-.5+(i+.5)/count,0,0,Math.min(.045,w/count*.52)/w,1,Math.min(.065,d)/d);for(const y of [.018,.962])part(0,y,0,1,Math.min(.038,h*.018)/h,Math.min(.045,d)/d,wood);return;}
}
