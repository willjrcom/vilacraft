// Procedural geometry and matching physical parts for wall, shortwall, brickwall.
export default function draw({rec,cuts,w,h,color,type,part,wallRectangles,clipRectangle}) {
 {
  const brick=type==='brickwall'&&rec.finish!=='ceramic',regions=wallRectangles(rec,cuts),draw=(r,col,depth,physical)=>part((r.l+r.r)/(2*w),r.b/h,0,(r.r-r.l)/w,(r.t-r.b)/h,depth,col,physical);
  for(const region of regions)draw(region,brick?0xbaa695:color,brick?.92:1,true);
  if(brick){for(let row=0;row<11;row++)for(let j=0;j<8;j++){
   const x=Math.min(.4375,-.4375+j*.125+(row%2?.025:0)),r={l:(x-.0595)*w,r:(x+.0595)*w,b:(row/11+.003)*h,t:(row/11+.086)*h};
   for(const region of regions){const piece=clipRectangle(r,region);if(piece)draw(piece,color,1,false)}
  }}return;
 }
}
